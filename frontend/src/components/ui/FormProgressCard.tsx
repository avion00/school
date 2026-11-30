import { BarChart3, Check } from "lucide-react";

import { GaugeChart } from "@/components/charts/GaugeChart";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Multi-step form aside: gauge of required fields filled + the step checklist. */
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
  return (
    <Card title="Form Progress" icon={BarChart3} iconStyle="tile">
      <div className="flex flex-wrap items-center gap-6">
        <div className="w-44 shrink-0">
          <GaugeChart
            label={`${pct}% of the form completed`}
            value={`${pct}%`}
            caption="Completed"
            segments={[
              { label: "Completed", value: pct, kind: "primary" },
              { label: "Remaining", value: 100 - pct, kind: "hatch" },
            ]}
          />
        </div>
        <ol className="space-y-3">
          {steps.map((s, i) => {
            const isDone = done.includes(s.id) && i !== current;
            return (
              <li key={s.id} className="flex items-center gap-3 text-sm">
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-pill text-xs font-semibold",
                    i === current ? "bg-primary text-primary-foreground" : isDone ? "bg-primary-soft text-primary" : "border border-border text-fg-muted",
                  )}
                >
                  {isDone ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
                </span>
                <span className={cn(i === current ? "font-medium text-fg" : "text-fg-muted")}>{s.label}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </Card>
  );
}
