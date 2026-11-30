/**
 * One-time move of the single-school app's browser data into Sunrise Academy's
 * namespace, including the role rename. Runs before any store is loaded.
 */
import { SUNRISE_ID } from "./ids";
import { platformKey, tenantKey } from "./storage";

export const STORAGE_VERSION = 1;
export const VERSION_KEY = platformKey("storage-version");

/** old key → new module name. A trailing ":" moves every `old:*` key. */
export const LEGACY_KEYS: Record<string, string> = {
  "schoolos-settings-v1": "settings",
  "schoolos-theme-v2": "theme-legacy",
  "schoolos-dev-user": "dev-user",
  "schoolos-dev-user-key": "dev-user-key",
  "schoolos-offline-queue": "offline-queue",
  "schoolos-admission-draft": "admission-draft",
  "schoolos-teacher-draft": "teacher-draft",
  "schoolos-timetable-last-class": "timetable-last-class",
  "schoolos-sim-notifications": "sim-notifications",
  "schoolos-recent-pages:": "recent-pages:",
  "schoolos-recent-searches:": "recent-searches:",
  "schoolos-seen-version:": "seen-version:",
};

/** The built-in school role "super-admin" is now "school-admin". */
export function renameRoleIds(raw: string): string {
  return raw.replace(/"super-admin"/g, '"school-admin"').replace(/"Super Admin"/g, '"School Admin"');
}

export interface MigrationResult {
  ran: boolean;
  moved: string[];
}

export function migrateLegacyStorage(storage: Storage): MigrationResult {
  if (Number(storage.getItem(VERSION_KEY) ?? 0) >= STORAGE_VERSION) return { ran: false, moved: [] };
  const all = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((k): k is string => !!k);
  const moved: string[] = [];
  let complete = true;
  for (const [legacy, module] of Object.entries(LEGACY_KEYS)) {
    const matches = legacy.endsWith(":") ? all.filter((k) => k.startsWith(legacy)) : all.filter((k) => k === legacy);
    for (const key of matches) {
      const value = storage.getItem(key);
      if (value === null) continue;
      const target = tenantKey(legacy.endsWith(":") ? `${module}${key.slice(legacy.length)}` : module, SUNRISE_ID);
      try {
        // Free the old copy first, so a large value (settings with pictures) fits.
        storage.removeItem(key);
        if (storage.getItem(target) === null) storage.setItem(target, renameRoleIds(value));
        moved.push(key);
      } catch {
        storage.setItem(key, value); // put it back and try again next time
        complete = false;
      }
    }
  }
  if (complete) storage.setItem(VERSION_KEY, String(STORAGE_VERSION));
  return { ran: true, moved };
}
