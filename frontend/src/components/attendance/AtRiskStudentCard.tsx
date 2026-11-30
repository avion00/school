import { ArrowRight, Check } from "lucide-react";

import { RingChart } from "@/components/charts/RingChart";
import { Sparkline } from "@/components/charts/Sparkline";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/StatusChip";
import { cn } from "@/lib/utils";

/** Risk colour: far below the line rose, close to it amber, otherwise excused blue. */
function riskTone(pct: number, threshold: number): "absent" | "late" | "excused" {
  if (pct < threshold - 5) return "absent";
  if (pct < threshold) return "late";
  return "excused";
}

/**
 * Student below the at-risk line: avatar, name, class, attendance ring
 * coloured by risk, weekly trend and "Create plan" (or "Plan active ✓").
 */
export function AtRiskStudentCard({
  name,
  photoUrl,
  classLabel,
  pct,
  trend,
  threshold,
  hasPlan,
  onCreatePlan,
  className,
}: {
  name: string;
  photoUrl: string | null;
  classLabel: string;
  pct: number;
  trend: number[];
  threshold: number;
  hasPlan: boolean;
  onCreatePlan: () => void;
  className?: string;
}) {
  const tone = riskTone(pct, threshold);
  return (
    <article className={cn("flex h-full flex-col gap-4 rounded-card border border-border/60 bg-surface p-4 shadow-card transition-transform duration-normal ease-out hover:-translate-y-0.5", className)}>
      <div className="flex items-center gap-3">
        <PersonAvatar name={name} src={photoUrl} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-fg">{name}</p>
          <p className="text-xs text-fg-muted">Class {classLabel}</p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <RingChart value={pct} showValue size="md" tone={tone} thickness={8} label={`${name}: ${pct}% attendance`} />
        {trend.length > 1 && <Sparkline data={trend} tone={tone} label={`${name}: weekly attendance trend`} className="h-10 min-w-0 flex-1" />}
      </div>
      <div className="mt-auto flex justify-center">
        {hasPlan ? (
          <StatusChip tone="present" size="md" className="gap-1.5">
            <Check className="h-3.5 w-3.5" aria-hidden />
            Plan active
          </StatusChip>
        ) : (
          <Button permission="attendance.create" variant="soft" size="sm" shape="pill" onClick={onCreatePlan} aria-label={`Create a plan for ${name}`}>
            Create plan
            <ArrowRight aria-hidden />
          </Button>
        )}
      </div>
    </article>
  );
}
