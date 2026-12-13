/**
 * Homework list pieces (images 1 and 4): the stat cards, one row, the
 * grouped list, This Week, By Subject, the on-time streak and the quick
 * submit sheet behind the camera button.
 */
import { motion, useReducedMotion } from "framer-motion";
import { AlertCircle, BarChart3, CalendarCheck2, Camera, CheckCircle2, ChevronLeft, ChevronRight, CircleCheck, Clock, CloudUpload, Paperclip, PenLine, RotateCcw, Trophy } from "lucide-react";
import { Link } from "react-router-dom";

import { RingChart } from "@/components/charts/RingChart";
import { CountUp } from "@/components/ui/CountUp";
import { Drawer } from "@/components/ui/drawer";
import { KpiCard } from "@/components/ui/KpiCard";
import { Card } from "@/components/ui/card";
import { StatusChip, type ChipTone } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { daysUntil, SUBMISSION_HINT, type HomeworkGroup, type HomeworkStats } from "@/lib/student/homework";
import { subjectIcon } from "@/lib/student/subjectIcon";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { subjectDot } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";
import type { MyHomework } from "@/types/homework";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

/* ── Stat cards ───────────────────────────────────────────────────────── */

const inlineChip = "inline-flex items-center whitespace-nowrap rounded-pill px-2.5 py-1 text-xs font-semibold sm:px-3 sm:text-sm";

export function HomeworkStatCards({ stats, junior }: { stats: HomeworkStats; junior?: boolean }) {
  const figure = (n: number, tone?: string) => <span className={cn("text-kpi font-semibold leading-none tracking-tight tabular-nums", tone)}><CountUp value={n} /></span>;
  return (
    <div className={cn("grid grid-cols-2 gap-grid", junior ? "lg:grid-cols-3" : "lg:grid-cols-4")}>
      <KpiCard
        label="To do"
        icon={PenLine}
        highlighted
        headerAside={<PenLine aria-hidden className="hidden h-7 w-7 opacity-40 sm:block" />}
        body={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {figure(stats.toDo)}
            {stats.dueToday > 0 && <span className={cn(inlineChip, "bg-primary-foreground text-primary")}>{stats.dueToday} due today</span>}
          </div>
        }
      />
      <KpiCard
        label="Overdue"
        icon={AlertCircle}
        headerAside={<Clock aria-hidden className="hidden h-7 w-7 text-fg-muted/40 sm:block" />}
        body={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {figure(stats.overdue, stats.overdue ? "text-danger" : "text-fg")}
            {stats.overdue === 0 && <span className={cn(inlineChip, "bg-success-soft text-success")}>All on track</span>}
          </div>
        }
      />
      <KpiCard
        label="Submitted"
        icon={CheckCircle2}
        headerAside={<CloudUpload aria-hidden className="hidden h-7 w-7 text-fg-muted/40 sm:block" />}
        body={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {figure(stats.submitted)}
            {stats.submitted > 0 && <span className={cn(inlineChip, "bg-success-soft text-success")}>waiting<span className="hidden sm:inline">&nbsp;for check</span></span>}
          </div>
        }
      />
      {!junior && (
        <KpiCard
          label="On-time rate"
          wrapLabel
          icon={BarChart3}
          body={
            <div className="flex items-center justify-between gap-3">
              {stats.onTimePct === null ? <span className="text-kpi font-semibold leading-none text-fg-muted">—</span> : <span className="text-kpi font-semibold leading-none tracking-tight tabular-nums"><CountUp value={stats.onTimePct} />%</span>}
              {stats.onTimePct !== null && <RingChart value={stats.onTimePct} label={`${stats.onTimePct}% handed in on time`} tone="brand" size="sm" thickness={5} className="hidden h-16 w-16 sm:block" />}
            </div>
          }
        />
      )}
    </div>
  );
}

/* ── One row ──────────────────────────────────────────────────────────── */

interface RowStatus {
  chip: { text: string; tone: ChipTone; icon?: typeof Clock; outline?: boolean } | null;
  hint: string | null;
  action: { label: string; primary: boolean } | null;
}

function useRowStatus() {
  const format = useFormat();
  return (x: MyHomework, now: Date): RowStatus => {
    const hw = x.homework;
    const d = daysUntil(hw.dueAt, now);
    const when = d === 0 ? `Due today ${format.time(hw.dueAt)}` : d === 1 ? "Tomorrow" : format.date(hw.dueAt, { style: "weekdayDay" });
    switch (x.state) {
      case "late-open": {
        const late = Math.max(1, -d);
        return { chip: { text: `Overdue ${late} ${late === 1 ? "day" : "days"}`, tone: "danger" }, hint: hw.lateUntil ? `Late submission open until ${format.date(hw.lateUntil, { style: "weekday" })}` : "Late submission open", action: { label: "Submit", primary: true } };
      }
      case "overdue":
      case "closed":
        return { chip: { text: "Submission closed", tone: "neutral" }, hint: `Was due ${format.date(hw.dueAt, { style: "weekdayDay" })}`, action: { label: "Open", primary: false } };
      case "due-today":
        return { chip: { text: when, tone: "warning" }, hint: null, action: { label: "Submit", primary: true } };
      case "to-do":
        return { chip: { text: when, tone: "neutral" }, hint: null, action: { label: "Open", primary: false } };
      case "returned":
        return { chip: { text: "Redo", tone: "danger", icon: RotateCcw, outline: true }, hint: d >= 0 ? `Send again by ${d === 0 ? "today" : d === 1 ? "tomorrow" : format.date(hw.dueAt, { style: "weekdayDay" })}` : null, action: { label: "Resubmit", primary: false } };
      case "submitted":
        return { chip: { text: "Submitted · waiting for check", tone: "info", icon: CloudUpload }, hint: x.submission?.submittedAt ? `Sent ${format.relative(x.submission.submittedAt, { short: true })}` : null, action: { label: "View", primary: false } };
      case "late":
        return { chip: { text: "Submitted late · waiting", tone: "orange", icon: CloudUpload }, hint: x.submission?.submittedAt ? `Sent ${format.relative(x.submission.submittedAt, { short: true })}` : null, action: { label: "View", primary: false } };
      case "checked": {
        const m = x.submission?.marks;
        const marked = m !== null && m !== undefined && hw.maxMarks;
        return { chip: { text: marked ? `${m}/${hw.maxMarks}` : "Checked", tone: "success", icon: CircleCheck }, hint: x.submission?.checkedAt ? `Checked ${format.date(x.submission.checkedAt, { style: "weekdayDay" })}` : null, action: { label: "View", primary: false } };
      }
    }
  };
}

/** One homework: subject colour bar and chip, title, subject · teacher · how to hand in, due chip, action. */
export function HomeworkRow({ item, now, junior }: { item: MyHomework; now: Date; junior?: boolean }) {
  const status = useRowStatus()(item, now);
  const hw = item.homework;
  const SubjectIcon = subjectIcon(item.subject.id);
  const hint = SUBMISSION_HINT[hw.submissionType];
  const HintIcon = hint.icon;
  const ChipIcon = status.chip?.icon;
  const label = [item.subject.name, hw.title, status.chip?.text, status.hint].filter(Boolean).join(". ");
  return (
    <Link
      to={`/student/homework/${hw.id}`}
      aria-label={label}
      className={cn("group flex items-stretch gap-3 rounded-tile px-3 py-3 transition-colors duration-normal hover:bg-surface-muted/70 sm:gap-4 sm:px-4", focusRing)}
    >
      <span aria-hidden className={cn("w-1 shrink-0 rounded-pill", subjectDot(item.subject.colorIndex))} />
      <span className="hidden w-36 shrink-0 items-center md:flex">
        <span className="inline-flex max-w-full items-center gap-2 rounded-pill bg-surface-muted px-3 py-1.5 text-sm font-medium text-fg">
          <SubjectIcon aria-hidden className="h-4 w-4 shrink-0 text-fg-muted" />
          <span className="truncate">{item.subject.name}</span>
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col justify-center gap-2 lg:flex-row lg:items-center lg:gap-4">
        <span className="min-w-0 flex-1">
          <span className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-fg-muted md:hidden">
            <SubjectIcon aria-hidden className="h-3.5 w-3.5" /> {item.subject.name}
          </span>
          <span className={cn("block font-semibold leading-snug text-fg", junior ? "text-lg" : "text-base")}>{hw.title}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm text-fg-muted">
            {hw.attachments.length > 0 && <Paperclip aria-label={`${hw.attachments.length} attachment${hw.attachments.length > 1 ? "s" : ""}`} className="h-3.5 w-3.5" />}
            <span>{item.subject.name}</span>
            {item.teacher && !junior && <span>· {item.teacher.name}</span>}
            <span aria-hidden>·</span>
            <HintIcon aria-hidden className="h-3.5 w-3.5" />
            <span>{hint.label}</span>
          </span>
        </span>
        <span className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 lg:flex-nowrap">
          <span className="flex flex-col items-start gap-1 lg:items-end">
            {status.chip && (
              <StatusChip tone={status.chip.tone} size="md" className={cn(status.chip.outline && "border border-danger/40 bg-surface")}>
                {ChipIcon && <ChipIcon aria-hidden className="h-3.5 w-3.5" />}
                {status.chip.text}
              </StatusChip>
            )}
            {status.hint && <span className="text-xs text-fg-muted">{status.hint}</span>}
          </span>
          {status.action && (
            <span
              aria-hidden
              className={cn(
                "ml-auto inline-flex min-h-10 min-w-[6.5rem] items-center justify-center rounded-pill px-5 text-sm font-semibold transition-colors duration-normal lg:ml-0",
                status.action.primary ? "bg-primary text-primary-foreground group-hover:bg-primary-dark" : "border border-border bg-surface text-fg group-hover:border-primary/40",
                junior && "min-h-12 text-base",
              )}
            >
              {status.action.label}
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}

/** The list, in groups with small grey headings. */
export function HomeworkGroups({ groups, now, junior, motionKey }: { groups: HomeworkGroup[]; now: Date; junior?: boolean; motionKey: string }) {
  const reduce = useReducedMotion();
  return (
    <Card className="p-2 sm:p-3">
      {/* A short cross-fade when the tab or filter changes; rows appear at once otherwise. */}
      <motion.div key={motionKey} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.fast }} className="space-y-1">
        {groups.map((g) => (
          <section key={g.id} aria-label={g.label || "Homework"}>
            {g.label && <h2 className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-fg-muted sm:px-4">{g.label}</h2>}
            <ul className="divide-y divide-border/50">
              {g.items.map((x) => (
                <li key={x.homework.id}>
                  <HomeworkRow item={x} now={now} junior={junior} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </motion.div>
    </Card>
  );
}

/* ── Right column ─────────────────────────────────────────────────────── */

/** This week's school days with a dot on each due day; picking a day filters the list. */
export function ThisWeekCard({ days, dots, today, selected, onSelect, onShift, canBack }: { days: string[]; dots: Map<string, number>; today: string; selected: string | null; onSelect: (day: string | null) => void; onShift: (by: number) => void; canBack: boolean }) {
  const format = useFormat();
  const due = days.reduce((n, d) => n + (dots.get(d) ?? 0), 0);
  const thisWeek = days.includes(today);
  const arrow = cn("grid h-9 w-9 place-items-center rounded-pill border border-border bg-surface text-fg transition-colors hover:bg-surface-muted disabled:opacity-40", focusRing);
  return (
    <Card
      as="section"
      title={thisWeek ? "This Week" : `Week of ${format.date(days[0], { style: "day" })} ${format.date(days[0], { style: "month" })}`}
      icon={CalendarCheck2}
      actions={
        <span className="flex gap-1.5">
          <button type="button" className={arrow} aria-label="Previous week" disabled={!canBack} onClick={() => onShift(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" className={arrow} aria-label="Next week" onClick={() => onShift(1)}>
            <ChevronRight className="h-4 w-4" />
          </button>
        </span>
      }
    >
      <div role="group" aria-label="Due days" className="grid grid-cols-6 gap-1">
        {days.map((d) => {
          const n = dots.get(d) ?? 0;
          const on = selected === d;
          const isToday = d === today;
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              aria-label={`${format.date(d, { style: "weekdayDate" })}: ${n ? `${n} due` : "nothing due"}`}
              onClick={() => onSelect(on ? null : d)}
              className={cn("flex min-h-[4.5rem] flex-col items-center gap-1 rounded-tile pt-1.5 transition-colors hover:bg-surface-muted", on && "bg-primary-soft", focusRing)}
            >
              <span className="text-xs text-fg-muted">{format.date(d, { style: "weekday" })}</span>
              <span className={cn("grid h-9 w-9 place-items-center rounded-pill text-base font-semibold tabular-nums", isToday ? "bg-primary text-primary-foreground" : "text-fg")}>{format.date(d, { style: "day" })}</span>
              <span aria-hidden className={cn("h-1.5 w-1.5 rounded-pill", n ? "bg-primary" : "bg-transparent")} />
            </button>
          );
        })}
      </div>
      <p className="mt-3 flex items-center gap-2 rounded-tile bg-primary-soft/60 px-4 py-2.5 text-sm font-medium text-fg">
        <span aria-hidden className="h-2 w-2 rounded-pill bg-primary" />
        {due ? `${due} due ${thisWeek ? "this week" : "that week"}` : `Nothing due ${thisWeek ? "this week" : "that week"}`}
        {selected && (
          <button type="button" onClick={() => onSelect(null)} className={cn("ml-auto rounded-control text-sm font-semibold text-primary hover:underline", focusRing)}>
            Show all
          </button>
        )}
      </p>
    </Card>
  );
}

/** Homework still to do per subject. */
export function BySubjectCard({ rows, onPick }: { rows: { subject: MyHomework["subject"]; count: number }[]; onPick: (subjectId: string) => void }) {
  const reduce = useReducedMotion();
  const top = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Card as="section" title="By Subject" icon={BarChart3}>
      {rows.length === 0 ? (
        <p className="py-2 text-sm text-fg-muted">Nothing left to do in any subject.</p>
      ) : (
        <ul className="space-y-1" aria-label="Homework to do per subject">
          {rows.map((r, i) => (
            <li key={r.subject.id}>
              <button type="button" onClick={() => onPick(r.subject.id)} className={cn("grid w-full grid-cols-[6.5rem_minmax(0,1fr)_1.5rem] items-center gap-3 rounded-control px-1 py-1.5 text-left text-sm hover:bg-surface-muted", focusRing)}>
                <span className="truncate text-fg-muted">{r.subject.name}</span>
                <span className="h-2.5 overflow-hidden rounded-pill bg-surface-muted">
                  <motion.span
                    className={cn("block h-full origin-left rounded-pill", i === 0 ? "bg-primary" : "bg-primary-mid")}
                    initial={reduce ? false : { scaleX: 0 }}
                    animate={{ scaleX: r.count / top }}
                    transition={{ duration: DURATION.slow, ease: EASE_OUT, delay: i * 0.05 }}
                  />
                </span>
                <span className="text-right font-semibold tabular-nums text-fg">{r.count}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** "Keep it up!": homework handed in on time in a row. */
export function OnTimeStreakCard({ streak }: { streak: number }) {
  return (
    <Card className="flex items-center gap-4 border-primary/15 bg-primary-soft/50 p-card">
      <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-tile bg-surface text-accent-gold shadow-card">
        <Trophy className="h-7 w-7" />
      </span>
      <div className="min-w-0">
        <p className="text-lg font-semibold text-fg">{streak > 0 ? "Keep it up!" : "Start a streak"}</p>
        <p className="text-sm text-fg-muted">{streak > 0 ? `${streak} homework submitted on time in a row 🔥` : "Hand in your next homework on time to start one."}</p>
      </div>
    </Card>
  );
}

/* ── Quick submit (phones) ────────────────────────────────────────────── */

/** The floating camera button's sheet: pick a homework that takes photos, then the camera opens. */
export function QuickSubmitSheet({ open, onOpenChange, items, now, onPick }: { open: boolean; onOpenChange: (o: boolean) => void; items: MyHomework[]; now: Date; onPick: (id: string) => void }) {
  const status = useRowStatus();
  return (
    <Drawer open={open} onOpenChange={onOpenChange} side="bottom" title="Submit with camera" description="Which homework are you sending?">
      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-fg-muted">No photo homework to send right now.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((x) => {
            const st = status(x, now);
            return (
              <li key={x.homework.id}>
                <button type="button" onClick={() => onPick(x.homework.id)} className={cn("flex min-h-[3.75rem] w-full items-center gap-3 rounded-tile border border-border/60 bg-surface px-3 py-2.5 text-left hover:bg-surface-muted", focusRing)}>
                  <span aria-hidden className={cn("h-10 w-1 shrink-0 rounded-pill", subjectDot(x.subject.colorIndex))} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-fg">{x.homework.title}</span>
                    <span className="block truncate text-xs text-fg-muted">{x.subject.name}</span>
                  </span>
                  {st.chip && (
                    <StatusChip tone={st.chip.tone} size="sm">
                      {st.chip.text}
                    </StatusChip>
                  )}
                  <Camera aria-hidden className="h-5 w-5 shrink-0 text-primary" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Drawer>
  );
}
