/**
 * The ONE store of scheduled reports. The Reports pages and the Attendance and
 * Finance report pages all read and write it. Synchronous: callers wrap their
 * own request.
 */
import { scheduleSeed } from "@/mocks/reports";
import type { ReportScheduleEntry, ScheduleModule } from "@/types/reports";
import { emitNotification } from "@/services/notify";
import { currentSubject } from "@/services/accessSession";
import { tenantState } from "@/lib/tenancy/tenantStore";

/** The id a module's own screens know a schedule by. */
export const localIdOf = (e: ReportScheduleEntry) => String(e.meta?.localId ?? e.id);

let entries: ReportScheduleEntry[] | null = null;
let seq = 1;
tenantState("report-schedules", {
  init: () => ({ entries: null as ReportScheduleEntry[] | null, seq: 1 }),
  save: () => ({ entries, seq }),
  load: (s) => ({ entries, seq } = s),
});

const db = () => (entries ??= scheduleSeed());
const copy = (e: ReportScheduleEntry): ReportScheduleEntry => ({ ...e, filters: { ...e.filters }, recipients: [...e.recipients], formats: [...e.formats] });

export const scheduleStore = {
  list: (module?: ScheduleModule) => db().filter((e) => !module || e.module === module).map(copy),
  /** What a module's "Scheduled reports" card shows: its own, plus ones set up in Reports for its reports. */
  forModule: (module: ScheduleModule, reportIds: string[]) => db().filter((e) => e.module === module || (e.module === "reports" && reportIds.includes(e.reportId))).map(copy),
  get: (id: string) => {
    const found = db().find((e) => e.id === id);
    return found ? copy(found) : null;
  },
  add(entry: Omit<ReportScheduleEntry, "id">): ReportScheduleEntry {
    const saved = { ...entry, id: `${entry.module}-new-${seq++}` };
    entries = [...db(), saved];
    return copy(saved);
  },
  update(id: string, patch: Partial<Omit<ReportScheduleEntry, "id" | "module">>): ReportScheduleEntry | null {
    const found = db().find((e) => e.id === id);
    if (!found) return null;
    Object.assign(found, patch);
    return copy(found);
  },
  remove(id: string): boolean {
    const before = db().length;
    entries = db().filter((e) => e.id !== id);
    return entries.length < before;
  },
  /** Sends now (the mock always succeeds). */
  run(id: string, at: string = new Date().toISOString()) {
    const ran = this.update(id, { lastRunAt: at, lastStatus: "sent" });
    if (ran) emitNotification("report-ready", { id, member: `${id}:${at}`, actor: null, to: { userIds: [currentSubject().id] }, data: { title: ran.name, detail: "The scheduled report was sent" } });
    return ran;
  },
  /** Tests: put a module's schedules (or all of them) back to the seed. */
  reset(module?: ScheduleModule) {
    if (!module || !entries) {
      entries = null;
      return;
    }
    entries = [...entries.filter((e) => e.module !== module), ...scheduleSeed().filter((e) => e.module === module)];
  },
};

/** Backup and restore (Settings › Data & Backup). */
export const scheduleSnapshot = {
  read: () => ({ entries: db(), seq }),
  write(data: unknown) {
    const restored = data as { entries: ReportScheduleEntry[]; seq: number };
    entries = restored.entries;
    seq = restored.seq;
  },
};
