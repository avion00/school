/**
 * The value in force: the person's preference (only if the school lets their
 * role change it) → their role's default → the school's setting → the
 * platform's default → the schema default. The source says which one won.
 */
import type { PersonalKey, SettingSource, SettingsContext, SettingsState } from "@/types/settings";

import { enforceValue } from "./platform/enforce";
import { settingDef, type SettingKey, type SettingValue } from "./schema";

export const EMPTY_STATE: SettingsState = { school: {}, role: {}, user: {} };

export interface Resolved<T> {
  value: T;
  source: SettingSource;
  /** The role whose default applies (source "role"). */
  roleId?: string;
  /** The platform holds this setting: "Set by platform (min 10)". */
  enforced?: string;
}

const has = (bag: Record<string, unknown> | undefined, key: string): boolean => !!bag && Object.prototype.hasOwnProperty.call(bag, key) && bag[key] !== undefined;

/** The first of the user's roles with its own value for the key. */
function roleValue(state: SettingsState, key: string, roleIds: string[]) {
  const roleId = roleIds.find((r) => has(state.role[r], key));
  return roleId ? { roleId, value: state.role[roleId][key] } : null;
}

/** What a role may personalise (its own list, else the school's, else the default). */
export function personalKeys(state: SettingsState, roleId: string): PersonalKey[] {
  const key = "roles.personalise";
  if (has(state.role[roleId], key)) return state.role[roleId][key] as PersonalKey[];
  if (has(state.school, key)) return state.school[key] as PersonalKey[];
  return settingDef(key).default;
}

/**
 * May this person override the setting for themselves? Settings that are only
 * personal (your name, your notification choices) are always yours; shared ones
 * need the school to allow it for one of your roles.
 */
export function canOverride(state: SettingsState, key: SettingKey, context: SettingsContext = {}): boolean {
  const def = settingDef(key);
  if (state.enforced?.[key]?.kind === "lock") return false;
  if (!def.levels.includes("user")) return false;
  if (def.personal) return (context.roleIds ?? []).some((r) => personalKeys(state, r).includes(def.personal!));
  return true;
}

export function resolveSetting<K extends SettingKey>(state: SettingsState, key: K, context: SettingsContext = {}): Resolved<SettingValue<K>> {
  const found = resolveOwn(state, key, context);
  const rule = state.enforced?.[key];
  if (!rule) return found;
  const result = enforceValue(rule.kind, rule.value, found.source === "default" ? undefined : found.value);
  // A locked or clamped value is the platform's; a stricter school value stays the school's, but is still marked as held.
  if (rule.kind === "lock" || result.clamped || found.source === "default") return { value: result.value as SettingValue<K>, source: "enforced", enforced: rule.note };
  return { ...found, enforced: rule.note };
}

function resolveOwn<K extends SettingKey>(state: SettingsState, key: K, context: SettingsContext): Resolved<SettingValue<K>> {
  const def = settingDef(key);
  const as = (value: unknown) => value as SettingValue<K>;
  const { userId, roleIds = [] } = context;
  if (userId && has(state.user[userId], key) && canOverride(state, key, context)) return { value: as(state.user[userId][key]), source: "user" };
  if (def.levels.includes("role")) {
    const found = roleValue(state, key, roleIds);
    if (found) return { value: as(found.value), source: "role", roleId: found.roleId };
  }
  if (has(state.school, key)) return { value: as(state.school[key]), source: "school" };
  if (has(state.platform, key)) return { value: as(state.platform![key]), source: "platform" };
  return { value: def.default, source: "default" };
}

export const resolveValue = <K extends SettingKey>(state: SettingsState, key: K, context: SettingsContext = {}) => resolveSetting(state, key, context).value;

/** What would apply without the person's own preference ("School default"). */
export const inheritedValue = <K extends SettingKey>(state: SettingsState, key: K, context: SettingsContext = {}) => resolveSetting(state, key, { ...context, userId: null });

/** The stored value at one level (undefined = nothing stored there). */
export function storedValue(state: SettingsState, key: string, level: "school" | "role" | "user", target?: string | null): unknown {
  if (level === "school") return state.school[key];
  return state[level][target ?? ""]?.[key];
}
