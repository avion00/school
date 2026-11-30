import { formatDate } from "@/lib/format";
import { CalendarDays } from "lucide-react";

import { parseIsoDay } from "@/lib/dates";
import type { Holiday } from "@/types/attendance";

const DAY = { format: (d: Date) => formatDate(d, { style: "dayMonth" }) };
const DAY_YEAR = { format: (d: Date) => formatDate(d) };

/** "Dec 20 – Jan 4, 2027" */
function range(h: Holiday) {
  const from = parseIsoDay(h.from);
  const to = parseIsoDay(h.to);
  if (h.from === h.to) return DAY_YEAR.format(from);
  return `${DAY.format(from)} – ${DAY_YEAR.format(to)}`;
}

/** Upcoming holidays: name, dates and a day count. */
export function HolidayList({ holidays }: { holidays: Holiday[] }) {
  return (
    <ul className="divide-y divide-border">
      {holidays.map((h) => (
        <li key={h.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
          <CalendarDays className="h-5 w-5 shrink-0 text-primary" aria-hidden />
          <span className="min-w-[8rem] flex-1 text-sm font-medium text-fg">{h.name}</span>
          <span className="text-sm tabular text-fg-muted">{range(h)}</span>
          <span className="rounded-pill bg-attendance-present-soft px-3 py-1 text-xs font-medium text-attendance-present">
            {h.days} {h.days === 1 ? "day" : "days"}
          </span>
        </li>
      ))}
    </ul>
  );
}
