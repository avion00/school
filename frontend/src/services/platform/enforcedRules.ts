/**
 * The bridge between Platform Settings and the school side: the platform's
 * values in force (enforced security rules, AI switch, SMS cost, limits,
 * maintenance…) and the platform clock, handed over without school code
 * importing the platform settings store. Empty until that store has loaded:
 * then every reader falls back to its own default.
 */
import type { PlatformKey, PlatformValue } from "@/lib/settings/platform/schema";

let values: Partial<Record<PlatformKey, unknown>> | null = null;
let version = 0;
const listeners = new Set<() => void>();

export const enforcedValues = () => values;
export const enforcedVersion = () => version;

export function setEnforcedValues(next: Partial<Record<PlatformKey, unknown>> | null) {
  values = next;
  version++;
  listeners.forEach((l) => l());
}

export function subscribeEnforced(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** One platform value in force, or `fallback` before the platform store has loaded. */
export function platformSetting<K extends PlatformKey>(key: K, fallback: PlatformValue<K>): PlatformValue<K> {
  const v = values?.[key];
  return v === undefined ? fallback : (v as PlatformValue<K>);
}

/* ── The platform clock: real time plus whole days of dev time travel ─── */

const OFFSET_KEY = "sms:dev:platform-day-offset";
let dayOffset = (() => {
  try {
    return typeof window === "undefined" ? 0 : Number(window.sessionStorage.getItem(OFFSET_KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
})();

/** "Now" for platform settings, maintenance windows and announcements. */
export const platformNow = () => new Date(Date.now() + dayOffset * 86_400_000).toISOString();
export const platformDayOffset = () => dayOffset;

/** The platform clock as local "YYYY-MM-DDTHH:mm" (how date-time pickers write times). */
export function platformLocalMinute(): string {
  const d = new Date(Date.now() + dayOffset * 86_400_000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Dev: move the platform clock (the settings store calls this and re-reads its values). */
export function setDayOffset(days: number) {
  dayOffset = days;
  try {
    if (days) window.sessionStorage.setItem(OFFSET_KEY, String(days));
    else window.sessionStorage.removeItem(OFFSET_KEY);
  } catch {
    /* private mode */
  }
  version++;
  listeners.forEach((l) => l());
}
