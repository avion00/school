/**
 * The exam module's calendar.
 *
 * With `VITE_EXAM_DEMO_DATE` set (development), the exam store behaves as if
 * today were that date, so the demo session matches the designs (2025–26, with
 * the Second Terminal on 8–18 Dec). The other modules keep their own clock, so
 * dates handed to them are moved by whole weeks (weekdays stay the same).
 * Without the variable (tests, production) everything is real time.
 */
import { isoDay, parseIsoDay, shift } from "@/lib/dates";

const DEMO_DATE: string = import.meta.env.VITE_EXAM_DEMO_DATE ?? "";
const DAY_MS = 86_400_000;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "Now" in the exam calendar: the demo date with the real time of day. */
export function examNow(real = new Date()): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(DEMO_DATE)) return real;
  const d = parseIsoDay(DEMO_DATE);
  d.setHours(real.getHours(), real.getMinutes(), real.getSeconds(), real.getMilliseconds());
  return d;
}

/** Days from the exam calendar to the school's, in whole weeks (0 outside demo mode). */
export function examOffsetDays(real = new Date()): number {
  const days = Math.round((startOfDay(real) - startOfDay(examNow(real))) / DAY_MS);
  return Math.round(days / 7) * 7;
}

const move = (iso: string, days: number) => (days ? isoDay(shift(parseIsoDay(iso), { days })) : iso);

/** An exam-calendar date as other modules see it. */
export const toSchoolDate = (examIso: string) => move(examIso, examOffsetDays());
/** A school date in the exam calendar. */
export const toExamDate = (schoolIso: string) => move(schoolIso, -examOffsetDays());
