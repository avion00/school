/**
 * Results overview cards (`/student/results`): the latest result hero, exams
 * this year with class tests, subject strengths, the change against the last
 * exam, the teacher's remark and the next goal.
 */
import { ArrowDown, ArrowRight, ArrowUp, BarChart3, CalendarCheck, CalendarDays, FileText, LineChart, MessageSquareQuote, Minus, Star, Target, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";

import { DotTrend } from "@/components/charts/DotTrend";
import { HorizontalBarChart } from "@/components/charts/HorizontalBarChart";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CountUp } from "@/components/ui/CountUp";
import { PersonAvatar } from "@/components/ui/avatar";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StatusChip } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { scoreFill, type getSubjectChanges, type getSubjectStrengths, type NextGoal, type ResultsOverview, type ResultsVisibility } from "@/lib/student/results";
import { subjectDot } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";
const gpaText = (v: number) => v.toFixed(2);

/* ── Hero ─────────────────────────────────────────────────────────────── */

export function LatestResultHero({ latest, trend, unit }: { latest: NonNullable<ResultsOverview["latest"]>; trend: ResultsOverview["trend"]; unit: ResultsOverview["trendUnit"] }) {
  const format = useFormat();
  const up = latest.change && latest.change.value > 0.001;
  const down = latest.change && latest.change.value < -0.001;
  const ChangeIcon = up ? ArrowUp : down ? ArrowDown : Minus;
  const big = latest.gpa !== null ? { label: "GPA", value: latest.gpa, text: gpaText } : latest.percentage !== null ? { label: "Percentage", value: latest.percentage, text: (v: number) => format.percent(v) } : null;
  return (
    <Card variant="highlighted" as="section" aria-label="Latest result" className="p-5 sm:p-6">
      <div className={cn("relative grid items-center gap-5", trend.length > 1 && "lg:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]")}>
        <div className="min-w-0">
          <p className="text-base font-medium text-primary-foreground/90 sm:text-lg">
            Latest result · <span className="font-semibold text-primary-foreground">{latest.title}</span>
          </p>
          {latest.withheld ? (
            <p className="mt-3 text-2xl font-bold">Your result is ready. Please ask your parent to contact the school office.</p>
          ) : (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-3">
              {big ? (
                <p className="text-5xl font-bold tracking-tight tabular-nums sm:text-6xl">
                  <span className="sr-only">{big.label} </span>
                  {big.label === "GPA" && <span aria-hidden>GPA </span>}
                  <CountUp value={big.value} format={big.text} />
                </p>
              ) : (
                <p className="text-5xl font-bold tracking-tight sm:text-6xl">Grade {latest.grade}</p>
              )}
              {big && <span className="inline-flex h-10 items-center rounded-pill bg-primary-foreground px-4 text-lg font-bold text-primary-dark">Grade {latest.grade}</span>}
              {latest.change && (
                <span className="inline-flex h-9 items-center gap-1.5 rounded-pill bg-primary-foreground/15 px-3.5 text-sm font-semibold ring-1 ring-inset ring-primary-foreground/30">
                  <ChangeIcon aria-hidden className="h-4 w-4" />
                  {up || down ? `${latest.change.unit === "gpa" ? Math.abs(latest.change.value).toFixed(2) : `${Math.abs(latest.change.value)}%`} ${up ? "up" : "down"} from ${latest.change.against}` : `Same as ${latest.change.against}`}
                </span>
              )}
            </div>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
            <p className="inline-flex items-center gap-2 text-base text-primary-foreground/90">
              <CalendarCheck aria-hidden className="h-5 w-5" /> Published on {format.date(latest.publishedAt, { style: "dayMonth" })}
            </p>
            {!latest.withheld && (
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg" className="rounded-pill bg-primary-foreground px-6 text-primary-dark hover:bg-primary-foreground/90">
                  <Link to={`/student/results/${latest.examId}`}>
                    View result <ArrowRight className="h-5 w-5" />
                  </Link>
                </Button>
                {latest.reportCard && (
                  <Button asChild size="lg" variant="ghost" className="rounded-pill px-6 text-primary-foreground ring-1 ring-inset ring-primary-foreground/60 hover:bg-primary-foreground/10 hover:text-primary-foreground">
                    <Link to={`/student/results/${latest.examId}/report-card`}>
                      <FileText className="h-5 w-5" /> Report card
                    </Link>
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
        {trend.length > 1 && (
          <div className="rounded-tile bg-primary-foreground/95 p-4 text-fg shadow-card ring-1 ring-inset ring-primary-foreground/40">
            <p className="text-sm font-medium text-fg-muted">
              {unit === "gpa" ? "GPA" : "Percentage"} across {trend.length} exams
            </p>
            <DotTrend points={trend} label={unit === "gpa" ? "GPA" : "Percentage"} format={unit === "gpa" ? gpaText : (v) => format.percent(v)} className="h-20" />
            <div className="mt-1 flex justify-between gap-3 text-sm">
              <span className="min-w-0">
                <span className="block truncate text-fg-muted">{trend[0].label}</span>
                <span className="font-semibold tabular-nums">{unit === "gpa" ? gpaText(trend[0].value) : format.percent(trend[0].value)}</span>
              </span>
              <span className="min-w-0 text-right">
                <span className="block truncate text-fg-muted">{trend[trend.length - 1].label}</span>
                <span className="font-semibold tabular-nums">{unit === "gpa" ? gpaText(trend[trend.length - 1].value) : format.percent(trend[trend.length - 1].value)}</span>
              </span>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

/* ── Exams this year ──────────────────────────────────────────────────── */

const STATUS = {
  published: { label: "Published", tone: "success" },
  "coming-soon": { label: "Coming soon", tone: "warning" },
  "not-started": { label: "Not started", tone: "neutral" },
} as const;

export function ExamsThisYearCard({ exams, tests, vis, subjectLabel }: { exams: ResultsOverview["exams"]; tests: ResultsOverview["classTests"]; vis: ResultsVisibility; subjectLabel: (id: string) => string }) {
  const format = useFormat();
  return (
    <Card as="section" title="Exams this year" icon={CalendarDays} iconStyle="tile" className="h-full">
      {exams.length === 0 ? (
        <p className="text-base text-fg-muted">No exams planned yet.</p>
      ) : (
        <ul className="divide-y divide-border/60">
          {exams.map((e) => {
            const s = STATUS[e.status];
            return (
              <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)_auto_minmax(0,1.3fr)_auto]">
                <p className="truncate text-base font-semibold text-fg">{e.name}</p>
                <p className="order-3 text-sm tabular-nums text-fg-muted sm:order-none sm:text-base">{format.dateRange(e.startDate, e.endDate)}</p>
                <StatusChip tone={s.tone} size="sm" dot className="justify-self-end sm:justify-self-start">
                  {e.withheld ? "Held by school" : s.label}
                </StatusChip>
                <p className="order-4 truncate text-sm text-fg sm:order-none sm:text-base">
                  {e.status === "published" && e.grade ? (
                    <span className="font-semibold">{e.gpa !== null ? `GPA ${e.gpa.toFixed(2)} · ${e.grade}` : `Grade ${e.grade}`}</span>
                  ) : e.status === "coming-soon" ? (
                    <span className="text-fg-muted">Results after the exam</span>
                  ) : (
                    <span className="text-fg-muted">—</span>
                  )}
                </p>
                {e.status === "published" && !e.withheld ? (
                  <Link to={`/student/results/${e.id}`} className={cn("order-5 inline-flex min-h-9 items-center justify-self-end rounded-pill border border-border px-4 text-sm font-semibold text-fg transition-colors hover:border-primary/40 hover:bg-surface-muted sm:order-none", focusRing)}>
                    View<span className="sr-only"> {e.name} result</span>
                  </Link>
                ) : (
                  <span className="order-5 hidden sm:order-none sm:block" />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {tests.length > 0 && (
        <div className="mt-3 border-t border-border/60 pt-3">
          <h3 className="text-sm font-semibold text-fg">Class tests</h3>
          <ul className="mt-1">
            {tests.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-1.5 text-sm sm:text-base">
                <span aria-hidden className="h-2 w-2 shrink-0 rounded-pill bg-primary" />
                <span className="min-w-0 flex-1 truncate text-fg">
                  {subjectLabel(t.subjectId)} {t.kind} test <span className="text-fg-muted">· {t.topic.replace(/ test$/i, "")}</span>
                </span>
                <span className="shrink-0 tabular-nums text-fg">
                  {vis.percentage && t.marks !== null ? `${t.marks}/${t.maxMarks} · ` : ""}
                  {format.date(t.date, { style: "dayMonth" })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

/* ── Subject strengths ────────────────────────────────────────────────── */

export function SubjectStrengthsCard({ data, vis, examId }: { data: NonNullable<ReturnType<typeof getSubjectStrengths>>; vis: ResultsVisibility; examId: string }) {
  const format = useFormat();
  return (
    <Card as="section" title="Subject Strengths" icon={BarChart3} iconStyle="tile" className="h-full">
      <HorizontalBarChart
        title="Your subjects, strongest first"
        max={100}
        dense
        // Without percentages the grade goes in the label and the bar shows the size only.
        data={data.rows.map((r) => ({ id: r.subjectId, label: vis.percentage ? r.name : `${r.name} · ${r.grade}`, value: r.percentage, fillClassName: scoreFill(r.percentage) }))}
        formatValue={(v) => (vis.percentage ? format.percent(v) : "")}
      />
      <div className="mt-4 flex flex-wrap gap-2">
        {data.strongest && (
          <Link to={`/student/results/${examId}/${data.strongest.subjectId}`} className={cn("rounded-pill", focusRing)}>
            <StatusChip tone="success" size="md" className="h-9 px-4">
              <Star aria-hidden className="h-4 w-4 fill-current" /> Strongest: {data.strongest.name}
            </StatusChip>
          </Link>
        )}
        {data.needsPractice && (
          <Link to={`/student/results/${examId}/${data.needsPractice.subjectId}`} className={cn("rounded-pill", focusRing)}>
            <StatusChip tone="warning" size="md" className="h-9 px-4">
              <TriangleAlert aria-hidden className="h-4 w-4" /> Needs practice: {data.needsPractice.name}
            </StatusChip>
          </Link>
        )}
      </div>
    </Card>
  );
}

/* ── Compared to last exam ────────────────────────────────────────────── */

export function ComparedCard({ data }: { data: NonNullable<ReturnType<typeof getSubjectChanges>> }) {
  return (
    <Card as="section" title="Compared to last exam" subtitle={`Against ${data.against}`} icon={LineChart} iconStyle="tile" className="h-full">
      <ul className="divide-y divide-border/60">
        {data.top.map((c) => {
          const up = c.change > 0;
          const Icon = up ? ArrowUp : c.change < 0 ? ArrowDown : Minus;
          return (
            <li key={c.subjectId} className="flex items-center justify-between gap-3 py-3 text-base">
              <span className="truncate text-fg">{c.name}</span>
              <span className={cn("inline-flex shrink-0 items-center gap-1 text-lg font-semibold tabular-nums", up ? "text-success" : c.change < 0 ? "text-warning" : "text-fg-muted")}>
                <Icon aria-hidden className="h-4 w-4" />
                {Math.abs(Math.round(c.change))}%<span className="sr-only">{up ? " up" : c.change < 0 ? " down" : ""}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* ── Teacher's remark ─────────────────────────────────────────────────── */

export function RemarkCard({ name, remark, examName }: { name: string | null; remark: string; examName: string }) {
  return (
    <Card as="section" title="Teacher's Remark" icon={MessageSquareQuote} iconStyle="tile" className="h-full">
      <figure className="flex items-start gap-3">
        <PersonAvatar name={name ?? "Class teacher"} src={null} size="lg" />
        <div className="min-w-0 flex-1">
          <figcaption className="text-base font-semibold text-fg">{name ?? "Your class teacher"}</figcaption>
          <blockquote className="mt-2 rounded-tile rounded-tl-none bg-primary-soft/70 px-4 py-3 text-base leading-relaxed text-fg">{remark}</blockquote>
          <p className="mt-2 text-sm text-fg-muted">{examName}</p>
        </div>
      </figure>
    </Card>
  );
}

/* ── Next goal ────────────────────────────────────────────────────────── */

export function NextGoalCard({ goal, examId }: { goal: NextGoal; examId: string | null }) {
  const bar = goal.bar;
  return (
    <Card as="section" title="Next Goal" icon={Target} iconStyle="tile" className="h-full">
      <p className="text-lg font-medium text-fg">{goal.title}</p>
      {bar && (
        <div className="mt-4">
          <ProgressBar value={bar.value - bar.from} max={bar.to - bar.from} size="md" label={`GPA ${bar.value.toFixed(2)} of the ${bar.to.toFixed(1)} goal`} />
          <p className="mt-2 flex justify-between text-base font-medium tabular-nums text-fg">
            <span>{bar.value.toFixed(2)}</span>
            <span>{bar.to.toFixed(2)}</span>
          </p>
        </div>
      )}
      {goal.subjectId && examId && (
        <Link to={`/student/results/${examId}/${goal.subjectId}#practice`} className={cn("mt-3 inline-flex min-h-9 items-center gap-1 rounded-control text-sm font-semibold text-primary hover:underline", focusRing)}>
          See your practice plan <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </Card>
  );
}

/** A subject's colour dot (identity is always in the text beside it). */
export function SubjectDot({ colorIndex, className }: { colorIndex: number; className?: string }) {
  return <span aria-hidden className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-pill", subjectDot(colorIndex), className)} />;
}
