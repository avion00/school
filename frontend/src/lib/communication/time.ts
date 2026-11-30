/**
 * Date / time helpers for the communication engine. Datetimes are local
 * "YYYY-MM-DDTHH:MM:SS" stamps (no timezone), like the finance store's.
 */
import { isoDay, parseIsoDay } from "@/lib/dates";

export const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" + n days. */
export function addDays(iso: string, n: number): string {
  const d = parseIsoDay(iso);
  d.setDate(d.getDate() + n);
  return isoDay(d);
}

/** 0 = Sunday … 6 = Saturday. */
export const weekdayOf = (iso: string) => parseIsoDay(iso.slice(0, 10)).getDay();

export const daysBetween = (from: string, to: string) => Math.round((parseIsoDay(to.slice(0, 10)).getTime() - parseIsoDay(from.slice(0, 10)).getTime()) / 86_400_000);

/** Every date from `from` to `to`, inclusive. */
export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function parseStamp(stamp: string): Date {
  const [date, time = "00:00:00"] = stamp.split("T");
  const d = parseIsoDay(date);
  const [h = 0, m = 0, s = 0] = time.split(":").map(Number);
  d.setHours(h, m, s, 0);
  return d;
}

export function toStamp(d: Date): string {
  return `${isoDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export const stampAt = (date: string, time: string) => `${date}T${time.length === 5 ? `${time}:00` : time}`;

export function addMinutes(stamp: string, minutes: number): string {
  return toStamp(new Date(parseStamp(stamp).getTime() + minutes * 60_000));
}

export const addHours = (stamp: string, hours: number) => addMinutes(stamp, hours * 60);

/** "HH:MM" → minutes after midnight. */
export const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Minutes after midnight of a stamp. */
export const minuteOfDay = (stamp: string) => minutesOf(stamp.slice(11, 16));

export const hoursBetween = (a: string, b: string) => (parseStamp(b).getTime() - parseStamp(a).getTime()) / 3_600_000;
