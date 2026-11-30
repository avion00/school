import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { weekdayNames } from "@/lib/format";
import { useFormat } from "@/hooks/useFormat";

export type DayTone = "success" | "danger" | "warning" | "info" | "muted" | "present" | "late" | "absent" | "excused" | "holiday";

const TONE: Record<DayTone, string> = {
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
  info: "bg-info-soft text-info",
  muted: "bg-surface-muted text-fg-muted",
  present: "bg-attendance-present-soft text-attendance-present",
  late: "bg-attendance-late-soft text-attendance-late",
  absent: "bg-attendance-absent-soft text-attendance-absent",
  excused: "bg-attendance-excused-soft text-attendance-excused",
  /** Hatched: holidays and days off. */
  holiday: "bg-hatch text-fg-muted",
};

/**
 * One month as a grid of days, each tinted by a status (present / absent /
 * leave…). Days without a status are plain. `legend` explains the tones.
 */
export function MonthCalendar({
  month,
  days,
  legend,
  renderDay,
  today,
  compact,
  weekStartsOn,
  className,
  selected,
  onSelect,
  mini,
}: {
  /** Any date inside the month to show. */
  month: Date;
  /** ISO date → tone + accessible description. */
  days: Record<string, { tone: DayTone; label: string }>;
  legend?: { tone: DayTone; label: string }[];
  /** Extra content inside a day (e.g. avatars of people on leave). */
  renderDay?: (iso: string) => ReactNode;
  /** ISO date to ring as "today". */
  today?: string;
  /** Shorter rows (calendar inside a dashboard card). */
  compact?: boolean;
  /** 0 = Sunday first, 1 = Monday first (default: Settings › Regional). */
  weekStartsOn?: 0 | 1;
  className?: string;
  /** Picker use (Communication › Calendar mini month): the chosen day and a click handler. */
  selected?: string;
  onSelect?: (iso: string) => void;
  /** Small cells for a side panel. */
  mini?: boolean;
}) {
  const format = useFormat();
  const startDay = weekStartsOn ?? format.config.weekStartsOn;
  const names = weekdayNames(format.config.language, true);
  const headings = startDay === 1 ? [...names.slice(1), names[0]] : names;
  const calendar = format.config.calendar;
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array<null>((first.getDay() - startDay + 7) % 7).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const iso = (d: number) => `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

  // In BS the grid stays an English month; each day also shows its BS date.
  const bsDay = (d: number) => (calendar === "ad" ? null : format.date(iso(d), { style: "day", calendar: "bs" }));
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  const bsSpan = calendar === "ad" ? null : [...new Set([first, last].map((d) => format.date(d, { style: "monthYear", calendar: "bs" })))].join(" – ");

  return (
    <div className={className}>
      {bsSpan && <p className="mb-1 text-center text-xs font-medium text-fg-muted">{bsSpan}</p>}
      <div className="grid grid-cols-7 gap-1.5 text-center" role="grid" aria-label={format.date(first, { style: "monthYearLong" })}>
        {headings.map((d) => (
          <div key={d} role="columnheader" className="pb-1 text-2xs font-medium uppercase text-fg-muted">
            {d}
          </div>
        ))}
        {cells.map((d, i) => {
          if (d === null) return <div key={`e-${i}`} aria-hidden />;
          const info = days[iso(d)];
          const extra = renderDay?.(iso(d));
          return (
            <div
              key={d}
              role="gridcell"
              aria-label={`${format.date(iso(d), { style: "dayMonth" })}: ${info?.label ?? "No record"}`}
              aria-current={today === iso(d) ? "date" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 rounded-control text-body font-medium tabular",
                mini ? "h-7 text-xs" : compact ? "h-11" : "aspect-square",
                info ? TONE[info.tone] : "text-fg-muted",
                today === iso(d) && "ring-2 ring-primary/50",
                selected === iso(d) && "bg-primary text-primary-foreground",
              )}
            >
              {onSelect ? (
                <button type="button" onClick={() => onSelect(iso(d))} aria-pressed={selected === iso(d)} className="grid h-full w-full place-items-center rounded-control hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                  {d}
                </button>
              ) : (
                d
              )}
              {bsDay(d) && !mini && <span aria-hidden className="text-2xs font-normal leading-none opacity-70">{bsDay(d)}</span>}
              {extra}
            </div>
          );
        })}
      </div>
      {legend && (
        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
          {legend.map((l) => (
            <li key={l.label} className="flex items-center gap-2 text-xs text-fg-muted">
              <span aria-hidden className={cn("h-3 w-3 rounded", TONE[l.tone])} />
              {l.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
