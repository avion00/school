import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { aiService } from "@/services/aiService";
import { examService, type ExamListQuery } from "@/services/examService";
import type { ExamDraft } from "@/types/exam";

/**
 * Query keys. Everything is under ["exams"]. Writes also refresh the views
 * that read exam data: timetable (exam days, duties), students (results),
 * teachers (performance) and the dashboard.
 */
export const examKeys = {
  all: ["exams"] as const,
  reference: () => ["exams", "reference"] as const,
  hub: (sessionId?: string) => ["exams", "hub", sessionId ?? "current"] as const,
  list: (q: ExamListQuery) => ["exams", "list", q] as const,
  exam: (id: string) => ["exams", "exam", id] as const,
  lifecycle: (id: string) => ["exams", "exam", id, "lifecycle"] as const,
  setupRows: (id: string) => ["exams", "exam", id, "setup-rows"] as const,
  draft: (id: string | null) => ["exams", "draft", id ?? "new"] as const,
  weights: () => ["exams", "weights"] as const,
  calendar: (month: string) => ["exams", "calendar", month] as const,
  archived: () => ["exams", "archived"] as const,
  aiSummary: (sessionId?: string) => ["exams", "ai", "summary", sessionId ?? "current"] as const,
};

const STALE = 30_000;

/** After a write: every view that reads exam data. */
export function refreshExams(qc: QueryClient) {
  for (const queryKey of [["exams"], ["timetable"], ["students"], ["teachers"], ["dashboard"]]) void qc.invalidateQueries({ queryKey });
}

function useExamWrite<A, R>(fn: (args: A) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => refreshExams(qc) });
}

/* ── Reads ────────────────────────────────────────────────────────────── */

export const useExamReference = () => useQuery({ queryKey: examKeys.reference(), queryFn: examService.getReference, staleTime: STALE });
export const useExamHub = (sessionId?: string) => useQuery({ queryKey: examKeys.hub(sessionId), queryFn: () => examService.getHub(sessionId), staleTime: STALE, placeholderData: keepPreviousData });
export const useExamList = (q: ExamListQuery) => useQuery({ queryKey: examKeys.list(q), queryFn: () => examService.getExams(q), placeholderData: keepPreviousData });
export const useExam = (id: string) => useQuery({ queryKey: examKeys.exam(id), queryFn: () => examService.getExam(id), enabled: Boolean(id) });
export const useExamLifecycle = (id: string) => useQuery({ queryKey: examKeys.lifecycle(id), queryFn: () => examService.getLifecycle(id), enabled: Boolean(id) });
export const useSetupRows = (id: string) => useQuery({ queryKey: examKeys.setupRows(id), queryFn: () => examService.getSetupRows(id), enabled: Boolean(id), placeholderData: keepPreviousData });
export const useExamWeights = () => useQuery({ queryKey: examKeys.weights(), queryFn: examService.getWeights, staleTime: STALE });
export const useExamCalendar = (month: string) => useQuery({ queryKey: examKeys.calendar(month), queryFn: () => examService.getCalendar(month), placeholderData: keepPreviousData });
export const useArchivedExams = (enabled = true) => useQuery({ queryKey: examKeys.archived(), queryFn: examService.getArchived, enabled });
/** The wizard's draft (fetched once; the wizard edits a local copy). */
export const useExamDraft = (id: string | null) => useQuery({ queryKey: examKeys.draft(id), queryFn: () => examService.getDraft(id), staleTime: Infinity, gcTime: 0 });
export const useExamAiSummary = (sessionId?: string) => useQuery({ queryKey: examKeys.aiSummary(sessionId), queryFn: () => aiService.getExamSummary(sessionId), staleTime: STALE });

/* ── Writes ───────────────────────────────────────────────────────────── */

export function useSaveExamDraft() {
  // Autosave: no refresh storm while typing; the list updates on create.
  return useMutation({ mutationFn: (draft: ExamDraft) => examService.saveDraft(draft) });
}
export const useCreateExam = () => useExamWrite((draft: ExamDraft) => examService.createExam(draft));
export const useCopyFromLastYear = () => useExamWrite((sourceId: string) => examService.copyFromLastYear(sourceId));
export const useDuplicateExam = () => useExamWrite((id: string) => examService.duplicateExam(id));
export const useArchiveExam = () => useExamWrite((id: string) => examService.archiveExam(id));
export const useDeleteExam = () => useExamWrite((id: string) => examService.deleteExam(id));
export const useRemindSetters = () => useExamWrite((examId: string) => examService.remindSetters(examId));
