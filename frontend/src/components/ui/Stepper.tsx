import { Fragment } from "react";
import { Check, Clock, type LucideIcon } from "lucide-react";
import { motion } from "framer-motion";

import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface StepDef {
  id: string;
  label: string;
  /** Lifecycle variant: icon of the stage. */
  icon?: LucideIcon;
  /** Lifecycle variant: count line under the label ("52/64"). */
  meta?: string;
  /** Lifecycle variant: the stage's own status (any order, unlike wizard steps). */
  status?: "done" | "active" | "attention" | "upcoming";
}

export type StepState = "complete" | "current" | "upcoming";

/**
 * Horizontal stepper: ✓ completed, numbered current, outlined upcoming, with
 * connecting lines that fill as you progress. Steps before the current one
 * (and any `reachable` ones) are buttons to jump back. On small screens it
 * collapses to "Step 2 of 4 · Parent/Guardian" plus a progress line.
 */
export function Stepper({
  steps,
  current,
  completed = [],
  onStepClick,
  reachable,
  size = "md",
  variant = "wizard",
  labelPlacement = "right",
  className,
}: {
  steps: StepDef[];
  /** Index of the current step. */
  current: number;
  /** Indexes marked done even if after the current step (e.g. a restored draft). */
  completed?: number[];
  onStepClick?: (index: number) => void;
  /** Which steps may be clicked (default: any step before the current one). */
  reachable?: (index: number) => boolean;
  size?: "md" | "lg";
  /**
   * "wizard" (default): numbered steps. "lifecycle": stages with their own
   * status, icon and count, plus an overall progress bar ("compact": the bar
   * only, as segments — exam cards).
   */
  variant?: "wizard" | "lifecycle" | "compact";
  /** Wizard: labels beside the dots (default) or centred under them. */
  labelPlacement?: "right" | "below";
  className?: string;
}) {
  if (variant !== "wizard") return <Lifecycle steps={steps} compact={variant === "compact"} onStepClick={onStepClick} className={className} />;
  const stateOf = (i: number): StepState => (i === current ? "current" : i < current || completed.includes(i) ? "complete" : "upcoming");
  const canGo = (i: number) => !!onStepClick && i !== current && (reachable ? reachable(i) : i < current);
  const dot = size === "lg" ? "h-9 w-9 text-sm" : "h-8 w-8 text-body";

  return (
    <div className={className}>
      {/* Compact (mobile) */}
      <div className="sm:hidden">
        <p className="text-body text-fg-muted">
          Step {current + 1} of {steps.length} · <span className="font-medium text-fg">{steps[current]?.label}</span>
        </p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-pill bg-surface-muted" aria-hidden>
          <motion.div
            className="h-full origin-left rounded-pill bg-primary"
            animate={{ scaleX: (current + 1) / steps.length }}
            transition={{ duration: DURATION.slow, ease: EASE_OUT }}
          />
        </div>
      </div>

      {/* Full, labels under the dots */}
      {labelPlacement === "below" && (
        <ol className="hidden sm:grid" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }} aria-label="Progress">
          {steps.map((step, i) => {
            const state = stateOf(i);
            const clickable = canGo(i);
            const Tag = clickable ? "button" : "div";
            return (
              <li key={step.id} className="relative flex flex-col items-center" aria-current={state === "current" ? "step" : undefined}>
                {i < steps.length - 1 && (
                  <span aria-hidden className="absolute left-1/2 top-3.5 h-0.5 w-full overflow-hidden bg-border">
                    <motion.span className="absolute inset-0 origin-left bg-primary" initial={false} animate={{ scaleX: state === "complete" ? 1 : 0 }} transition={{ duration: DURATION.slow, ease: EASE_OUT }} />
                  </span>
                )}
                <Tag
                  {...(clickable ? { type: "button" as const, onClick: () => onStepClick?.(i) } : {})}
                  className={cn("relative z-10 flex flex-col items-center gap-1 rounded-control px-2", clickable && "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60")}
                >
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-pill text-body font-semibold transition-colors duration-normal ease-out",
                      state === "current" && "bg-primary text-primary-foreground ring-4 ring-primary-soft",
                      state === "complete" && "bg-primary text-primary-foreground",
                      state === "upcoming" && "border-2 border-border bg-surface text-fg",
                    )}
                  >
                    {state === "complete" ? <Check className="h-4 w-4" aria-hidden /> : i + 1}
                  </span>
                  <span className={cn("text-center text-sm leading-tight", state === "current" ? "font-semibold text-fg" : "text-fg-muted")}>
                    {step.label}
                    <span className="sr-only"> ({state === "complete" ? "completed" : state === "current" ? "current step" : "not started"})</span>
                  </span>
                </Tag>
              </li>
            );
          })}
        </ol>
      )}

      {/* Full */}
      <ol className={cn("hidden items-center", labelPlacement === "right" && "sm:flex")} aria-label="Progress">
        {steps.map((step, i) => {
          const state = stateOf(i);
          const clickable = canGo(i);
          const Tag = clickable ? "button" : "div";
          return (
            <Fragment key={step.id}>
              <li className="flex min-w-0 items-center" title={step.label} aria-current={state === "current" ? "step" : undefined}>
                <Tag
                  {...(clickable ? { type: "button" as const, onClick: () => onStepClick?.(i) } : {})}
                  className={cn(
                    "flex min-w-0 items-center gap-3 rounded-pill",
                    clickable && "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                  )}
                >
                  <span
                    className={cn(
                      "flex shrink-0 items-center justify-center rounded-pill font-semibold transition-colors duration-normal ease-out",
                      dot,
                      state === "current" && "bg-primary-dark text-primary-foreground",
                      state === "complete" && "bg-primary text-primary-foreground",
                      state === "upcoming" && "border-2 border-border bg-surface text-fg-muted",
                    )}
                  >
                    {state === "complete" ? <Check className="h-4 w-4" aria-hidden /> : i + 1}
                  </span>
                  <span className={cn("truncate font-medium", size === "lg" ? "text-base" : "text-body", state === "upcoming" ? "text-fg-muted" : "text-fg")}>
                    {step.label}
                    <span className="sr-only"> ({state === "complete" ? "completed" : state === "current" ? "current step" : "not started"})</span>
                  </span>
                </Tag>
              </li>
              {i < steps.length - 1 && (
                <li aria-hidden className="relative mx-2 h-0.5 min-w-4 flex-1 overflow-hidden rounded-pill bg-border xl:mx-3 2xl:mx-5">
                  <motion.span
                    className="absolute inset-0 origin-left bg-primary"
                    initial={false}
                    // Filled once the step before it is done (or links the current step to a done one).
                    animate={{ scaleX: stateOf(i) === "complete" || (i === current && stateOf(i + 1) === "complete") ? 1 : 0 }}
                    transition={{ duration: DURATION.slow, ease: EASE_OUT }}
                  />
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    </div>
  );
}

const LIFE_RING: Record<NonNullable<StepDef["status"]>, string> = {
  done: "bg-primary text-primary-foreground",
  active: "bg-info-soft text-info ring-2 ring-info",
  attention: "bg-warning-soft text-warning ring-4 ring-warning-soft",
  upcoming: "border-2 border-border bg-surface text-fg-muted",
};

/** Stages with their own status (exam lifecycle). Done stages fill the bar with a quick sweep; the active one pulses once. */
function Lifecycle({ steps, compact, onStepClick, className }: { steps: StepDef[]; compact: boolean; onStepClick?: (i: number) => void; className?: string }) {
  const done = steps.filter((s) => s.status === "done").length;
  const activeIndex = steps.findIndex((s) => s.status === "active" || s.status === "attention");
  const progress = (done + (activeIndex >= 0 ? 0.5 : 0)) / Math.max(1, steps.length);
  if (compact) {
    return (
      <div className={cn("flex gap-1", className)} role="img" aria-label={`${done} of ${steps.length} stages done${activeIndex >= 0 ? `; now: ${steps[activeIndex].label}` : ""}`}>
        {steps.map((s, i) => (
          <span key={s.id} className="relative h-1.5 flex-1 overflow-hidden rounded-pill bg-surface-muted">
            <motion.span
              className={cn("absolute inset-0 origin-left rounded-pill", s.status === "attention" ? "bg-warning" : "bg-primary")}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: s.status === "done" ? 1 : s.status === "active" || s.status === "attention" ? 0.5 : 0 }}
              transition={{ duration: DURATION.slow, ease: EASE_OUT, delay: i * 0.04 }}
            />
          </span>
        ))}
      </div>
    );
  }
  return (
    <div className={className}>
      <ol className="grid gap-y-4 overflow-x-auto py-1" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(5.5rem, 1fr))` }} aria-label="Stages">
        {steps.map((s, i) => {
          const status = s.status ?? "upcoming";
          // Done: a tick; in progress: a clock; needs attention keeps its own icon (in the warning colour).
          const Icon = status === "done" ? Check : status === "active" ? Clock : (s.icon ?? Check);
          const Tag = onStepClick ? "button" : "div";
          return (
            <li key={s.id} className="relative flex flex-col items-center" aria-current={status === "active" || status === "attention" ? "step" : undefined}>
              {i < steps.length - 1 && <span aria-hidden className={cn("absolute left-1/2 top-4 h-0.5 w-full", status === "done" ? "bg-primary" : "bg-border")} />}
              <Tag
                {...(onStepClick ? { type: "button" as const, onClick: () => onStepClick(i) } : {})}
                className={cn("relative z-10 flex flex-col items-center gap-1.5 rounded-control px-1 text-center", onStepClick && "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60")}
              >
                <motion.span
                  className={cn("flex h-8 w-8 items-center justify-center rounded-pill", LIFE_RING[status])}
                  initial={false}
                  animate={status === "active" || status === "attention" ? { scale: [1, 1.08, 1] } : { scale: 1 }}
                  transition={{ duration: DURATION.slow * 2, ease: EASE_OUT }}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                </motion.span>
                <span className={cn("text-body font-semibold leading-tight text-fg", status === "attention" && "rounded-pill bg-warning-soft px-3 py-0.5 text-warning")}>{s.label}</span>
                {s.meta && <span className={cn("-mt-1 text-xs tabular", status === "attention" ? "font-semibold text-warning" : "text-fg-muted")}>({s.meta})</span>}
                <span className="sr-only">{status === "done" ? "done" : status === "upcoming" ? "not started" : status === "attention" ? "needs attention" : "in progress"}</span>
              </Tag>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 h-1.5 overflow-hidden rounded-pill bg-surface-muted" aria-hidden>
        <motion.div className="h-full origin-left rounded-pill bg-primary" initial={{ scaleX: 0 }} animate={{ scaleX: progress }} transition={{ duration: DURATION.slow * 2, ease: EASE_OUT }} />
      </div>
    </div>
  );
}
