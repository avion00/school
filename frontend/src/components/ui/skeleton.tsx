import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

/**
 * Loading placeholder with a shimmer sweep (stops under reduced motion).
 * Size it like the content it replaces so swapping in the content causes no
 * layout shift.
 */
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden className={cn("rounded-md bg-border/70 bg-shimmer", className)} {...props} />;
}

/** One or more text lines; the last line is shorter, like real paragraphs. */
export function SkeletonText({ lines = 1, className, lineClassName }: { lines?: number; className?: string; lineClassName?: string }) {
  return (
    <div className={cn("space-y-2", className)} aria-hidden>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cn("h-3 rounded-pill", i === lines - 1 && lines > 1 ? "w-2/3" : "w-full", lineClassName)} />
      ))}
    </div>
  );
}

export function SkeletonCircle({ className }: { className?: string }) {
  return <Skeleton className={cn("h-9 w-9 shrink-0 rounded-pill", className)} />;
}

export function SkeletonRect({ className }: { className?: string }) {
  return <Skeleton className={cn("h-24 w-full rounded-tile", className)} />;
}

/** Column-chart placeholder: bars of varied height along the baseline. */
export function ChartSkeleton({ bars = 7, height = "h-52" }: { bars?: number; height?: string }) {
  return (
    <div className={cn("flex items-end justify-around gap-3 px-2", height)} aria-hidden>
      {Array.from({ length: bars }, (_, i) => (
        <Skeleton key={i} className="max-w-8 flex-1 rounded-b-sm rounded-t-md" style={{ height: `${45 + ((i * 37) % 50)}%` }} />
      ))}
    </div>
  );
}
