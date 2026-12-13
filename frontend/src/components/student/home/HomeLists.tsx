/** Student Home, middle: My Tasks (today / upcoming / overdue) and the next 7 days. */
import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, ListChecks } from "lucide-react";
import { Link } from "react-router-dom";

import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip, type StatusChipTone } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { DURATION, EASE_OUT } from "@/lib/motion";
import type { HomeTask, TaskRange, UpcomingItem, UpcomingKind } from "@/lib/student/home";
import { subjectDot } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";
const addDays = (iso: string, n: number) => isoDay(shift(parseIsoDay(iso), { days: n }));
const dayDiff = (from: string, to: string) => Math.round((parseIsoDay(to).getTime() - parseIsoDay(from).getTime()) / 86_400_000);

function SeeAll({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className={cn("inline-flex min-h-11 items-center gap-1 rounded-control px-1 text-sm font-semibold text-primary hover:underline", focusRing)}>
      {label} <ArrowRight aria-hidden className="h-4 w-4" />
    </Link>
  );
}

/* ── My Tasks ─────────────────────────────────────────────────────────── */

function useDueChip() {
  const format = useFormat();
  return (t: HomeTask, today: string): { tone: StatusChipTone; label: string } => {
    if (t.status === "waiting") return { tone: "neutral", label: "Waiting for parent" };
    if (t.status === "returned") return { tone: "warning", label: "Returned · redo" };
    const day = t.due.slice(0, 10);
    const gap = dayDiff(today, day);
    if (t.status === "overdue") return { tone: "danger", label: gap === -1 ? "Overdue 1 day" : `Overdue ${-gap} days` };
    const time = t.due.length > 10 ? format.time(t.due) : null;
    if (gap === 0) return { tone: "warning", label: time ? `Due today ${time}` : "Due today" };
    if (t.kind === "revision") return { tone: "info", label: gap === 1 ? "Test tomorrow" : `Test ${format.date(day, { style: "weekday" })}` };
    if (gap === 1) return { tone: "success", label: "Tomorrow" };
    return { tone: "neutral", label: format.date(day, { style: "weekdayDay", compact: true }) };
  };
}

export interface MyTasksCardProps {
  tasks: Record<TaskRange, HomeTask[]>;
  today: string;
  onComplete: (task: HomeTask) => void;
  /** Junior mode: homework only. */
  homeworkOnly?: boolean;
}

const MAX_ROWS = 5;

export function MyTasksCard({ tasks, today, onComplete, homeworkOnly }: MyTasksCardProps) {
  const pick = (list: HomeTask[]) => (homeworkOnly ? list.filter((t) => t.kind === "homework") : list);
  const lists = { today: pick(tasks.today), upcoming: pick(tasks.upcoming), overdue: pick(tasks.overdue) };
  const [range, setRange] = useState<TaskRange>(lists.today.length || !lists.overdue.length ? "today" : "overdue");
  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const dueChip = useDueChip();
  const reduce = useReducedMotion();
  const shown = lists[range].filter((t) => !leaving.has(t.id));
  const more = shown.length - MAX_ROWS;

  const tick = (t: HomeTask) => {
    setLeaving((s) => new Set(s).add(t.id));
    onComplete(t);
  };

  return (
    <Card as="section" title="My Tasks" icon={ListChecks} actions={<SeeAll to="/student/homework" label="See all" />} className="h-full" bodyClassName="flex flex-col">
      <SegmentedControl
        ariaLabel="Which tasks"
        value={range}
        onChange={setRange}
        variant="pills"
        options={[
          { value: "today", label: "Today", count: lists.today.length },
          { value: "upcoming", label: "Upcoming", count: lists.upcoming.length },
          { value: "overdue", label: "Overdue", count: lists.overdue.length, tone: lists.overdue.length ? "danger" : undefined },
        ]}
      />
      <ul className="mt-3 divide-y divide-border/50" aria-label={`${range} tasks`}>
        <AnimatePresence initial={false}>
          {shown.slice(0, MAX_ROWS).map((t) => {
            const chip = dueChip(t, today);
            return (
              <motion.li key={t.id} layout={!reduce} exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }} className="overflow-hidden">
                <div className="flex items-stretch gap-3 py-3">
                  {t.selfMark ? (
                    <button type="button" onClick={() => tick(t)} aria-label={`Mark "${t.title}" as done`} className={cn("group -my-1 grid w-8 shrink-0 place-items-center self-center rounded-pill", focusRing)}>
                      <span aria-hidden className="grid h-6 w-6 place-items-center rounded-pill border-2 border-border text-transparent transition-colors duration-normal group-hover:border-primary group-hover:bg-primary-soft group-hover:text-primary">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  ) : (
                    <span aria-hidden className="grid w-8 shrink-0 place-items-center self-center">
                      <span className="h-6 w-6 rounded-pill border-2 border-border/70" />
                    </span>
                  )}
                  <span aria-hidden className={cn("w-1 shrink-0 rounded-pill", t.subject ? subjectDot(t.subject.colorIndex) : "bg-border")} />
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
                    <span className="min-w-[9rem] flex-1">
                      <span className="block text-sm font-semibold leading-snug text-fg">{t.title}</span>
                      <span className="mt-0.5 block truncate text-xs text-fg-muted">{[t.subject?.name, t.typeLabel].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <StatusChip tone={chip.tone} size="sm">
                        {chip.label}
                      </StatusChip>
                      {t.action && (
                        <Link to={t.action.to} className={cn("inline-flex min-h-9 items-center rounded-pill px-4 text-sm font-semibold transition-colors duration-normal", t.action.label === "Submit" ? "bg-primary text-primary-foreground hover:bg-primary-dark" : "border border-border bg-surface text-fg hover:bg-muted", focusRing)}>
                          {t.action.label}
                          <span className="sr-only">: {t.title}</span>
                        </Link>
                      )}
                    </span>
                  </div>
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      {shown.length === 0 && (
        <div className="grid flex-1 place-items-center py-8 text-center">
          <p className="text-sm font-medium text-fg">{range === "today" ? "Nothing due today 🎉" : range === "overdue" ? "Nothing overdue. Nice work!" : "Nothing coming up yet."}</p>
        </div>
      )}
      {more > 0 && <SeeAll to={range === "overdue" ? "/student/homework?tab=todo" : "/student/homework"} label={`${more} more`} />}
      <TasksSummary lists={lists} range={range} onPick={setRange} />
    </Card>
  );
}

/* ── Upcoming · next 7 days ───────────────────────────────────────────── */

const KIND: Record<UpcomingKind, { dot: string; row: string; label: string }> = {
  test: { dot: "bg-success", row: "bg-success-soft/60", label: "Test" },
  exam: { dot: "bg-warning", row: "bg-warning-soft/60", label: "Exam" },
  event: { dot: "bg-info", row: "bg-info-soft/60", label: "Event" },
  holiday: { dot: "bg-attendance-holiday", row: "bg-surface-muted", label: "Holiday" },
  meeting: { dot: "bg-accent-violet", row: "bg-accent-violet-soft/60", label: "Meeting" },
};

export interface UpcomingCardProps {
  /** Items from `today` for 4 weeks (the arrows page through them a week at a time). */
  items: UpcomingItem[];
  today: string;
  /** Junior mode: events and holidays only. */
  simple?: boolean;
}

/** A 7-day strip (today filled, dots on busy days, holidays muted) and the items below; tap a day to see only it. */
export function UpcomingCard({ items, today, simple }: UpcomingCardProps) {
  const format = useFormat();
  const [week, setWeek] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const start = addDays(today, week * 7);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(start, i)), [start]);
  const end = days[6];
  const all = (simple ? items.filter((x) => x.kind === "event" || x.kind === "holiday") : items).filter((x) => x.date <= end && x.end >= start);
  const off = new Set(all.filter((x) => x.kind === "holiday").flatMap((x) => days.filter((d) => d >= x.date && d <= x.end)));
  const busy = new Set(all.filter((x) => x.kind !== "holiday").map((x) => x.date));
  const list = picked ? all.filter((x) => picked >= x.date && picked <= x.end) : all;
  const go = (by: number) => {
    setWeek((w) => Math.min(3, Math.max(0, w + by)));
    setPicked(null);
  };
  const arrow = (dir: -1 | 1) => (
    <button type="button" onClick={() => go(dir)} disabled={dir < 0 ? week === 0 : week === 3} aria-label={dir < 0 ? "Previous week" : "Next week"} className={cn("grid h-9 w-9 place-items-center rounded-pill border border-border bg-surface text-fg shadow-card transition-colors duration-normal hover:bg-muted disabled:opacity-40 disabled:shadow-none", focusRing)}>
      {dir < 0 ? <ChevronLeft aria-hidden className="h-4 w-4" /> : <ChevronRight aria-hidden className="h-4 w-4" />}
    </button>
  );

  return (
    <Card
      as="section"
      title={
        <span>
          Upcoming <span className="font-normal text-fg-muted">· {week === 0 ? "next 7 days" : `week ${week + 1}`}</span>
        </span>
      }
      icon={CalendarDays}
      className="h-full"
      bodyClassName="flex flex-col"
      actions={
        <span className="flex gap-1.5">
          {arrow(-1)}
          {arrow(1)}
        </span>
      }
    >
      <p className="text-lg font-semibold text-fg">{format.month(start.slice(0, 7), { style: "monthYearLong" })}</p>
      <div role="group" aria-label="Days" className="mt-2 grid grid-cols-7 text-center">
        {days.map((d) => {
          const on = picked === d;
          const isToday = d === today && !picked;
          const holiday = off.has(d);
          return (
            <button
              key={d}
              type="button"
              onClick={() => setPicked(on ? null : d)}
              aria-pressed={on}
              aria-label={`${format.date(d, { style: "weekdayDay" })}${holiday ? ", holiday" : busy.has(d) ? ", has items" : ""}`}
              className={cn("flex min-h-[4.5rem] flex-col items-center gap-1.5 rounded-tile py-1", focusRing)}
            >
              <span className="text-xs font-medium text-fg-muted">{format.date(d, { style: "weekday" })}</span>
              <span
                className={cn(
                  "grid h-10 w-10 place-items-center rounded-pill text-base font-semibold tabular-nums transition-colors duration-normal",
                  on || isToday ? "bg-primary text-primary-foreground shadow-card" : holiday ? "text-fg-muted/70 hover:bg-muted" : "text-fg hover:bg-muted",
                )}
              >
                {format.date(d, { style: "day", compact: true })}
              </span>
              <span aria-hidden className={cn("h-1.5 w-1.5 rounded-pill", busy.has(d) ? "bg-primary" : "bg-transparent")} />
            </button>
          );
        })}
      </div>
      <ul className="mt-2 space-y-2">
        {list.slice(0, 4).map((x) => (
          <li key={x.id}>
            <Link to={x.to} className={cn("flex min-h-[3.25rem] items-center gap-3 rounded-tile px-3.5 py-2 transition-colors duration-normal hover:bg-muted", KIND[x.kind].row, focusRing)}>
              <span aria-hidden className={cn("h-2.5 w-2.5 shrink-0 rounded-pill", KIND[x.kind].dot)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-fg">{x.title}</span>
                <span className="block truncate text-xs text-fg-muted">
                  {[KIND[x.kind].label, x.date === today ? "Today" : format.date(x.date, { style: "weekdayDay", compact: true }), x.time ? format.slot(x.time) : null, x.detail].filter(Boolean).join(" · ")}
                </span>
              </span>
              <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-fg-muted" />
            </Link>
          </li>
        ))}
      </ul>
      {list.length === 0 && <p className="grid flex-1 place-items-center py-6 text-center text-sm text-fg-muted">{picked ? "Nothing on this day." : "Nothing planned this week."}</p>}
      <div className="mt-auto flex justify-end pt-2">
        <SeeAll to="/student/notices?tab=calendar" label="View full calendar" />
      </div>
    </Card>
  );
}

/** The other lists at a glance, pinned to the card's foot so a short list never leaves a blank card. */
function TasksSummary({ lists, range, onPick }: { lists: Record<TaskRange, HomeTask[]>; range: TaskRange; onPick: (r: TaskRange) => void }) {
  const others = (["today", "upcoming", "overdue"] as const).filter((r) => r !== range && lists[r].length > 0);
  if (!others.length) return null;
  const words: Record<TaskRange, string> = { today: "due today", upcoming: "coming up", overdue: "overdue" };
  return (
    <div className="mt-auto pt-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-tile bg-surface-muted px-4 py-3 text-sm">
        {others.map((r) => (
          <button key={r} type="button" onClick={() => onPick(r)} className={cn("inline-flex items-center gap-2 rounded-pill font-medium text-fg-muted transition-colors duration-normal hover:text-fg", focusRing)}>
            <span aria-hidden className={cn("h-2 w-2 rounded-pill", r === "overdue" ? "bg-danger" : r === "today" ? "bg-warning" : "bg-primary")} />
            <span className="tabular-nums font-semibold text-fg">{lists[r].length}</span> {words[r]}
          </button>
        ))}
      </div>
    </div>
  );
}
