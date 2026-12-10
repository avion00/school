/**
 * Timetable › Master View side panel: room usage, the day's conflicts (click
 * to focus the cell) and a short summary.
 */
import { AlertTriangle, ArrowRight, Building2, CalendarClock, CheckCircle2, DoorOpen, Repeat2, Timer, UserX } from "lucide-react";
import { Link } from "react-router-dom";

import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { cn } from "@/lib/utils";
import type { Conflict, MasterGrid, RoomUsage } from "@/types/timetable";

const CONFLICT_ICON: Partial<Record<Conflict["type"], typeof AlertTriangle>> = {
  "teacher-clash": UserX,
  "room-clash": DoorOpen,
  "class-clash": AlertTriangle,
  unavailable: CalendarClock,
  "over-limit": Timer,
};
const CONFLICT_LABEL: Partial<Record<Conflict["type"], string>> = {
  "teacher-clash": "Teacher clash",
  "room-clash": "Room clash",
  "class-clash": "Class clash",
  unavailable: "Unavailable",
  "over-limit": "Over limit",
};

export function RoomUsageCard({ usage, loading, onPick }: { usage: RoomUsage[] | undefined; loading: boolean; onPick: (roomName: string) => void }) {
  const list = (usage ?? []).filter((u) => u.room.type !== "classroom").slice(0, 8);
  return (
    <Card title="Room Usage" icon={Building2} subtitle="Teaching periods used this day">
      {loading ? (
        <Skeleton className="h-40 w-full rounded-tile" />
      ) : !list.length ? (
        <p className="py-4 text-center text-sm text-fg-muted">No special rooms in use.</p>
      ) : (
        <ul className="-mx-2 space-y-0.5">
          {list.map((u) => (
            <li key={u.room.id}>
              <button
                type="button"
                onClick={() => onPick(u.room.name)}
                className="w-full rounded-[0.625rem] px-2 py-2 text-left transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                aria-label={`${u.room.name}: ${u.pct}% used (${u.used} of ${u.total} periods). Show it`}
              >
                <span className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-medium text-fg">{u.room.name}</span>
                  <span className="shrink-0 tabular-nums text-xs text-fg-muted">
                    {u.used}/{u.total} · <span className="font-semibold text-fg">{u.pct}%</span>
                  </span>
                </span>
                <ProgressBar value={u.pct} label={`${u.room.name} ${u.pct}% used`} tone={u.pct >= 90 ? "warning" : "brand"} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function ConflictsCard({ conflicts, loading, onFocus, id }: { conflicts: Conflict[]; loading: boolean; onFocus: (c: Conflict) => void; id?: string }) {
  const errors = conflicts.filter((c) => c.severity === "error").length;
  return (
    <Card
      id={id}
      title="Conflicts"
      icon={AlertTriangle}
      subtitle={conflicts.length ? `${errors} to fix · ${conflicts.length - errors} to review` : "Nothing clashes this day"}
      actions={conflicts.length ? <StatusChip tone={errors ? "danger" : "warning"}>{conflicts.length}</StatusChip> : undefined}
    >
      {loading ? (
        <Skeleton className="h-28 w-full rounded-tile" />
      ) : !conflicts.length ? (
        <EmptyState compact icon={CheckCircle2} title="All clear ✓" description="No clashes, unavailable teachers or overloaded days." />
      ) : (
        <ul className="-mx-2 space-y-1">
          {conflicts.map((c) => {
            const Icon = CONFLICT_ICON[c.type] ?? AlertTriangle;
            const clickable = c.lessonIds.length > 0;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  disabled={!clickable}
                  onClick={() => onFocus(c)}
                  className="flex w-full items-start gap-3 rounded-[0.625rem] px-2 py-2 text-left transition-colors duration-fast enabled:hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <span className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-pill", c.severity === "error" ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning")}>
                    <Icon className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm leading-snug text-fg">{c.message}.</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5">
                      <StatusChip tone={c.severity === "error" ? "danger" : "warning"} size="sm">
                        {CONFLICT_LABEL[c.type] ?? "Rule"}
                      </StatusChip>
                      {clickable && <span className="text-2xs text-fg-muted">Show in grid</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export function SummaryCard({ grid, adjustmentsHref }: { grid: MasterGrid | null; adjustmentsHref: string }) {
  const items = grid
    ? [
        { label: "Teaching periods", value: grid.summary.teaching },
        { label: "Free class periods", value: grid.summary.free },
      ]
    : [];
  return (
    <Card title="Summary" icon={Repeat2}>
      {!grid ? (
        <Skeleton className="h-24 w-full rounded-tile" />
      ) : (
        <dl className="space-y-3 text-sm">
          {items.map((x) => (
            <div key={x.label} className="flex items-center justify-between">
              <dt className="text-fg-muted">{x.label}</dt>
              <dd className="font-semibold tabular-nums text-fg">{x.value}</dd>
            </div>
          ))}
          <div className="flex items-center justify-between">
            <dt className="text-fg-muted">Substitutions</dt>
            <dd>
              <Link to={adjustmentsHref} className="inline-flex items-center gap-1 font-semibold tabular-nums text-primary hover:underline">
                {grid.summary.substitutions}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </dd>
          </div>
        </dl>
      )}
    </Card>
  );
}
