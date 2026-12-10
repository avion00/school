import { BarChart3, Check } from "lucide-react";

import { Card } from "@/components/ui/card";
import { CountUp } from "@/components/ui/CountUp";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { cn } from "@/lib/utils";

/** Multi-step form aside: how much of the required information is filled, and where each step stands. */
export function FormProgressCard({
  pct,
  steps,
  current,
  done,
}: {
  pct: number;
  steps: { id: string; label: string }[];
  current: number;
  /** Ids of completed steps. */
  done: string[];
}) {
  const finished = steps.filter((s, i) => done.includes(s.id) && i !== current).length;
  return (
    <Card title="Form Progress" icon={BarChart3} iconStyle="tile">
      <div className="space-y-5">
        <div>
          <div className="flex items-end justify-between gap-3">
            <p className="text-kpi font-semibold leading-none tracking-tight text-fg">
              <CountUp value={pct} format={(n) => `${Math.round(n)}%`} />
            </p>
            <span className="mb-1 rounded-pill bg-surface-muted px-2.5 py-1 text-xs font-medium tabular text-fg-muted">
              Step {current + 1} of {steps.length}
            </span>
          </div>
          <p className="mt-1.5 text-sm text-fg-muted">of the required details filled in</p>
          <ProgressBar className="mt-3" value={pct} max={100} size="md" label={`${pct}% of the form completed`} />
        </div>

        <ol className="relative" aria-label="Steps">
          {steps.map((s, i) => {
            const isCurrent = i === current;
            const isDone = done.includes(s.id) && !isCurrent;
            const last = i === steps.length - 1;
            return (
              <li key={s.id} className="relative flex gap-3 pb-4 last:pb-0" aria-current={isCurrent ? "step" : undefined}>
                {!last && (
                  <span aria-hidden className={cn("absolute left-[0.8125rem] top-7 h-[calc(100%-1.75rem)] w-0.5 rounded-pill transition-colors duration-slow", isDone ? "bg-primary" : "bg-border")} />
                )}
                <span
                  className={cn(
                    "relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-pill text-xs font-semibold transition-colors duration-normal",
                    isCurrent && "bg-primary text-primary-foreground ring-4 ring-primary-soft",
                    isDone && "bg-primary text-primary-foreground",
                    !isCurrent && !isDone && "border-2 border-border bg-surface text-fg-muted",
                  )}
                >
                  {isDone ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
                </span>
                <div className="flex min-w-0 flex-1 items-center justify-between gap-2 pt-0.5">
                  <span className={cn("truncate text-sm", isCurrent ? "font-semibold text-fg" : isDone ? "font-medium text-fg" : "text-fg-muted")}>{s.label}</span>
                  <span className={cn("shrink-0 text-xs", isCurrent ? "font-medium text-primary" : isDone ? "text-success" : "text-fg-muted")}>
                    {isCurrent ? "In progress" : isDone ? "Done" : "To do"}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>

        <p className="border-t border-border pt-3 text-xs text-fg-muted">
          {finished === steps.length ? "Every step is complete." : `${finished} of ${steps.length} steps complete`}
        </p>
      </div>
    </Card>
  );
}
