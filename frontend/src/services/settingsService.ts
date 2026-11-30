/**
 * The API the Settings screens use: read, check, save (permission → validation
 * → diff → audit), reset, role defaults, personal preferences and undo. The
 * backend will replace the bodies with the same names.
 */
import { captureSchool } from "@/lib/tenancy/context";
import { scopedService } from "@/services/tenantClient";
import { diffPatch, revert } from "@/lib/settings/diff";
import { canOverride, resolveSetting, type Resolved } from "@/lib/settings/resolve";
import { isSettingKey, sectionKeys, settingDef, type SettingKey, type SettingsPatch, type SettingValue } from "@/lib/settings/schema";
import { editPermission, sectionInfo } from "@/lib/settings/sections";
import { errorsOnly, validateChanges, type Issue } from "@/lib/settings/validate";
import { assertCan, currentSubject, sessionCan, accessNow } from "@/services/accessSession";
import { getMockScenario } from "@/services/mockScenario";
import { allValues, commitSettings, getSettingsState, settingsContext, settingsLog, schoolSetting } from "@/services/settingsStore";
import type { SettingChange, SettingLevel, SettingsSectionId } from "@/types/settings";
import { emitNotification } from "@/services/notify";
import { isOnline, OfflineError } from "@/services/connectivity";

export const SETTINGS_DELAY = [200, 500] as const;

export class SettingsError extends Error {
  constructor(
    message: string,
    readonly issues: Issue[] = [],
  ) {
    super(message);
  }
}

/** A realistic round trip, honouring the dev panel's slow / error scenarios. */
export async function settingsRequest<T>(run: () => T): Promise<T> {
  if (!isOnline()) throw new OfflineError();
  const scenario = getMockScenario();
  const [min, max] = scenario === "slow" ? [1500, 2500] : SETTINGS_DELAY;
  const here = captureSchool();
  await new Promise((resolve) => setTimeout(resolve, min + Math.random() * (max - min)));
  if (scenario === "error") throw new SettingsError("Simulated network error (dev mock scenario).");
  return here(run);
}

const PAYMENT_KEYS: SettingKey[] = ["integrations.esewa", "integrations.khalti", "integrations.fonepay", "integrations.connectips"];

/** May the acting user change this school setting? (Integrations differ by field.) */
export function canEditKey(key: SettingKey): boolean {
  const section = settingDef(key).section;
  if (section === "integrations") return sessionCan("settings.integrations.edit") || (PAYMENT_KEYS.includes(key) && sessionCan("settings.integrations.payments"));
  const permission = editPermission(section);
  return !permission || sessionCan(permission);
}

function requireEdit(keys: SettingKey[]) {
  for (const key of keys) {
    if (!settingDef(key).levels.includes("school") && !settingDef(key).levels.includes("role")) continue;
    if (!canEditKey(key)) throw new SettingsError(`You don't have access to change “${settingDef(key).label}”.`);
  }
}

const keysOf = (patch: object) => Object.keys(patch).filter(isSettingKey);

/** Problems with a change before it is saved (errors block, warnings don't). */
export const checkSettings = (patch: SettingsPatch): Issue[] => validateChanges(patch, { ...allValues({}), ...patch });

function ensureValid(patch: SettingsPatch) {
  const errors = errorsOnly(checkSettings(patch));
  if (errors.length) throw new SettingsError(errors[0].message, errors);
}

/** The changes a save would make (for the confirm dialog). */
export const previewChanges = (patch: SettingsPatch, level: SettingLevel = "school", target: string | null = null): SettingChange[] =>
  diffPatch(getSettingsState(), patch, level, target);

function save(patch: SettingsPatch, level: SettingLevel, target: string | null, section?: SettingsSectionId) {
  const changes = previewChanges(patch, level, target);
  commitSettings(changes, { section });
  return changes;
}

export const settingsService = scopedService({
  getResolved: <K extends SettingKey>(key: K) => settingsRequest<Resolved<SettingValue<K>>>(() => resolveSetting(getSettingsState(), key, settingsContext())),

  /** Every value of a section with where it comes from. */
  getSection: (section: SettingsSectionId) =>
    settingsRequest(() => sectionKeys(section).map((key) => ({ key, ...resolveSetting(getSettingsState(), key, settingsContext()) }))),

  saveSection: (section: SettingsSectionId, patch: SettingsPatch) =>
    settingsRequest(() => {
      requireEdit(keysOf(patch));
      ensureValid(patch);
      const saved = save(patch, "school", null, section);
      if (patch["system.maintenance"] !== undefined) {
        if (patch["system.maintenance"]) emitNotification("maintenance-scheduled", { id: `maintenance:${accessNow()}`, data: { message: schoolSetting("system.maintenanceMessage") } });
      }
      return saved;
    }),

  /** Removes the school's values for a section (or some keys): the defaults apply again. */
  resetSection: (section: SettingsSectionId, keys: SettingKey[] = sectionKeys(section)) =>
    settingsRequest(() => {
      requireEdit(keys);
      return save(Object.fromEntries(keys.map((k) => [k, undefined])) as SettingsPatch, "school", null, section);
    }),

  setRoleDefault: (roleId: string, patch: SettingsPatch) =>
    settingsRequest(() => {
      assertCan("settings.role-preferences.edit");
      for (const key of keysOf(patch)) if (!settingDef(key).levels.includes("role")) throw new SettingsError(`“${settingDef(key).label}” can't be set per role.`);
      ensureValid(patch);
      return save(patch, "role", roleId, "role-preferences");
    }),

  /** The acting person's own choices. A value of undefined goes back to the default. */
  setUserPreference: (patch: SettingsPatch, section?: SettingsSectionId) =>
    settingsRequest(() => {
      const context = settingsContext();
      const state = getSettingsState();
      for (const key of keysOf(patch)) {
        if (patch[key] !== undefined && !canOverride(state, key, context)) throw new SettingsError(`Your school doesn't let your role change “${settingDef(key).label}”.`);
      }
      ensureValid(Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as SettingsPatch);
      return save(patch, "user", currentSubject().id, section);
    }),

  /** Undoes one entry of the Change History (a new entry records it). */
  revertChange: (entryId: string) =>
    settingsRequest(() => {
      const entry = settingsLog().find((e) => e.id === entryId);
      if (!entry?.change || !entry.revertable || !isSettingKey(entry.change.key)) throw new SettingsError("This change can't be undone.");
      const key = entry.change.key;
      const own = entry.change.level === "user" && entry.change.target === currentSubject().id;
      if (!own) {
        assertCan("settings.history.edit");
        requireEdit([key]);
      }
      const undo = revert(entry.change);
      // The value may have moved on since: undo from what is stored now.
      const [change] = diffPatch(getSettingsState(), { [key]: undo.after }, undo.level, undo.target);
      if (!change) throw new SettingsError("Nothing to undo: the setting already has that value.");
      if (change.after !== undefined) ensureValid({ [key]: change.after } as SettingsPatch);
      return commitSettings([change], { section: sectionInfo(entry.section).id, reverts: entry.id })[0];
    }),
});
