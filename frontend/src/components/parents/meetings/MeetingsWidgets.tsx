import { Fragment, useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, CheckCircle2, Inbox } from "lucide-react";

import { LiveDot } from "@/components/live/Live";
import { MODE, STATUS } from "@/components/parents/meetings/meetingMeta";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CalendarStrip } from "@/components/ui/CalendarStrip";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { successCollapse } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { MeetingFollowUp, MeetingMode, MeetingRow, PtmDaySummary } from "@/types/meetings";

const dayOf = (iso: string) => new Date(`${iso}T12:00:00`);
const addDays = (iso: string, n: number) => {
  const d = dayOf(iso);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function ModeChip({ mode, className }: { mode: MeetingMode; className?: string }) {
  const m = MODE[mode];
  return (
    <StatusChip tone={m.online ? "info" : "neutral"} className={cn("gap-1.5", className)}>
      <m.icon className="h-3.5 w-3.5" aria-hidden />
      {m.label}
    </StatusChip>
  );
}

/** Child chips: "Aarav · 8A". */
export function ChildChips({ row }: { row: Pick<MeetingRow, "children"> }) {
  return (
    <>
      {row.children.map((c) => (
        <StatusChip key={c.id} tone="brand" size="sm">
          {c.firstName}
          {c.label ? ` · ${c.label}` : ""}
        </StatusChip>
      ))}
    </>
  );
}

/* ── Schedule ── */

function MeetingLine({ row, onOpen }: { row: MeetingRow; onOpen: (id: string) => void }) {
  const format = useFormat();
  const parent = row.parents[0];
  const live = row.status === "live";
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(row.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(row.id);
        }
      }}
      aria-label={`Open meeting with ${row.parents.map((p) => p.name).join(", ")}`}
      className={cn(
        "grid cursor-pointer grid-cols-[5.5rem_1fr] items-center gap-3 rounded-tile border px-3 py-3 transition-colors duration-fast ease-out sm:grid-cols-[6.5rem_1fr_auto]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
        live ? "border-success/40 bg-success-soft/40" : "border-border/60 hover:bg-surface-muted",
        (row.status === "done" || row.status === "no-show") && "opacity-75",
      )}
    >
      <p className="text-xs font-medium tabular text-fg-muted">
        <span className="block text-sm font-semibold text-fg">{format.time(row.start.slice(11, 16))}</span>
        {format.time(row.end.slice(11, 16))}
      </p>
      <div className="flex min-w-0 items-center gap-3">
        <PersonAvatar name={parent?.name ?? "Parent"} src={parent?.photo ?? undefined} size="sm" />
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate text-sm font-semibold text-fg">
              {parent?.name}
              {row.parents.length > 1 && ` +${row.parents.length - 1}`}
            </span>
            <ChildChips row={row} />
          </p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-muted">
            <span className="truncate">with {row.staff.map((s) => s.name).join(", ") || "—"}</span>
            <ModeChip mode={row.mode} className="sm:hidden" />
          </p>
        </div>
      </div>
      <div className="col-span-2 flex items-center justify-end gap-2 sm:col-span-1">
        <ModeChip mode={row.mode} className="hidden sm:inline-flex" />
        {live ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
              <LiveDot size="xs" />
              Live
            </span>
            {row.link ? (
              <Button
                size="sm"
                shape="pill"
                onClick={(e) => {
                  e.stopPropagation();
                  window.open(row.link, "_blank", "noopener,noreferrer");
                }}
              >
                Join
              </Button>
            ) : (
              <Button size="sm" shape="pill" variant="outline">
                Open
              </Button>
            )}
          </>
        ) : row.status === "upcoming" ? (
          <>
            {!row.confirmed && <StatusChip tone="warning">Not confirmed</StatusChip>}
            <Button size="sm" shape="pill" variant="outline">
              Open
            </Button>
          </>
        ) : (
          <StatusChip tone={STATUS[row.status].tone}>{STATUS[row.status].label}</StatusChip>
        )}
      </div>
    </div>
  );
}

function NowLine({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2" aria-label={`Now, ${label}`}>
      <span className="rounded-pill bg-danger px-2 py-0.5 text-xs font-semibold text-destructive-foreground">Now</span>
      <span aria-hidden className="h-px flex-1 bg-danger" />
    </div>
  );
}

export function ScheduleCard({
  range,
  date,
  today,
  now,
  rows,
  weekRows,
  loading,
  error,
  onRange,
  onDate,
  onOpen,
  onSchedule,
}: {
  range: "day" | "week";
  date: string;
  today: string;
  now: string;
  rows: MeetingRow[];
  weekRows: MeetingRow[];
  loading: boolean;
  error?: { onRetry: () => void };
  onRange: (r: "day" | "week") => void;
  onDate: (d: string) => void;
  onOpen: (id: string) => void;
  onSchedule: () => void;
}) {
  const format = useFormat();
  const weekStart = addDays(date, -dayOf(date).getDay());
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => dayOf(addDays(weekStart, i))), [weekStart]);
  const marked = useMemo(() => [...new Set(weekRows.map((r) => r.start.slice(0, 10)))], [weekRows]);
  const nowIndex = date === today && range === "day" ? rows.findIndex((r) => r.start > now) : -2;
  const groups = useMemo(() => {
    if (range === "day") return [{ date, rows }];
    const map = new Map<string, MeetingRow[]>();
    for (const r of rows) map.set(r.start.slice(0, 10), [...(map.get(r.start.slice(0, 10)) ?? []), r]);
    return [...map.entries()].map(([d, list]) => ({ date: d, rows: list }));
  }, [range, date, rows]);

  return (
    <Card
      title="Schedule"
      subtitle={range === "day" ? format.date(date, { style: "weekdayDate" }) : `Week of ${format.date(weekStart, { style: "dayMonth" })}`}
      wrapHeader
      actions={
        <SegmentedControl
          options={[
            { value: "day", label: "Today" },
            { value: "week", label: "Week" },
          ]}
          value={range}
          onChange={(v) => {
            onRange(v as "day" | "week");
            if (v === "day" && range === "week") onDate(today);
          }}
          ariaLabel="Schedule range"
        />
      }
      bodyClassName="space-y-4"
    >
      <CalendarStrip days={days} selected={date} onSelect={onDate} markedDays={marked} />
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-tile" />
          ))}
        </div>
      ) : error ? (
        <ErrorState compact title="Couldn't load the schedule" onRetry={error.onRetry} />
      ) : rows.length === 0 ? (
        <EmptyState
          compact
          icon={CalendarDays}
          title={range === "day" ? "No meetings on this day" : "No meetings this week"}
          description="Schedule one and the parent gets the invite straight away."
          action={
            <Button size="sm" shape="pill" onClick={onSchedule}>
              Schedule Meeting
            </Button>
          }
        />
      ) : (
        <Stagger key={`${range}-${date}`} className="space-y-4">
          {groups.map((g) => (
            <div key={g.date} className="space-y-2">
              {range === "week" && <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{format.date(g.date, { style: "weekdayDay" })}</p>}
              {g.rows.map((r, i) => (
                <Fragment key={r.id}>
                  {range === "day" && i === nowIndex && <NowLine label={format.time(now.slice(11, 16))} />}
                  <StaggerItem>
                    <MeetingLine row={r} onOpen={onOpen} />
                  </StaggerItem>
                </Fragment>
              ))}
              {range === "day" && nowIndex === -1 && <NowLine label={format.time(now.slice(11, 16))} />}
            </div>
          ))}
        </Stagger>
      )}
    </Card>
  );
}

/* ── Next PTM Day ── */

export function PtmCard({ ptm, onOpen }: { ptm: PtmDaySummary | null; onOpen: () => void }) {
  const format = useFormat();
  if (!ptm)
    return (
      <Card title="Next PTM Day" className="h-full">
        <EmptyState compact icon={CalendarDays} title="No PTM day planned" description="Add one in the school calendar." />
      </Card>
    );
  const pct = ptm.total ? Math.round((ptm.booked / ptm.total) * 100) : 0;
  return (
    <Card title="Next PTM Day" className="h-full" bodyClassName="flex flex-1 flex-col gap-4">
      <div>
        <p className="text-title font-semibold tracking-tight text-fg">{format.date(ptm.date, { style: "weekdayDay" })}</p>
        <p className="text-sm text-fg-muted">
          {ptm.classes} · {format.number(ptm.teachers)} teachers
        </p>
      </div>
      <div className="space-y-1.5">
        <ProgressBar value={ptm.booked} max={ptm.total} tone={pct >= 90 ? "warning" : "brand"} label={`${ptm.booked} of ${ptm.total} slots booked`} />
        <p className="text-sm text-fg-muted tabular">
          <span className="font-semibold text-fg">
            {format.number(ptm.booked)} / {format.number(ptm.total)}
          </span>{" "}
          slots booked
        </p>
        <p className="text-xs text-fg-muted">{format.number(ptm.total - ptm.booked)} slots still open · parents book in the app</p>
      </div>
      <Button variant="outline" shape="pill" className="mt-auto self-start" onClick={onOpen}>
        Open planner
      </Button>
    </Card>
  );
}

/* ── Requests from Parents ── */

export function RequestsCard({ rows, busyId, onConfirm, onOpen }: { rows: MeetingRow[]; busyId: string | null; onConfirm: (id: string) => void; onOpen: (id: string) => void }) {
  const format = useFormat();
  return (
    <Card title="Requests from Parents" subtitle={rows.length ? `${rows.length} waiting` : undefined} className="h-full" bodyClassName="flex-1">
      {rows.length === 0 ? (
        <EmptyState compact icon={Inbox} title="No requests waiting" description="When a parent asks for a meeting, it shows here." />
      ) : (
        <ul className="divide-y divide-border/60">
          <AnimatePresence initial={false}>
            {rows.map((r) => (
              <motion.li key={r.id} layout variants={successCollapse} exit="exit" className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <PersonAvatar name={r.parents[0]?.name ?? "Parent"} src={r.parents[0]?.photo ?? undefined} size="sm" />
                <button type="button" onClick={() => onOpen(r.id)} className="min-w-0 flex-1 space-y-1 text-left">
                  <p className="truncate text-sm font-medium text-fg hover:text-primary">{r.parents[0]?.name}</p>
                  <p className="truncate text-xs text-fg-muted" title={r.topic}>
                    {r.topic || r.children.map((c) => `${c.firstName} · ${c.label}`).join(", ")}
                  </p>
                  <StatusChip tone="neutral" size="sm">
                    {format.date(r.start.slice(0, 10), { style: "weekdayDay" })} · {format.time(r.start.slice(11, 16))}
                  </StatusChip>
                </button>
                <Button size="sm" shape="pill" variant="soft" disabled={busyId === r.id} onClick={() => onConfirm(r.id)}>
                  Confirm
                </Button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </Card>
  );
}

/* ── Follow-ups Due ── */

export function FollowUpsCard({ items, today, onComplete }: { items: MeetingFollowUp[]; today: string; onComplete: (id: string) => void }) {
  const format = useFormat();
  const due = (d: string) => (d < today ? { label: "Overdue", tone: "danger" as const } : d === today ? { label: "Today", tone: "warning" as const } : d === addDays(today, 1) ? { label: "Tomorrow", tone: "info" as const } : { label: format.date(d, { style: "weekdayDay" }), tone: "neutral" as const });
  return (
    <Card title="Follow-ups Due" subtitle={items.length ? `${items.length} open` : undefined} className="h-full" bodyClassName="flex-1">
      {items.length === 0 ? (
        <EmptyState compact icon={CheckCircle2} title="All caught up" description="Follow-ups from meetings show here." />
      ) : (
        <ul className="space-y-1">
          <AnimatePresence initial={false}>
            {items.map((f) => {
              const d = due(f.due);
              return (
                <motion.li key={f.id} layout variants={successCollapse} exit="exit">
                  <label className="flex cursor-pointer items-start gap-3 rounded-control px-2 py-2 hover:bg-surface-muted">
                    <Checkbox className="mt-0.5" checked={false} onCheckedChange={() => onComplete(f.id)} aria-label={`Mark done: ${f.text}`} />
                    <span className="min-w-0 flex-1 text-sm text-fg">{f.text}</span>
                    <StatusChip tone={d.tone} className="shrink-0">
                      {d.label}
                    </StatusChip>
                  </label>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </Card>
  );
}
