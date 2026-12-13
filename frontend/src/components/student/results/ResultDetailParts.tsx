/**
 * One exam's result (`/student/results/:examId`): the summary strip, subject
 * marks (a table on wide screens, cards on phones), grade mix, highlights and
 * the comparison with the previous exam.
 */
import { ArrowLeft, Award, BarChart3, ChevronRight, LineChart, PieChart, Star, Target, TrendingUp, Trophy } from "lucide-react";
import { Link } from "react-router-dom";

import { BarChart } from "@/components/charts/BarChart";
import { DonutChart } from "@/components/charts/DonutChart";
import { gradeTone } from "@/components/exams/meta";
import { Breadcrumbs, type Crumb } from "@/components/layout/Breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Skeleton } from "@/components/ui/skeleton";
import { StatGroup, type StatItem } from "@/components/ui/StatGroup";
import { StatusChip } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { gradeColor, scoreFill, type ExamResultView, type ExamSubjectRow, type ResultsVisibility } from "@/lib/student/results";
import { subjectDot } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

/* ── Summary ──────────────────────────────────────────────────────────── */

export function ExamSummaryStrip({ summary }: { summary: ExamResultView["summary"] }) {
  const format = useFormat();
  const items: StatItem[] = [];
  if (summary.gpa !== null) items.push({ label: "GPA", value: summary.gpa, format: (v) => v.toFixed(2) });
  items.push({ label: "Grade", value: summary.grade });
  if (summary.percentage !== null) items.push({ label: "Percentage", value: summary.percentage, format: (v) => format.percent(v) });
  if (summary.rank !== null)
    items.push({
      label: "Rank",
      value: (
        <span className="inline-flex items-center gap-2">
          <Trophy aria-hidden className="h-6 w-6 text-accent-gold" />
          {summary.rank}
          {summary.of ? <span className="text-xl font-medium text-fg-muted">of {summary.of}</span> : null}
        </span>
      )
    });
  items.push({
    label: "Result",
    value: (summary.result === "pass" ? <span className="text-success">Passed ✓</span> : summary.result === "re-exam" ? <StatusChip tone="warning" size="md">Re-exam</StatusChip> : <span className="text-fg-muted">Held</span>),
    hint: summary.result === "re-exam" ? `In ${summary.reExam.join(", ")}. Your teachers will help you prepare — you can do this.` : undefined,
  });
  return (
    <Card as="section" aria-label="Result summary" className="p-card">
      <StatGroup items={items} className={cn("grid-cols-2 gap-x-4", items.length >= 5 ? "lg:grid-cols-5 xl:grid-cols-5" : "lg:grid-cols-4")} />
    </Card>
  );
}

/* ── Subject marks ────────────────────────────────────────────────────── */

const marksOf = (n: number | null, full: number | null) => (n === null ? "—" : full ? `${n} / ${full}` : String(n));

export function SubjectMarksTable({ rows, examId, vis }: { rows: ExamSubjectRow[]; examId: string; vis: ResultsVisibility }) {
  const format = useFormat();
  const marks = vis.percentage;
  return (
    <Card as="section" title="Subject-wise Marks" icon={BarChart3} iconStyle="tile" bodyClassName="px-0 pb-2 sm:px-0">
      {/* Wide screens: a table. Each row opens the subject. */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full whitespace-nowrap text-left text-base">
          <caption className="sr-only">Your marks by subject. Select a subject to see its detail.</caption>
          <thead>
            <tr className="bg-surface-muted text-sm text-fg-muted">
              <th scope="col" className="py-2.5 pl-card pr-3 font-medium">Subject</th>
              {marks && <th scope="col" className="px-3 py-2.5 text-center font-medium">Theory</th>}
              {marks && <th scope="col" className="px-3 py-2.5 text-center font-medium">Practical</th>}
              {marks && <th scope="col" className="px-3 py-2.5 text-center font-medium">Total</th>}
              <th scope="col" className="px-3 py-2.5 text-center font-medium">Grade</th>
              {vis.gpa && <th scope="col" className="px-3 py-2.5 text-center font-medium">Grade Point</th>}
              {marks && <th scope="col" className="px-3 py-2.5 font-medium">Performance</th>}
              <th scope="col" className="w-10 pr-card"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {rows.map((r) => (
              <tr key={r.subjectId} className={cn("group relative transition-colors hover:bg-surface-muted/60", r.needsPractice && "bg-warning-soft/60 hover:bg-warning-soft")}>
                <th scope="row" className="py-3 pl-card pr-3 font-medium">
                  <Link to={`/student/results/${examId}/${r.subjectId}`} className={cn("flex items-center gap-3 rounded-control text-fg after:absolute after:inset-0 after:content-['']", focusRing)}>
                    <span aria-hidden className={cn("h-6 w-1 rounded-pill", subjectDot(r.colorIndex))} />
                    {r.name}
                    {r.needsPractice && <span className="sr-only"> (needs practice)</span>}
                  </Link>
                </th>
                {marks && <td className="px-3 py-3 text-center tabular-nums">{r.absent ? "Absent" : marksOf(r.theory, r.theoryFull)}</td>}
                {marks && <td className="px-3 py-3 text-center tabular-nums">{r.absent ? "—" : marksOf(r.practical, r.practicalFull)}</td>}
                {marks && <td className="px-3 py-3 text-center font-semibold tabular-nums">{r.absent ? "—" : r.total}</td>}
                <td className="px-3 py-3 text-center">
                  <StatusChip tone={gradeTone(r.grade)} size="sm" className="min-w-10 justify-center">{r.grade}</StatusChip>
                </td>
                {vis.gpa && <td className="px-3 py-3 text-center tabular-nums">{r.gradePoint.toFixed(1)}</td>}
                {marks && (
                  <td className="w-[22%] px-3 py-3">
                    <ProgressBar value={r.percentage} size="md" tone={r.percentage < 70 ? "warning" : "brand"} label={`${r.name}: ${format.percent(r.percentage)}`} />
                  </td>
                )}
                <td className="pr-card text-fg-muted">
                  <ChevronRight aria-hidden className="h-5 w-5 transition-transform group-hover:translate-x-0.5" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phones: one card per subject. */}
      <ul className="space-y-2 px-3 md:hidden">
        {rows.map((r) => (
          <li key={r.subjectId}>
            <Link
              to={`/student/results/${examId}/${r.subjectId}`}
              className={cn("flex items-center gap-3 rounded-tile border border-border/60 p-3", r.needsPractice ? "bg-warning-soft/60" : "bg-surface", focusRing)}
            >
              <span aria-hidden className={cn("h-10 w-1 shrink-0 rounded-pill", subjectDot(r.colorIndex))} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-semibold text-fg">{r.name}</span>
                {marks && (
                  <span className="mt-0.5 block text-sm tabular-nums text-fg-muted">
                    {r.absent ? "Absent" : `${r.total} / ${r.full}${r.practical !== null ? ` · Th ${r.theory ?? "—"} · Pr ${r.practical}` : ""}`}
                  </span>
                )}
                {marks && !r.absent && (
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-pill bg-surface-muted">
                    <span className={cn("block h-full rounded-pill", scoreFill(r.percentage))} style={{ width: `${Math.min(100, r.percentage)}%` }} />
                  </span>
                )}
              </span>
              <StatusChip tone={gradeTone(r.grade)} size="sm" className="min-w-10 justify-center">{r.grade}</StatusChip>
              <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-fg-muted" />
              {r.needsPractice && <span className="sr-only">Needs practice</span>}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ── Grade mix ────────────────────────────────────────────────────────── */

export function GradeMixCard({ mix }: { mix: ExamResultView["gradeMix"] }) {
  if (!mix.length) return null;
  const top = mix[0];
  return (
    <Card as="section" title="Grade Mix" icon={PieChart} iconStyle="tile">
      <div className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] items-center gap-5">
        <DonutChart bare title={`Grades: ${mix.map((m) => `${m.count} ${m.grade}`).join(", ")}`} height={160} data={mix.map((m) => ({ label: m.grade, value: m.count, color: gradeColor(m.grade) }))} center={{ value: top.grade, label: String(top.count) }} valueFormatter={(v) => `${v} ${v === 1 ? "subject" : "subjects"}`} />
        <ul className="space-y-2.5">
          {mix.map((m) => (
            <li key={m.grade} className="flex items-center gap-3 text-base">
              <span aria-hidden className="h-3 w-3 rounded-pill" style={{ background: gradeColor(m.grade) }} />
              <span className="flex-1 font-medium text-fg">{m.grade}</span>
              <span className="tabular-nums text-fg">{m.count}</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

/* ── Highlights ───────────────────────────────────────────────────────── */

const HIGHLIGHT = {
  top: { icon: Star, cls: "text-accent-gold" },
  improved: { icon: TrendingUp, cls: "text-success" },
  focus: { icon: Target, cls: "text-warning" },
} as const;

export function HighlightsCard({ items }: { items: ExamResultView["highlights"] }) {
  if (!items.length) return null;
  return (
    <Card as="section" title="Your Highlights" icon={Star} iconStyle="tile">
      <ul className="space-y-2">
        {items.map((h) => {
          const { icon: Icon, cls } = HIGHLIGHT[h.kind];
          return (
            <li key={h.kind} className="flex items-center gap-3 rounded-tile bg-surface-muted px-3.5 py-2.5 text-base text-fg">
              <Icon aria-hidden className={cn("h-5 w-5 shrink-0", cls)} />
              {h.text}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* ── Compared with the previous exam ──────────────────────────────────── */

export function CompareChartCard({ compare, id }: { compare: NonNullable<ExamResultView["compare"]>; id?: string }) {
  return (
    <Card as="section" id={id} title={`Compared to ${compare.against}`} icon={LineChart} iconStyle="tile" className="scroll-mt-24">
      <BarChart
        title={`This exam compared with ${compare.against}, by subject (%)`}
        data={compare.rows.map((r) => ({ subject: r.name, now: r.now, before: r.before }))}
        xKey="subject"
        height={240}
        barSize={22}
        valueLabels
        formatValue={(v) => String(v)}
        series={[
          { key: "now", label: "This exam" },
          { key: "before", label: compare.against, color: "hsl(var(--color-primary-light))" },
        ]}
      />
      <p className="sr-only">
        {compare.rows.map((r) => `${r.name}: ${r.now}% now, ${r.before}% before.`).join(" ")}
      </p>
    </Card>
  );
}

/* ── Shared page pieces (exam, subject and report card pages) ──────────── */

/** ← back plus the breadcrumb, as on the other student detail pages. */
export function ResultsTrail({ crumbs, back }: { crumbs: Crumb[]; back: string }) {
  return (
    <div className="flex items-center gap-3">
      <Link to={back} aria-label="Back" className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-pill text-fg hover:bg-surface-muted", focusRing)}>
        <ArrowLeft className="h-5 w-5" />
      </Link>
      <Breadcrumbs items={crumbs} className="min-w-0 text-base [&_li]:truncate" />
    </div>
  );
}

/** One skeleton in the detail pages' shape. */
export function ResultDetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading result" className="space-y-grid">
      <Skeleton className="h-5 w-56" />
      <Skeleton className="h-12 w-80" />
      <Skeleton className="h-28 w-full rounded-card" />
      <div className="grid gap-grid lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Skeleton className="h-96 rounded-card" />
        <Skeleton className="h-96 rounded-card" />
      </div>
    </div>
  );
}

/** Not published (or not mine): never a hint of what the result is. */
export function ResultNotAvailable() {
  return (
    <div className="space-y-grid">
      <ResultsTrail back="/student/results" crumbs={[{ label: "Results", to: "/student/results" }, { label: "Not available" }]} />
      <Card className="p-card">
        <EmptyState
          icon={Award}
          title="This result isn't available"
          description="Results will appear here when your school publishes them."
          action={
            <Button asChild variant="outline" className="rounded-pill">
              <Link to="/student/results">See your results</Link>
            </Button>
          }
        />
      </Card>
    </div>
  );
}
