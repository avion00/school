import { Link } from "react-router-dom";

import { EVENT_CATEGORY, clock, commPaths, dayDate, fmtCount } from "@/components/communication/meta";
import { bsDayLabel } from "@/lib/communication/bs";
import { cn } from "@/lib/utils";
import type { CalendarItem } from "@/services/calendarService";

const itemHref = (i: CalendarItem) => (i.holidayId ? commPaths.holidays() : commPaths.event(i.id));

/* ── Agenda ───────────────────────────────────────────────────────────── */

export function AgendaView({ from, items, showBs }: { from: string; items: CalendarItem[]; showBs: boolean }) {
  const upcoming = items.filter((i) => i.end >= from).sort((a, b) => a.start.localeCompare(b.start));
  const groups = new Map<string, CalendarItem[]>();
  for (const i of upcoming) {
    const key = i.start < from ? from : i.start;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  }
  if (!groups.size) return <p className="py-10 text-center text-sm text-fg-muted">Nothing planned in this period.</p>;
  return (
    <ol className="divide-y divide-border" aria-label="Agenda">
      {[...groups.entries()].map(([date, list]) => (
        <li key={date} className="grid gap-3 py-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
          <div>
            <p className="text-sm font-semibold text-fg">{dayDate(date)}</p>
            {showBs && <p className="text-xs text-fg-muted">{bsDayLabel(date)}</p>}
          </div>
          <ul className="space-y-2">
            {list.map((i) => (
              <li key={i.id}>
                <Link to={itemHref(i)} className="flex items-start gap-3 rounded-control p-1 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                  <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-pill", EVENT_CATEGORY[i.category].dot)} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-fg">{i.title}</span>
                    <span className="block text-xs text-fg-muted">
                      {EVENT_CATEGORY[i.category].label}
                      {i.start !== i.end && ` · until ${dayDate(i.end)}`}
                      {i.startTime && ` · ${clock(`0000-00-00T${i.startTime}`)}`}
                      {i.location && ` · ${i.location}`} · {i.audienceLabel}
                      {i.rsvpGoing !== null && i.rsvpGoing > 0 && ` · ${fmtCount(i.rsvpGoing)} RSVP`}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
