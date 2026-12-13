/**
 * Student app › one exam's result (`/student/results/:examId`): summary strip,
 * subject marks (rows open the subject), grade mix, highlights and the
 * comparison with the previous exam; the report card prints or saves as PDF.
 * Only published results: anything else shows the friendly empty state.
 */
import { useMemo } from "react";
import { CalendarDays, CheckCircle2, Download, FileText, GraduationCap, Lock, Scale } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import { ReportCard } from "@/components/exams/ReportCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { PrintSheet } from "@/components/print/PrintSheet";
import { CompareChartCard, ExamSummaryStrip, GradeMixCard, HighlightsCard, ResultDetailSkeleton, ResultNotAvailable, ResultsTrail, SubjectMarksTable } from "@/components/student/results/ResultDetailParts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/StatusChip";
import { useStudentContext } from "@/hooks/student/useStudentApp";
import { useMyReportCard, useResultsFacts, useResultsVisibility } from "@/hooks/student/useStudentExams";
import { useFormat } from "@/hooks/useFormat";
import { usePrint } from "@/hooks/usePrint";
import { getExamResult, type ResultsFacts } from "@/lib/student/results";
import { cn } from "@/lib/utils";

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });

function Detail({ facts, examId }: { facts: ResultsFacts; examId: string }) {
  const ctx = useStudentContext();
  const format = useFormat();
  const vis = useResultsVisibility(facts.reportShowRank);
  const d = useMemo(() => getExamResult(facts, examId, vis), [facts, examId, vis]);
  const card = useMyReportCard(examId, !!d?.reportCard);
  const { printing, print } = usePrint();
  if (!d) return <ResultNotAvailable />;
  const me = ctx.student;

  return (
    <div className={cn("space-y-grid", d.reportCard && "pb-20 md:pb-0")}>
      <div className="space-y-2">
        <ResultsTrail back="/student/results" crumbs={[{ label: "Results", to: "/student/results" }, { label: d.name }]} />
        <PageHeader
          size="display"
          title={d.title}
          descriptionBelow
          description={
            <span className="flex flex-wrap items-center gap-x-5 gap-y-2 text-base text-fg">
              <StatusChip tone="success" size="md">
                <CheckCircle2 aria-hidden className="h-4 w-4" /> Published
              </StatusChip>
              <span className="inline-flex items-center gap-2">
                <CalendarDays aria-hidden className="h-4 w-4 text-fg-muted" /> {format.dateRange(d.startDate, d.endDate, { withYear: true })}
              </span>
              {me && (
                <span className="inline-flex items-center gap-2">
                  <GraduationCap aria-hidden className="h-4 w-4 text-fg-muted" /> {me.className} · Section {me.section}
                </span>
              )}
            </span>
          }
          actions={
            d.withheld ? undefined : (
              <div className="hidden items-center gap-2 md:flex">
                {d.compare && (
                  <Button variant="outline" size="lg" className="rounded-pill bg-surface" onClick={() => scrollTo("compare")}>
                    <Scale className="h-5 w-5" /> Compare
                  </Button>
                )}
                {d.reportCard && (
                  <>
                    <Button asChild variant="outline" size="lg" className="rounded-pill bg-surface">
                      <Link to={`/student/results/${examId}/report-card`}>
                        <FileText className="h-5 w-5" /> Report card
                      </Link>
                    </Button>
                    <Button variant="primary" size="lg" className="rounded-pill" disabled={!card.data} onClick={print}>
                      <Download className="h-5 w-5" /> Download report card
                    </Button>
                  </>
                )}
              </div>
            )
          }
        />
      </div>

      {d.withheld ? (
        <Card className="flex items-start gap-3 p-card">
          <Lock aria-hidden className="mt-0.5 h-5 w-5 text-fg-muted" />
          <div>
            <p className="text-base font-semibold text-fg">Your result is ready, but the school is holding it.</p>
            <p className="text-base text-fg-muted">Please ask your parent to contact the school office.</p>
          </div>
        </Card>
      ) : (
        <>
          <ExamSummaryStrip summary={d.summary} />
          <div className="grid grid-cols-1 items-start gap-grid lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-grid">
              <SubjectMarksTable rows={d.rows} examId={examId} vis={vis} />
              {d.compare && <CompareChartCard compare={d.compare} id="compare" />}
            </div>
            <div className="min-w-0 space-y-grid">
              <GradeMixCard mix={d.gradeMix} />
              <HighlightsCard items={d.highlights} />
            </div>
          </div>
        </>
      )}

      {/* Phones: the report card stays in reach above the tab bar. */}
      {d.reportCard && (
        <div className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex gap-2 px-4 md:hidden">
          <Button asChild variant="outline" size="lg" className="flex-1 rounded-pill bg-surface shadow-card">
            <Link to={`/student/results/${examId}/report-card`}>View</Link>
          </Button>
          <Button variant="primary" size="lg" className="flex-[2] rounded-pill shadow-card" disabled={!card.data} onClick={print}>
            <Download className="h-5 w-5" /> Download report card
          </Button>
        </div>
      )}

      {printing && card.data && (
        <PrintSheet title={`${d.title} report card`}>
          <ReportCard data={card.data.data} template={card.data.settings.template} display={{ ...card.data.settings, showRank: card.data.settings.showRank && vis.rank }} print />
        </PrintSheet>
      )}
    </div>
  );
}

export function StudentResultDetailPage() {
  const { examId = "" } = useParams();
  const ctx = useStudentContext();
  const facts = useResultsFacts(ctx.features.results);
  if (facts.data === undefined) return <ResultDetailSkeleton />;
  if (!facts.data) return <ResultNotAvailable />;
  return <Detail facts={facts.data} examId={examId} />;
}
