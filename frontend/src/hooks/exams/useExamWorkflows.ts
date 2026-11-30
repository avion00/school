/**
 * Hooks for the exam workflow pages (papers, routine, seating, class tests,
 * marks, grading, results, report cards). Keys live under ["exams", …], so
 * `refreshExams` (and every write) refreshes them with the rest of the module.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { refreshExams } from "@/hooks/exams/useExams";
import { aiService } from "@/services/aiService";
import { examService } from "@/services/examService";
import type { ClassTestInput, ClassTestsView, GradingSettings, PaperBoard, PaperContent, PaperSecurity, PaperStatus, ReportCardSettings, RoutineView, SeatingRules, TestPolicy } from "@/types/exam";
import { isOnline } from "@/services/connectivity";
import { queueMark } from "@/hooks/offlineWrites";

function useExamWrite<A, R>(fn: (args: A) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => refreshExams(qc) });
}

/** A write that shows at once: `apply` patches every cached query under `queryKey`, undone if it fails. */
function useOptimisticWrite<A, R, D>(fn: (args: A) => Promise<R>, queryKey: readonly unknown[], apply: (cached: D, args: A) => D) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onMutate: async (args: A) => {
      await qc.cancelQueries({ queryKey });
      const before = qc.getQueriesData<D>({ queryKey });
      qc.setQueriesData<D>({ queryKey }, (cached) => (cached ? apply(cached, args) : cached));
      return { before };
    },
    onError: (_e, _a, ctx) => {
      for (const [key, data] of ctx?.before ?? []) qc.setQueryData(key, data);
    },
    onSettled: () => refreshExams(qc),
  });
}

/* ── Question papers ──────────────────────────────────────────────────── */

export const paperKeys = {
  board: (examId: string) => ["exams", "exam", examId, "papers"] as const,
  paper: (examId: string, paperId: string) => ["exams", "exam", examId, "papers", paperId] as const,
};
export const usePaperBoard = (examId: string) => useQuery({ queryKey: paperKeys.board(examId), queryFn: () => examService.getPaperBoard(examId), enabled: Boolean(examId), placeholderData: keepPreviousData });
export const usePaper = (examId: string, paperId: string) => useQuery({ queryKey: paperKeys.paper(examId, paperId), queryFn: () => examService.getPaper(examId, paperId), enabled: Boolean(examId && paperId) });

/** Board moves update the cached board at once (the card jumps column), then refresh. */
function useBoardMove<A extends { examId: string; id: string }, R>(fn: (a: A) => Promise<R>, to: PaperStatus) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onMutate: async (a: A) => {
      const key = paperKeys.board(a.examId);
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<PaperBoard | null>(key);
      if (before) qc.setQueryData<PaperBoard>(key, { ...before, cards: before.cards.map((c) => (c.id === a.id ? { ...c, status: to } : c)) });
      return { before };
    },
    onError: (_e, a, ctx) => {
      if (ctx?.before) qc.setQueryData(paperKeys.board(a.examId), ctx.before);
    },
    onSettled: () => refreshExams(qc),
  });
}
export const useApprovePaper = () => useBoardMove(({ id }: { examId: string; id: string }) => examService.approvePaper(id), "approved");
export const useRequestRedo = () => useBoardMove(({ id, text, questionId }: { examId: string; id: string; text: string; questionId?: string | null }) => examService.requestRedo(id, text, questionId ?? null), "redo");
export const useReopenPaper = () => useBoardMove(({ id, reason }: { examId: string; id: string; reason: string }) => examService.reopenPaper(id, reason), "submitted");
export const useSimulateSubmission = () => useBoardMove(({ id }: { examId: string; id: string }) => examService.simulateSubmission(id), "submitted");
export const useUpdatePaper = () => useExamWrite(({ id, content, note }: { id: string; content: PaperContent; note: string }) => examService.updatePaperContent(id, content, note));
export const useAddComment = () => useExamWrite(({ id, text, questionId }: { id: string; text: string; questionId: string | null }) => examService.addComment(id, text, questionId));
export const useReplyComment = () => useExamWrite(({ id, commentId, text }: { id: string; commentId: string; text: string }) => examService.replyComment(id, commentId, text));
export const useResolveComment = () => useExamWrite(({ id, commentId, resolved }: { id: string; commentId: string; resolved: boolean }) => examService.resolveComment(id, commentId, resolved));
export const useRemindPapers = () => useExamWrite(({ examId, ids }: { examId: string; ids?: string[] }) => examService.remindPapers(examId, ids));
export const useSavePaperSettings = () => useExamWrite(({ examId, deadline, security }: { examId: string; deadline: string; security: PaperSecurity }) => examService.savePaperSettings(examId, { deadline, security }));

/* ── Routine ──────────────────────────────────────────────────────────── */

const routineKey = (examId: string) => ["exams", "exam", examId, "routine"] as const;
export const useRoutine = (examId: string) => useQuery({ queryKey: routineKey(examId), queryFn: () => examService.getRoutine(examId), enabled: Boolean(examId), placeholderData: keepPreviousData });
export function useMoveRoutineEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ examId, entryId, date }: { examId: string; entryId: string; date: string }) => examService.moveRoutineEntry(examId, entryId, date),
    onMutate: async ({ examId, entryId, date }) => {
      const key = routineKey(examId);
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<RoutineView | null>(key);
      if (before) {
        const e = before.entries.find((x) => x.id === entryId);
        const occupant = before.entries.find((x) => x.classId === e?.classId && x.date === date && x.id !== entryId);
        qc.setQueryData<RoutineView>(key, { ...before, entries: before.entries.map((x) => (x.id === entryId ? { ...x, date } : occupant && x.id === occupant.id && e ? { ...x, date: e.date } : x)) });
      }
      return { before, key };
    },
    onError: (_e, _a, ctx) => {
      if (ctx?.before) qc.setQueryData(ctx.key, ctx.before);
    },
    onSettled: () => refreshExams(qc),
  });
}
export const useRegenerateRoutine = () => useExamWrite((examId: string) => examService.regenerateRoutine(examId));
export const usePublishRoutine = () => useExamWrite(({ examId, parents, students }: { examId: string; parents: boolean; students: boolean }) => examService.publishRoutine(examId, { parents, students }));
export const useSetExamShift = () => useExamWrite(({ examId, morning }: { examId: string; morning: boolean }) => examService.setExamShift(examId, morning));

/* ── Seating ──────────────────────────────────────────────────────────── */

export const useSeating = (examId: string, date?: string, roomId?: string) =>
  useQuery({ queryKey: ["exams", "exam", examId, "seating", date ?? "", roomId ?? ""], queryFn: () => examService.getSeating(examId, date, roomId), enabled: Boolean(examId), placeholderData: keepPreviousData });
export const useDutySuggestions = (dutyId: string | null) => useQuery({ queryKey: ["exams", "duty", dutyId], queryFn: () => examService.suggestDuty(dutyId ?? ""), enabled: Boolean(dutyId) });
export const useSwapSeats = () => useExamWrite(({ examId, date, a, b }: { examId: string; date: string; a: string; b: string }) => examService.swapSeats(examId, date, a, b));
export const useAssignDuty = () => useExamWrite(({ dutyId, teacherId }: { dutyId: string; teacherId: string | null }) => examService.assignDuty(dutyId, teacherId));
export const useRegenerateSeating = () => useExamWrite((examId: string) => examService.regenerateSeating(examId));
export const useConfirmSeating = () => useExamWrite((examId: string) => examService.confirmSeating(examId));
export const useSaveSeatingRules = () =>
  useOptimisticWrite((rules: SeatingRules) => examService.saveSeatingRules(rules), ["exams", "exam"], (cached: unknown, rules) => (cached && typeof cached === "object" && "rules" in cached && "seats" in cached ? { ...cached, rules } : cached));

/* ── Class tests ──────────────────────────────────────────────────────── */

export const useClassTests = (weekOf?: string) => useQuery({ queryKey: ["exams", "class-tests", weekOf ?? "this"], queryFn: () => examService.getClassTests(weekOf), placeholderData: keepPreviousData });
export const useScheduleTest = () => useExamWrite((input: ClassTestInput) => examService.scheduleTest(input));
export const useEditTest = () => useExamWrite(({ id, input }: { id: string; input: ClassTestInput }) => examService.editTest(id, input));
export const useDecideTest = () => useExamWrite(({ id, approval }: { id: string; approval: "approved" | "rejected" }) => examService.decideTest(id, approval));
export const useSavePolicy = () =>
  useOptimisticWrite((policy: TestPolicy) => examService.savePolicy(policy), ["exams", "class-tests"], (cached: ClassTestsView, policy) => ({ ...cached, policy }));
export const useRemindTeacher = () => useExamWrite((teacherId: string) => examService.remindTeacher(teacherId));

/* ── Marks ────────────────────────────────────────────────────────────── */

export const useMarks = (examId: string) => useQuery({ queryKey: ["exams", "exam", examId, "marks"], queryFn: () => examService.getMarks(examId), enabled: Boolean(examId), placeholderData: keepPreviousData });
export const useMarksSheet = (examId: string, sectionId: string, subjectId: string) =>
  useQuery({ queryKey: ["exams", "exam", examId, "marks", sectionId, subjectId], queryFn: () => examService.getMarksSheet(examId, sectionId, subjectId), enabled: Boolean(examId && sectionId && subjectId), placeholderData: keepPreviousData });
export const useUpdateMark = () =>
  useExamWrite((input: { examId: string; studentId: string; subjectId: string; patch: { theory?: number | null; practical?: number | null; absent?: boolean } }) =>
    isOnline() ? examService.updateMark(input.examId, input.studentId, input.subjectId, input.patch) : queueMark(input),
  );
export const useAcceptFlag = () => useExamWrite((flagId: string) => examService.acceptFlag(flagId));
export const useAskTeacher = () => useExamWrite((flagIds: string[]) => examService.askTeacher(flagIds));
export const useReturnSheet = () => useExamWrite(({ examId, sectionId, subjectId, note }: { examId: string; sectionId: string; subjectId: string; note: string }) => examService.returnSheet(examId, sectionId, subjectId, note));
export const useApproveSheet = () => useExamWrite(({ examId, sectionId, subjectId }: { examId: string; sectionId: string; subjectId: string }) => examService.approveSheet(examId, sectionId, subjectId));
export const useApproveAllVerified = () => useExamWrite((examId: string) => examService.approveAllVerified(examId));
export const useLockMarks = () => useExamWrite((examId: string) => examService.lockMarks(examId));
export const useSimulateMarks = () => useExamWrite((examId: string) => examService.simulateMarksEntry(examId));

/* ── Grading ──────────────────────────────────────────────────────────── */

export const useGrading = () => useQuery({ queryKey: ["exams", "grading"], queryFn: examService.getGrading, staleTime: Infinity });
export const useSaveGrading = () => useExamWrite((g: GradingSettings) => examService.saveGrading(g));
export const useResetGrading = () => useExamWrite(() => examService.resetGrading());

/* ── Results ──────────────────────────────────────────────────────────── */

export const useResults = (examId: string, sectionId?: string) =>
  useQuery({ queryKey: ["exams", "exam", examId, "results", sectionId ?? ""], queryFn: () => examService.getResults(examId, sectionId), enabled: Boolean(examId), placeholderData: keepPreviousData });
export const useStudentResult = (examId: string, studentId: string) =>
  useQuery({ queryKey: ["exams", "exam", examId, "results", "student", studentId], queryFn: () => examService.getStudentResult(examId, studentId), enabled: Boolean(examId && studentId) });
export const useStudentSearch = (q: string) => useQuery({ queryKey: ["exams", "student-search", q], queryFn: () => examService.searchStudents(q), enabled: q.trim().length >= 2, placeholderData: keepPreviousData });
export const usePublishResults = () =>
  useExamWrite(({ examId, ...input }: { examId: string; students: boolean; parents: boolean; holdUnpaid: boolean; scheduleFor: string | null }) => examService.publishResults(examId, input));

/* ── Report cards ─────────────────────────────────────────────────────── */

export const useReportCards = (examId: string, sectionId: string) =>
  useQuery({ queryKey: ["exams", "exam", examId, "report-cards", sectionId], queryFn: () => examService.getReportCards(examId, sectionId), enabled: Boolean(examId && sectionId), placeholderData: keepPreviousData });
export const useReportCard = (examId: string, studentId: string) =>
  useQuery({ queryKey: ["exams", "exam", examId, "report-cards", "card", studentId], queryFn: () => examService.getReportCard(examId, studentId), enabled: Boolean(examId && studentId), placeholderData: keepPreviousData });
export const useReportSettings = () => useQuery({ queryKey: ["exams", "report-settings"], queryFn: examService.getReportSettings, staleTime: Infinity });
export const useSaveReportSettings = () =>
  useOptimisticWrite((s: ReportCardSettings) => examService.saveReportSettings(s), ["exams", "report-settings"], (_: ReportCardSettings, next) => next);
export const useUpdateRemark = () => useExamWrite(({ examId, studentId, text }: { examId: string; studentId: string; text: string }) => examService.updateRemark(examId, studentId, text));
export const useRedraftRemark = () => useExamWrite(({ examId, studentId }: { examId: string; studentId: string }) => examService.redraftRemark(examId, studentId));
export const useSendReportCards = () => useExamWrite(({ examId, studentIds }: { examId: string; studentIds: string[] }) => examService.sendReportCards(examId, studentIds));

/* ── AI (exams) ───────────────────────────────────────────────────────── */

export const usePaperReview = (paperId: string, version: number) => useQuery({ queryKey: ["exams", "ai", "paper", paperId, version], queryFn: () => aiService.reviewPaper(paperId), enabled: Boolean(paperId) });
export const useMarksFlagsInsight = (examId: string) => useQuery({ queryKey: ["exams", "ai", "flags", examId], queryFn: () => aiService.explainMarksFlags(examId), enabled: Boolean(examId) });
export const useGradingCheck = (problems: string[]) => useQuery({ queryKey: ["exams", "ai", "grading", problems], queryFn: () => aiService.checkGrading(problems), placeholderData: keepPreviousData });
