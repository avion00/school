/**
 * Student app › one subject's result (`/student/results/:examId/:subjectId`):
 * marks over time (with the class average when the school shows it),
 * chapter-wise performance from class tests, class tests, homework in the
 * subject and a practice plan that can be added to My Tasks.
 */
import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { MessageSquare, Users } from "lucide-react";

import { gradeTone } from "@/components/exams/meta";
import { PageHeader } from "@/components/layout/PageHeader";
import { ResultDetailSkeleton, ResultNotAvailable, ResultsTrail } from "@/components/student/results/ResultDetailParts";
import { ChapterPerformanceCard, MarksOverTimeCard, PracticePlanCard, SubjectHomeworkCard, SubjectTestsCard } from "@/components/student/results/ResultSubjectParts";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/StatusChip";
import { STUDENT_TILES } from "@/config/studentApp";
import { useStudentContext } from "@/hooks/student/useStudentApp";
import { useResultsFacts, useResultsVisibility } from "@/hooks/student/useStudentExams";
import { useMyHomework } from "@/hooks/student/useStudentHomework";
import { getSubjectResult, type ResultsFacts } from "@/lib/student/results";
import { subjectDot } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";

function Subject({ facts, examId, subjectId }: { facts: ResultsFacts; examId: string; subjectId: string }) {
  const ctx = useStudentContext();
  const vis = useResultsVisibility(facts.reportShowRank);
  const homework = useMyHomework(ctx.features.homework);
  const v = useMemo(() => getSubjectResult(facts, examId, subjectId, vis, homework.data ?? null), [facts, examId, subjectId, vis, homework.data]);
  if (!v) return <ResultNotAvailable />;
  const canAsk = ctx.features.messages && !!STUDENT_TILES.find((t) => t.id === "messages")?.built;
  const r = v.row;

  return (
    <div className="space-y-grid">
      <div className="space-y-2">
        <ResultsTrail
          back={`/student/results/${examId}`}
          crumbs={[
            { label: "Results", to: "/student/results" },
            { label: v.examName, to: `/student/results/${examId}` },
            { label: v.name },
          ]}
        />
        <PageHeader
          size="display"
          title={v.name}
          descriptionBelow
          description={
            <span className="flex flex-wrap items-center gap-x-5 gap-y-2 text-base text-fg">
              {v.teacher && (
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden className={cn("h-3 w-3 rounded-pill", subjectDot(v.colorIndex))} /> {v.teacher}
                </span>
              )}
              <StatusChip tone={gradeTone(r.grade)} size="md" dot>
                Grade {r.grade}
                {vis.percentage && !r.absent ? ` · ${r.total}/${r.full}` : ""}
              </StatusChip>
              {r.needsPractice && <StatusChip tone="warning" size="md">Needs practice</StatusChip>}
              {v.classAverage !== null && (
                <span className="inline-flex items-center gap-2">
                  <Users aria-hidden className="h-4 w-4 text-fg-muted" /> Class average {Math.round(v.classAverage)}
                </span>
              )}
            </span>
          }
          actions={
            canAsk ? (
              <Button asChild variant="outline" size="lg" className="rounded-pill bg-surface">
                <Link to={`/student/messages?subject=${subjectId}`}>
                  <MessageSquare className="h-5 w-5" /> Ask teacher
                </Link>
              </Button>
            ) : undefined
          }
        />
      </div>

      {(v.timeline.length > 1 || v.chapters) && (
        <div className={cn("grid grid-cols-1 items-stretch gap-grid", v.timeline.length > 1 && v.chapters && "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]")}>
          <MarksOverTimeCard view={v} />
          {v.chapters && <ChapterPerformanceCard chapters={v.chapters} />}
        </div>
      )}

      <div className="grid grid-cols-1 items-stretch gap-grid md:grid-cols-2 xl:grid-cols-3">
        {vis.percentage && <SubjectTestsCard tests={v.classTests} />}
        {v.homework && <SubjectHomeworkCard homework={v.homework} subjectId={subjectId} />}
        <PracticePlanCard view={v} today={facts.today} />
      </div>
    </div>
  );
}

export function StudentSubjectResultPage() {
  const { examId = "", subjectId = "" } = useParams();
  const ctx = useStudentContext();
  const facts = useResultsFacts(ctx.features.results);
  if (facts.data === undefined) return <ResultDetailSkeleton />;
  if (!facts.data) return <ResultNotAvailable />;
  return <Subject facts={facts.data} examId={examId} subjectId={subjectId} />;
}
