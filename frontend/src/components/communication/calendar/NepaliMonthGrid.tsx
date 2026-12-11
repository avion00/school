import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";

import { EVENT_CATEGORY, commPaths } from "@/components/communication/meta";
import { festivalsOn } from "@/lib/communication/festivals";
import { WEEKLY_OFF } from "@/lib/communication/holidays";
import { addDays, weekdayOf } from "@/lib/communication/time";
import { bsMonthWeeks } from "@/lib/communication/bs";
import { adToBs, toNepaliDigits } from "@/lib/settings/calendar";
import { adMonthName } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import type { CalendarItem } from "@/services/calendarService";

const NE_WEEKDAYS = ["आइतबार", "सोमबार", "मंगलबार", "बुधबार", "बिहिबार", "शुक्रबार", "शनिबार"] as const;
const NE_WEEKDAYS_SHORT = ["आइत", "सोम", "मंगल", "बुध", "बिहि", "शुक्र", "शनि"] as const;
const EN_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const itemHref = (i: CalendarItem) => (i.holidayId ? commPaths.holidays() : commPaths.event(i.id));

/**
 * The month as a Nepali wall calendar: square cells, the BS day large in
 * Devanagari, the AD day small in the corner, festivals and holidays on top
 * (red when it's a day off) and the school's own events as small bars below.
 * Arrow keys move by day / week; PageUp / PageDown by month.
 */
export function NepaliMonthGrid({
  year,
  month,
  items,
  today,
  selected,
  onSelect,
  onAdd,
  onMonthStep,
  print,
}: {
  year: number;
  month: number;
  items: CalendarItem[];
  today: string;
  selected: string;
  onSelect: (date: string) => void;
  onAdd?: (date: string) => void;
  onMonthStep: (dir: 1 | -1, focus: string) => void;
  print?: boolean;
}) {
  const weeks = useMemo(() => bsMonthWeeks(year, month), [year, month]);
  const grid = useRef<HTMLDivElement>(null);

  // Keep keyboard focus on the selected day after it changes.
  useEffect(() => {
    const el = grid.current?.querySelector<HTMLElement>(`[data-date="${selected}"]`);
    if (el && grid.current?.contains(document.activeElement)) el.focus();
  }, [selected]);

  const inMonth = (date: string) => {
    const b = adToBs(date);
    return b?.year === year && b.month === month;
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>, date: string) => {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key === "PageDown" || e.key === "PageUp") {
      e.preventDefault();
      const dir = e.key === "PageDown" ? 1 : -1;
      onMonthStep(dir, addDays(date, dir * 30));
      return;
    }
    if (e.key === "Enter" && onAdd) {
      e.preventDefault();
      onAdd(date);
      return;
    }
    if (!(e.key in moves)) return;
    e.preventDefault();
    const next = addDays(date, moves[e.key]);
    if (inMonth(next)) onSelect(next);
    else onMonthStep(next > date ? 1 : -1, next);
  };

  return (
    <div ref={grid} role="grid" aria-label="Month" className="border-l border-t border-border">
      <div role="row" className="grid grid-cols-7">
        {NE_WEEKDAYS.map((d, i) => (
          <div
            key={d}
            role="columnheader"
            aria-label={EN_WEEKDAYS[i]}
            lang="ne"
            className={cn(
              "border-b border-r border-border bg-surface-muted/60 py-2.5 text-center text-sm font-semibold",
              WEEKLY_OFF.includes(i) ? "text-danger" : "text-fg",
            )}
          >
            <span className="hidden sm:inline">{d}</span>
            <span className="sm:hidden">{NE_WEEKDAYS_SHORT[i]}</span>
          </div>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={week[0]} role="row" className="grid grid-cols-7">
          {week.map((date) => {
            const bs = adToBs(date);
            const outside = !inMonth(date);
            const isToday = date === today;
            const isSelected = date === selected && !isToday && !print;
            const festivals = festivalsOn(date);
            const schoolHolidays = items.filter((i) => i.category === "holiday" && i.start <= date && date <= i.end);
            const events = items.filter((i) => i.category !== "holiday" && i.start <= date && date <= i.end);
            const off = WEEKLY_OFF.includes(weekdayOf(date)) || schoolHolidays.length > 0 || festivals.some((f) => f.holiday);
            const top = [
              ...schoolHolidays.map((h) => ({ key: h.id, label: h.title, red: true, href: itemHref(h) })),
              ...festivals.filter((f) => !schoolHolidays.some((h) => h.title === f.en)).map((f) => ({ key: f.en, label: f.name, title: f.en, red: f.holiday, href: null })),
            ];
            const ad = Number(date.slice(8));
            const adLabel = ad === 1 ? `${adMonthName(Number(date.slice(5, 7)) - 1, "en", true)} ${ad}` : String(ad);
            const label = [
              `${bs ? `${bs.monthName} ${bs.day}` : ""} (${date})`,
              ...top.map((t) => ("title" in t && t.title) || t.label),
              ...events.map((e) => e.title),
              off ? "day off" : "",
            ]
              .filter(Boolean)
              .join(", ");
            return (
              <div
                key={date}
                role="gridcell"
                data-date={date}
                tabIndex={print ? undefined : date === selected ? 0 : -1}
                aria-selected={date === selected}
                aria-label={label}
                onClick={() => (outside ? onMonthStep(date > week[3] ? 1 : -1, date) : onSelect(date))}
                onKeyDown={(e) => onKey(e, date)}
                className={cn(
                  "group relative flex min-h-[5.5rem] min-w-0 cursor-pointer flex-col overflow-hidden border-b border-r border-border px-1 pb-1 pt-1 transition-colors duration-fast sm:min-h-[7.75rem] sm:px-2",
                  "focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/70",
                  isToday ? "bg-primary text-primary-foreground" : outside ? "bg-surface-muted/30" : "bg-surface hover:bg-surface-muted/60",
                  print && "min-h-[5.5rem] cursor-default",
                )}
              >
                {isSelected && <span className="pointer-events-none absolute inset-0 z-[1] ring-2 ring-inset ring-primary" aria-hidden />}

                {/* AD day, top right */}
                <span className={cn("self-end text-2xs font-medium tabular-nums sm:text-xs", isToday ? "text-primary-foreground/90" : outside ? "text-fg-muted/60" : "text-fg-muted")}>{adLabel}</span>

                {/* Festivals and holidays */}
                <div lang="ne" className="mt-0.5 min-h-[1.75rem] text-center text-[11px] font-medium leading-snug sm:text-xs">
                  {top.slice(0, 2).map((t, i) => (
                    <span
                      key={t.key}
                      title={"title" in t ? t.title : t.label}
                      className={cn(
                        "line-clamp-2 break-words",
                        i > 0 && "hidden sm:line-clamp-1",
                        isToday ? "text-primary-foreground" : outside ? "text-fg-muted/70" : t.red ? "text-danger" : "text-fg-muted",
                      )}
                    >
                      {t.label}
                    </span>
                  ))}
                </div>

                {/* BS day */}
                <span
                  lang="ne"
                  className={cn(
                    "my-auto text-center text-2xl font-semibold leading-none sm:text-[1.75rem]",
                    isToday ? "text-primary-foreground" : outside ? (off ? "text-danger/40" : "text-fg-muted/50") : off ? "text-danger" : "text-fg",
                  )}
                >
                  {bs ? toNepaliDigits(bs.day) : ""}
                </span>

                {/* School events */}
                <div className="mt-1 space-y-0.5">
                  {events.slice(0, 2).map((e) => {
                    const c = EVENT_CATEGORY[e.category];
                    return (
                      <Link
                        key={e.id}
                        to={itemHref(e)}
                        onClick={(ev) => ev.stopPropagation()}
                        tabIndex={-1}
                        title={e.title}
                        className={cn(
                          "flex min-w-0 items-center gap-1 border-l-2 px-1 py-px text-[10px] font-medium leading-tight sm:text-2xs",
                          isToday ? "border-primary-foreground/80 bg-primary-foreground/15 text-primary-foreground" : cn(c.soft, c.text, "border-current"),
                        )}
                      >
                        <span className="truncate">{e.title}</span>
                      </Link>
                    );
                  })}
                  {events.length > 2 && <span className={cn("block text-[10px] font-medium", isToday ? "text-primary-foreground/90" : "text-fg-muted")}>+{events.length - 2} more</span>}
                </div>

                {onAdd && !print && !outside && (
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={`Add an event on ${date}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onAdd(date);
                    }}
                    className={cn(
                      "absolute left-1 top-1 z-[2] grid h-5 w-5 place-items-center opacity-0 transition-opacity duration-fast group-hover:opacity-100 focus-visible:opacity-100",
                      isToday ? "text-primary-foreground hover:bg-primary-foreground/20" : "text-fg-muted hover:bg-surface-muted hover:text-fg",
                    )}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
