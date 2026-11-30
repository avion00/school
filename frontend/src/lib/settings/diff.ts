/**
 * Change sets: what a save changes (before → after), how to say it in plain
 * words, and how to undo it.
 */
import type { SettingChange, SettingLevel, SettingsState } from "@/types/settings";

import { storedValue } from "./resolve";
import { FEATURE_LABEL, isSettingKey, PERSONAL_LABEL, settingDef, type SettingKey } from "./schema";

export const sameValue = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => k in b && sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
};

/**
 * The changes a patch would make at one level. A value of undefined in the
 * patch removes the stored override (back to the inherited default).
 */
export function diffPatch(state: SettingsState, patch: Record<string, unknown>, level: SettingLevel = "school", target: string | null = null): SettingChange[] {
  return Object.entries(patch).flatMap(([key, after]) => {
    const before = storedValue(state, key, level, target);
    // Storing the default where nothing was stored changes nothing.
    if (before === undefined && level === "school" && isSettingKey(key) && sameValue(after, settingDef(key).default)) return [];
    return sameValue(before, after) ? [] : [{ key, level, target, before, after }];
  });
}

/** A new state with the changes made (the old one is left alone). */
export function applyChanges(state: SettingsState, changes: SettingChange[]): SettingsState {
  if (!changes.length) return state;
  const next: SettingsState = { ...state, school: { ...state.school }, role: { ...state.role }, user: { ...state.user } };
  for (const c of changes) {
    const bag = c.level === "school" ? next.school : (next[c.level][c.target ?? ""] = { ...next[c.level][c.target ?? ""] });
    if (c.after === undefined) delete bag[c.key];
    else bag[c.key] = c.after;
  }
  return next;
}

/** The change that undoes a change. */
export const revert = (change: SettingChange): SettingChange => ({ ...change, before: change.after, after: change.before });

const cut = (text: string) => (text.length > 90 ? `${text.slice(0, 87)}…` : text);

function words(key: SettingKey, value: unknown): string {
  if (Array.isArray(value)) {
    if (!value.length) return "None";
    if (key === "roles.personalise") return value.map((v) => PERSONAL_LABEL[v as keyof typeof PERSONAL_LABEL] ?? v).join(", ");
    if (key === "roles.widgets") return `${value.filter((w) => (w as { visible: boolean }).visible).length} of ${value.length} widgets shown`;
    if (value.every((v) => typeof v === "string")) return cut(value.join(", "));
    if (key === "academic.years") return cut(value.map((y) => `${(y as { name: string }).name} (${(y as { status: string }).status})`).join(", "));
    return cut(value.map((v) => (v as { name?: string; role?: string }).name || (v as { role?: string }).role || "item").join(", "));
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (!entries.length) return "None";
  if (key.startsWith("integrations.")) {
    const v = value as { enabled: boolean; mode: string; fields: Record<string, string>; secrets: Record<string, { set: boolean }> };
    const secrets = Object.values(v.secrets ?? {}).filter((s) => s.set).length;
    const fields = Object.entries(v.fields ?? {}).map(([k, f]) => `${k}: ${f || "—"}`);
    return cut([v.enabled ? "On" : "Off", `${v.mode} mode`, ...fields, secrets ? `${secrets} secret key${secrets > 1 ? "s" : ""} (hidden)` : null].filter(Boolean).join(" · "));
  }
  if (key === "roles.features") return cut(entries.map(([f, on]) => `${FEATURE_LABEL[f as keyof typeof FEATURE_LABEL] ?? f}: ${on ? "on" : "off"}`).join(", "));
  return cut(
    entries
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join("+") || "none" : typeof v === "boolean" ? (v ? "on" : "off") : v === null ? "default" : typeof v === "object" ? "changed" : v}`)
      .join(", "),
  );
}

/** A value in plain words. Secrets are never included. */
export function describeValue(key: string, value: unknown): string {
  if (value === undefined) return "Default";
  if (value === null || value === "") return "None";
  if (!isSettingKey(key)) return String(value);
  const def = settingDef(key);
  if (def.type === "image") return "Picture uploaded";
  if (def.type === "boolean") return value ? "On" : "Off";
  const option = def.options?.find((o) => o.value === value);
  if (option) return option.label;
  if (typeof value === "object") return words(key, value);
  return cut(String(value));
}

export function describeChange(change: SettingChange): { label: string; before: string; after: string } {
  const label = isSettingKey(change.key) ? settingDef(change.key).label : change.key;
  const before = describeValue(change.key, change.before);
  const after = describeValue(change.key, change.after);
  // Two different pictures or two secret keys read the same: say that it changed.
  if (before === after) return { label, before, after: change.key.startsWith("integrations.") ? `${after} (key changed)` : `${after} (changed)` };
  return { label, before, after };
}
