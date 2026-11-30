import { motion } from "framer-motion";

import { indicatorSpring } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type ScheduleSlotKind = "class" | "free" | "substitution" | "leave" | "break";

export interface ScheduleSlot {
  id: string;
  /** "P2" */
  label: string;
  /** "9:00 AM" */
  time: string;
  /** "8A Science", "Free" */
  title: string;
  kind: ScheduleSlotKind;
  /** Small second line ("Covered by Bikash Rai", "Substitution"). */
  detail?: string;
}

/**
 * A day of periods in a row: free periods hatched, substitutions and leave
 * marked, and the current period highlighted with a "Live" tag that slides
 * along as the clock moves. Scrolls sideways on narrow screens.
 */
export function ScheduleTimeline({
  slots,
  currentId,
  label = "Today's schedule",
  orientation = "horizontal",
  className,
}: {
  slots: ScheduleSlot[];
  /** Slot running now (null outside school hours). */
  currentId?: string | null;
  label?: string;
  /** "vertical": one row per slot with a time column (bell schedules); breaks are thin hatched rows. */
  orientation?: "horizontal" | "vertical";
  className?: string;
}) {
  if (orientation === "vertical") return <VerticalTimeline slots={slots} currentId={currentId} label={label} className={className} />;
  return (
    <ol aria-label={label} className={cn("grid auto-cols-[minmax(4rem,1fr)] grid-flow-col gap-1.5 overflow-x-auto pb-1 pt-4", className)}>
      {slots.map((s) => {
        const live = s.id === currentId;
        const free = s.kind === "free" || s.kind === "break";
        return (
          <li
            key={s.id}
            aria-current={live ? "time" : undefined}
            className={cn(
              "relative isolate flex min-h-28 flex-col items-center justify-center gap-0.5 rounded-tile border px-1 py-3 text-center",
              live ? "border-transparent text-primary-foreground" : "border-border/60",
              !live && free && "bg-surface text-fg-muted",
              !live && s.kind === "class" && "bg-surface text-fg",
              !live && s.kind === "substitution" && "border-info/40 bg-info-soft text-fg",
              !live && s.kind === "leave" && "border-warning/40 bg-warning-soft text-fg",
            )}
          >
            {free && !live && <span aria-hidden className="absolute inset-0 -z-10 rounded-tile bg-hatch opacity-60" />}
            {live && (
              <>
                <motion.span layoutId="schedule-live" transition={indicatorSpring} aria-hidden className="absolute inset-0 -z-10 rounded-tile bg-primary shadow-card" />
                <span className="absolute -top-3 inline-flex h-6 items-center gap-1 rounded-pill bg-primary-dark px-2 text-2xs font-semibold text-primary-foreground ring-2 ring-surface">
                  <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-primary-foreground" />
                  Live
                </span>
              </>
            )}
            <span className="text-sm font-semibold">{s.label}</span>
            <span className={cn("text-xs tabular", live ? "text-primary-foreground/85" : "text-fg-muted")}>{s.time}</span>
            <span className={cn("mt-1 text-xs font-medium", free && !live && "text-fg-muted")}>{s.title}</span>
            {s.detail && <span className={cn("text-2xs", live ? "text-primary-foreground/80" : "text-fg-muted")}>{s.detail}</span>}
          </li>
        );
      })}
    </ol>
  );
}

function VerticalTimeline({ slots, currentId, label, className }: { slots: ScheduleSlot[]; currentId?: string | null; label: string; className?: string }) {
  return (
    <ol aria-label={label} className={cn("space-y-1", className)}>
      {slots.map((s) => {
        const live = s.id === currentId;
        const pause = s.kind === "break";
        return (
          <li
            key={s.id}
            aria-current={live ? "time" : undefined}
            className={cn(
              "relative isolate grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-control px-3",
              pause ? "py-1" : "py-2",
              live ? "text-primary-foreground" : pause ? "text-fg-muted" : "text-fg",
              !live && s.kind === "substitution" && "bg-info-soft",
              !live && s.kind === "leave" && "bg-warning-soft",
            )}
          >
            {pause && !live && <span aria-hidden className="absolute inset-0 -z-10 rounded-control bg-hatch opacity-60" />}
            {live && <motion.span layoutId="schedule-live-vertical" transition={indicatorSpring} aria-hidden className="absolute inset-0 -z-10 rounded-control bg-primary shadow-card" />}
            <span className={cn("text-xs tabular", live ? "text-primary-foreground/85" : "text-fg-muted")}>{s.time}</span>
            <span className="min-w-0">
              <span className={cn("block truncate font-medium", pause ? "text-xs" : "text-sm")}>
                {s.label}
                {s.title && s.title !== s.label && <span className={cn("font-normal", live ? "text-primary-foreground/85" : "text-fg-muted")}> · {s.title}</span>}
              </span>
              {s.detail && <span className={cn("block truncate text-2xs", live ? "text-primary-foreground/80" : "text-fg-muted")}>{s.detail}</span>}
            </span>
            {live ? (
              <span className="inline-flex h-5 items-center gap-1 rounded-pill bg-primary-dark px-2 text-2xs font-semibold text-primary-foreground">
                <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-primary-foreground" />
                Now
              </span>
            ) : (
              <span />
            )}
          </li>
        );
      })}
    </ol>
  );
}
