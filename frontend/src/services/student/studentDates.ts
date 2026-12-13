/**
 * The student app's "today" and its view of the Communication demo data.
 *
 * Timetable, exams, homework, attendance and holidays follow the real date (or
 * the dev clock). The Communication demo (notices, events, consents) is seeded
 * around a fixed day, so the student app moves those dates next to today:
 * notices keep their age ("2 days ago"), events keep their weekday.
 * Only the student's view changes; the stored records don't.
 */
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { schoolNow } from "@/services/clock";
import { commToday } from "@/services/commStore";

export const studentToday = (): string => isoDay(schoolNow());

export const daysBetween = (from: string, to: string): number => Math.round((parseIsoDay(to.slice(0, 10)).getTime() - parseIsoDay(from.slice(0, 10)).getTime()) / 86_400_000);

/** Days from the Communication demo's day to the student's today (exact: for notices). */
export function commOffsetDays(today = studentToday()): number {
  return daysBetween(commToday(), today);
}

/** The same, in whole weeks (events keep their weekday, so none lands on the day off). */
export function commOffsetWeeks(today = studentToday()): number {
  return Math.round(commOffsetDays(today) / 7) * 7;
}

/** Moves a date ("YYYY-MM-DD") or date-time ("YYYY-MM-DDTHH:MM…") by whole days, keeping the time. */
export function moveDate<T extends string | null>(value: T, days: number): T {
  if (!value || !days) return value;
  const day = isoDay(shift(parseIsoDay(value.slice(0, 10)), { days }));
  return `${day}${value.slice(10)}` as T;
}
