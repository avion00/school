import { ArrowRight, Check } from "lucide-react";
import { Link } from "react-router-dom";

import { pctTone, REGISTER_STATE } from "@/components/attendance/meta";
import { RingChart } from "@/components/charts/RingChart";
import { LiveDot } from "@/components/live/Live";
import { PersonAvatar } from "@/components/ui/avatar";
import { Skeleton, SkeletonCircle } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { cn } from "@/lib/utils";
import type { PersonRef, RegisterState } from "@/types/attendance";

/** "Completed ✓" · "● In progress" (live) · "● Not marked". */
export function RegisterStateChip({ state, className }: { state: RegisterState; className?: string }) {
  const meta = REGISTER_STATE[state];
  return (
    <StatusChip tone={meta.tone} className={cn("gap-1.5", className)}>
      {state === "in-progress" && <LiveDot size="xs" />}
      {state === "not-marked" && <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-current" />}
      {meta.label}
      {state === "completed" && <Check className="h-3 w-3" aria-hidden />}
    </StatusChip>
  );
}

/**
 * One class today: name, class teacher, attendance % with a ring and the
 * register state. The whole card opens the register; hover or focus lifts
 * it and reveals "View Register →" over the footer (no layout shift).
 */
export function ClassAttendanceCard({
  title,
  teacher,
  pct,
  state,
  to,
  className,
}: {
  /** "Class 8 · A" */
  title: string;
  teacher: PersonRef | null;
  pct: number;
  state: RegisterState;
  to: string;
  className?: string;
}) {
  const tone = state === "not-marked" ? "absent" : pctTone(pct);
  return (
    <Link
      to={to}
      aria-label={`${title}: ${Math.round(pct)}% present, ${REGISTER_STATE[state].label}. View register`}
      className={cn(
        "group relative isolate block overflow-hidden rounded-card border border-border/60 bg-surface p-4 shadow-card",
        "transition-transform duration-normal ease-out hover:-translate-y-0.5 focus-visible:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
        "after:pointer-events-none after:absolute after:inset-0 after:-z-10 after:rounded-card after:shadow-card-hover after:opacity-0 after:transition-opacity after:duration-normal hover:after:opacity-100 focus-visible:after:opacity-100",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-fg">{title}</p>
          <p className="mt-2 flex min-w-0 items-center gap-2">
            <PersonAvatar name={teacher?.name ?? "No class teacher"} src={teacher?.photoUrl} size="sm" />
            <span className="truncate text-xs text-fg-muted" title={teacher?.name}>{teacher?.name ?? "No class teacher"}</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-xl font-semibold tabular text-fg">{Math.round(pct)}%</span>
          <RingChart value={pct} tone={tone} thickness={10} className="h-11 w-11" label={`${Math.round(pct)}% present`} />
        </div>
      </div>
      <div className="relative mt-3 flex h-8 items-center justify-end">
        <span className="transition-opacity duration-fast group-hover:opacity-0 group-focus-visible:opacity-0">
          <RegisterStateChip state={state} />
        </span>
        <span
          aria-hidden
          className={cn(
            "absolute inset-0 flex items-center justify-center gap-1.5 rounded-pill bg-primary text-sm font-medium text-primary-foreground",
            "translate-y-1 opacity-0 transition-[opacity,transform] duration-fast ease-out group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100",
          )}
        >
          View Register
          <ArrowRight className="h-4 w-4" />
        </span>
      </div>
    </Link>
  );
}

export function ClassAttendanceCardSkeleton() {
  return (
    <div className="rounded-card border border-border/60 bg-surface p-4 shadow-card" aria-hidden>
      <div className="flex items-start justify-between">
        <div className="space-y-3">
          <Skeleton className="h-4 w-24 rounded-pill" />
          <div className="flex items-center gap-2">
            <SkeletonCircle className="h-8 w-8" />
            <Skeleton className="h-3 w-24 rounded-pill" />
          </div>
        </div>
        <SkeletonCircle className="h-11 w-11" />
      </div>
      <div className="mt-3 flex justify-end">
        <Skeleton className="h-6 w-24 rounded-pill" />
      </div>
    </div>
  );
}
