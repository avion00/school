import { formatDate } from "@/lib/format";
import { motion } from "framer-motion";
import { useId } from "react";

import { isoDay } from "@/lib/dates";
import { indicatorSpring } from "@/lib/motion";
import { cn } from "@/lib/utils";


/**
 * One-week date strip ("Mon 24 · Tue 25 …"). The selected day gets a sliding
 * brand pill; days with events show a dot. Works as a radio group.
 */
export function CalendarStrip({
  days,
  selected,
  onSelect,
  markedDays = [],
  className,
}: {
  days: Date[];
  selected: string;
  onSelect: (isoDate: string) => void;
  /** ISO dates (YYYY-MM-DD) that have something scheduled. */
  markedDays?: string[];
  className?: string;
}) {
  const layoutId = useId();
  const today = isoDay(new Date());
  return (
    <div role="radiogroup" aria-label="Choose a day" className={cn("grid grid-cols-7 gap-1", className)}>
      {days.map((d) => {
        const iso = isoDay(d);
        const active = iso === selected;
        const marked = markedDays.includes(iso);
        return (
          <button
            key={iso}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={formatDate(d, { style: "full" })}
            onClick={() => onSelect(iso)}
            className={cn(
              "group flex flex-col items-center gap-1 rounded-control py-1 transition-colors duration-fast ease-out",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
            )}
          >
            <span className={cn("text-xs", active ? "font-semibold text-primary" : "text-fg-muted", iso === today && !active && "text-primary")}>
              {formatDate(d, { style: "weekday" })}
            </span>
            <span
              className={cn(
                "relative flex h-9 w-9 items-center justify-center rounded-pill text-base font-medium tabular",
                active ? "text-primary-foreground" : "text-fg group-hover:bg-surface-muted",
              )}
            >
              {active && (
                <motion.span layoutId={layoutId} aria-hidden className="absolute inset-0 rounded-pill bg-primary" transition={indicatorSpring} />
              )}
              <span className="relative">{d.getDate()}</span>
            </span>
            <span aria-hidden className={cn("h-1 w-1 rounded-pill", marked && !active ? "bg-primary-mid" : "bg-transparent")} />
          </button>
        );
      })}
    </div>
  );
}
