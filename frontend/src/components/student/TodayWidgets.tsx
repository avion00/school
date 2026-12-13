/** The student Home's cards: Now / Next, today's strip, attendance, coming up, notices, streak. */
import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ArrowRight, CalendarClock, ChevronRight, CircleCheckBig, Coffee, DoorOpen, Flame, Megaphone, MoonStar, PartyPopper, Shield, Sunrise, Trophy, UserRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { RingChart } from "@/components/charts/RingChart";
import { LiveDot } from "@/components/live/Live";
import { Card } from "@/components/ui/card";
import { Drawer } from "@/components/ui/drawer";
import { IconTile } from "@/components/ui/IconTile";
import { StatusChip } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { useT } from "@/hooks/useT";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { isBreakSlot, type NowNext } from "@/lib/student/nowNext";
import { subjectDot } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";
import type { ComingUp, OwnAttendance, StudentNotice, StudentPeriod } from "@/services/student/studentApp";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

const minutesText = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim() : `${m} min`);

/** "Ms. Sharma is covering Science" for the first substitution of the day. */
function substitutionNote(periods: StudentPeriod[]): string | null {
  const p = periods.find((x) => x.change?.kind === "substitute" && x.teacher && x.subject);
  return p ? `${p.teacher!.name} is covering ${p.subject!.name}` : null;
}

function SubjectLine({ p, inverse, big }: { p: StudentPeriod; inverse?: boolean; big?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      {p.subject && <span aria-hidden className={cn("h-3 w-3 shrink-0 rounded-pill ring-2", subjectDot(p.subject.colorIndex), inverse ? "ring-primary-foreground/40" : "ring-surface")} />}
      <span className={cn("truncate font-semibold", big ? "text-2xl" : "text-xl")}>{p.subject?.name ?? p.name}</span>
    </span>
  );
}

export interface NowNextCardProps {
  state: NowNext<StudentPeriod>;
  /** Today's periods (for the substitution note). */
  periods: StudentPeriod[];
  closedReason: string | null;
  /** The next school day's first bell, outside school hours. */
  nextDay: { date: string; start: string } | null;
  today: string;
  published: boolean;
  junior?: boolean;
}

/**
 * The one card that answers "where should I be?". Highlighted card; the
 * progress bar fills as the period runs; screen readers hear when Now changes.
 */
export function NowNextCard({ state, periods, closedReason, nextDay, today, published, junior }: NowNextCardProps) {
  const format = useFormat();
  const t = useT();
  const cur = state.current;
  const next = state.next;
  const note = substitutionNote(periods);
  const when = (d: { date: string; start: string }) => {
    const tomorrow = new Date(`${today}T00:00`);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const isTomorrow = d.date === `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
    return `${format.slot(d.start)} ${isTomorrow ? "tomorrow" : format.date(d.date, { style: "weekdayDay" })}`;
  };

  let body;
  if (!published && state.state !== "closed") {
    body = <Headline icon={CalendarClock} title="Your timetable isn't ready yet" sub="It shows here as soon as the school publishes it." />;
  } else if (state.state === "closed") {
    body = <Headline icon={PartyPopper} title={t("student.noSchool")} sub={[closedReason ? `Holiday: ${closedReason}` : null, nextDay ? `School starts at ${when(nextDay)}` : null].filter(Boolean).join(" · ")} />;
  } else if (state.state === "after") {
    body = <Headline icon={MoonStar} title="School's over for today" sub={nextDay ? `School starts at ${when(nextDay)}` : "See you next school day"} />;
  } else if (state.state === "before" && next) {
    body = (
      <>
        <Headline icon={Sunrise} title={`School starts at ${format.slot(state.dayStart ?? next.start)}`} sub={`First lesson in ${minutesText(state.minutesToNext)}`} />
        <NextRow p={next} />
      </>
    );
  } else if (state.state === "break") {
    body = (
      <>
        <Headline icon={Coffee} title={cur?.type === "lunch" ? "Lunch break" : "Break time"} sub={next ? `${next.subject?.name ?? next.name} in ${minutesText(state.minutesToNext)}` : "Last break of the day"} />
        {next && <NextRow p={next} />}
      </>
    );
  } else if (cur) {
    body = (
      <>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary-foreground/80">
          <LiveDot tone="success" size="sm" />
          {t("student.now")} · {format.slot(cur.start)}–{format.slot(cur.end)}
        </div>
        <div className="mt-2 space-y-1">
          <SubjectLine p={cur} inverse big={junior} />
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-primary-foreground/85">
            {cur.teacher && (
              <span className="inline-flex items-center gap-1.5">
                <UserRound aria-hidden className="h-4 w-4" />
                {cur.teacher.name}
              </span>
            )}
            {cur.room && (
              <span className="inline-flex items-center gap-1.5">
                <DoorOpen aria-hidden className="h-4 w-4" />
                {cur.room}
              </span>
            )}
            {cur.change?.kind === "substitute" && <StatusChip tone="warning" appearance="solid" size="sm">Changed</StatusChip>}
          </p>
        </div>
        <div className="mt-4">
          <div className="h-2 overflow-hidden rounded-pill bg-primary-foreground/20" role="progressbar" aria-label="Lesson progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.progress * 100)}>
            <motion.div className="h-full origin-left rounded-pill bg-primary-foreground" initial={{ scaleX: 0 }} animate={{ scaleX: state.progress }} transition={{ duration: DURATION.slow, ease: EASE_OUT }} />
          </div>
          <p className="mt-1.5 text-xs font-medium text-primary-foreground/85">Ends in {minutesText(state.minutesLeft)}</p>
        </div>
        {next && <NextRow p={next} />}
      </>
    );
  } else {
    body = <Headline icon={CalendarClock} title="No lessons right now" sub={next ? `Next: ${next.subject?.name ?? next.name} at ${format.slot(next.start)}` : ""} />;
  }

  return (
    <Card variant="highlighted" className="p-card">
      <div aria-live="polite" aria-atomic="true">
        {body}
      </div>
      {note && state.state !== "closed" && state.state !== "after" && (
        <p className="mt-4 flex items-center gap-2 rounded-control bg-primary-foreground/12 px-3 py-2 text-sm">
          <UserRound aria-hidden className="h-4 w-4 shrink-0" />
          <span>
            <span className="font-semibold">Today:</span> {note}
          </span>
        </p>
      )}
    </Card>
  );
}

function Headline({ icon: Icon, title, sub }: { icon: typeof Coffee; title: string; sub?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-tile bg-primary-foreground/15">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xl font-semibold leading-tight">{title}</p>
        {sub && <p className="mt-1 text-sm text-primary-foreground/85">{sub}</p>}
      </div>
    </div>
  );
}

function NextRow({ p }: { p: StudentPeriod }) {
  const format = useFormat();
  const t = useT();
  return (
    <div className="mt-4 flex items-center gap-3 border-t border-primary-foreground/20 pt-3 text-sm">
      <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-primary-foreground/75">{t("student.next")}</span>
      <span className="min-w-0 flex-1 truncate font-medium">
        {p.subject?.name ?? p.name}
        {p.room ? ` · ${p.room}` : ""}
      </span>
      <span className="shrink-0 tabular-nums text-primary-foreground/85">{format.slot(p.start)}</span>
    </div>
  );
}

/** Today's periods in a row you can swipe; the current one stands out. Tap → Timetable. */
export function TodayStrip({ periods, currentId, junior }: { periods: StudentPeriod[]; currentId: string | null; junior?: boolean }) {
  const format = useFormat();
  const t = useT();
  const navigate = useNavigate();
  const shown = periods.filter((p) => p.subject || isBreakSlot(p.type));
  if (!shown.length) return null;
  return (
    <section aria-label={t("student.today")}>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-base font-semibold text-fg">{t("student.today")}</h2>
        <Link to="/student/timetable" className={cn("inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-sm font-medium text-primary", focusRing)}>
          {t("student.timetable")} <ChevronRight aria-hidden className="h-4 w-4" />
        </Link>
      </div>
      <ol className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:mx-0 md:px-0">
        {shown.map((p) => {
          const on = p.id === currentId;
          const isBreak = isBreakSlot(p.type);
          return (
            <li key={p.id} className="snap-start">
              <button
                type="button"
                onClick={() => navigate("/student/timetable")}
                aria-current={on ? "true" : undefined}
                className={cn(
                  "flex h-full flex-col items-start gap-1 rounded-tile border text-left transition-colors duration-fast",
                  junior ? "min-w-[8.5rem] p-3.5" : "min-w-[7.25rem] p-3",
                  isBreak ? "border-dashed border-border bg-hatch text-fg-muted" : on ? "border-primary bg-primary-soft text-fg shadow-card" : "border-border/70 bg-surface text-fg",
                  focusRing,
                )}
              >
                <span className="text-xs tabular-nums text-fg-muted">{format.slot(p.start)}</span>
                <span className="flex items-center gap-1.5 font-semibold">
                  {p.subject && <span aria-hidden className={cn("h-2 w-2 rounded-pill", subjectDot(p.subject.colorIndex))} />}
                  <span className={junior ? "text-base" : "text-sm"}>{isBreak ? (p.type === "lunch" ? "Lunch" : "Break") : p.subject!.short || p.subject!.name}</span>
                </span>
                {!isBreak && <span className="text-xs text-fg-muted">{p.room ?? "—"}</span>}
                {on && <span className="sr-only">(now)</span>}
                {p.change && !isBreak && <span className="text-2xs font-semibold text-warning">Changed</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const METHOD: Record<string, string> = { face: "Face ID", rfid: "Card", qr: "QR code", manual: "by teacher" };

/** Today's mark with how it was made, and this month's attendance as a ring. */
export function AttendanceTodayCard({ data, junior }: { data: OwnAttendance; junior?: boolean }) {
  const format = useFormat();
  const t = useT();
  const time = data.checkInAt ? format.slot(data.checkInAt) : null;
  const how = data.method ? ` (${METHOD[data.method] ?? data.method})` : "";
  const chip = data.holiday ? (
    <StatusChip tone="holiday" size="md">{data.holiday}</StatusChip>
  ) : data.status === "present" ? (
    <StatusChip tone="present" size="md">Present ✓{time ? ` ${time}` : ""}{how}</StatusChip>
  ) : data.status === "late" ? (
    <StatusChip tone="late" size="md">Late{time ? ` · ${time}` : ""}{how}</StatusChip>
  ) : data.status === "absent" ? (
    <StatusChip tone="absent" size="md">Absent ✕</StatusChip>
  ) : data.status === "excused" ? (
    <StatusChip tone="excused" size="md">On leave</StatusChip>
  ) : (
    <StatusChip tone="neutral" size="md">{t("student.notMarked")}</StatusChip>
  );
  return (
    <Card title={t("student.attendanceToday")} icon={CalendarClock}>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 space-y-2">
          {chip}
          {data.monthPct !== null && <p className="text-sm text-fg-muted">This month: <span className="font-semibold text-fg">{format.percent(data.monthPct)}</span> of {data.monthDays} days</p>}
        </div>
        {data.monthPct !== null && <RingChart value={data.monthPct} label={`This month ${data.monthPct}%`} tone={data.monthPct >= 90 ? "present" : data.monthPct >= 75 ? "late" : "absent"} showValue size={junior ? "md" : "sm"} />}
      </div>
    </Card>
  );
}

/** Next exam (countdown), next event and the next house event. */
export function ComingUpCard({ data }: { data: ComingUp }) {
  const format = useFormat();
  const t = useT();
  const rows = [
    data.exam && { id: "exam", icon: CalendarClock, tone: "warning" as const, title: data.exam.days === 0 ? `${data.exam.name} starts today` : `${data.exam.name} starts in ${data.exam.days} day${data.exam.days === 1 ? "" : "s"}`, sub: format.date(data.exam.startDate, { style: "weekdayDate" }) },
    data.event && { id: "event", icon: PartyPopper, tone: "violet" as const, title: data.event.title, sub: [format.date(data.event.start, { style: "weekdayDay" }), data.event.startTime ? format.slot(data.event.startTime) : null, data.event.location || null].filter(Boolean).join(" · ") },
    data.houseEvent && { id: "house", icon: Shield, tone: "brand" as const, title: data.houseEvent.title, sub: format.date(data.houseEvent.start, { style: "weekdayDay" }) },
  ].filter((x): x is NonNullable<typeof x> => !!x);
  if (!rows.length) return null;
  return (
    <Card title={t("student.comingUp")} icon={CalendarClock}>
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-3">
            <IconTile icon={r.icon} tone={r.tone} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-fg">{r.title}</p>
              <p className="truncate text-xs text-fg-muted">{r.sub}</p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** The newest notices for students; tap one to read it in a sheet. */
export function NoticesCard({ notices, junior }: { notices: StudentNotice[]; junior?: boolean }) {
  const format = useFormat();
  const t = useT();
  const [open, setOpen] = useState<StudentNotice | null>(null);
  return (
    <Card title={t("student.notices")} icon={Megaphone}>
      {notices.length === 0 ? (
        <p className="py-3 text-center text-sm text-fg-muted">No new notices. All caught up 🎉</p>
      ) : (
        <ul className="-mx-2 divide-y divide-border/60">
          {notices.slice(0, 3).map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => setOpen(n)} className={cn("flex min-h-12 w-full items-center gap-3 rounded-control px-2 py-2.5 text-left hover:bg-surface-muted", focusRing)}>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate font-medium text-fg", junior ? "text-base" : "text-sm")}>{n.title}</span>
                  <span className="block text-xs text-fg-muted">{format.relative(n.publishAt)}</span>
                </span>
                {n.isNew && <StatusChip tone="brand" size="sm">New</StatusChip>}
                <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-fg-muted" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Drawer open={!!open} onOpenChange={(o) => !o && setOpen(null)} side="bottom" title={open?.title ?? "Notice"} description={open ? format.date(open.publishAt, { style: "weekdayDate" }) : undefined}>
        <p className="whitespace-pre-line px-5 py-4 text-sm leading-relaxed text-fg">{open?.body}</p>
      </Drawer>
    </Card>
  );
}

/** A small "keep going" card; nothing to show without a streak. */
/** Streaks: school days present in a row, and homework handed in on time in a row (optional). */
export function StreakCard({ attendanceStreak, homeworkStreak = 0 }: { attendanceStreak: number; homeworkStreak?: number }) {
  const days = attendanceStreak >= 3;
  const work = homeworkStreak >= 3;
  if (!days && !work) return null;
  const best = attendanceStreak >= 20;
  return (
    <Card className="space-y-3 p-card">
      {days && (
        <div className="flex items-center gap-4">
          <IconTile icon={best ? Trophy : Flame} tone="orange" size="lg" round />
          <div className="min-w-0">
            <p className="text-base font-semibold text-fg">{attendanceStreak} school days in a row</p>
            <p className="text-sm text-fg-muted">{best ? "Amazing! Your best kind of streak." : "Present every day. Keep it going!"}</p>
          </div>
        </div>
      )}
      {work && (
        <div className="flex items-center gap-4">
          <IconTile icon={CircleCheckBig} tone="success" size="lg" round />
          <div className="min-w-0">
            <p className="text-base font-semibold text-fg">{homeworkStreak} homework on time</p>
            <p className="text-sm text-fg-muted">Handed in on time, one after another.</p>
          </div>
        </div>
      )}
    </Card>
  );
}

/** Greeting row: name, date (AD/BS by the school's setting), class chip and house. */
export function Greeting({ firstName, greeting, date, label, roll, house }: { firstName: string; greeting: string; date: string; label: string; roll: number | null; house?: ReactNode }) {
  const format = useFormat();
  return (
    <div className="space-y-2 pt-2">
      <h1 className="text-2xl font-bold tracking-tight text-fg sm:text-3xl">
        {greeting}, {firstName} <span aria-hidden>👋</span>
      </h1>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="text-sm text-fg-muted">{format.date(date, { style: "weekdayDate" })}</span>
        <StatusChip tone="brand" size="md">
          {label}
          {roll !== null ? ` · Roll ${roll}` : ""}
        </StatusChip>
        {house}
      </div>
    </div>
  );
}

