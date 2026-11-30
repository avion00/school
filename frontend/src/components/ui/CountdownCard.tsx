import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useCountdown } from "@/hooks/useCountdown";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Dark brand card with a live "12d : 08h : 45m" countdown.
 * `actions` sits under the timer (round icon buttons in the design).
 */
export function CountdownCard({
  title,
  icon: Icon,
  target,
  caption = "Starts in",
  doneLabel = "Started",
  actions,
  className,
}: {
  title: string;
  icon?: LucideIcon;
  target: Date | string | number;
  caption?: string;
  doneLabel?: string;
  actions?: ReactNode;
  className?: string;
}) {
  const parts = useCountdown(target);
  const units = parts
    ? [
        { value: String(parts.days), unit: "d", label: "days" },
        { value: pad(parts.hours), unit: "h", label: "hours" },
        { value: pad(parts.minutes), unit: "m", label: "minutes" },
      ]
    : [];

  return (
    <Card variant="dark-pattern" className={cn("h-full", className)}>
      <div className="flex h-full flex-col p-card">
        <div className="flex items-center gap-3">
          {Icon && <Icon className="h-5 w-5 text-primary-foreground" aria-hidden />}
          <h3 className="text-xl font-semibold tracking-tight text-primary-foreground">{title}</h3>
        </div>
        <p className="mt-4 text-lg text-primary-foreground/85">{parts?.done ? doneLabel : caption}</p>
        <p
          className="mt-3 text-center text-kpi font-semibold tabular text-primary-foreground"
          aria-label={parts ? `${parts.days} days ${parts.hours} hours ${parts.minutes} minutes` : undefined}
          role="timer"
        >
          {units.map((u, i) => (
            <span key={u.unit}>
              {i > 0 && <span className="mx-2 text-primary-foreground/80">:</span>}
              {u.value}
              <span>{u.unit}</span>
            </span>
          ))}
        </p>
        {actions && <div className="mt-auto flex items-center justify-center gap-4 pt-5">{actions}</div>}
      </div>
    </Card>
  );
}

export function CountdownCardSkeleton({ className }: { className?: string }) {
  return (
    <Card variant="dark-pattern" className={cn("h-full", className)}>
      <div className="flex h-full flex-col gap-4 p-card opacity-60">
        <Skeleton className="h-6 w-32 rounded-pill bg-primary-foreground/15" />
        <Skeleton className="h-5 w-20 rounded-pill bg-primary-foreground/15" />
        <Skeleton className="mx-auto h-10 w-56 bg-primary-foreground/15" />
        <div className="mt-auto flex justify-center gap-4">
          <Skeleton className="h-12 w-12 rounded-pill bg-primary-foreground/15" />
          <Skeleton className="h-12 w-12 rounded-pill bg-primary-foreground/15" />
        </div>
      </div>
    </Card>
  );
}
