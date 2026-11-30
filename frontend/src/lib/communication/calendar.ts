/** Calendar grid helpers (weeks start on Monday). */
import { addDays, eachDay, weekdayOf } from "./time";

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Monday of the week containing `iso`. */
export const mondayOf = (iso: string) => addDays(iso, -((weekdayOf(iso) + 6) % 7));

/** Weeks (Mon–Sun) covering a month. */
export function monthWeeks(month: string): string[][] {
  const first = `${month}-01`;
  const last = addDays(addDays(`${month}-01`, 32).slice(0, 7) + "-01", -1);
  const weeks: string[][] = [];
  for (let start = mondayOf(first); start <= last; start = addDays(start, 7)) weeks.push(eachDay(start, addDays(start, 6)));
  return weeks;
}

