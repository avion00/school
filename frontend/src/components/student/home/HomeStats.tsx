/** Student Home, lower: My Progress, Next Exam, the class teacher's note, House, Streaks, and the skeleton. */
import { ArrowDown, ArrowRight, ArrowUp, BarChart3, CalendarCheck, Flame, MessageSquareQuote, NotebookPen, Trophy, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";

import { HOUSE_BG } from "@/components/academics/state";
import { DotTrend } from "@/components/charts/DotTrend";
import { Card } from "@/components/ui/card";
import { PersonAvatar } from "@/components/ui/avatar";
import { CountUp } from "@/components/ui/CountUp";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/hooks/useFormat";
import { DURATION, EASE_OUT } from "@/lib/motion";
import type { ExamCountdown, HouseAndStreaks, MyProgress } from "@/lib/student/home";
import { cn } from "@/lib/utils";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";
const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

/* ── My Progress ──────────────────────────────────────────────────────── */

function Stat({ label, to, value, extra }: { label: string; to: string; value: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <Link to={to} className={cn("flex min-w-0 flex-col rounded-tile px-3 py-1 first:pl-0 hover:bg-muted/60", focusRing)}>
      <span className="truncate text-xs font-medium text-fg-muted">{label}</span>
      <span className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5">
        <span className="text-2xl font-bold tabular-nums tracking-tight text-fg">{value}</span>
        {extra}
      </span>
    </Link>
  );
}

export interface ProgressCardProps {
  progress: MyProgress;
  /** Which parts the student may see (junior mode / features off hide some). */
  show: { attendance: boolean; homework: boolean; results: boolean };
  holiday: boolean;
}

export function ProgressCard({ progress, show, holiday }: ProgressCardProps) {
  const gpa = show.results ? progress.gpa : null;
  const change = gpa && gpa.previous !== null ? Math.round((gpa.last - gpa.previous) * 10) / 10 : null;
  const stats = [
    show.attendance && (
      <Stat
        key="att"
        label="Attendance"
        to="/student/attendance"
        value={progress.attendancePct === null ? (holiday ? "Holiday" : "—") : <CountUp value={progress.attendancePct} format={(n) => `${Math.round(n)}%`} />}
        extra={progress.attendancePct !== null && <span className="text-xs text-fg-muted">this term</span>}
      />
    ),
    show.homework && <Stat key="hw" label="Homework" to="/student/homework" value={progress.homeworkOnTimePct === null ? "—" : `${progress.homeworkOnTimePct}%`} extra={progress.homeworkOnTimePct !== null && <span className="text-xs text-fg-muted">on time</span>} />,
    gpa && (
      <Stat
        key="gpa"
        label="Last GPA"
        to="/student/results"
        value={gpa.last.toFixed(1)}
        extra={
          change !== null &&
          change !== 0 && (
            <span className={cn("inline-flex items-center text-xs font-semibold", change > 0 ? "text-success" : "text-danger")}>
              {change > 0 ? <ArrowUp aria-hidden className="h-3 w-3" /> : <ArrowDown aria-hidden className="h-3 w-3" />}
              {Math.abs(change).toFixed(1)}
              <span className="sr-only">{change > 0 ? " up" : " down"}</span>
            </span>
          )
        }
      />
    ),
  ].filter(Boolean);

  return (
    <Card as="section" title="My Progress" icon={BarChart3} className="h-full" bodyClassName="flex flex-col">
      <div className="grid divide-x divide-border/60" style={{ gridTemplateColumns: `repeat(${Math.max(1, stats.length)}, minmax(0, 1fr))` }}>
        {stats}
      </div>
      {gpa && gpa.points.length > 1 ? (
        <Link to="/student/results" className={cn("mt-4 flex min-h-[8rem] flex-1 flex-col rounded-tile", focusRing)}>
          <DotTrend points={gpa.points} label="GPA" format={(v) => v.toFixed(2)} className="h-auto max-h-44 min-h-24 flex-1" />
          <span className="mt-1 flex justify-between gap-2 text-xs text-fg-muted">
            <span className="truncate">GPA across {gpa.points.length} exams</span>
            <span className="truncate">{gpa.points.map((p) => p.label.replace(/ Exam$/, "")).join(" → ")}</span>
          </span>
        </Link>
      ) : (
        show.attendance &&
        progress.attendancePct !== null && (
          <div className="mt-5">
            <ProgressBar value={progress.attendancePct} label="Attendance this term" size="md" />
            <p className="mt-2 text-xs text-fg-muted">Attendance this term</p>
          </div>
        )
      )}
      {show.results && (progress.strongest || progress.weakest) && (
        <div className="mt-auto flex flex-wrap gap-2 pt-4">
          {progress.strongest && (
            <span className="inline-flex items-center gap-1.5 rounded-pill bg-success-soft px-3 py-1.5 text-xs font-semibold text-success">
              <Trophy aria-hidden className="h-3.5 w-3.5" /> Strongest: {progress.strongest}
            </span>
          )}
          {progress.weakest && (
            <span className="inline-flex items-center gap-1.5 rounded-pill bg-danger-soft px-3 py-1.5 text-xs font-semibold text-danger">
              <TriangleAlert aria-hidden className="h-3.5 w-3.5" /> Needs practice: {progress.weakest}
            </span>
          )}
        </div>
      )}
    </Card>
  );
}

/* ── Next exam ────────────────────────────────────────────────────────── */

export function ExamCountdownCard({ exam }: { exam: ExamCountdown }) {
  const format = useFormat();
  return (
    <Card as="section" title={exam.name} icon={CalendarCheck} className="h-full" bodyClassName="flex flex-col">
      <p className="text-5xl font-bold tracking-tight tabular-nums text-primary">
        {exam.daysLeft === 0 ? "Today" : exam.daysLeft === 1 ? "Tomorrow" : (
          <>
            {exam.daysLeft} <span className="text-4xl">days</span>
          </>
        )}
      </p>
      <p className="mt-1 text-sm text-fg-muted">Starts {format.date(exam.startDate, { style: "weekdayDay" })}</p>
      {exam.syllabusPct !== null && (
        <div className="mt-auto pt-5">
          <ProgressBar value={exam.syllabusPct} size="md" label="Syllabus covered" />
          <p className="mt-2 text-sm font-medium text-fg">Syllabus covered {exam.syllabusPct}%</p>
        </div>
      )}
      <div className={cn("flex items-center justify-between gap-2 pt-3 text-sm font-semibold text-primary", exam.syllabusPct === null && "mt-auto")}>
        <Link to="/student/exams#routine" className={cn("inline-flex min-h-11 items-center gap-1 rounded-control hover:underline", focusRing)}>
          Routine <ArrowRight aria-hidden className="h-4 w-4" />
        </Link>
        <Link to="/student/exams#admit" className={cn("inline-flex min-h-11 items-center gap-1 rounded-control hover:underline", focusRing)}>
          {exam.admitReady ? "Admit card" : "Admit card soon"} <ArrowRight aria-hidden className="h-4 w-4" />
        </Link>
      </div>
    </Card>
  );
}

/* ── Class teacher's note ─────────────────────────────────────────────── */

export function TeacherNoteCard({ note }: { note: { name: string; photoUrl: string | null; title: string; body: string; at: string } }) {
  const format = useFormat();
  return (
    <Card as="section" title="From your class teacher" icon={MessageSquareQuote} className="h-full">
      <figure className="flex items-start gap-3">
        <PersonAvatar name={note.name} src={note.photoUrl} size="md" />
        <div className="min-w-0 flex-1">
          <figcaption className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
            <span className="font-semibold text-fg">{note.name}</span>
            <span className="text-xs text-fg-muted">{format.relative(note.at, { short: true })}</span>
          </figcaption>
          <blockquote className="mt-2 rounded-tile rounded-tl-none bg-surface-muted px-3.5 py-2.5 text-sm leading-relaxed text-fg">{note.body}</blockquote>
        </div>
      </figure>
    </Card>
  );
}

/* ── House and streaks ────────────────────────────────────────────────── */

export function HouseCard({ house }: { house: NonNullable<HouseAndStreaks["house"]> }) {
  const format = useFormat();
  const top = Math.max(1, ...house.all.map((h) => h.points));
  return (
    <Card as="section" className="h-full p-card">
      <h2 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-lg font-semibold text-fg">
        <Trophy aria-hidden className="h-5 w-5 text-accent-gold" />
        {house.name} House
        <span className="font-normal text-fg-muted">
          · {ordinal(house.rank)} place · {format.number(house.points)} pts
        </span>
      </h2>
      <ol className="mt-5 grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-4" aria-label="House points">
        {house.all.map((h) => (
          <li key={h.id} className="min-w-0">
            <div className="h-2 overflow-hidden rounded-pill bg-surface-muted">
              <motion.div className={cn("h-full origin-left rounded-pill", h.mine ? HOUSE_BG[h.color] : "bg-fg-muted/30")} initial={{ scaleX: 0 }} animate={{ scaleX: Math.max(0, h.points) / top }} transition={{ duration: DURATION.slow, ease: EASE_OUT }} />
            </div>
            <p className={cn("mt-2.5 truncate text-sm", h.mine ? "font-semibold text-fg" : "text-fg-muted")}>
              {h.name}
              {h.mine && <span className="sr-only"> (your house)</span>}
            </p>
            <p className="text-base font-semibold tabular-nums text-fg">{format.number(h.points)}</p>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function StreaksCard({ attendance, homework }: { attendance: number; homework: number }) {
  return (
    <Card as="section" className="h-full p-card">
      <div className="flex h-full items-center gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-fg">
            <Flame aria-hidden className="h-5 w-5 text-accent-orange" />
            Streaks
          </h2>
          <ul className="mt-3 space-y-2 text-sm">
            {attendance > 0 && (
              <li className="flex items-start gap-2 font-semibold text-fg">
                <Flame aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent-orange" />
                <span>
                  {attendance} school {attendance === 1 ? "day" : "days"} present in a row
                </span>
              </li>
            )}
            {homework > 0 && (
              <li className="flex items-start gap-2 text-fg">
                <NotebookPen aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{homework} homework submitted on time</span>
              </li>
            )}
          </ul>
        </div>
        <span className="flex shrink-0 flex-col items-center gap-1.5 rounded-tile bg-primary-soft px-4 py-3 text-center text-xs font-semibold text-primary">
          <Trophy aria-hidden className="h-5 w-5" />
          Keep it up!
        </span>
      </div>
    </Card>
  );
}

/* ── Skeleton (the page's own grid, so nothing jumps) ─────────────────── */

export function HomeSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your day" className="space-y-6">
      <div className="space-y-3">
        <Skeleton className="h-10 w-80 max-w-full" />
        <Skeleton className="h-6 w-96 max-w-full" />
      </div>
      <div className="grid gap-grid 2xl:grid-cols-3">
        <div className="grid gap-grid 2xl:col-span-2">
          <Skeleton className="h-52 rounded-card" />
          <div className="grid gap-grid md:grid-cols-2">
            <Skeleton className="h-80 rounded-card" />
            <Skeleton className="h-80 rounded-card" />
          </div>
        </div>
        <div className="grid gap-grid md:grid-cols-2 2xl:grid-cols-1">
          <Skeleton className="h-80 rounded-card" />
          <Skeleton className="h-52 rounded-card" />
        </div>
      </div>
      <div className="grid gap-grid md:grid-cols-2 2xl:grid-cols-3">
        <Skeleton className="h-36 rounded-card 2xl:col-span-2" />
        <Skeleton className="h-36 rounded-card" />
      </div>
    </div>
  );
}
