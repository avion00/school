import { Card } from "@/components/ui/card";
import { KpiCardSkeleton } from "@/components/ui/KpiCard";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Page-level placeholder for a page waiting on its first data. Mirrors the
 * common page shapes so the real page replaces it without a jump. It stays
 * invisible for a moment, so quick data never flashes it.
 *  - dashboard: header + KPI row + two card rows
 *  - list:      header + KPI row + one tall table card
 *  - form:      header + form card + side column
 *  - detail:    header + hero card + card grid
 */
export function PageSkeleton({ variant = "dashboard", className }: { variant?: "dashboard" | "list" | "form" | "detail"; className?: string }) {
  const header = (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-3">
        <Skeleton className="h-4 w-40 rounded-pill" />
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-4 w-96 max-w-full rounded-pill" />
      </div>
      <div className="flex gap-3">
        <Skeleton className="h-11 w-32 rounded-pill" />
        <Skeleton className="h-11 w-36 rounded-pill" />
      </div>
    </div>
  );
  const kpis = (
    <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <KpiCardSkeleton key={i} tile />
      ))}
    </div>
  );
  const block = (h: string) => (
    <Card className={cn("p-card", h)}>
      <Skeleton className="h-5 w-40 rounded-pill" />
      <Skeleton className="mt-6 h-[calc(100%-3rem)] w-full rounded-tile" />
    </Card>
  );

  return (
    <div className={cn("skeleton-delay space-y-6", className)} aria-busy="true" aria-label="Loading page">
      {header}
      {variant === "dashboard" && (
        <>
          {kpis}
          <div className="grid gap-grid xl:grid-cols-dash-9-7">
            {block("h-72")}
            {block("h-72")}
          </div>
        </>
      )}
      {variant === "list" && (
        <>
          {kpis}
          {block("h-[32rem]")}
        </>
      )}
      {variant === "form" && (
        <div className="grid gap-grid xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          {block("h-[36rem]")}
          <div className="space-y-grid">
            {block("h-64")}
            {block("h-56")}
          </div>
        </div>
      )}
      {variant === "detail" && (
        <>
          {block("h-48")}
          <div className="grid gap-grid md:grid-cols-2 xl:grid-cols-3">
            {block("h-64")}
            {block("h-64")}
            {block("h-64")}
          </div>
        </>
      )}
    </div>
  );
}
