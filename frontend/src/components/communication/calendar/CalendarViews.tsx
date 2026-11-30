import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";

import { EVENT_CATEGORY, clock, commPaths, dayDate, fmtCount } from "@/components/communication/meta";
import { bsDayLabel } from "@/lib/communication/bs";
import { WEEKDAYS, mondayOf, monthWeeks } from "@/lib/communication/calendar";
import { addDays, daysBetween, eachDay, weekdayOf } from "@/lib/communication/time";
import { cn } from "@/lib/utils";
import type { CalendarItem } from "@/services/calendarService";

const itemHref = (i: CalendarItem) => (i.holidayId ? commPaths.holidays() : commPaths.event(i.id));
const isHoliday = (i: CalendarItem) => i.category === "holiday";

/** A chip / bar for one item; holidays are hatched. */
function ItemChip({ item, compact, className }: { item: CalendarItem; compact?: boolean; className?: string }) {
  const c = EVENT_CATEGORY[item.category];
  const Icon = c.icon;
  return (
    <Link
      to={itemHref(item)}
      onClick={(e) => e.stopPropagation()}
      title={`${item.title}${item.startTime ? ` · ${clock(`0000-00-00T${item.startTime}`)}` : ""}`}
      className={cn(
        "flex min-w-0 items-center gap-1 rounded-control px-1.5 py-0.5 text-2xs font-medium leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
        isHoliday(item) ? "bg-hatch text-fg" : cn(c.soft, c.text),
        className,
      )}
    >
      {!compact && <Icon className="h-3 w-3 shrink-0" aria-hidden />}
      <span className="truncate">{item.title}</span>
      <span className="sr-only"> ({c.label})</span>
    </Link>
  );
}

/* ── Month ────────────────────────────────────────────────────────────── */

interface Bar {
  item: CalendarItem;
  col: number;
  span: number;
  lane: number;
}

function barsForWeek(week: string[], items: CalendarItem[]): Bar[] {
  const multi = items.filter((i) => i.start !== i.end && i.end >= week[0] && i.start <= week[6]).sort((a, b) => a.start.localeCompare(b.start) || daysBetween(b.start, b.end) - daysBetween(a.start, a.end));
  const lanes: string[] = []; // last date used per lane
  return multi.map((item) => {
    const from = item.start < week[0] ? week[0] : item.start;
    const to = item.end > week[6] ? week[6] : item.end;
    const col = daysBetween(week[0], from);
    let lane = lanes.findIndex((end) => end < from);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = to;
    return { item, col, span: daysBetween(from, to) + 1, lane };
  });
}

/**
 * Month grid: multi-day bars span the days they cover, holidays are hatched,
 * hovering or focusing a day shows its items with "+ Add". Arrow keys move by
 * day / week, Home / End to the week's edges, PageUp / PageDown by month.
 */
export function MonthGrid({
  month,
  items,
  today,
  selected,
  showBs,
  onSelect,
  onAdd,
  onMonthStep,
}: {
  month: string;
  items: CalendarItem[];
  today: string;
  selected: string;
  showBs: boolean;
  onSelect: (date: string) => void;
  onAdd: (date: string) => void;
  onMonthStep: (dir: 1 | -1, focus: string) => void;
}) {
  const weeks = useMemo(() => monthWeeks(month), [month]);
  const [peek, setPeek] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number>();

  const singles = (date: string) => items.filter((i) => i.start === i.end && i.start === date);
  const all = (date: string) => items.filter((i) => i.start <= date && date <= i.end);
  const holidayOn = (date: string) => items.some((i) => isHoliday(i) && i.start <= date && date <= i.end);

  // Keep keyboard focus on the selected day after it changes.
  useEffect(() => {
    const el = grid.current?.querySelector<HTMLElement>(`[data-date="${selected}"]`);
    if (el && grid.current?.contains(document.activeElement)) el.focus();
  }, [selected]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>, date: string) => {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let next: string | null = null;
    if (e.key in moves) next = addDays(date, moves[e.key]);
    else if (e.key === "Home") next = mondayOf(date);
    else if (e.key === "End") next = addDays(mondayOf(date), 6);
    else if (e.key === "PageDown" || e.key === "PageUp") {
      e.preventDefault();
      const dir = e.key === "PageDown" ? 1 : -1;
      onMonthStep(dir, addDays(date, dir * 28));
      return;
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setPeek((p) => (p === date ? null : date));
      return;
    } else if (e.key === "Escape") {
      setPeek(null);
      return;
    }
    if (!next) return;
    e.preventDefault();
    setPeek(null);
    if (next.slice(0, 7) !== month) onMonthStep(next > date ? 1 : -1, next);
    else onSelect(next);
  };

  return (
    <div ref={grid} role="grid" aria-label={`Calendar for ${month}`} className="overflow-visible">
      <div role="row" className="grid grid-cols-7 border-b border-border">
        {WEEKDAYS.map((d) => (
          <div key={d} role="columnheader" className="py-2 text-center text-xs font-medium text-fg-muted">
            {d}
          </div>
        ))}
      </div>
      {weeks.map((week) => {
        const bars = barsForWeek(week, items);
        const lanes = bars.reduce((m, b) => Math.max(m, b.lane + 1), 0);
        return (
          <div key={week[0]} role="row" className="relative grid grid-cols-7 border-b border-border last:border-b-0">
            {week.map((date) => {
              const outside = date.slice(0, 7) !== month;
              const list = singles(date);
              const isToday = date === today;
              const isSel = date === selected;
              const hol = holidayOn(date);
              return (
                <div
                  key={date}
                  role="gridcell"
                  data-date={date}
                  tabIndex={isSel ? 0 : -1}
                  aria-selected={isSel}
                  aria-label={`${dayDate(date)}${all(date).length ? `, ${all(date).length} item${all(date).length === 1 ? "" : "s"}` : ""}${hol ? ", holiday" : ""}`}
                  onClick={() => onSelect(date)}
                  onKeyDown={(e) => onKey(e, date)}
                  onMouseEnter={() => {
                    window.clearTimeout(hideTimer.current);
                    setPeek(date);
                  }}
                  onMouseLeave={() => {
                    hideTimer.current = window.setTimeout(() => setPeek((p) => (p === date ? null : p)), 120);
                  }}
                  onFocus={() => setPeek(null)}
                  className={cn(
                    "relative min-h-[6.5rem] cursor-pointer border-r border-border p-1.5 outline-none transition-colors duration-fast last:border-r-0 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60",
                    outside && "bg-surface-muted/50",
                    isSel && "bg-primary-soft/50",
                    !isSel && "hover:bg-surface-muted/60",
                  )}
                  style={{ paddingTop: `calc(${showBs ? 2.9 : 1.9}rem + ${lanes * 1.45}rem)` }}
                >
                  <div className="absolute left-1.5 right-1.5 top-1.5">
                    <span className={cn("grid h-6 w-fit min-w-6 place-items-center rounded-pill px-1 text-sm font-semibold tabular", isToday ? "bg-primary text-primary-foreground" : outside || hol ? "text-fg-muted" : "text-fg")}>
                      {Number(date.slice(8))}
                    </span>
                    {showBs && <span className="block truncate px-1 text-2xs leading-tight text-fg-muted">{bsDayLabel(date).split(" ").reverse().join(" ")}</span>}
                  </div>
                  <ul className="space-y-0.5">
                    {list.slice(0, 2).map((i) => (
                      <li key={i.id}>
                        <ItemChip item={i} />
                      </li>
                    ))}
                    {list.length > 2 && <li className="px-1 text-2xs text-fg-muted">+{list.length - 2} more</li>}
                  </ul>
                  {peek === date && (
                    <div
                      role="dialog"
                      aria-label={`Items on ${dayDate(date)}`}
                      onMouseEnter={() => window.clearTimeout(hideTimer.current)}
                      className="absolute left-1/2 top-[85%] z-30 w-56 -translate-x-1/4 rounded-tile border border-border bg-surface p-3 text-left shadow-pop"
                    >
                      <p className="mb-2 text-sm font-semibold text-fg">{dayDate(date).replace(/ \d{4}$/, "")}</p>
                      <ul className="space-y-1.5">
                        {all(date).map((i) => (
                          <li key={i.id} className="flex items-center gap-2 text-xs text-fg">
                            <span className={cn("h-2 w-2 shrink-0 rounded-pill", EVENT_CATEGORY[i.category].dot)} aria-hidden />
                            <Link to={itemHref(i)} className="truncate hover:underline">
                              {i.title}
                            </Link>
                          </li>
                        ))}
                        {!all(date).length && <li className="text-xs text-fg-muted">Nothing planned</li>}
                      </ul>
                      <button type="button" onClick={(e) => { e.stopPropagation(); onAdd(date); }} className="mt-2 flex w-full items-center gap-1 rounded-control px-1 py-1 text-xs font-medium text-primary hover:bg-primary-soft">
                        <Plus className="h-3.5 w-3.5" aria-hidden /> Add
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {/* Multi-day bars */}
            {bars.map((b) => (
              <div
                key={`${b.item.id}-${week[0]}`}
                className="pointer-events-none absolute px-1"
                style={{ left: `${(b.col / 7) * 100}%`, width: `${(b.span / 7) * 100}%`, top: `calc(${showBs ? 2.75 : 1.85}rem + ${b.lane * 1.45}rem)` }}
              >
                <ItemChip item={b.item} className="pointer-events-auto h-6 text-xs" />
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/* ── Week ─────────────────────────────────────────────────────────────── */

export function WeekView({ anchor, items, today, showBs, onAdd }: { anchor: string; items: CalendarItem[]; today: string; showBs: boolean; onAdd: (date: string) => void }) {
  const days = eachDay(mondayOf(anchor), addDays(mondayOf(anchor), 6));
  return (
    <div className="grid gap-2 sm:grid-cols-7" aria-label="Week">
      {days.map((d) => {
        const list = items.filter((i) => i.start <= d && d <= i.end).sort((a, b) => (a.startTime ?? "00:00").localeCompare(b.startTime ?? "00:00"));
        return (
          <section key={d} aria-label={dayDate(d)} className={cn("min-h-40 rounded-tile border p-2", d === today ? "border-primary/40 bg-primary-soft/40" : "border-border")}>
            <header className="mb-2 flex items-baseline justify-between">
              <span className="text-xs text-fg-muted">{WEEKDAYS[(weekdayOf(d) + 6) % 7]}</span>
              <span className="text-lg font-semibold tabular text-fg">{Number(d.slice(8))}</span>
            </header>
            {showBs && <p className="-mt-1 mb-2 text-2xs text-fg-muted">{bsDayLabel(d)}</p>}
            <ul className="space-y-1.5">
              {list.map((i) => (
                <li key={i.id}>
                  <ItemChip item={i} />
                  {i.startTime && i.start === d && <p className="px-1.5 text-2xs text-fg-muted">{clock(`0000-00-00T${i.startTime}`)}</p>}
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => onAdd(d)} className="mt-2 flex items-center gap-1 rounded-control px-1 py-0.5 text-2xs font-medium text-primary hover:bg-primary-soft" aria-label={`Add an event on ${dayDate(d)}`}>
              <Plus className="h-3 w-3" aria-hidden /> Add
            </button>
          </section>
        );
      })}
    </div>
  );
}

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
