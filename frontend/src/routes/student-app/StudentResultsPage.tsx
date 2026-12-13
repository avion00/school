/**
 * Student app › Results (`/student/results?session=`): the latest published
 * result, this year's exams and class tests, subject strengths, the change
 * against the last exam, the teacher's remark and a next goal.
 * Published results only; the school-year picker shows earlier years.
 */
import { useMemo } from "react";
import { Award, CalendarRange, ChevronDown } from "lucide-react";
import { useSearchParams } from "react-router-dom";

import { PageHeader } from "@/components/layout/PageHeader";
import { ComparedCard, ExamsThisYearCard, LatestResultHero, NextGoalCard, RemarkCard, SubjectStrengthsCard } from "@/components/student/results/ResultsOverviewParts";
import { OfflineChip, PullToRefresh } from "@/components/student/StudentBits";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { useRefreshStudentApp, useStudentContext } from "@/hooks/student/useStudentApp";
import { useResultsFacts, useResultsVisibility } from "@/hooks/student/useStudentExams";
import { useFormat } from "@/hooks/useFormat";
import { getNextGoal, getResultsOverview, getSubjectChanges, getSubjectStrengths, subjectName, type ResultsFacts } from "@/lib/student/results";

function OverviewSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading results" className="space-y-grid">
      <Skeleton className="h-12 w-48" />
      <Skeleton className="h-44 w-full rounded-card" />
      <div className="grid gap-grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Skeleton className="h-72 rounded-card" />
        <Skeleton className="h-72 rounded-card" />
      </div>
      <div className="grid gap-grid md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-48 rounded-card" />
        ))}
      </div>
    </div>
  );
}

function Overview({ facts, fromCache }: { facts: ResultsFacts; fromCache: boolean }) {
  const [params, setParams] = useSearchParams();
  const format = useFormat();
  const vis = useResultsVisibility(facts.reportShowRank);
  const sessionParam = params.get("session");
  const o = useMemo(() => getResultsOverview(facts, sessionParam, vis), [facts, sessionParam, vis]);
  const latestId = o.latest && !o.latest.withheld ? o.latest.examId : null;
  const strengths = useMemo(() => (latestId ? getSubjectStrengths(facts, latestId) : null), [facts, latestId]);
  const changes = useMemo(() => (latestId && vis.percentage ? getSubjectChanges(facts, latestId) : null), [facts, latestId, vis.percentage]);
  const goal = useMemo(() => (latestId ? getNextGoal(facts, vis) : null), [facts, latestId, vis]);
  const remark = latestId ? (facts.results.find((r) => r.examId === latestId)?.remark ?? null) : null;
  const session = o.sessions.find((s) => s.id === o.sessionId);
  const currentId = o.sessions.find((s) => s.current)?.id;

  const picker =
    o.sessions.length > 1 ? (
      <Dropdown
        label="School year"
        value={o.sessionId}
        onSelect={(id) => setParams(id === currentId ? {} : { session: id })}
        items={o.sessions.map((s) => ({ value: s.id, label: s.name }))}
        trigger={
          <Button variant="outline" size="lg" className="rounded-pill bg-surface px-5 text-base font-semibold">
            <span className="sr-only">School year: </span>
            {session?.name} <ChevronDown className="h-4 w-4" />
          </Button>
        }
      />
    ) : null;

  return (
    <div className="space-y-grid">
      <PageHeader
        size="display"
        title="Results"
        description={o.sessionId === currentId ? "Your exam results and progress this year." : `Your exam results in ${session?.name ?? "that year"}.`}
        descriptionBelow
        actions={
          <div className="flex items-center gap-2">
            <OfflineChip show={fromCache} />
            {picker}
          </div>
        }
      />

      {!o.latest ? (
        <Card className="p-card">
          <EmptyState icon={Award} title="No results yet" description="Results will appear here when your school publishes them." />
          {o.exams.length > 0 && (
            <ul aria-label="Exams this year" className="mx-auto mt-2 max-w-md divide-y divide-border/60">
              {o.exams.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2.5 text-base">
                  <span className="inline-flex items-center gap-2 text-fg">
                    <CalendarRange aria-hidden className="h-4 w-4 text-fg-muted" /> {e.name}
                  </span>
                  <span className="tabular-nums text-fg-muted">{format.dateRange(e.startDate, e.endDate)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : (
        <>
          <LatestResultHero latest={o.latest} trend={o.trend} unit={o.trendUnit} />
          <div className="grid grid-cols-1 items-stretch gap-grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <ExamsThisYearCard exams={o.exams} tests={o.classTests} vis={vis} subjectLabel={(id) => subjectName(facts, id)} />
            {strengths && latestId && <SubjectStrengthsCard data={strengths} vis={vis} examId={latestId} />}
          </div>
          {(changes || remark || goal) && (
            <div className="grid grid-cols-1 items-stretch gap-grid md:grid-cols-2 xl:grid-cols-3">
              {changes && changes.top.length > 0 && <ComparedCard data={changes} />}
              {remark && <RemarkCard name={facts.classTeacher} remark={remark} examName={o.latest.title} />}
              {goal && <NextGoalCard goal={goal} examId={latestId} />}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function StudentResultsPage() {
  const ctx = useStudentContext();
  const facts = useResultsFacts(ctx.features.results);
  const refresh = useRefreshStudentApp();
  if (facts.data === undefined) return <OverviewSkeleton />;
  if (facts.data === null) return <EmptyState icon={Award} title="No results yet" description="Results will appear here when your school publishes them." />;
  return (
    <PullToRefresh onRefresh={refresh}>
      <Overview facts={facts.data} fromCache={facts.fromCache} />
    </PullToRefresh>
  );
}
