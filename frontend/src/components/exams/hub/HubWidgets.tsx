import { formatDate } from "@/lib/format";
import { useState } from "react";
import { ArrowRight, CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, ClipboardList, Clock, FileText, GraduationCap, Sparkles, Trophy, UsersRound, type LucideIcon } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { AIInsightCard } from "@/components/ai/AIInsightCard";
import { AI_ICON } from "@/components/ai/aiIcons";
import { PillBarChart } from "@/components/charts/ColumnChart";
import { RingChart } from "@/components/charts/RingChart";
import { classesLabel, countdown, formatRange, formatWeekday, STAGE_ACTION, stageSteps } from "@/components/exams/meta";
import { SessionTimeline } from "@/components/exams/SessionTimeline";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CountUp } from "@/components/ui/CountUp";
import { Drawer } from "@/components/ui/drawer";
import { IconButton } from "@/components/ui/icon-button";
import { IconTile } from "@/components/ui/IconTile";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { MonthCalendar } from "@/components/ui/MonthCalendar";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ChartSkeleton, Skeleton } from "@/components/ui/skeleton";
import { StaggerItem } from "@/components/ui/Stagger";
import { StatusChip, type ChipTone } from "@/components/ui/StatusChip";
import { Stepper } from "@/components/ui/Stepper";
import { useExamAiSummary, useExamCalendar, useRemindSetters } from "@/hooks/exams/useExams";
import { isoDay } from "@/lib/dates";
import type { AIInsight } from "@/types/ai";
import type { ExamHub } from "@/types/exam";

const KPI_GRID = "grid gap-grid sm:grid-cols-2 min-[1360px]:grid-cols-4";

/* ── KPIs ─────────────────────────────────────────────────────────────── */

/** One centred figure of the "Exams This Session" card. */
function Figure({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex-1 text-center">
      <p className="text-kpi font-semibold leading-none tracking-tight tabular text-fg">
        <CountUp value={value} />
      </p>
      <p className="mt-1.5 text-xs text-fg-muted">{label}</p>
    </div>
  );
}

export function HubKpis({ hub }: { hub: ExamHub }) {
  const cur = hub.current;
  const readyPct = hub.papers.total ? Math.round((hub.papers.ready / hub.papers.total) * 100) : 0;
  return (
    <div className={KPI_GRID}>
      <StaggerItem>
        {cur ? (
          <KpiCard
            highlighted
            label="Current Exam"
            icon={CalendarDays}
            value={cur.exam.name}
            valueSize="xl"
            valueCaption={`${formatRange(cur.exam.startDate, cur.exam.endDate)}${cur.startsInDays !== null ? ` · ${countdown(cur.startsInDays)}` : ""}`}
            footer={
              <div className="border-t border-primary-foreground/20 pt-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-pill bg-primary-foreground/15 px-2.5 py-0.5 text-xs font-medium text-primary-foreground">
                  {classesLabel(cur.exam.classIds)} · {cur.sections} sections
                </span>
              </div>
            }
            link={{ to: `/exams/${cur.exam.id}/papers`, label: `Open ${cur.exam.name}` }}
          />
        ) : (
          <KpiCard highlighted label="Current Exam" icon={CalendarDays} value="None" valueSize="xl" valueCaption="Create the next exam to start planning" link={{ to: "/exams/new", label: "Create an exam" }} />
        )}
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="Exams This Session"
          icon={ClipboardList}
          body={
            <div className="flex flex-1 items-center divide-x divide-border">
              <Figure value={hub.counts.terminal} label="Terminal" />
              <Figure value={hub.counts.classTests} label="Class Tests" />
            </div>
          }
          footer={<ProgressBar value={hub.counts.terminalDone} max={Math.max(1, hub.counts.terminal)} size="xs" label={`${hub.counts.terminalDone} of ${hub.counts.terminal} terminal exams done`} />}
          link={{ to: "/exams/list", label: "Open all exams" }}
        />
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="Papers Ready"
          icon={FileText}
          body={
            <div className="flex flex-1 items-center justify-center gap-5">
              <RingChart value={readyPct} showValue size="lg" thickness={8} tone="brand" className="h-[4.5rem] w-[4.5rem] text-base" label={`${readyPct}% of question papers ready`} />
              <p className="whitespace-nowrap text-3xl font-semibold tracking-tight tabular text-fg">
                {hub.papers.ready} / {hub.papers.total}
              </p>
            </div>
          }
          link={cur ? { to: `/exams/${cur.exam.id}/papers`, label: "Open question papers" } : undefined}
        />
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="Results Published"
          icon={Trophy}
          value={`${hub.results.published} of ${hub.results.total}`}
          footer={
            hub.results.latest ? (
              <StatusChip tone="success" className="gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                {hub.results.latest}
                <Check className="h-3.5 w-3.5" aria-hidden />
              </StatusChip>
            ) : (
              <span className="text-xs text-fg-muted">No results yet</span>
            )
          }
          link={hub.lastPerformance ? { to: `/exams/${hub.lastPerformance.examId}/results`, label: "Open results" } : undefined}
        />
      </StaggerItem>
    </div>
  );
}

export function HubKpisSkeleton() {
  return <div className={KPI_GRID}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>;
}

/* ── Lifecycle ────────────────────────────────────────────────────────── */

export function LifecycleCard({ hub }: { hub: ExamHub }) {
  const navigate = useNavigate();
  const cur = hub.current;
  if (!cur) return null;
  // The stage that needs work comes first (e.g. overdue papers), then the one in progress.
  const active = hub.lifecycle.find((s) => s.status === "attention") ?? hub.lifecycle.find((s) => s.status === "active");
  return (
    <Card
      title={`${cur.exam.name} · Lifecycle`}
      icon={Trophy}
      wrapHeader
      actions={
        active && (
          <Button size="sm" variant="outline" shape="pill" onClick={() => navigate(active.to)}>
            {STAGE_ACTION[active.id] ?? "Open"}
            <ArrowRight aria-hidden />
          </Button>
        )
      }
    >
      <Stepper variant="lifecycle" steps={stageSteps(hub.lifecycle)} current={0} onStepClick={(i) => navigate(hub.lifecycle[i].to)} />
    </Card>
  );
}

/* ── Session timeline ─────────────────────────────────────────────────── */

export function TimelineCard({ hub, today }: { hub: ExamHub; today: string }) {
  return (
    <Card title="Session Timeline" icon={CalendarDays} className="h-full">
      <SessionTimeline start={hub.session.start} end={hub.session.end} today={today} items={hub.timeline} />
    </Card>
  );
}

/* ── Needs your action ────────────────────────────────────────────────── */

interface ActionRow {
  key: string;
  label: string;
  icon: LucideIcon;
  tone: ChipTone;
  chip: ChipTone;
  count: number;
  to: string;
}

export function NeedsActionCard({ hub }: { hub: ExamHub }) {
  const id = hub.current?.exam.id;
  const rows: ActionRow[] = id
    ? [
        { key: "review", label: "Papers to review", icon: FileText, tone: "orange", chip: "warning", count: hub.needs.papersToReview, to: `/exams/${id}/papers?status=submitted` },
        { key: "overdue", label: "Overdue papers", icon: Clock, tone: "danger", chip: "danger", count: hub.needs.overduePapers, to: `/exams/${id}/papers?status=overdue` },
        { key: "marks", label: "Marks to approve", icon: CheckCircle2, tone: "success", chip: "success", count: hub.needs.marksToApprove, to: `/exams/${id}/marks?status=verified` },
        { key: "duty", label: "Invigilators unassigned", icon: UsersRound, tone: "info", chip: "info", count: hub.needs.invigilatorsUnassigned, to: `/exams/${id}/seating` },
      ]
    : [];
  return (
    <Card title="Needs Your Action" icon={CircleAlert} className="h-full">
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-fg-muted">Nothing to do until the next exam is set up.</p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((r) => (
            <li key={r.key}>
              <Link to={r.to} className="group flex items-center gap-3 rounded-control px-1 py-1 transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                <IconTile icon={r.icon} tone={r.tone} size="sm" />
                <span className="min-w-0 flex-1 text-sm font-medium leading-tight text-fg">{r.label}</span>
                <StatusChip tone={r.count ? r.chip : "neutral"} className="min-w-8 justify-center tabular">
                  {r.count}
                </StatusChip>
                <ChevronRight className="h-4 w-4 shrink-0 text-fg-muted transition-transform duration-fast group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ── Last exam performance ────────────────────────────────────────────── */

export function PerformanceCard({ hub }: { hub: ExamHub }) {
  const p = hub.lastPerformance;
  return (
    <Card title="Last Exam Performance" icon={GraduationCap} className="h-full">
      {!p ? (
        <p className="py-6 text-center text-sm text-fg-muted">Results appear here once they're published.</p>
      ) : (
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-stretch gap-x-3">
          <Link
            to={`/exams/${p.examId}/results`}
            aria-label={`Open ${p.examName} results`}
            className="flex shrink-0 flex-col gap-1.5 rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            <span className="text-sm font-semibold text-fg">{p.examName}</span>
            <span className="flex items-center gap-3">
              <span className="flex flex-col items-center gap-1">
                <RingChart value={p.passRate} showValue size="lg" thickness={8} tone="brand" className="h-20 w-20 text-base" label={`${p.passRate}% passed`} />
                <span className="text-xs text-fg-muted">Pass Rate</span>
              </span>
              <span className="flex flex-col">
                <span className="text-xs text-fg-muted">Avg GPA</span>
                <span className="text-2xl font-semibold tabular text-fg">{p.avgGpa.toFixed(2)}</span>
              </span>
            </span>
          </Link>
          <div className="min-w-0 border-l border-border pl-3">
            <p className="text-xs font-medium text-fg">By Class</p>
            <PillBarChart
              title={`${p.examName}: pass rate by class`}
              data={p.byClass.map((c) => ({ label: String(c.grade), fullLabel: `Class ${c.grade}`, value: c.passRate }))}
              height={64}
              max={100}
              radius={4}
              maxBarSize={22}
              defaultActive={-1}
              tone={() => "light"}
              formatValue={(v) => `${v}%`}
            />
          </div>
        </div>
      )}
    </Card>
  );
}

/* ── Upcoming class tests ─────────────────────────────────────────────── */

export function UpcomingTestsCard({ hub }: { hub: ExamHub }) {
  return (
    <Card title="Upcoming Class Tests" icon={ClipboardList} className="h-full" arrow={{ label: "Open class tests", to: "/exams/class-tests" }}>
      {hub.upcomingTests.length === 0 ? (
        <p className="py-6 text-center text-sm text-fg-muted">No class tests scheduled.</p>
      ) : (
        <ul>
          {hub.upcomingTests.map((t) => {
            // First name only, so the whole line fits beside the date and the status.
            const teacher = t.teacher?.name.replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "").split(" ")[0];
            const line = `Class ${t.sectionShort} · ${t.subjectName} ${t.kind}${teacher ? ` · ${teacher}` : ""}`;
            return (
              <li key={t.id} className="flex items-center gap-2 rounded-control px-2 py-1.5 text-xs odd:bg-surface-muted">
                <span className="w-[4.6rem] shrink-0 whitespace-nowrap font-medium tabular text-fg">{formatWeekday(t.date).replace(",", "")}</span>
                <span className="min-w-0 flex-1 text-fg sm:truncate" title={`${line}${t.teacher ? ` (${t.teacher.name})` : ""}`}>
                  {line}
                </span>
                <StatusChip tone={t.approval === "approved" ? "exam-approved" : "exam-pending-review"} className="h-5 shrink-0 px-2 text-2xs">
                  {t.approval === "approved" ? "Approved" : "Pending"}
                </StatusChip>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/* ── AI summary ───────────────────────────────────────────────────────── */

export function ExamAiCard() {
  const navigate = useNavigate();
  const summary = useExamAiSummary();
  const remind = useRemindSetters();
  const run = async (i: AIInsight) => {
    const a = i.action;
    if (!a) return;
    if (a.kind === "remind-setters" && a.payload?.examId) {
      const r = await remind.mutateAsync(a.payload.examId);
      toast.success(`Reminder sent to ${r.teachers} ${r.teachers === 1 ? "teacher" : "teachers"}.`, { description: `${r.papers} papers still open.` });
      return;
    }
    if (a.payload?.to) navigate(a.payload.to);
  };
  return (
    <AIInsightCard
      title="AI Summary"
      className="h-full"
      rowAppearance="plain"
      headerAction={<span className="sr-only">Generated by AI</span>}
      loading={summary.isPending}
      error={summary.isError ? { onRetry: () => void summary.refetch() } : undefined}
      // The two most pressing points; the rest live on their own pages.
      items={(summary.data ?? []).slice(0, 2).map((i) => ({
        id: i.id,
        icon: AI_ICON[i.icon] ?? Sparkles,
        text: i.text,
        actionLabel: i.action?.label,
        doneLabel: i.action?.kind === "navigate" ? undefined : "Sent",
        onAction: i.action
          ? () =>
              run(i).catch((e: unknown) => {
                toast.error(e instanceof Error ? e.message : "Couldn't do that. Please try again.");
                throw e;
              })
          : undefined,
      }))}
    />
  );
}

/* ── Exam calendar (drawer) ───────────────────────────────────────────── */

export function ExamCalendarDrawer({ open, onOpenChange, today }: { open: boolean; onOpenChange: (open: boolean) => void; today: string }) {
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const cal = useExamCalendar(month);
  const date = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1);
  const move = (n: number) => setMonth(isoDay(new Date(date.getFullYear(), date.getMonth() + n, 1)).slice(0, 7));
  const days: Record<string, { tone: "info" | "success"; label: string }> = {};
  for (const t of cal.data?.tests ?? []) days[t.date] = { tone: "success", label: "Class tests" };
  for (const e of cal.data?.exams ?? []) days[e.date] = { tone: "info", label: e.name };
  const examsThisMonth = [...new Map((cal.data?.exams ?? []).map((e) => [e.examId, e])).values()];
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title="Exam Calendar"
      description="Terminal exam days and class tests"
      widthClassName="max-w-md"
      headerAction={
        <div className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} size="sm" label="Previous month" onClick={() => move(-1)} />
          <IconButton icon={ChevronRight} size="sm" label="Next month" onClick={() => move(1)} />
        </div>
      }
    >
      <div className="space-y-4 p-5">
        <p aria-live="polite" className="text-sm font-semibold text-fg">
          {formatDate(date, { style: "monthYearLong" })}
        </p>
        {cal.isPending ? (
          <Skeleton className="h-72 rounded-tile" />
        ) : (
          <MonthCalendar month={date} today={today} days={days} legend={[{ tone: "info", label: "Exam day" }, { tone: "success", label: "Class tests" }]} />
        )}
        {examsThisMonth.length > 0 && (
          <ul className="space-y-1 text-sm">
            {examsThisMonth.map((e) => (
              <li key={e.examId}>
                <Link to={`/exams/${e.examId}/routine`} className="text-primary hover:underline">
                  {e.name} routine
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Drawer>
  );
}

/* ── Skeleton ─────────────────────────────────────────────────────────── */

export function HubSkeleton() {
  return (
    <div className="space-y-grid">
      <HubKpisSkeleton />
      <Skeleton className="h-44 rounded-card" />
      <div className="grid gap-grid min-[1360px]:grid-cols-[minmax(0,5fr)_minmax(0,2fr)]">
        <ChartSkeleton />
        <ListSkeleton rows={4} />
      </div>
    </div>
  );
}
