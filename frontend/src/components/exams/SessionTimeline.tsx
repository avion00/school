import { formatDate } from "@/lib/format";
import { motion } from "framer-motion";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { parseIsoDay } from "@/lib/dates";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { TimelineItem } from "@/types/exam";

import { formatRange } from "./meta";

const MONTH = { format: (d: Date) => formatDate(d, { style: "month", compact: true }) };
const MONTHS = 12;

/**
 * The academic session on one line: twelve evenly spaced months, a dot for
 * each monthly test, terminal exams as labelled markers on their month (done /
 * current filled, upcoming outlined), a "Now" marker and a call-out under the
 * current exam. Markers rise in; the filled part of the axis grows to today.
 */
export function SessionTimeline({
  start,
  end,
  today,
  items,
  className,
}: {
  start: string;
  end: string;
  today: string;
  items: TimelineItem[];
  className?: string;
}) {
  const first = parseIsoDay(start);
  const monthIndex = (iso: string) => {
    const d = parseIsoDay(iso);
    return (d.getFullYear() - first.getFullYear()) * 12 + d.getMonth() - first.getMonth();
  };
  /** 0–100 along the axis for a month index (fractions allowed). */
  const pos = (m: number) => (Math.max(0, Math.min(MONTHS - 1, m)) / (MONTHS - 1)) * 100;
  const months = Array.from({ length: MONTHS }, (_, i) => ({ i, label: MONTH.format(new Date(first.getFullYear(), first.getMonth() + i, 1)) }));
  const exams = items.filter((i) => i.kind !== "monthly");
  const examMonths = new Set(exams.map((e) => monthIndex(e.start)));
  const testMonths = new Map(items.filter((i) => i.kind === "monthly").map((t) => [monthIndex(t.start), t.state]));
  const current = exams.find((e) => e.state === "current");
  const inSession = today >= start && today <= end;
  const day = parseIsoDay(today);
  const nowAt = pos(monthIndex(today) + (day.getDate() - 1) / new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate());
  const axis = "top-[4.5rem]";

  return (
    <figure className={cn("w-full", className)} aria-label="Exams this session">
      {/* Padding (not margin) so the end labels stay inside the scroll area. */}
      <div className="overflow-x-auto">
        <div className="min-w-[36rem] pl-4 pr-16">
          <div className="relative h-[9.75rem]">
            {/* Exam markers */}
            {exams.map((e, i) => (
              <div key={e.id} className="absolute top-5 z-10 flex w-0 justify-center" style={{ left: `${pos(monthIndex(e.start))}%` }}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <motion.button
                    type="button"
                    className="flex shrink-0 flex-col items-center focus-visible:outline-none [&:focus-visible>span:first-child]:ring-2"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: DURATION.slow, ease: EASE_OUT, delay: 0.1 + i * 0.08 }}
                    aria-label={`${e.label}: ${formatRange(e.start, e.end, true)}${e.state === "current" ? " (current)" : e.state === "done" ? " (done)" : ""}`}
                  >
                    <span
                      className={cn(
                        "whitespace-nowrap rounded-control px-3 py-1 text-center text-xs font-semibold leading-tight ring-primary/50",
                        e.state === "upcoming" ? "border border-primary-light/60 bg-primary-soft/50 text-fg" : "bg-primary text-primary-foreground shadow-card",
                      )}
                    >
                      {e.kind === "final" ? `${e.label} Exam` : e.label}
                      <span className="block font-normal">({MONTH.format(parseIsoDay(e.start))})</span>
                    </span>
                    <span aria-hidden className={cn("h-3.5 w-px", e.state === "upcoming" ? "bg-border" : "bg-primary")} />
                  </motion.button>
                </TooltipTrigger>
                <TooltipContent>
                  {e.label} · {formatRange(e.start, e.end, true)}
                </TooltipContent>
              </Tooltip>
              </div>
            ))}

            {/* Axis */}
            <div className={cn("absolute inset-x-0 h-0.5 rounded-pill bg-border", axis)} aria-hidden />
            <motion.div
              aria-hidden
              className={cn("absolute left-0 h-0.5 w-full origin-left rounded-pill bg-primary/40", axis)}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: inSession ? nowAt / 100 : today > end ? 1 : 0 }}
              transition={{ duration: DURATION.slow * 2, ease: EASE_OUT }}
            />
            {months.map((m) => {
              const exam = examMonths.has(m.i);
              const state = testMonths.get(m.i);
              return (
                <span key={m.i} aria-hidden className="absolute top-[3.4rem] flex -translate-x-1/2 flex-col items-center" style={{ left: `${pos(m.i)}%` }}>
                  <span className="h-4 w-px bg-border" />
                  <span className={cn("-mt-0.5 h-2 w-2 rounded-pill ring-2 ring-surface", exam ? "invisible" : state ? "bg-primary" : "bg-border")} />
                  <span className="mt-4 text-xs text-fg">{m.label}</span>
                </span>
              );
            })}
            {exams.map((e) => (
              <span
                key={`dot-${e.id}`}
                aria-hidden
                className={cn("absolute z-10 h-3 w-3 -translate-x-1/2 rounded-pill ring-2 ring-surface", "top-[4.2rem]", e.state === "upcoming" ? "border-[3px] border-info bg-surface" : "bg-primary-dark")}
                style={{ left: `${pos(monthIndex(e.start))}%` }}
              />
            ))}

            {/* Now */}
            {inSession && (
              <motion.div aria-hidden className="absolute top-0 z-20 h-[4.5rem] w-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ left: `${current ? pos(monthIndex(current.start)) : nowAt}%` }} transition={{ delay: DURATION.slow }}>
                <span className="absolute left-0 top-0 -translate-x-1/2 rounded-pill bg-danger px-2 py-0.5 text-2xs font-semibold text-primary-foreground">Now</span>
                <span className="absolute left-0 top-4 h-1 w-0.5 -translate-x-1/2 bg-danger" />
                <span className="absolute bottom-0 left-0 h-5 w-0.5 -translate-x-1/2 bg-danger" />
              </motion.div>
            )}

            {/* Current exam call-out */}
            {current && (
              <div className="absolute bottom-0 z-10 flex w-0 justify-center" style={{ left: `${pos(monthIndex(current.start))}%` }}>
                <motion.div
                  className="shrink-0 whitespace-nowrap rounded-control border border-border bg-surface px-3 py-0.5 text-xs shadow-pop"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: DURATION.slow, duration: DURATION.normal, ease: EASE_OUT }}
                >
                  <p className="font-semibold text-fg">{current.label} Exam</p>
                  <p className="text-fg-muted">{formatRange(current.start, current.end)}</p>
                </motion.div>
              </div>
            )}
          </div>
        </div>
      </div>
      <figcaption className="-mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-fg">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-2.5 rounded-pill bg-primary" /> Monthly Test
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-3 rounded-pill bg-primary-dark" /> Terminal Exam
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-3 rounded-pill border-2 border-info bg-surface" /> Final Exam
        </span>
      </figcaption>
      <ul className="sr-only">
        <li>Today: {today}</li>
        {exams.map((e) => (
          <li key={e.id}>
            {e.label}: {formatRange(e.start, e.end, true)} ({e.state})
          </li>
        ))}
      </ul>
    </figure>
  );
}
