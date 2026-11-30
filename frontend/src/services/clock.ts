/**
 * The one school clock every live view uses (timetable "Now", current period,
 * teacher presence, attendance live data).
 *
 * - During the school day it is the real time.
 * - Outside it (evenings, Saturday) it is pinned to today at 9:20 AM, so live
 *   views always have a morning to show (the backend will use real time).
 * - In development a time-travel override (dev panel) can set any date / time.
 */
import { toMinutes } from "@/lib/attendance";
import { FRIDAY_SCHEDULE, REGULAR_SCHEDULE } from "@/lib/timetable/bellDefaults";
import { schoolDayOf } from "@/lib/timetable/week";

const STORAGE_KEY = "schoolos-dev-clock";
const EVENT = "schoolos:dev-clock";
/** Where the demo sits outside school hours. */
export const PINNED_TIME = "09:20";

export interface DevClock {
  /** YYYY-MM-DD; empty = today. */
  date: string;
  /** HH:MM */
  time: string;
  /** When it was set (ms): the travelled-to clock keeps running from there. */
  setAt?: number;
}

let cached: DevClock | null | undefined;

export function getDevClock(): DevClock | null {
  if (!import.meta.env.DEV) return null;
  if (cached !== undefined) return cached;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    cached = raw ? (JSON.parse(raw) as DevClock) : null;
  } catch {
    cached = null;
  }
  return cached;
}

export function setDevClock(value: DevClock | null) {
  if (value && value.setAt === undefined) value = { ...value, setAt: Date.now() };
  cached = value;
  try {
    if (value) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable: the override lasts for this page only.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeDevClock(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

/** First bell → last bell of a normal day (Friday is short). */
function dayWindow(d: Date): [number, number] | null {
  const day = schoolDayOf(d);
  if (day === null) return null;
  const bell = day === 5 ? FRIDAY_SCHEDULE : REGULAR_SCHEDULE;
  return [toMinutes(bell.slots[0].start), toMinutes(bell.slots[bell.slots.length - 1].end)];
}

export function isSchoolHours(d: Date): boolean {
  const w = dayWindow(d);
  if (!w) return false;
  const m = d.getHours() * 60 + d.getMinutes();
  return m >= w[0] && m <= w[1];
}

/** The school clock (see the file comment). */
export function schoolNow(real = new Date()): Date {
  const dev = getDevClock();
  if (dev) {
    const base = dev.date ? new Date(`${dev.date}T00:00`) : new Date(real.getFullYear(), real.getMonth(), real.getDate());
    const [h, m] = dev.time.split(":").map(Number);
    const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m);
    return new Date(start.getTime() + Math.max(0, real.getTime() - (dev.setAt ?? real.getTime())));
  }
  if (isSchoolHours(real) || schoolDayOf(real) === null) return real;
  const [h, m] = PINNED_TIME.split(":").map(Number);
  return new Date(real.getFullYear(), real.getMonth(), real.getDate(), h, m, real.getSeconds());
}
