/** The school week: Sunday to Friday (Saturday is the weekly holiday). */
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import type { SchoolDay } from "@/types/timetable";

export const SCHOOL_DAYS: SchoolDay[] = [0, 1, 2, 3, 4, 5];
export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri"] as const;
export const DAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] as const;

/** Sun=0 … Fri=5; Saturday → null (holiday). */
export function schoolDayOf(date: Date): SchoolDay | null {
  const js = date.getDay();
  return js === 6 ? null : (js as SchoolDay);
}

/** The Sunday that starts the school week containing `date` (Saturday belongs to the week before). */
export function weekStart(date: Date): Date {
  return shift(new Date(date.getFullYear(), date.getMonth(), date.getDate()), { days: -date.getDay() });
}

/** ISO date of a school day in the week of `anchor`. */
export const dateOfDay = (anchor: Date, day: SchoolDay) => isoDay(shift(weekStart(anchor), { days: day }));

export const schoolDayOfIso = (iso: string) => schoolDayOf(parseIsoDay(iso));
