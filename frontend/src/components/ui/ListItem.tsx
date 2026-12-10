import type { ReactNode } from "react";

import { SkeletonCircle, Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * One row of a list: leading visual · title/subtitle · meta · trailing.
 * Rows highlight on hover; pass `onClick` to make the whole row a button.
 */
export function ListItem({
  leading,
  title,
  subtitle,
  meta,
  trailing,
  onClick,
  divided,
  metaClassName,
  className,
}: {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Middle column (hidden on small screens), e.g. "Teaching Class 8 • Mathematics". */
  meta?: ReactNode;
  trailing?: ReactNode;
  onClick?: () => void;
  /** Hairline under the row. */
  divided?: boolean;
  /** Width of the meta column (default: grows, a bit wider than the title). */
  metaClassName?: string;
  className?: string;
}) {
  const body = (
    <>
      {leading}
      <div className="min-w-32 flex-1 sm:min-w-0">
        <p className="truncate text-sm font-medium text-fg">{title}</p>
        {subtitle && <p className="truncate text-xs text-fg-muted">{subtitle}</p>}
      </div>
      {meta && <div className={cn("hidden min-w-0 flex-[1.4] truncate text-body text-fg-muted md:block", metaClassName)}>{meta}</div>}
      {trailing && <div className="ml-auto flex shrink-0 items-center gap-2">{trailing}</div>}
    </>
  );
  const classes = cn(
    "-mx-2 flex w-[calc(100%+1rem)] flex-wrap items-center gap-3 rounded-control px-2 py-2 text-left sm:flex-nowrap",
    "transition-colors duration-fast ease-out hover:bg-surface-muted",
    divided && "border-b border-border/70 last:border-b-0",
    className,
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cn(classes, "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60")}>
        {body}
      </button>
    );
  }
  return <div className={classes}>{body}</div>;
}

/** Skeleton for a list of ListItems. */
export function ListSkeleton({ rows = 4, trailing = true, className }: { rows?: number; trailing?: boolean; className?: string }) {
  return (
    <div className={cn("space-y-1", className)} aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-2">
          <SkeletonCircle />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3 rounded-pill" />
            <Skeleton className="h-3 w-1/2 rounded-pill" />
          </div>
          {trailing && <Skeleton className="h-6 w-16 rounded-pill" />}
        </div>
      ))}
    </div>
  );
}
