/**
 * Data & Backup: every mock store saved to one versioned JSON file, restored
 * from it, or exported as an Excel workbook. Secrets (gateway keys, passwords)
 * are not part of a backup, and the audit log is append only: a restore never
 * rewrites it.
 *
 * With a server, backups are made, encrypted and kept by the backend.
 */
import { scopedService } from "@/services/tenantClient";
import { currentSchoolId } from "@/lib/tenancy/context";
import { idTag } from "@/lib/tenancy/ids";
import { tenantMap, tenantState } from "@/lib/tenancy/tenantStore";
import { formatDateTime, formatMoney } from "@/lib/format";
import { diffPatch } from "@/lib/settings/diff";
import { decode, encode } from "@/lib/settings/serialize";
import { accessNow, assertCan, getSession, setSessionRules, setSessionRoles } from "@/services/accessSession";
import { accessSnapshot } from "@/services/accessStore";
import { attendanceSnapshot } from "@/services/attendanceService";
import { schoolName, schoolSlug } from "@/services/branding";
import { commSnapshot } from "@/services/commStore";
import { examSnapshot } from "@/services/examService";
import { financeSnapshot } from "@/services/financeStore";
import { reportSnapshot } from "@/services/reportService";
import { scheduleSnapshot } from "@/services/scheduleStore";
import { SettingsError, settingsRequest } from "@/services/settingsService";
import { commitSettings, exportSettings, getSettingsState, logSettings, replaceSettings, schoolSetting } from "@/services/settingsStore";
import { studentSnapshot } from "@/services/student/mockSource";
import { teacherSnapshot } from "@/services/teacherService";
import { timetableSnapshot } from "@/services/timetableService";
import type { BackupRecord, DeletionRequest } from "@/types/settings";

export const BACKUP_APP = "school-management";
export const BACKUP_FORMAT = 1;

const STORES = {
  students: studentSnapshot,
  teachers: teacherSnapshot,
  attendance: attendanceSnapshot,
  timetable: timetableSnapshot,
  exams: examSnapshot,
  finance: financeSnapshot,
  access: accessSnapshot,
  communication: commSnapshot,
  reports: reportSnapshot,
  schedules: scheduleSnapshot,
};
export type StoreId = keyof typeof STORES;
export const STORE_IDS = Object.keys(STORES) as StoreId[];

export interface BackupFile {
  app: typeof BACKUP_APP;
  format: typeof BACKUP_FORMAT;
  createdAt: string;
  school: string;
  stores: Record<StoreId, unknown>;
  settings: ReturnType<typeof exportSettings>["state"];
}

/** Everything as it is now, ready to write to a file. */
export function snapshot(at = accessNow()): BackupFile {
  const settings = exportSettings().state;
  // The list of backups describes the files; it isn't part of one.
  delete settings.school["data.backups"];
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    createdAt: at,
    school: schoolName(),
    stores: Object.fromEntries(STORE_IDS.map((id) => [id, encode(STORES[id].read())])) as Record<StoreId, unknown>,
    settings,
  };
}

/** The file's contents, or a plain reason why it can't be restored. */
export function readBackup(content: string): BackupFile {
  let data: Partial<BackupFile>;
  try {
    data = JSON.parse(content) as Partial<BackupFile>;
  } catch {
    throw new SettingsError("This isn't a backup file: it can't be read.");
  }
  if (data.app !== BACKUP_APP) throw new SettingsError("This file wasn't made by this system.");
  if (data.format !== BACKUP_FORMAT) throw new SettingsError(`This backup uses format ${data.format ?? "?"}; this version reads format ${BACKUP_FORMAT}.`);
  const missing = STORE_IDS.filter((id) => typeof data.stores?.[id] !== "object" || data.stores[id] === null);
  if (missing.length) throw new SettingsError(`The backup is incomplete: ${missing.join(", ")} missing.`);
  const settings = data.settings;
  if (!settings || typeof settings.school !== "object" || typeof settings.role !== "object" || typeof settings.user !== "object") throw new SettingsError("The backup has no settings.");
  return data as BackupFile;
}

/** File contents, kept for this browser session only. */
const files = tenantMap<string, string>("backup-files");

const list = () => schoolSetting("data.backups");
const saveList = (backups: BackupRecord[]) => commitSettings(diffPatch(getSettingsState(), { "data.backups": backups }), { silent: true });

let sequence = 0;
/** Set to make the next automatic backup fail (tests and the dev panel). */
let failNext = false;
tenantState("backups", {
  init: () => ({ sequence: 0, failNext: false }),
  save: () => ({ sequence, failNext }),
  load: (s) => ({ sequence, failNext } = s),
});
export const failNextBackup = () => {
  failNext = true;
};

export function createBackup(type: BackupRecord["type"], at = accessNow()): BackupRecord {
  if (type === "auto" && failNext) {
    failNext = false;
    throw new Error("The backup storage didn't answer.");
  }
  const content = JSON.stringify(snapshot(at));
  const id = `bk-${idTag(currentSchoolId())}${at.replace(/\D/g, "")}-${++sequence}`;
  const record: BackupRecord = { id, at, type, sizeBytes: new Blob([content]).size, fileName: `${schoolSlug()}-backup-${at.slice(0, 16).replace(/[:T]/g, "-")}-${type}.json`, available: true };
  files.set(id, content);
  const keep = schoolSetting("data.backupKeep");
  const all = [record, ...list()];
  const autos = all.filter((b) => b.type === "auto");
  const dropped = new Set(autos.slice(keep).map((b) => b.id));
  dropped.forEach((x) => files.delete(x));
  saveList(all.filter((b) => !dropped.has(b.id)).slice(0, 80));
  logSettings({ section: "data", action: "backup", label: type === "auto" ? "Automatic backup" : "Backup", after: record.fileName, auto: type === "auto", at, revertable: false });
  return record;
}

/** The backups with whether their file can still be downloaded. */
export const backups = (): BackupRecord[] => list().map((b) => ({ ...b, available: files.has(b.id) }));
export const backupContent = (id: string) => files.get(id) ?? null;

/** Replaces every store with the file's data. */
export function applyBackup(file: BackupFile) {
  // Read everything first, so a damaged file changes nothing.
  const decoded = STORE_IDS.map((id) => [id, decode(file.stores[id])] as const);
  const currentBackups = list();
  for (const [id, data] of decoded) STORES[id].write(data);
  const settings = structuredClone(file.settings);
  settings.school["data.backups"] = currentBackups;
  replaceSettings(settings);
  const { roles, rules } = getSession();
  setSessionRoles(roles);
  setSessionRules(rules);
}

export function restore(content: string, confirmName: string) {
  assertCan("settings.data.edit");
  if (confirmName.trim().toLowerCase() !== schoolName().trim().toLowerCase()) throw new SettingsError(`Type the school name, “${schoolName()}”, to confirm.`);
  const file = readBackup(content);
  applyBackup(file);
  logSettings({ section: "data", action: "restored", label: "Data restored from a backup", after: `Backup of ${formatDateTime(file.createdAt)}`, revertable: false });
  return file;
}

/* ── Export ───────────────────────────────────────────────────────────── */

type Row = Record<string, string | number | boolean>;

/** Plain rows from any list of records: nested values become short text. */
function rows(records: Iterable<object>, money: string[] = []): Row[] {
  return [...records].map((record) =>
    Object.fromEntries(
      Object.entries(record).flatMap(([key, value]): [string, string | number | boolean][] => {
        if (/photo|avatar|signature|logo/i.test(key) || value === null || value === undefined || typeof value === "function") return [];
        if (money.includes(key) && typeof value === "number") return [[key, formatMoney(value)]];
        if (typeof value === "object") return [[key, JSON.stringify(value).slice(0, 500)]];
        return [[key, value as string | number | boolean]];
      }),
    ),
  );
}

/** One sheet per module (name → rows). */
export function exportSheets(): { name: string; rows: Row[] }[] {
  const s = {
    students: studentSnapshot.read(),
    teachers: teacherSnapshot.read(),
    attendance: attendanceSnapshot.read(),
    timetable: timetableSnapshot.read(),
    exams: examSnapshot.read(),
    finance: financeSnapshot.read(),
    access: accessSnapshot.read(),
    communication: commSnapshot.read(),
    schedules: scheduleSnapshot.read(),
  };
  /** The largest list of records inside a store (its main table). */
  const lists = (store: object) => Object.entries(store).flatMap(([key, v]) => (Array.isArray(v) && v.length && typeof v[0] === "object" ? [[key, v as object[]] as const] : []));
  const sheetsOf = (title: string, store: object) => lists(store).map(([key, v]) => ({ name: `${title} ${key}`, rows: rows(v, ["amount", "net", "total", "concession"]) }));
  const out = [
    { name: "Students", rows: rows(s.students.students) },
    ...sheetsOf("Teachers", s.teachers),
    ...sheetsOf("Attendance", s.attendance),
    ...sheetsOf("Timetable", s.timetable),
    ...sheetsOf("Exams", s.exams),
    { name: "Finance receipts", rows: rows(s.finance.receipts, ["amount", "concession", "advance", "received", "change"]) },
    { name: "Finance invoices", rows: rows(s.finance.invoices, ["amount", "net", "total", "concession"]) },
    { name: "Fee structure", rows: rows(s.finance.structures, ["amount"]) },
    { name: "User accounts", rows: rows(s.access.users) },
    ...sheetsOf("Messages", s.communication),
    { name: "Report schedules", rows: rows(s.schedules.entries) },
    { name: "Settings", rows: Object.entries(getSettingsState().school).filter(([k]) => k !== "data.backups").map(([setting, value]) => ({ setting, value: typeof value === "string" && value.startsWith("data:") ? "Picture" : JSON.stringify(value).slice(0, 500) })) },
  ];
  // Sheet names: unique, at most 31 characters, without : \ / ? * [ ].
  const used = new Set<string>();
  return out
    .filter((sheet) => sheet.rows.length)
    .map((sheet) => {
      const base = sheet.name.replace(/[:\\/?*[\]]/g, " ").slice(0, 31);
      let name = base;
      for (let n = 2; used.has(name); n++) name = `${base.slice(0, 28)} ${n}`;
      used.add(name);
      return { name, rows: sheet.rows };
    });
}

export const backupService = scopedService({
  list: () => settingsRequest(backups),
  create: () =>
    settingsRequest(() => {
      assertCan("settings.data.edit");
      return createBackup("manual");
    }),
  restore: (content: string, confirmName: string) => settingsRequest(() => restore(content, confirmName)),

  async exportAll() {
    assertCan("settings.data.edit");
    const XLSX = await import("xlsx");
    const book = XLSX.utils.book_new();
    const sheets = exportSheets();
    for (const sheet of sheets) XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(sheet.rows), sheet.name);
    XLSX.writeFile(book, `${schoolSlug()}-all-data-${accessNow().slice(0, 10)}.xlsx`);
    logSettings({ section: "data", action: "exported", label: "All data exported", after: `${sheets.length} sheets`, revertable: false });
    return sheets.length;
  },

  setDeletionStatus: (id: string, status: DeletionRequest["status"]) =>
    settingsRequest(() => {
      assertCan("settings.data.edit");
      const all = schoolSetting("data.deletionRequests");
      const found = all.find((r) => r.id === id);
      if (!found) throw new SettingsError("That request no longer exists.");
      commitSettings(diffPatch(getSettingsState(), { "data.deletionRequests": all.map((r) => (r.id === id ? { ...r, status } : r)) }), { silent: true });
      logSettings({ section: "data", action: "privacy", label: `Deletion request: ${found.about}`, before: found.status, after: status, revertable: false });
    }),

  /** Dev: forget the files of this session (tests). */
  reset: () => {
    files.clear();
    sequence = 0;
  },
});
