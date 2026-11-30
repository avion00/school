import { motion } from "framer-motion";
import { ArrowRight, Check, CircleDashed } from "lucide-react";
import { Link } from "react-router-dom";

import { usePermissions } from "@/components/access/useAccess";
import { RingChart } from "@/components/charts/RingChart";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/StatusChip";
import { growX } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface ChecklistStep {
  id: string;
  title: string;
  description: string;
  done: boolean;
  optional?: boolean;
  progress: string;
  to: string;
}

/**
 * A setup checklist: overall progress ring, then one row per step with its
 * status, what's there now and a "Go to" link. Done steps tick with a sweep.
 */
export function ChecklistProgress({
  steps,
  title,
  subtitle,
  action,
}: {
  steps: (ChecklistStep & { onConfirm?: () => void; confirming?: boolean })[];
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  const { canOpen } = usePermissions();
  const required = steps.filter((s) => !s.optional);
  const done = required.filter((s) => s.done).length;
  const percent = required.length ? Math.round((done / required.length) * 100) : 0;
  const next = steps.find((s) => !s.done && !s.optional);

  return (
    <Card title={title} subtitle={subtitle} actions={action} wrapHeader>
      <div className="flex flex-wrap items-center gap-4 rounded-tile bg-surface-muted p-4">
        <RingChart value={percent} label={`${title}: ${percent}% done`} showValue size="lg" tone={percent === 100 ? "success" : "brand"} />
        <div className="min-w-0" aria-live="polite">
          <p className="text-lg font-semibold text-fg">
            {done} of {required.length} steps done
          </p>
          <p className="text-sm text-fg-muted">{next ? `Next: ${next.title}` : "Everything required is ready."}</p>
        </div>
      </div>
      <ol className="mt-card-body">
        {steps.map((step, i) => (
          <li key={step.id} className="relative flex gap-3 py-3">
            {i < steps.length - 1 && <span aria-hidden className="absolute bottom-0 left-4 top-11 w-px bg-border" />}
            <span
              aria-hidden
              className={cn(
                "relative z-10 mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-pill border",
                step.done ? "border-success text-primary-foreground" : "border-border bg-surface text-fg-muted",
              )}
            >
              {step.done && <motion.span className="absolute inset-0 origin-left bg-success" variants={growX} custom={Math.min(i, 8)} initial="hidden" animate="show" />}
              {step.done ? <Check className="relative h-4 w-4" /> : <CircleDashed className="h-4 w-4" />}
            </span>
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg">
                  {step.title}
                  <span className="sr-only">{step.done ? "Done" : "To do"}</span>
                  {step.optional && <StatusChip tone="neutral">Optional</StatusChip>}
                </p>
                <p className="text-xs text-fg-muted">{step.description}</p>
                <p className={cn("mt-0.5 text-xs font-medium", step.done ? "text-success" : step.optional ? "text-fg-muted" : "text-warning")}>{step.progress}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                {step.onConfirm && !step.done && (
                  <Button size="xs" shape="pill" loading={step.confirming} onClick={step.onConfirm}>
                    Confirm
                  </Button>
                )}
                {canOpen(step.to.split("?")[0]) && (
                  <Button asChild variant={step.done ? "ghost" : "outline-primary"} size="xs" shape="pill">
                    <Link to={step.to}>
                      Go to<span className="sr-only"> {step.title}</span>
                      <ArrowRight aria-hidden />
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
