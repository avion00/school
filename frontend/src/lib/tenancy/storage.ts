/**
 * Namespaced browser storage: `sms:{schoolId}:{module}` for school data,
 * `sms:platform:{key}` for platform data. Every call survives storage being
 * unavailable.
 */
import type { SchoolId } from "@/types/tenancy";

import { currentSchoolId } from "./context";

export const tenantKey = (module: string, schoolId: SchoolId = currentSchoolId()) => `sms:${schoolId}:${module}`;
export const platformKey = (key: string) => `sms:platform:${key}`;

export function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readKey(key: string): string | null {
  try {
    return browserStorage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** False when it could not be written (full or unavailable). */
export function writeKey(key: string, value: string): boolean {
  try {
    const store = browserStorage();
    if (!store) return false;
    store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key: string) {
  try {
    browserStorage()?.removeItem(key);
  } catch {
    /* nothing to remove */
  }
}

export function readJson<T>(key: string, fallback: T): T {
  const raw = readKey(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const writeJson = (key: string, value: unknown) => writeKey(key, JSON.stringify(value));
