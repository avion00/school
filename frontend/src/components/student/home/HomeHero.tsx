/** Student Home, top: the greeting, the Now / Next card, the holiday plan, and class pills for phones. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Atom,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  Check,
  ClipboardList,
  Clock3,
  Coffee,
  Cpu,
  Globe2,
  Languages,
  MoonStar,
  Palette,
  PartyPopper,
  Pi,
  Sigma,
  Sunrise,
  Triangle,
  Trophy,
  UserRound,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";

import { Card } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { DURATION, EASE_OUT } from "@/lib/motion";
import type { HomeNow } from "@/lib/student/home";
import { isBreakSlot } from "@/lib/student/nowNext";
import { subjectDot } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";
import type { StudentPeriod } from "@/services/student/studentApp";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";
const minutesText = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`);

/* ── Greeting ─────────────────────────────────────────────────────────── */

export interface HomeHeaderProps {
  greeting: string;
  firstName: string;
  date: string;
  label: string;
  roll: number | null;
  house: ReactNode;
  /** A slim strip under the header (holidays: "No school today — Winter Break · …"). */
  notice?: string | null;
  aside?: ReactNode;
}

export function HomeHeader({ greeting, firstName, date, label, roll, house, notice, aside }: HomeHeaderProps) {
  const format = useFormat();
  return (
    <header className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight text-fg sm:text-4xl">
          {greeting}, {firstName} <span aria-hidden>👋</span>
        </h1>
        {aside}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-base text-fg-muted">
          {format.date(date, { style: "weekdayLong" })}, {format.date(date, { style: "date" })}
        </span>
        <span aria-hidden className="hidden h-5 w-px bg-border sm:block" />
        <StatusChip tone="brand" size="md">
          {label}
          {roll !== null ? ` · Roll ${roll}` : ""}
        </StatusChip>
        {house}
      </div>
      {notice && (
        <p className="flex items-center gap-2.5 rounded-pill bg-primary-soft px-4 py-2.5 text-sm font-medium text-fg" aria-live="polite">
          <CalendarDays aria-hidden className="h-4 w-4 shrink-0 text-primary" />
          {notice}
        </p>
      )}
    </header>
  );
}

/* ── Now / Next ───────────────────────────────────────────────────────── */

/** A faint drawing behind the subject name (Maths: a triangle and π; Science: an atom …). */
function watermarkFor(subject: string | null): LucideIcon[] {
  const s = (subject ?? "").toLowerCase();
  if (/math/.test(s)) return [Triangle, Pi];
  if (/science|physics|chem|bio/.test(s)) return [Atom, Sigma];
  if (/english|nepali|language|literature/.test(s)) return [BookOpen, Languages];
  if (/social|geography|history|civic/.test(s)) return [Globe2, BookOpen];
  if (/computer|ict|tech/.test(s)) return [Cpu, Sigma];
  if (/art|music|dance/.test(s)) return [Palette, Sunrise];
  if (/sport|physical|health|games/.test(s)) return [Trophy, Sunrise];
  return [BookOpen, Sigma];
}

function Watermark({ subject }: { subject: string | null }) {
  const [A, B] = watermarkFor(subject);
  return (
    <span aria-hidden className="pointer-events-none absolute inset-y-0 right-[34%] hidden items-center gap-6 text-primary-foreground/[0.09] md:flex">
      <A className="h-24 w-24 -rotate-12" strokeWidth={1.5} />
      <B className="h-14 w-14 -translate-y-6 rotate-6" strokeWidth={1.5} />
    </span>
  );
}

/** A short pulse when the period changes (once; none under reduced motion). */
function usePulseOnChange(key: string) {
  const reduce = useReducedMotion();
  const [pulse, setPulse] = useState(0);
  const last = useRef(key);
  useEffect(() => {
    if (last.current !== key) {
      last.current = key;
      if (!reduce) setPulse((n) => n + 1);
    }
  }, [key, reduce]);
  return pulse;
}

/** The light panel on the right of the Now card: what's next, the seat, or holiday homework. */
function SidePanel({ eyebrow, title, lines, to, toLabel }: { eyebrow: string; title: string; lines: (string | null)[]; to?: string; toLabel?: string }) {
  const body = (
    <>
      <span className="flex items-start justify-between gap-3">
        <span className="text-sm font-medium text-fg-muted">{eyebrow}</span>
        {to && (
          <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-surface text-fg shadow-card transition-transform duration-normal group-hover:translate-x-0.5">
            <ArrowRight className="h-4 w-4" />
          </span>
        )}
      </span>
      <span className="mt-1 block truncate text-2xl font-bold tracking-tight text-fg">{title}</span>
      {lines.filter(Boolean).map((l) => (
        <span key={l} className="mt-1 block truncate text-sm text-fg-muted">
          {l}
        </span>
      ))}
    </>
  );
  const box = "relative block w-full rounded-tile bg-primary-foreground/95 p-4 text-left shadow-card ring-1 ring-inset ring-primary-foreground/40 sm:p-5";
  return to ? (
    <Link to={to} aria-label={toLabel} className={cn(box, "group transition-shadow duration-normal hover:shadow-card-hover", focusRing)}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

function Chip({ children, pulse }: { children: ReactNode; pulse?: number }) {
  return (
    <motion.span key={pulse} className="inline-flex items-center rounded-pill bg-primary-foreground px-3 py-1 text-sm font-semibold text-primary-dark" initial={pulse ? { scale: 1.1 } : false} animate={{ scale: 1 }} transition={{ duration: DURATION.slow, ease: EASE_OUT }}>
      {children}
    </motion.span>
  );
}

export interface NowCardProps {
  now: HomeNow;
  nextDay: { date: string; start: string } | null;
  today: string;
  tasksLeft: number;
  holidayHomework: number;
  junior?: boolean;
}

/**
 * "Where should I be?": the highlighted card. In a lesson: period and time, the
 * subject, teacher and room, a bar that fills as it runs, and the next period
 * beside it. The same layout covers before school, breaks, after school,
 * holidays and exam days.
 */
export function NowCard({ now, nextDay, today, tasksLeft, holidayHomework, junior }: NowCardProps) {
  const format = useFormat();
  const cur = now.current;
  const next = now.next;
  const pulse = usePulseOnChange(cur?.id ?? now.state);
  const tomorrow = isoDay(shift(parseIsoDay(today), { days: 1 }));
  const when = (d: { date: string; start: string }) => `${d.date === tomorrow ? "tomorrow" : format.date(d.date, { style: "weekdayDay", compact: true })} at ${format.slot(d.start)}`;
  const nextPanel = (p: StudentPeriod, eyebrow = "Next period") => (
    <SidePanel eyebrow={eyebrow} title={p.subject?.name ?? p.name} lines={[[p.room, p.teacher?.name].filter(Boolean).join(" · ") || null, `${format.slot(p.start)} – ${format.slot(p.end)}`]} to="/student/timetable" toLabel={`${eyebrow}: ${p.subject?.name ?? p.name}. Open timetable`} />
  );

  let chip: ReactNode;
  let title: string;
  let meta: ReactNode = null;
  let footer: ReactNode = null;
  let panel: ReactNode = null;
  let subject: string | null = null;

  if (now.state === "holiday") {
    const longBreak = now.holiday && now.holiday.to > now.holiday.from;
    chip = <Chip>{now.holiday?.name ?? "No school"}</Chip>;
    title = longBreak ? "Enjoy your break! 🎉" : "No school today";
    meta = nextDay ? `School reopens ${when(nextDay)}` : null;
    if (holidayHomework > 0) panel = <SidePanel eyebrow="Holiday homework" title={`${holidayHomework} ${holidayHomework === 1 ? "task" : "tasks"}`} lines={["Finish before school opens"]} to="/student/homework" toLabel={`Holiday homework: ${holidayHomework}`} />;
  } else if (now.state === "exam" && now.paper) {
    const p = now.paper;
    subject = p.subject;
    chip = (
      <Chip>
        Exam today · {format.slot(p.start)} – {format.slot(p.end)}
      </Chip>
    );
    title = p.subject;
    meta = "Carry your admit card and a blue or black pen.";
    panel = <SidePanel eyebrow="Your seat" title={p.seat ? `Seat ${p.seat}` : "Not out yet"} lines={[p.room, p.seat ? null : "The school publishes seats soon"]} to="/student/exams" toLabel="Open exams" />;
  } else if (now.state === "unpublished") {
    chip = <Chip>Timetable</Chip>;
    title = "Not published yet";
    meta = "Your classes show here as soon as the school publishes the timetable.";
  } else if (now.state === "before") {
    chip = <Chip>Before school</Chip>;
    title = `School starts at ${format.slot(now.dayStart ?? next?.start ?? "")}`;
    meta = next ? `First class in ${minutesText(now.minutesToNext)}` : null;
    if (next) panel = nextPanel(next, "First period");
  } else if (now.state === "break") {
    chip = (
      <Chip pulse={pulse}>
        {cur?.type === "lunch" ? "Lunch" : "Break"}
        {cur ? ` · until ${format.slot(cur.end)}` : ""}
      </Chip>
    );
    title = cur?.type === "lunch" ? "Lunch break" : "Short break";
    meta = next ? `${next.subject?.name ?? next.name} starts in ${minutesText(now.minutesToNext)}` : "That was the last break today";
    if (next) panel = nextPanel(next);
  } else if (now.state === "lesson" && cur) {
    subject = cur.subject?.name ?? null;
    const who = [cur.teacher?.name, cur.room].filter(Boolean).join(" · ");
    chip = (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Chip pulse={pulse}>Now</Chip>
        <span className="text-base font-medium text-primary-foreground/90">
          {cur.name} · {format.slot(cur.start)} – {format.slot(cur.end)}
        </span>
      </span>
    );
    title = cur.subject?.name ?? cur.name;
    meta = (
      <>
        {who && (
          <span className="inline-flex items-center gap-1.5">
            <UserRound aria-hidden className="h-4 w-4" />
            {who}
          </span>
        )}
        {cur.change?.kind === "substitute" && (
          <StatusChip tone="warning" appearance="solid" size="sm">
            Changed
          </StatusChip>
        )}
      </>
    );
    footer = (
      <div className="flex items-center gap-4">
        <div className="h-2 flex-1 overflow-hidden rounded-pill bg-primary-foreground/25" role="progressbar" aria-label="Lesson progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(now.progress * 100)}>
          <motion.div className="h-full origin-left rounded-pill bg-primary-foreground" initial={{ scaleX: 0 }} animate={{ scaleX: now.progress }} transition={{ duration: DURATION.slow, ease: EASE_OUT }} />
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium">
          <Clock3 aria-hidden className="h-4 w-4" /> Ends in {minutesText(now.minutesLeft)}
        </span>
      </div>
    );
    panel = next ? nextPanel(next) : <SidePanel eyebrow="Next" title="Last class" lines={["Home time after this"]} />;
  } else {
    chip = <Chip>Done for today</Chip>;
    title = "School's over 🎉";
    meta = [tasksLeft ? `${tasksLeft} ${tasksLeft === 1 ? "task" : "tasks"} left` : "No tasks left", nextDay ? `School starts ${when(nextDay)}` : null].filter(Boolean).join(" · ");
    if (tasksLeft > 0) panel = <SidePanel eyebrow="Before tomorrow" title={`${tasksLeft} ${tasksLeft === 1 ? "task" : "tasks"}`} lines={["Homework and revision"]} to="/student/homework" toLabel="Open homework" />;
  }

  const Icon = now.state === "holiday" ? PartyPopper : now.state === "before" ? Sunrise : now.state === "break" ? (cur?.type === "lunch" ? UtensilsCrossed : Coffee) : now.state === "exam" ? ClipboardList : now.state === "lesson" ? null : now.state === "unpublished" ? CalendarDays : MoonStar;
  const big = now.state === "lesson" || now.state === "exam";

  return (
    <Card variant="highlighted" as="section" aria-label="Now" className="h-full p-5 sm:p-6">
      {now.state === "lesson" && <Watermark subject={subject} />}
      <div className={cn("relative grid h-full content-center items-center gap-5", panel && "md:grid-cols-[minmax(0,1fr)_minmax(15rem,18rem)]")}>
        <div className="min-w-0" aria-live="polite" aria-atomic="true">
          {chip}
          <div className="mt-3 flex items-center gap-3">
            {Icon && (
              <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-tile bg-primary-foreground/15">
                <Icon className="h-6 w-6" />
              </span>
            )}
            <h2 className={cn("min-w-0 font-bold leading-tight tracking-tight", big ? (junior ? "text-5xl" : "text-4xl sm:text-5xl") : "text-3xl sm:text-4xl")}>{title}</h2>
          </div>
          {meta && <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-primary-foreground/90">{meta}</p>}
          {footer && <div className="mt-6">{footer}</div>}
        </div>
        {panel}
      </div>
    </Card>
  );
}

/* ── Today's classes (phones) ─────────────────────────────────────────── */

export function TodayClassPills({ periods, currentId }: { periods: StudentPeriod[]; currentId: string | null }) {
  const format = useFormat();
  const lessons = periods.filter((p) => !isBreakSlot(p.type));
  if (!lessons.length) return null;
  return (
    <section aria-label="Today's classes" className="-mx-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
      <ol className="flex gap-2">
        {lessons.map((p) => {
          const now = p.id === currentId;
          return (
            <li key={p.id} className="shrink-0">
              <Link to="/student/timetable" aria-current={now ? "time" : undefined} className={cn("flex min-h-11 items-center gap-2 rounded-pill border px-3.5 py-2 text-sm shadow-card", now ? "border-primary bg-primary text-primary-foreground" : "border-border/60 bg-card text-fg", focusRing)}>
                {p.subject && <span aria-hidden className={cn("h-2 w-2 rounded-pill", now ? "bg-primary-foreground" : subjectDot(p.subject.colorIndex))} />}
                <span className="font-medium">{p.subject?.name ?? p.name}</span>
                <span className={cn("tabular-nums", now ? "text-primary-foreground/80" : "text-fg-muted")}>{now ? "Now" : format.slot(p.start)}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ── Holiday plan ─────────────────────────────────────────────────────── */

export interface PlanItem {
  id: string;
  label: string;
  done: boolean;
  /** A link instead of a tick (holiday homework opens the list). */
  to?: string;
}

export function HolidayPlanCard({ items, onTick }: { items: PlanItem[]; onTick: (id: string) => void }) {
  const left = items.filter((x) => !x.done && !x.to).length;
  return (
    <Card as="section" title="Holiday Plan" icon={CalendarCheck} subtitle={left ? `${left} to tick off` : "All done. Nice!"}>
      <ul className="space-y-1">
        {items.map((x) => (
          <li key={x.id}>
            {x.to ? (
              <Link to={x.to} className={cn("flex min-h-12 items-center gap-3 rounded-tile px-2 text-sm font-medium text-fg hover:bg-muted", focusRing)}>
                <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-pill bg-primary-soft text-primary">
                  <ClipboardList className="h-3.5 w-3.5" />
                </span>
                <span className="flex-1">{x.label}</span>
                <ArrowRight aria-hidden className="h-4 w-4 text-fg-muted" />
              </Link>
            ) : (
              <button type="button" onClick={() => !x.done && onTick(x.id)} aria-pressed={x.done} className={cn("flex min-h-12 w-full items-center gap-3 rounded-tile px-2 text-left text-sm font-medium hover:bg-muted", x.done ? "text-fg-muted line-through" : "text-fg", focusRing)}>
                <span aria-hidden className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-pill border-2 transition-colors duration-normal", x.done ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                  {x.done && <Check className="h-3.5 w-3.5" />}
                </span>
                <span className="flex-1">{x.label}</span>
                <span className="sr-only">{x.done ? "Done" : "Not done"}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
