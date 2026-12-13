/**
 * Student app › report card (`/student/results/:examId/report-card`): the
 * school's report card (its template and display settings), Print and Save
 * as PDF (the browser's print-to-PDF, as everywhere in the app), and earlier
 * report cards. Published, non-withheld results only.
 */
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Download, FileText, Printer } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import { ReportCard, ReportCardFit } from "@/components/exams/ReportCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { PrintSheet } from "@/components/print/PrintSheet";
import { ResultDetailSkeleton, ResultNotAvailable, ResultsTrail } from "@/components/student/results/ResultDetailParts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useStudentContext } from "@/hooks/student/useStudentApp";
import { useMyReportCard, useResultsFacts, useResultsVisibility } from "@/hooks/student/useStudentExams";
import { usePrint } from "@/hooks/usePrint";
import { getReportCards, type ResultsFacts } from "@/lib/student/results";
import { cn } from "@/lib/utils";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

function Page({ facts, examId }: { facts: ResultsFacts; examId: string }) {
  const vis = useResultsVisibility(facts.reportShowRank);
  const cards = useMemo(() => getReportCards(facts, vis), [facts, vis]);
  const mine = cards.find((c) => c.examId === examId) ?? null;
  // Which card the next print is for (this one, or one from the list).
  const [target, setTarget] = useState(examId);
  const shown = useMyReportCard(examId, !!mine);
  const other = useMyReportCard(target, !!mine && target !== examId);
  const { printing, print } = usePrint();
  const [pending, setPending] = useState(false);
  const printData = target === examId ? shown.data : other.data;

  // Print once the chosen card has loaded.
  useEffect(() => {
    if (pending && printData) {
      setPending(false);
      print();
    }
  }, [pending, printData, print]);

  if (!mine) return <ResultNotAvailable />;
  const display = (s: NonNullable<typeof shown.data>["settings"]) => ({ ...s, showRank: s.showRank && vis.rank });
  const printCard = (id: string) => {
    setTarget(id);
    setPending(true);
  };
  const exam = facts.exams.find((e) => e.id === examId);
  const earlier = cards.filter((c) => c.examId !== examId);

  return (
    <div className="space-y-grid">
      <div className="space-y-2">
        <ResultsTrail
          back={`/student/results/${examId}`}
          crumbs={[
            { label: "Results", to: "/student/results" },
            { label: exam?.name ?? "Exam", to: `/student/results/${examId}` },
            { label: "Report card" },
          ]}
        />
        <PageHeader
          size="display"
          title="Report Card"
          descriptionBelow
          description={
            <span className="flex flex-wrap items-center gap-2">
              <StatusChip tone="info" size="md" dot>
                {mine.title}
              </StatusChip>
              <StatusChip tone="success" size="md">
                <CheckCircle2 aria-hidden className="h-4 w-4" /> Published
              </StatusChip>
            </span>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="lg" className="rounded-pill bg-surface" disabled={!shown.data} onClick={() => printCard(examId)}>
                <Printer className="h-5 w-5" /> Print
              </Button>
              <Button variant="primary" size="lg" className="rounded-pill" disabled={!shown.data} onClick={() => printCard(examId)} aria-describedby="pdf-hint">
                <Download className="h-5 w-5" /> Download PDF
              </Button>
              <span id="pdf-hint" className="sr-only">Opens printing. Choose “Save as PDF” to download.</span>
            </div>
          }
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-grid xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="p-3 sm:p-6">
          {shown.data ? (
            <ReportCardFit data={shown.data.data} template={shown.data.settings.template} display={display(shown.data.settings)} maxHeightRem={64} />
          ) : (
            <Skeleton className="mx-auto aspect-[210/297] w-full max-w-2xl rounded-control" />
          )}
        </Card>
        <Card as="section" title="Previous report cards" icon={FileText} iconStyle="tile">
          {earlier.length === 0 ? (
            <p className="text-base text-fg-muted">Your earlier report cards will appear here.</p>
          ) : (
            <ul className="divide-y divide-border/60">
              {earlier.map((c) => (
                <li key={c.examId} className="flex items-center gap-3 py-3">
                  <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-tile bg-surface-muted text-fg-muted">
                    <FileText className="h-5 w-5" />
                  </span>
                  <Link to={`/student/results/${c.examId}/report-card`} className={cn("min-w-0 flex-1 rounded-control", focusRing)}>
                    <span className="block truncate text-base font-medium text-fg">{c.title}</span>
                    <span className="block text-sm text-fg-muted">{c.gpa !== null ? `GPA ${c.gpa.toFixed(2)}` : `Grade ${c.grade}`}</span>
                  </Link>
                  <Button variant="outline" size="sm" className="rounded-pill" disabled={pending} onClick={() => printCard(c.examId)}>
                    <Download className="h-4 w-4" /> Download<span className="sr-only"> {c.title} report card</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {printing && printData && (
        <PrintSheet title={`${cards.find((c) => c.examId === target)?.title ?? "Report"} report card`}>
          <ReportCard data={printData.data} template={printData.settings.template} display={display(printData.settings)} print />
        </PrintSheet>
      )}
    </div>
  );
}

export function StudentReportCardPage() {
  const { examId = "" } = useParams();
  const ctx = useStudentContext();
  const facts = useResultsFacts(ctx.features.results);
  if (facts.data === undefined) return <ResultDetailSkeleton />;
  if (!facts.data) return <ResultNotAvailable />;
  return <Page key={examId} facts={facts.data} examId={examId} />;
}
