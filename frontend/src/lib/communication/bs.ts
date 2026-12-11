/**
 * BS day labels for the school calendar, from the one calendar table in
 * lib/settings/calendar.
 */
import { adToBs, BS_MONTH_NAMES, BS_MONTH_NAMES_NE, bsMonthLength, bsToAd, type BsDate } from "@/lib/settings/calendar";

import { addDays, weekdayOf } from "./time";

export { BS_MONTH_NAMES, BS_MONTH_NAMES_NE, type BsDate };

export const toBs = adToBs;

/** "Mangsir 9" (or "" outside the table). */
export function bsDayLabel(iso: string): string {
  const b = toBs(iso);
  return b ? `${b.monthName} ${b.day}` : "";
}

/** "Mangsir 9" or "Mangsir 4 – 19" / "Poush 5 – Magh 2" for a range. */
export function bsRangeLabel(from: string, to: string): string {
  const a = toBs(from);
  const b = toBs(to);
  if (!a || !b) return "";
  if (from === to) return `${a.monthName} ${a.day}`;
  if (a.month === b.month && a.year === b.year) return `${a.monthName} ${a.day} – ${b.day}`;
  return `${a.monthName} ${a.day} – ${b.monthName} ${b.day}`;
}

/** The 12 BS months of a BS year with their AD start and end. */
export function bsMonthsOf(year: number): { name: string; start: string; end: string }[] {
  return BS_MONTH_NAMES.flatMap((name, i) => {
    const start = bsToAd(year, i, 1);
    const length = bsMonthLength(year, i);
    return start && length ? [{ name: `${name} ${year}`, start, end: addDays(start, length - 1) }] : [];
  });
}

/** BS year of an AD date ("2082"). */
export const bsYearOf = (iso: string) => toBs(iso)?.year ?? Number(iso.slice(0, 4)) + 57;

/** Whole Sunday-to-Saturday weeks around a BS month. */
export function bsMonthWeeks(year: number, month: number): string[][] {
  const first = bsToAd(year, month, 1);
  const length = bsMonthLength(year, month);
  if (!first || !length) return [];
  let day = addDays(first, -weekdayOf(first));
  const last = addDays(first, length - 1);
  const weeks: string[][] = [];
  while (day <= last) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)));
    day = addDays(day, 7);
  }
  return weeks;
}
