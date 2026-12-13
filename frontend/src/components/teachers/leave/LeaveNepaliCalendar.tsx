import { useMemo, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { AvatarGroup } from "@/components/ui/avatar-group";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { useLeaveCalendar } from "@/hooks/teachers/useTeachers";
import { bsMonthWeeks } from "@/lib/communication/bs";
import { festivalsOn } from "@/lib/communication/festivals";
import { addDays, weekdayOf } from "@/lib/communication/time";
import { adMonthName } from "@/lib/format/date";
import { BS_LAST_YEAR, BS_MONTH_NAMES, BS_MONTH_NAMES_NE, adToBs, bsMonthLength, bsToAd, toNepaliDigits } from "@/lib/settings/calendar";
import { cn } from "@/lib/utils";

const NE_WEEKDAYS = ["आइतबार", "सोमबार", "मंगलबार", "बुधबार", "बिहिबार", "शुक्रबार", "शनिबार"] as const;
const NE_WEEKDAYS_SHORT = ["आइत", "सोम", "मंगल", "बुध", "बिहि", "शुक्र", "शनि"] as const;
const EN_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Shown in red, like a Nepali wall calendar: Sunday and Saturday. */
const RED_WEEKDAYS = [0, 6];

type Person = { id: string; name: string; photoUrl: string | null };

/** "Nov/Dec 2026": the AD months a BS month spans. */
function adSpan(from: string, to: string) {
  const m = (iso: string) => adMonthName(Number(iso.slice(5, 7)) - 1, "en", true);
  const y = (iso: string) => iso.slice(0, 4);
  if (y(from) !== y(to)) return `${m(from)} ${y(from)}/${m(to)} ${y(to)}`;
  return `${m(from)}/${m(to)} ${y(to)}`;
}

/**
 * Teachers › Leave: the month as a Nepali (BS) wall calendar. Festivals on
 * top (red when a holiday), the BS day large in the middle, the AD day in the
 * corner, and who is on leave at the bottom. Weekends and holidays are red,
 * today is filled. Pick a day to see everyone on leave that day.
 */
export function LeaveNepaliCalendar({ today }: { today: string }) {
  const nowBs = adToBs(today) ?? { year: BS_LAST_YEAR, month: 0, day: 1, monthName: "Baisakh" };
  const [view, setView] = useState({ year: nowBs.year, month: nowBs.month });
  const [selected, setSelected] = useState(today);

  const weeks = useMemo(() => bsMonthWeeks(view.year, view.month), [view.year, view.month]);
  const first = bsToAd(view.year, view.month, 1) ?? today;
  const last = addDays(first, (bsMonthLength(view.year, view.month) ?? 30) - 1);

  // A BS month spans two AD months: load both.
  const a = useLeaveCalendar(first.slice(0, 7));
  const b = useLeaveCalendar(last.slice(0, 7));
  const onLeave = useMemo(() => new Map<string, Person[]>([...(a.data ?? []), ...(b.data ?? [])].map((d) => [d.date, d.people])), [a.data, b.data]);
  const loading = a.isPlaceholderData || b.isPlaceholderData;
  const failed = a.isError || b.isError;

  const step = (dir: 1 | -1, focus?: string) => {
    const m = view.month + dir;
    const y = view.year + Math.floor(m / 12);
    const month = ((m % 12) + 12) % 12;
    if (!bsToAd(y, month, 1)) return;
    setView({ year: y, month });
    setSelected(focus ?? bsToAd(y, month, 1) ?? today);
  };
  const goToday = () => {
    setView({ year: nowBs.year, month: nowBs.month });
    setSelected(today);
  };

  const inMonth = (date: string) => {
    const bs = adToBs(date);
    return bs?.year === view.year && bs.month === view.month;
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>, date: string) => {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!(e.key in moves)) return;
    e.preventDefault();
    const next = addDays(date, moves[e.key]);
    if (inMonth(next)) setSelected(next);
    else step(next > date ? 1 : -1, next);
    window.setTimeout(() => document.querySelector<HTMLElement>(`[data-leave-date="${next}"]`)?.focus(), 0);
  };

  const onThisMonth = view.year === nowBs.year && view.month === nowBs.month;
  const selectedPeople = onLeave.get(selected) ?? [];
  const selectedBs = adToBs(selected);
  const monthTotal = useMemo(() => {
    const ids = new Set<string>();
    let days = 0;
    for (const [date, people] of onLeave) {
      if (date < first || date > last || !people.length) continue;
      days++;
      people.forEach((p) => ids.add(p.id));
    }
    return { days, people: ids.size };
  }, [onLeave, first, last]);

  return (
    <section aria-label="Leave calendar" className="min-w-0">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pb-4">
        <div className="min-w-0" aria-live="polite">
          <h2 lang="ne" className="text-2xl font-bold leading-tight tracking-tight text-fg">
            {BS_MONTH_NAMES_NE[view.month]} {toNepaliDigits(view.year)}
          </h2>
          <p className="text-sm text-fg-muted">
            {BS_MONTH_NAMES[view.month]} · {adSpan(first, last)}
            <span className="hidden sm:inline">
              {" · "}
              {monthTotal.people ? `${monthTotal.people} ${monthTotal.people === 1 ? "teacher" : "teachers"} on leave across ${monthTotal.days} ${monthTotal.days === 1 ? "day" : "days"}` : "No leave this month"}
            </span>
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button lang="ne" size="sm" variant={onThisMonth ? "outline" : "danger"} className="rounded-none px-3 font-semibold" onClick={goToday} title="Today">
            आज
          </Button>
          <IconButton icon={ChevronLeft} label="Previous month" size="sm" variant="outline" onClick={() => step(-1)} />
          <IconButton icon={ChevronRight} label="Next month" size="sm" variant="outline" onClick={() => step(1)} />
        </div>
      </div>

      {failed && (
        <p role="alert" className="mb-3 flex items-center justify-between gap-3 rounded-tile bg-danger-soft px-3 py-2 text-xs text-danger">
          Couldn't load leave for this month.
          <Button
            variant="outline"
            size="xs"
            shape="pill"
            onClick={() => {
              void a.refetch();
              void b.refetch();
            }}
          >
            Try again
          </Button>
        </p>
      )}

      {/* Grid */}
      <div role="grid" aria-label={`${BS_MONTH_NAMES[view.month]} ${view.year}`} className={cn("border-l border-t border-border transition-opacity duration-normal", loading && "opacity-60")}>
        <div role="row" className="grid grid-cols-7">
          {NE_WEEKDAYS.map((d, i) => (
            <div
              key={d}
              role="columnheader"
              aria-label={EN_WEEKDAYS[i]}
              lang="ne"
              className={cn("border-b border-r border-border py-2.5 text-center text-sm font-semibold", RED_WEEKDAYS.includes(i) ? "text-danger" : "text-fg")}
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
              const isSelected = date === selected && !isToday;
              const festivals = festivalsOn(date);
              const off = RED_WEEKDAYS.includes(weekdayOf(date)) || festivals.some((f) => f.holiday);
              const people = onLeave.get(date) ?? [];
              const ad = Number(date.slice(8));
              const adLabel = ad === 1 ? `${adMonthName(Number(date.slice(5, 7)) - 1, "en", true)} ${ad}` : String(ad);
              const label = [
                `${bs ? `${bs.monthName} ${bs.day}` : ""} (${date})`,
                ...festivals.map((f) => f.en),
                off ? "holiday" : "",
                people.length ? `on leave: ${people.map((p) => p.name).join(", ")}` : "",
              ]
                .filter(Boolean)
                .join(", ");
              return (
                <div
                  key={date}
                  role="gridcell"
                  data-leave-date={date}
                  tabIndex={date === selected ? 0 : -1}
                  aria-selected={date === selected}
                  aria-label={label}
                  onClick={() => (outside ? step(date > week[3] ? 1 : -1, date) : setSelected(date))}
                  onKeyDown={(e) => onKey(e, date)}
                  className={cn(
                    "relative flex min-h-[5.25rem] min-w-0 cursor-pointer flex-col overflow-hidden border-b border-r border-border px-1 pb-1.5 pt-1 transition-colors duration-fast sm:min-h-[7.25rem] sm:px-2",
                    "focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/70",
                    isToday ? "bg-success text-primary-foreground" : outside ? "bg-surface-muted/30" : "bg-surface hover:bg-surface-muted/60",
                  )}
                >
                  {isSelected && <span className="pointer-events-none absolute inset-0 z-[1] rounded-[3px] ring-2 ring-inset ring-primary" aria-hidden />}

                  {/* AD day */}
                  <span className={cn("self-end text-2xs font-semibold tabular-nums sm:text-xs", isToday ? "text-primary-foreground/90" : outside ? "text-fg-muted/50" : "text-fg-muted")}>{adLabel}</span>

                  {/* Festivals */}
                  <div lang="ne" className="mt-0.5 min-h-[1.5rem] text-center text-[10px] font-medium leading-snug sm:text-xs">
                    {festivals.slice(0, 2).map((f, i) => (
                      <span
                        key={f.en}
                        title={f.en}
                        className={cn(
                          "line-clamp-2 break-words",
                          i > 0 && "hidden sm:line-clamp-1",
                          isToday ? "text-primary-foreground" : outside ? "text-fg-muted/60" : f.holiday ? "text-danger" : "text-fg-muted",
                        )}
                      >
                        {f.name}
                      </span>
                    ))}
                  </div>

                  {/* BS day */}
                  <span
                    lang="ne"
                    className={cn(
                      "my-auto text-center text-2xl font-semibold leading-none sm:text-[1.75rem]",
                      isToday ? "text-primary-foreground" : outside ? (off ? "text-danger/40" : "text-fg-muted/40") : off ? "text-danger" : "text-fg",
                    )}
                  >
                    {bs ? toNepaliDigits(bs.day) : ""}
                  </span>

                  {/* On leave */}
                  <div className="mt-1 flex h-6 items-center justify-center">
                    {people.length > 0 && !outside && (
                      <AvatarGroup items={people.map((p) => ({ id: p.id, name: p.name, imageUrl: p.photoUrl ?? undefined }))} size="xs" maxVisible={3} className={cn(isToday && "[&>*]:ring-success")} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Selected day */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-tile bg-surface-muted/60 px-4 py-3" aria-live="polite">
        <p className="text-sm font-semibold text-fg">
          <span lang="ne">{selectedBs ? `${BS_MONTH_NAMES_NE[selectedBs.month]} ${toNepaliDigits(selectedBs.day)}` : ""}</span>
          <span className="ml-1.5 font-normal text-fg-muted">
            {new Date(`${selected}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
            {selected === today && " · Today"}
          </span>
        </p>
        {selectedPeople.length ? (
          <ul className="flex min-w-0 flex-wrap items-center gap-2">
            {selectedPeople.map((p) => (
              <li key={p.id} className="flex items-center gap-1.5 rounded-pill bg-surface py-0.5 pl-0.5 pr-2.5 text-sm text-fg shadow-sm ring-1 ring-border">
                <PersonAvatar name={p.name} src={p.photoUrl} size="xs" />
                {p.name}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">Everyone is in. No one is on leave.</p>
        )}
        <ul className="ml-auto flex flex-wrap items-center gap-3 text-xs text-fg-muted">
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-pill bg-success" />
            Today
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-pill bg-danger" />
            Weekend &amp; holiday
          </li>
        </ul>
      </div>
    </section>
  );
}
