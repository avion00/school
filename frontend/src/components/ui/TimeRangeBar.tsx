import { motion } from "framer-motion";

import { formatTime, toMinutes } from "@/lib/attendance";
import { transition } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type RangeTone = "early" | "present" | "late" | "absent" | "rest";

export interface RangeSegment {
  label: string;
  /** "HH:MM" */
  from: string;
  to: string;
  tone: RangeTone;
}

export interface RangeMarker {
  time: string;
  /** "(Gate Opens)" */
  caption: string;
  tone: Exclude<RangeTone, "rest" | "early"> | "brand";
  /** Briefly highlighted (e.g. a time the AI just changed). */
  highlight?: boolean;
}

const SEGMENT: Record<RangeTone, string> = {
  early: "bg-attendance-present-soft text-attendance-present",
  present: "bg-attendance-present text-primary-foreground",
  late: "bg-attendance-late-soft text-attendance-late",
  absent: "bg-attendance-absent-soft text-attendance-absent",
  rest: "bg-hatch bg-attendance-present-soft/60 text-fg",
};
const DOT: Record<RangeMarker["tone"], string> = {
  brand: "bg-primary",
  present: "bg-attendance-present",
  late: "bg-attendance-late",
  absent: "bg-attendance-absent",
};

/**
 * Horizontal day timeline (Early Entry · On Time · Late · Absent · School
 * Hours) driven by times. The last segment takes a fixed share and the
 * morning windows grow with their length, so short windows stay readable. Segments
 * resize with layout animations (transform), markers sit above with their time.
 */
export function TimeRangeBar({ segments, markers, title, className }: { segments: RangeSegment[]; markers: RangeMarker[]; title: string; className?: string }) {
  // Widths: the last (long) segment gets a fixed share; the others grow with the
  // square root of their length, so a 10-minute "On Time" window stays readable
  // next to a 90-minute early-entry window. Times map piecewise-linearly.
  const lastShare = 28;
  const morning = segments.slice(0, -1);
  const weights = morning.map((sg) => Math.sqrt(Math.max(1, toMinutes(sg.to) - toMinutes(sg.from))));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const widths = [...weights.map((w) => (w / total) * (100 - lastShare)), lastShare];
  const starts = widths.map((_, i) => widths.slice(0, i).reduce((a, b) => a + b, 0));
  const pos = (t: string) => {
    const m = toMinutes(t);
    const i = Math.max(0, segments.findIndex((sg) => m <= toMinutes(sg.to)));
    const sg = segments[i] ?? segments.at(-1);
    if (!sg) return 0;
    const span = Math.max(1, toMinutes(sg.to) - toMinutes(sg.from));
    return starts[i] + Math.min(1, Math.max(0, (m - toMinutes(sg.from)) / span)) * widths[i];
  };
  const summary = segments.map((s) => `${s.label} ${formatTime(s.from)} to ${formatTime(s.to)}`).join("; ");
  return (
    <figure aria-label={`${title}: ${summary}`} className={cn("w-full", className)}>
      <div aria-hidden className="relative hidden h-10 sm:block">
        {markers.map((m, i) => (
          // Outer moves (layout animation owns its transform); inner sits on the point
          // (the first and last labels align to the bar's edges so they never spill out).
          <motion.div key={m.caption} layout transition={transition} className="absolute top-0 w-0" style={{ left: `${pos(m.time)}%` }}>
            <div
              className={cn(
                "flex w-max flex-col text-xs leading-tight",
                i === 0 ? "items-start text-left" : i === markers.length - 1 ? "-translate-x-full items-end text-right" : "-translate-x-1/2 items-center text-center",
                m.highlight && "rounded-control bg-ai-light px-1",
              )}
            >
              <span className={cn("font-semibold", m.tone === "late" ? "text-attendance-late" : m.tone === "absent" ? "text-attendance-absent" : "text-fg")}>{formatTime(m.time)}</span>
              <span className="whitespace-nowrap text-2xs text-fg-muted">{m.caption}</span>
            </div>
          </motion.div>
        ))}
      </div>
      <div aria-hidden className="relative flex h-8 w-full overflow-visible sm:mt-2">
        {segments.map((s) => (
          <motion.div
            key={s.label}
            layout
            transition={transition}
            className={cn("flex min-w-0 items-center justify-center overflow-hidden first:rounded-l-pill last:rounded-r-pill", SEGMENT[s.tone])}
            style={{ flexBasis: `${widths[segments.indexOf(s)]}%`, flexGrow: 0, flexShrink: 0 }}
          >
            <span className="hidden truncate px-2 text-xs font-medium sm:inline">{s.label}</span>
          </motion.div>
        ))}
        {markers.map((m) => (
          <motion.span key={`${m.caption}-dot`} layout transition={transition} className="absolute top-1/2 w-0" style={{ left: `${pos(m.time)}%` }}>
            <span className={cn("block h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-pill ring-2 ring-surface", DOT[m.tone])} />
          </motion.span>
        ))}
      </div>
      {/* Phones: the floating labels would collide, so the times are listed under the bar. */}
      <dl aria-hidden className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:hidden">
        {segments.map((sg) => (
          <div key={sg.label} className="flex items-center gap-2">
            <span className={cn("h-2.5 w-2.5 shrink-0 rounded-pill", SEGMENT[sg.tone].split(" ")[0])} />
            <dt className="font-medium text-fg">{sg.label}</dt>
            <dd className="ml-auto tabular text-fg-muted">{formatTime(sg.from).replace(/ (AM|PM)$/, "")}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
