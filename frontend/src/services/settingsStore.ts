/**
 * The ONE settings store: overrides per school, role and person, plus the log
 * of changes. Kept in memory and saved to localStorage so changes survive a
 * reload in the demo. Everything that depends on settings (formats, theme,
 * letterhead, messaging) reads from here.
 */
import { idTag } from "@/lib/tenancy/ids";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { tenantKey } from "@/lib/tenancy/storage";
import { currentSchoolId, subscribeTenant, assertTenantAccess } from "@/lib/tenancy/context";
import { setFormatConfig } from "@/lib/format/config";
import { setTemplatePeople, setTemplateSchool } from "@/lib/communication/templates";
import { samplePeople } from "@/services/platform/sample";
import { setActiveYears } from "@/lib/settings/academicYear";
import { setFiscalStart } from "@/lib/settings/fiscal";
import { applyChanges, describeChange } from "@/lib/settings/diff";
import { resolveSetting, resolveValue, type Resolved } from "@/lib/settings/resolve";
import { isSettingKey, SETTING_KEYS, settingDef, type SettingKey, type SettingValue, type SettingValues } from "@/lib/settings/schema";
import { seedSettingsHistory, seedSettingsState } from "@/mocks/settings";
import { accessNow, currentSubject, subscribeSession } from "@/services/accessSession";
import { auditService } from "@/services/auditService";
import type { SettingChange, SettingHistoryEntry, SettingsContext, SettingsSectionId, SettingsState, TextSize } from "@/types/settings";

/** `sms:{schoolId}:settings` */
export const settingsKey = (schoolId: string = currentSchoolId()) => tenantKey("settings", schoolId);
/** The theme saved before Settings existed (moved here by the storage migration). */
const legacyThemeKey = () => tenantKey("theme-legacy");
const MAX_LOG = 150;

interface Stored {
  version: 1;
  state: SettingsState;
  log: SettingHistoryEntry[];
}

const storage = (): Storage | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};

/** A theme chosen before this module becomes the school's appearance. */
function migrateTheme(state: SettingsState) {
  try {
    const raw = storage()?.getItem(legacyThemeKey());
    if (!raw) return;
    const old = JSON.parse(raw) as { primaryColor?: string; aiColor?: string; fontFamily?: string; fontSizeBase?: number; mode?: string };
    const size: TextSize | undefined = old.fontSizeBase === undefined ? undefined : old.fontSizeBase <= 14 ? "s" : old.fontSizeBase <= 16 ? "m" : old.fontSizeBase === 17 ? "l" : "xl";
    const patch: Record<string, unknown> = { "appearance.primaryColor": old.primaryColor, "appearance.aiColor": old.aiColor, "appearance.fontFamily": old.fontFamily, "appearance.fontSize": size, "appearance.mode": old.mode };
    for (const [key, value] of Object.entries(patch)) {
      if (value !== undefined && isSettingKey(key) && settingDef(key).schema.safeParse(value).success && value !== settingDef(key).default) state.school[key] = value;
    }
    storage()?.removeItem(legacyThemeKey());
  } catch {
    /* an unreadable old theme is simply dropped */
  }
}

/** Drops anything the current schema no longer accepts. */
function clean(state: SettingsState): SettingsState {
  const bag = (values: Record<string, unknown> = {}) => Object.fromEntries(Object.entries(values).filter(([k, v]) => isSettingKey(k) && settingDef(k).schema.safeParse(v).success));
  const bags = (all: Record<string, Record<string, unknown>> = {}) => Object.fromEntries(Object.entries(all).map(([id, v]) => [id, bag(v)]));
  return { school: bag(state.school), role: bags(state.role), user: bags(state.user) };
}

function load(): Stored {
  try {
    const raw = storage()?.getItem(settingsKey());
    if (raw) {
      const saved = JSON.parse(raw) as Stored;
      if (saved.version === 1 && saved.state) return { version: 1, state: clean(saved.state), log: saved.log ?? [] };
    }
  } catch {
    /* corrupted: start again from the seed */
  }
  const state = seedSettingsState();
  migrateTheme(state);
  return { version: 1, state, log: seedSettingsHistory() };
}

let data: Stored = load();
let version = 0;
let sequence = 0;
const listeners = new Set<() => void>();

function persist() {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(settingsKey(), JSON.stringify(data));
  } catch {
    // Out of space: pictures in the history go first (they can no longer be restored).
    try {
      const slim = { ...data, log: data.log.map((e) => (e.change && JSON.stringify(e.change).length > 2000 ? { ...e, change: null, revertable: false } : e)) };
      store.setItem(settingsKey(), JSON.stringify(slim));
    } catch {
      /* the change still applies for this session */
    }
  }
}

function toAudit(e: SettingHistoryEntry) {
  return {
    id: `au-${e.id}`,
    at: e.at,
    module: "settings" as const,
    area: e.section,
    actor: e.actor,
    action: e.action,
    item: e.label,
    before: e.before || null,
    after: e.after || null,
    device: { ip: "—", os: "Web" },
    source: e.actor.role === "system" ? ("auto" as const) : ("user" as const),
    rule: null,
    targets: [e.id],
  };
}
auditService.seed("settings", data.log.map(toAudit));

/* ── Reading ──────────────────────────────────────────────────────────── */

/** The platform's defaults (Platform Settings), shared by every school. */
let platformDefaults: Record<string, unknown> = {};
let layered: { state: SettingsState; platform: Record<string, unknown>; value: SettingsState } | null = null;

/** The school's stored settings over the platform's defaults. */
export function getSettingsState(): SettingsState {
  if (!Object.keys(platformDefaults).length) return data.state;
  if (layered?.state !== data.state || layered.platform !== platformDefaults) layered = { state: data.state, platform: platformDefaults, value: { ...data.state, platform: platformDefaults } };
  return layered.value;
}

export function setPlatformDefaults(values: Record<string, unknown>) {
  platformDefaults = { ...values };
  changed();
}
/** Goes up on every change, and when the app moves to another school. */
let revision = 0;
export const getSettingsVersion = () => revision;

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

let contextCache: { user: unknown; context: SettingsContext } | null = null;
/** Who settings are resolved for: the acting user and their roles. */
export function settingsContext(): SettingsContext {
  const user = currentSubject();
  if (contextCache?.user !== user) contextCache = { user, context: { userId: user.id, roleIds: user.roles.map((r) => r.roleId) } };
  return contextCache.context;
}

export const resolve = <K extends SettingKey>(key: K, context: SettingsContext = settingsContext()): Resolved<SettingValue<K>> => resolveSetting(getSettingsState(), key, context);

/** The value in force for the acting user. */
export const readSetting = <K extends SettingKey>(key: K, context: SettingsContext = settingsContext()): SettingValue<K> => resolveValue(getSettingsState(), key, context);

/** The school's own value, ignoring anyone's preferences. */
export const schoolSetting = <K extends SettingKey>(key: K): SettingValue<K> => resolveValue(getSettingsState(), key);

export function allValues(context: SettingsContext = settingsContext()): SettingValues {
  const state = getSettingsState();
  return Object.fromEntries(SETTING_KEYS.map((k) => [k, resolveValue(state, k, context)])) as SettingValues;
}

export const settingsLog = () => data.log;

/* ── Keeping the formatters in step ───────────────────────────────────── */

function syncFormats() {
  const context = settingsContext();
  const v = <K extends SettingKey>(k: K) => resolveValue(getSettingsState(), k, context);
  setFormatConfig({
    calendar: v("regional.calendar"),
    dateFormat: v("regional.dateFormat"),
    timeFormat: v("regional.timeFormat"),
    timeZone: v("regional.timeZone"),
    weekStartsOn: v("regional.weekStart") === "monday" ? 1 : 0,
    currency: v("regional.currencySymbol"),
    grouping: v("regional.numberGrouping"),
    decimals: v("regional.decimals"),
    language: v("regional.language"),
    printDigits: v("regional.printDigits"),
  });
  setFiscalStart(schoolSetting("regional.fiscalYearStart"));
  setActiveYears(schoolSetting("academic.years"));
  const website = schoolSetting("school.website").replace(/^(https?:\/\/)?(www\.)?/, "").replace(/\/.*$/, "");
  setTemplateSchool(schoolSetting("school.name"), `${website || "school.edu.np"}/app`);
  const sample = samplePeople();
  setTemplatePeople({ student: sample.student, parent: sample.mother, teacher: sample.teacher });
}

function changed() {
  version++;
  revision++;
  syncFormats();
  listeners.forEach((l) => l());
}

syncFormats();

tenantState("settings", {
  init: () => {
    const stored = load();
    auditService.seed("settings", stored.log.map(toAudit));
    return { data: stored, version: 0, sequence: 0, contextCache: null as typeof contextCache };
  },
  save: () => ({ data, version, sequence, contextCache }),
  load: (s) => {
    ({ data, version, sequence, contextCache } = s);
    // Formats, fiscal year and message templates follow the school.
    syncFormats();
  },
});
subscribeTenant(() => {
  revision++;
  listeners.forEach((l) => l());
});

subscribeSession(() => {
  // Another person may resolve every setting differently.
  contextCache = null;
  changed();
});

/* ── Writing (the services check permissions and values first) ────────── */

const newId = () => `set-${idTag(currentSchoolId())}${Date.now().toString(36)}-${(++sequence).toString(36)}`;

function actorNow() {
  const user = currentSubject();
  return { id: user.id, name: user.name, role: user.roles[0]?.roleId ?? "staff" };
}

export interface LogInput {
  section: SettingsSectionId;
  action: string;
  label: string;
  before?: string;
  after?: string;
  change?: SettingChange | null;
  reverts?: string;
  revertable?: boolean;
  auto?: boolean;
  at?: string;
}

/** Writes one line to Change History and the shared audit log. */
export function logSettings(input: LogInput): SettingHistoryEntry {
  const entry: SettingHistoryEntry = {
    id: newId(),
    at: input.at ?? accessNow(),
    section: input.section,
    actor: input.auto ? { id: "system", name: "Automation", role: "system" } : actorNow(),
    change: input.change ?? null,
    action: input.action,
    label: input.label,
    before: input.before ?? "",
    after: input.after ?? "",
    reverts: input.reverts,
    revertable: input.revertable ?? !!input.change,
  };
  data = { ...data, log: [...data.log, entry].slice(-MAX_LOG) };
  auditService.record({
    module: "settings",
    area: entry.section,
    action: entry.action,
    item: entry.label,
    before: entry.before || null,
    after: entry.after || null,
    targets: [entry.id],
    auto: input.auto,
    at: entry.at,
  });
  persist();
  return entry;
}

export interface CommitOptions {
  /** The section the change was made in (default: each setting's own). */
  section?: SettingsSectionId;
  reverts?: string;
  /** Don't write to Change History (internal bookkeeping such as "last used"). */
  silent?: boolean;
  auto?: boolean;
}

/** Applies a change set, records it and tells everyone. */
export function commitSettings(changes: SettingChange[], options: CommitOptions = {}): SettingHistoryEntry[] {
  if (!changes.length) return [];
  assertTenantAccess("write");
  data = { ...data, state: applyChanges(data.state, changes) };
  const entries = options.silent
    ? []
    : changes.map((change) => {
        const said = describeChange(change);
        const forWhom = change.level === "school" ? "" : change.level === "role" ? ` (role: ${change.target})` : "";
        return logSettings({
          section: options.section ?? (isSettingKey(change.key) ? settingDef(change.key).section : "system"),
          action: options.reverts ? "reverted" : "changed",
          label: `${said.label}${forWhom}`,
          before: said.before,
          after: said.after,
          change,
          reverts: options.reverts,
          auto: options.auto,
          revertable: !change.key.startsWith("integrations.") && change.key !== "academic.rollover" && change.key !== "data.backups",
        });
      });
  persist();
  changed();
  return entries;
}

/** Replaces everything stored (backup restore, "Reset demo data"). */
export function replaceSettings(state: SettingsState, log: SettingHistoryEntry[] = data.log) {
  assertTenantAccess("write");
  data = { version: 1, state: clean(state), log };
  auditService.seed("settings", data.log.map(toAudit));
  persist();
  changed();
}

export const exportSettings = () => structuredClone(data);

export function resetSettingsStore() {
  storage()?.removeItem(settingsKey());
  data = { version: 1, state: seedSettingsState(), log: seedSettingsHistory() };
  sequence = 0;
  contextCache = null;
  auditService.seed("settings", data.log.map(toAudit));
  changed();
}
