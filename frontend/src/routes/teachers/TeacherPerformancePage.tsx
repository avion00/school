import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, ChevronDown, Download, LayoutGrid, MessageSquareQuote, Play, Sparkles, Trophy } from "lucide-react";
import { toast } from "sonner";

import { AIInsightCard } from "@/components/ai/AIInsightCard";
import { AI_ICON } from "@/components/ai/aiIcons";
import { BarChart } from "@/components/charts/BarChart";
import { RadarChart } from "@/components/charts/RadarChart";
import { Sparkline } from "@/components/charts/Sparkline";
import { PageHeader } from "@/components/layout/PageHeader";
import { StartEvaluationDialog } from "@/components/teachers/performance/StartEvaluationDialog";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { FeedbackCard, FeedbackCardSkeleton } from "@/components/ui/FeedbackCard";
import { GradeBadge } from "@/components/ui/GradeBadge";
import { PodiumCard } from "@/components/ui/PodiumCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton, SkeletonCircle, SkeletonText } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StarRating } from "@/components/ui/StarRating";
import { StatGroup, StatGroupSkeleton } from "@/components/ui/StatGroup";
import { useAiRecommendations } from "@/hooks/teachers/useTeacherAi";
import { usePerformance } from "@/hooks/teachers/useTeachers";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadCsv } from "@/lib/csv";
import { panelSwap } from "@/lib/motion";
import { departmentName } from "@/lib/teachers";
import { cn } from "@/lib/utils";
import type { Evaluation, Term } from "@/types/teacher";
import { termName } from "@/lib/settings/academicYear";

// Term names follow Settings › Academic Year.
const TERMS = [
  { value: "term1" as const, get label() { return termName(0); } },
  { value: "term2" as const, get label() { return termName(1); } },
  { value: "year" as const, label: "Year" },
];
const compareLabel = (term: Term) => (term === "term2" ? termName(0) : "Last year");

/** Same cards, titles' places and grid as the loaded page, so nothing jumps. */
function PerformanceSkeleton() {
  const title = <Skeleton className="mb-5 h-5 w-44 rounded-pill" />;
  return (
    <div className="space-y-grid" aria-hidden>
      <Card className="p-card">
        {title}
        <StatGroupSkeleton />
      </Card>
      <div className="grid gap-grid lg:grid-cols-2 2xl:grid-cols-dash-4-3-3">
        <Card className="p-card">
          {title}
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-44 rounded-tile" />)}
          </div>
        </Card>
        <Card className="p-card">
          {title}
          <SkeletonCircle className="mx-auto h-52 w-52" />
        </Card>
        <Card className="p-card lg:col-span-2 2xl:col-span-1">
          {title}
          <SkeletonText lines={5} className="space-y-4" />
        </Card>
      </div>
      <Card className="p-card">
        {title}
        <TableSkeleton rows={6} />
      </Card>
    </div>
  );
}

/** Teachers › Performance & Evaluation (design image 9). */
export function TeacherPerformancePage() {
  const [state, update] = useUrlState({ term: "term1" });
  const term = (TERMS.some((t) => t.value === state.term) ? state.term : "term1") as Term;
  const perf = usePerformance(term);
  const recs = useAiRecommendations(term);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [evaluating, setEvaluating] = useState(false);
  const [allFeedback, setAllFeedback] = useState(false);
  const p = perf.data;

  const toggle = (id: string) => setExpanded((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const columns: DataTableColumn<Evaluation>[] = [
    {
      key: "teacher", header: "Teacher", sortValue: (e) => e.name,
      render: (e) => (
        <span className="flex items-center gap-3">
          <PersonAvatar name={e.name} src={e.photoUrl} size="sm" />
          <span className="truncate font-medium text-fg">{e.name}</span>
        </span>
      ),
    },
    { key: "department", header: "Department", hideOnMobile: true, sortValue: (e) => e.department, render: (e) => departmentName(e.department) },
    {
      key: "results", header: "Results", width: "w-44", sortValue: (e) => e.scores.results,
      render: (e) => <ProgressBar value={e.scores.results} showValue size="xs" label={`${e.name} results ${e.scores.results}%`} />,
    },
    { key: "attendance", header: "Attendance", hideOnMobile: true, sortValue: (e) => e.scores.attendance, render: (e) => <span className="tabular">{e.scores.attendance}%</span> },
    { key: "syllabus", header: "Syllabus", hideOnMobile: true, sortValue: (e) => e.scores.syllabus, render: (e) => <span className="tabular">{e.scores.syllabus}%</span> },
    { key: "feedback", header: "Feedback", hideOnMobile: true, sortValue: (e) => e.scores.feedback, render: (e) => <StarRating value={e.scores.feedback} /> },
    {
      key: "overall", header: "Overall", sortValue: (e) => e.overall,
      render: (e) => (
        <span className="flex items-center gap-2">
          <GradeBadge grade={e.grade} />
          <span className="text-xs tabular text-fg-muted">{e.overall.toFixed(1)}</span>
        </span>
      ),
    },
    { key: "trend", header: "Trend", hideOnMobile: true, render: (e) => <Sparkline data={e.trend} label={`${e.name} score trend`} className="h-8 w-20" /> },
  ];

  const exportCsv = () => {
    if (!p) return;
    downloadCsv(
      `teacher-performance-${term}`,
      ["Teacher", "Department", "Subject", "Results %", "Attendance %", "Syllabus %", "Feedback (5)", "Overall (5)", "Grade", "Note"],
      p.scorecards.map((e) => [e.name, departmentName(e.department), e.subject, e.scores.results, e.scores.attendance, e.scores.syllabus, e.scores.feedback, e.overall, e.grade, e.note]),
    );
    toast.success(`Performance report exported (${TERMS.find((t) => t.value === term)?.label}).`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Teachers", to: "/teachers" }, { label: "Performance" }]}
        title="Performance & Evaluation"
        description="Scores update automatically from results, attendance and feedback."
        actions={
          <>
            <SegmentedControl options={TERMS} value={term} onChange={(v) => update({ term: v })} size="md" variant="surface" ariaLabel="Term" />
            <Button permission="teachers.export" variant="outline-primary" size="lg" shape="pill" onClick={exportCsv} disabled={!p}>
              <Download aria-hidden />
              Export Report
            </Button>
            <Button permission="teachers.edit" size="lg" shape="pill" onClick={() => setEvaluating(true)}>
              <Play aria-hidden />
              Start Evaluation
            </Button>
          </>
        }
      />

      <AsyncContent
        query={perf}
        skeleton={<PerformanceSkeleton />}
        isEmpty={(d) => !d || d.scorecards.length === 0}
        frame={(n) => <Card className="p-card">{n}</Card>}
        empty={{ title: "No evaluations yet", description: "Scores appear once results and feedback are in.", icon: Trophy }}
      >
        {(d) => (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={d.term} variants={panelSwap} initial="hidden" animate="show" exit="exit">
              <Stagger className="space-y-grid">
                <StaggerItem>
                  <Card title="Performance Overview" icon={BarChart3}>
                    <StatGroup
                      items={d.stats.map((s) => ({
                        label: s.label,
                        value: s.value,
                        trend: { value: s.delta.replace(/^[+-]/, ""), direction: s.delta.startsWith("-") ? "down" : "up" },
                        sparkline: s.trend,
                      }))}
                    />
                  </Card>
                </StaggerItem>

                <div className="grid gap-grid lg:grid-cols-2 2xl:grid-cols-dash-4-3-3">
                  <StaggerItem>
                    <Card title="Top Performers" icon={Trophy} className="h-full">
                      <PodiumCard
                        entries={d.top.map((e) => ({ id: e.teacherId, name: e.name, photoUrl: e.photoUrl, subtitle: e.subject, value: `${e.overall.toFixed(1)}/5`, to: `/teachers/${e.teacherId}?tab=performance` }))}
                      />
                    </Card>
                  </StaggerItem>
                  <StaggerItem>
                    <Card title="Score Breakdown" icon={LayoutGrid} className="h-full" subtitle="School average, 0–100">
                      <RadarChart title="School-wide score breakdown" data={d.breakdown} valueLabel="School average" height={240} />
                    </Card>
                  </StaggerItem>
                  <StaggerItem className="lg:col-span-2 2xl:col-span-1">
                    <AIInsightCard
                      title="AI Recommendations"
                      loading={recs.isPending}
                      error={recs.isError ? { onRetry: () => void recs.refetch() } : undefined}
                      generatedAt={recs.dataUpdatedAt ? new Date(recs.dataUpdatedAt).toISOString() : null}
                      items={(recs.data ?? []).map((r) => ({ id: r.id, icon: AI_ICON[r.icon] ?? Sparkles, text: r.text }))}
                    />
                  </StaggerItem>
                </div>

                <StaggerItem>
                  <Card title="Teacher Scorecards" icon={LayoutGrid} subtitle="Expand a row for the auto-generated evaluation note">
                    <DataTable
                      empty={{ title: "No scorecards this term", description: "Scores appear after evaluations are recorded." }} caption={`Teacher scorecards, ${TERMS.find((t) => t.value === term)?.label}`}
                      columns={columns}
                      rows={d.scorecards}
                      rowKey={(e) => e.teacherId}
                      dimmed={perf.isPlaceholderData}
                      pageSize={8}
                      minWidth="min-w-[60rem]"
                      rowActions={(e) => {
                        const open = expanded.includes(e.teacherId);
                        return (
                          <Button variant="outline" size="xs" shape="pill" aria-expanded={open} onClick={() => toggle(e.teacherId)}>
                            View
                            <ChevronDown className={cn("transition-transform duration-normal", open && "rotate-180")} aria-hidden />
                          </Button>
                        );
                      }}
                      expandedRow={(e) =>
                        expanded.includes(e.teacherId) ? (
                          <p className="flex items-start gap-2 rounded-tile bg-ai-gradient px-4 py-3 text-sm text-fg">
                            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-ai" aria-hidden />
                            <span>
                              <span className="font-semibold">Auto-evaluation note:</span> {e.note}
                            </span>
                          </p>
                        ) : null
                      }
                    />
                  </Card>
                </StaggerItem>

                <div className="grid gap-grid xl:grid-cols-2">
                  <StaggerItem>
                    <Card title="Department Comparison" icon={BarChart3} className="h-full">
                      <BarChart
                        title="Average score by department, percent"
                        data={d.departments}
                        xKey="department"
                        series={[
                          { key: "thisTerm", label: "This term" },
                          { key: "lastTerm", label: compareLabel(term), hatched: true },
                        ]}
                        formatValue={(v) => `${v}%`}
                        height={240}
                      />
                    </Card>
                  </StaggerItem>
                  <StaggerItem>
                    <Card
                      title="Feedback Highlights"
                      icon={MessageSquareQuote}
                      className="h-full"
                      actions={
                        <Button variant="link" size="sm" onClick={() => setAllFeedback((v) => !v)}>
                          {allFeedback ? "Show fewer" : "View all"}
                        </Button>
                      }
                    >
                      {d.feedback.length ? (
                        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                          {d.feedback.slice(0, allFeedback ? 6 : 3).map((f) => (
                            <FeedbackCard key={f.id} author={f.author} role={f.authorRole} rating={f.rating} text={f.text} seed={f.photoSeed} />
                          ))}
                        </div>
                      ) : (
                        <div className="grid gap-3 md:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <FeedbackCardSkeleton key={i} />)}</div>
                      )}
                    </Card>
                  </StaggerItem>
                </div>
              </Stagger>
            </motion.div>
          </AnimatePresence>
        )}
      </AsyncContent>

      <StartEvaluationDialog open={evaluating} onOpenChange={setEvaluating} teachers={(p?.scorecards ?? []).map((e) => ({ id: e.teacherId, name: e.name })).sort((a, b) => a.name.localeCompare(b.name))} />
    </div>
  );
}
