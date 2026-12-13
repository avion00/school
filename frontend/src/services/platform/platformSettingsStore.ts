/**
 * Platform Settings data: the values in force, drafts waiting for review, the
 * change log (applied, scheduled, rolled back), custom domains and
 * translation edits. Not part of any school's partition. Saved to
 * `sms:platform:platform-settings`.
 *
 * The older platform store fields (product name, logo, base domain, the
 * templates new schools copy) are kept in step from here, so code that reads
 * them keeps working.
 */
import { activateDue, valuesAt, type PlatformChange } from "@/lib/settings/platform/changes";
import { formatPlatformValue, PLATFORM_DEFAULTS, PLATFORM_KEYS, platformDef, type PlatformKey, type PlatformSettingDef, type PlatformValues } from "@/lib/settings/platform/schema";
import { settingDef } from "@/lib/settings/schema";
import { HIMALAYAN_ID, SUNRISE_ID } from "@/lib/tenancy/ids";
import { platformKey, readJson, removeKey, writeJson } from "@/lib/tenancy/storage";
import { SEED_TEMPLATES_FOR_SCHOOLS } from "@/mocks/platform";
import { setTranslationOverrides } from "@/lib/i18n/t";
import { platformNow, setDayOffset as setBridgeDayOffset, setEnforcedValues } from "@/services/platform/enforcedRules";
import { platformState, updatePlatform } from "@/services/platform/platformStore";

export type DomainStatus = "pending" | "verified" | "failed";

export interface CustomDomain {
  id: string;
  schoolId: string;
  domain: string;
  status: DomainStatus;
  ssl: "waiting" | "active" | "failed";
  addedAt: string;
  checkedAt: string | null;
  /** Why the last check failed. */
  problem?: string;
}

export type TranslationStatus = "translated" | "missing" | "needs-review";

export interface TranslationEdit {
  /** Language → text. */
  text: Record<string, string>;
  status: Record<string, TranslationStatus>;
  by: string;
  at: string;
}

export interface PlatformSettingsState {
  version: 1;
  values: PlatformValues;
  drafts: Partial<Record<PlatformKey, unknown>>;
  /** School defaults in the drafts that should also change existing schools. */
  pushExisting: PlatformKey[];
  changes: PlatformChange[];
  domains: CustomDomain[];
  /** String key → edits (the catalogue in lib/i18n holds the originals). */
  translations: Record<string, TranslationEdit>;
  seq: number;
}

const KEY = platformKey("platform-settings");

/* ── The platform clock lives in the bridge (school code reads it too) ── */

export { platformDayOffset, platformNow } from "@/services/platform/enforcedRules";

/* ── Seed ─────────────────────────────────────────────────────────────── */

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

function seedChange(id: string, key: PlatformKey, before: unknown, after: unknown, at: string, name: string, impact: string, affected = 0): PlatformChange {
  const def = platformDef(key) as PlatformSettingDef;
  const text = (v: unknown) => formatPlatformValue(key, v);
  return { id, key, section: def.section, before, after, status: "applied", appliesFrom: at, createdAt: at, actor: { id: "id-platform-owner", name }, beforeText: text(before), afterText: text(after), impact, affected };
}

/** The registry defaults, with the school defaults new schools were already copying. */
function seedValues(): PlatformValues {
  const values = structuredClone(PLATFORM_DEFAULTS) as Record<string, unknown>;
  for (const key of PLATFORM_KEYS) {
    const schoolKey = (platformDef(key) as PlatformSettingDef).schoolKey;
    if (schoolKey && schoolKey in SEED_TEMPLATES_FOR_SCHOOLS.settings) values[key] = SEED_TEMPLATES_FOR_SCHOOLS.settings[schoolKey];
  }
  return values as PlatformValues;
}

const seed = (): PlatformSettingsState => ({
  version: 1,
  values: seedValues(),
  drafts: {},
  pushExisting: [],
  changes: [
    seedChange("psc-3", "security.lockoutMinutes", 10, 15, hoursAgo(26), "Platform Owner", "All schools already meet this. Nothing changes for them."),
    seedChange("psc-2", "brand.tagline", "School management, simplified.", "Run your whole school in one place.", hoursAgo(24 * 6), "Platform Owner", "Every school sees this at once."),
    seedChange("psc-1", "defaults.regional.calendar", "both", "ad", hoursAgo(24 * 21), "Platform Owner", "Only schools created from now on start with this."),
  ],
  domains: [
    { id: "dom-1", schoolId: SUNRISE_ID, domain: "portal.sunrise.edu.np", status: "verified", ssl: "active", addedAt: hoursAgo(24 * 40), checkedAt: hoursAgo(24 * 39) },
    { id: "dom-2", schoolId: HIMALAYAN_ID, domain: "school.himalayan.edu.np", status: "pending", ssl: "waiting", addedAt: hoursAgo(5), checkedAt: null },
  ],
  translations: {},
  seq: 10,
});

function load(): PlatformSettingsState {
  const saved = readJson<PlatformSettingsState | null>(KEY, null);
  if (!saved || saved.version !== 1 || !saved.values) return seed();
  const fresh = seed();
  // Keys added since this copy was saved start at their defaults.
  const values = { ...fresh.values, ...Object.fromEntries(Object.entries(saved.values).filter(([k]) => PLATFORM_KEYS.includes(k as PlatformKey))) } as PlatformValues;
  return { ...fresh, ...saved, values };
}

let state = load();
let version = 0;
const listeners = new Set<() => void>();

export const settingsState = () => state;
export const platformSettingsVersion = () => version;

export function subscribePlatformSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The values in force now (scheduled changes count from their time). */
let current: { state: PlatformSettingsState; at: string; value: PlatformValues } | null = null;
export function platformValues(at: string = platformNow()): PlatformValues {
  const minute = at.slice(0, 16);
  if (current?.state === state && current.at === minute) return current.value;
  current = { state, at: minute, value: valuesAt(state.values, state.changes, at) };
  return current.value;
}

export const platformValue = <K extends PlatformKey>(key: K): PlatformValues[K] => platformValues()[key];

/* ── Keeping older fields and the school side in step ─────────────────── */

const TEMPLATE_RULES: [PlatformKey, (rules: Record<string, unknown>, value: unknown) => void][] = [
  ["security.passwordMinLength", (r, v) => ((r.password as Record<string, unknown>).minLength = v)],
  ["security.requireUppercase", (r, v) => ((r.password as Record<string, unknown>).requireUppercase = v)],
  ["security.requireNumber", (r, v) => ((r.password as Record<string, unknown>).requireNumber = v)],
  ["security.requireSymbol", (r, v) => ((r.password as Record<string, unknown>).requireSymbol = v)],
  ["security.lockoutAttempts", (r, v) => (r.lockoutAttempts = v)],
  ["security.lockoutMinutes", (r, v) => (r.lockoutMinutes = v)],
  ["signin.firstLoginChange", (r, v) => (r.requirePasswordChange = v)],
  ["signin.studentUsernames", (r, v) => (r.studentUsernameStyle = v)],
];

/** What a new school copies: school settings from the defaults, and the security rules. */
function syncPlatformStore(values: PlatformValues) {
  const settings = platformState().settings;
  const templateSettings: Record<string, unknown> = { ...settings.templates.settings };
  for (const key of PLATFORM_KEYS) {
    const def = platformDef(key) as PlatformSettingDef;
    if (!def.schoolKey) continue;
    // Only what differs from the school's own default is copied, so a new school's settings stay small.
    if (JSON.stringify(values[key]) === JSON.stringify(settingDef(def.schoolKey).default)) delete templateSettings[def.schoolKey];
    else templateSettings[def.schoolKey] = values[key];
  }
  const features = values["defaults.roleFeatures"] as string[];
  const off = (PLATFORM_DEFAULTS["defaults.roleFeatures"] as string[]).filter((f) => !features.includes(f));
  if (off.length) templateSettings["roles.features"] = Object.fromEntries(off.map((f) => [f, false]));
  else delete templateSettings["roles.features"];
  const securityRules = structuredClone(settings.templates.securityRules) as unknown as Record<string, unknown>;
  securityRules.password = { ...(securityRules.password as object) };
  for (const [key, write] of TEMPLATE_RULES) write(securityRules, values[key]);
  const twoStep = new Set((securityRules.twoStepRoles as string[] | undefined) ?? []);
  for (const [key, role] of [["security.twoStepSchoolAdmins", "school-admin"], ["security.twoStepPrincipals", "principal"], ["security.twoStepAccountants", "accountant"]] as const) {
    if (values[key]) twoStep.add(role);
  }
  securityRules.twoStepRoles = [...twoStep];
  securityRules.sessionTimeoutMinutes = Math.min(Number(securityRules.sessionTimeoutMinutes ?? 30), values["security.schoolTimeout"] as number);

  const next = {
    ...settings,
    productName: values["brand.productName"] as string,
    logo: values["brand.logoLight"] as string | null,
    baseDomain: values["domains.base"] as string,
    platformSubdomain: values["domains.console"] as string,
    templates: { ...settings.templates, settings: templateSettings, securityRules: securityRules as unknown as typeof settings.templates.securityRules },
  };
  if (JSON.stringify(next) !== JSON.stringify(settings)) updatePlatform(() => ({ settings: next }));
}

/** What the rest of the app reads from here: enforced rules (access session) and translation edits (`t()`). */
function publishEnforced(values: PlatformValues) {
  setEnforcedValues(values as Partial<Record<PlatformKey, unknown>>);
  setTranslationOverrides(state.translations);
}

/** The one way platform settings change: saved, mirrored and announced. */
export function updatePlatformSettings(change: (current: PlatformSettingsState) => Partial<PlatformSettingsState>) {
  state = { ...state, ...change(state) };
  version++;
  writeJson(KEY, state);
  const values = platformValues();
  syncPlatformStore(values);
  publishEnforced(values);
  listeners.forEach((l) => l());
}

export function nextSettingsId(prefix: string): string {
  const n = state.seq;
  state = { ...state, seq: n + 1 };
  return `${prefix}-${Date.now().toString(36)}${n}`;
}

/** Scheduled changes whose time has come become applied; returns them. */
export function activateScheduled(at: string = platformNow()): PlatformChange[] {
  const result = activateDue(state.values, state.changes, at);
  if (!result.activated.length) return [];
  updatePlatformSettings(() => ({ values: result.values, changes: result.changes }));
  return result.activated;
}

/** Dev: move the platform clock by whole days (0 = real time). */
export function setPlatformDayOffset(days: number) {
  setBridgeDayOffset(days);
  current = null;
  version++;
  publishEnforced(platformValues());
  listeners.forEach((l) => l());
}

/** Danger Zone: drop every translation edit; the catalogue's originals apply again. Returns how many were removed. */
export function resetTranslations(): number {
  const count = Object.keys(state.translations).length;
  updatePlatformSettings(() => ({ translations: {} }));
  return count;
}

/** Tests and "Reset demo data". */
export function resetPlatformSettingsStore() {
  removeKey(KEY);
  state = seed();
  current = null;
  version++;
  syncPlatformStore(platformValues());
  publishEnforced(platformValues());
  listeners.forEach((l) => l());
}

// In force from the start: the access session reads the enforced rules, new schools copy the defaults.
syncPlatformStore(platformValues());
publishEnforced(platformValues());
