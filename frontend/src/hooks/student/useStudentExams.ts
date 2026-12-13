/** The student's results, exams and class tests (own record; results kept for offline use). */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { useSetting } from "@/hooks/settings/useSettings";
import { useCachedQuery, useMyStudentId, useStudentContext } from "@/hooks/student/useStudentApp";
import { resultsVisibility, type ResultsFacts, type ResultsVisibility } from "@/lib/student/results";
import { studentExamService, type MyExamPlan, type MyResultSummary } from "@/services/student/studentExams";

const STALE = 60_000;

export function useMyResults(enabled = true) {
  const id = useMyStudentId();
  const q = useCachedQuery<MyResultSummary[]>(enabled ? id : null, "results", "", ["student-app", id, "results"], studentExamService.results);
  return enabled ? q : { ...q, data: undefined };
}

export function useMyResult(examId: string) {
  const id = useMyStudentId();
  return useQuery({ queryKey: ["student-app", id, "results", examId], queryFn: () => studentExamService.result(examId), enabled: !!id && !!examId, staleTime: STALE });
}

export function useMyReportCard(examId: string, enabled: boolean) {
  const id = useMyStudentId();
  return useQuery({ queryKey: ["student-app", id, "report-card", examId], queryFn: () => studentExamService.reportCard(examId), enabled: !!id && !!examId && enabled, staleTime: 5 * STALE });
}

export function useMyExams() {
  const id = useMyStudentId();
  return useCachedQuery<MyExamPlan[]>(id, "exams", "", ["student-app", id, "exams"], studentExamService.exams);
}

/** Junior students see grades and remarks; marks, % and rank only when the school allows. */
export function useShowScores(): boolean {
  const ctx = useStudentContext();
  const junior = useSetting("roles.studentJuniorScores");
  return ctx.mode === "full" || junior;
}

/** Everything the Results pages read (published only; kept for offline use). */
export function useResultsFacts(enabled = true) {
  const id = useMyStudentId();
  const q = useCachedQuery<ResultsFacts | null>(enabled ? id : null, "results", "facts", ["student-app", id, "results", "facts"], studentExamService.facts);
  return enabled ? q : { ...q, data: undefined };
}

/** What this student may see: junior mode, class level and the school's settings. */
export function useResultsVisibility(reportShowRank = true): ResultsVisibility {
  const ctx = useStudentContext();
  const juniorScores = useSetting("roles.studentJuniorScores");
  const scoresFrom = useSetting("roles.studentScoresFrom");
  const showRank = useSetting("roles.studentShowRank");
  const showClassAverage = useSetting("roles.studentShowClassAverage");
  const junior = ctx.mode === "junior";
  const grade = ctx.student?.grade ?? 0;
  return useMemo(() => resultsVisibility({ junior, juniorScores, grade, scoresFrom, showRank, showClassAverage, reportShowRank }), [junior, juniorScores, grade, scoresFrom, showRank, showClassAverage, reportShowRank]);
}
