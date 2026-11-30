import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { studentService, type ImportTarget } from "@/services/student";
import type {
  ImportRow,
  OverviewScope,
  PromotionPayload,
  PromotionScope,
  StudentInput,
  StudentListQuery,
  StudentPage,
} from "@/types/student";

/** Query keys. Everything is under ["students"], so one invalidation refreshes the module. */
export const studentQueryKeys = {
  all: ["students"] as const,
  academics: () => ["students", "academics"] as const,
  overview: (scope: OverviewScope, classId?: string) => ["students", "overview", scope, classId ?? "all"] as const,
  stats: () => ["students", "stats"] as const,
  lists: () => ["students", "list"] as const,
  list: (q: StudentListQuery) => ["students", "list", q] as const,
  detail: (id: string) => ["students", "detail", id] as const,
  sub: (id: string, part: "attendance" | "results" | "fees" | "documents" | "activity") => ["students", "detail", id, part] as const,
  nextAdmissionNo: () => ["students", "next-admission-no"] as const,
  promotion: (scope: PromotionScope) => ["students", "promotion", scope] as const,
  idCards: (ids: string[]) => ["students", "id-cards", ids] as const,
};

const STALE = 30_000;

/** After any write: refresh student data and the dashboard (counts, activity). */
function refreshAll(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: studentQueryKeys.all });
  void qc.invalidateQueries({ queryKey: ["dashboard"] });
}

/* ── Queries ──────────────────────────────────────────────────────────── */

export const useStudentAcademics = () =>
  useQuery({ queryKey: studentQueryKeys.academics(), queryFn: studentService.getAcademicOptions, staleTime: 5 * 60_000 });

export const useStudentOverview = (scope: OverviewScope, classId?: string) =>
  useQuery({
    queryKey: studentQueryKeys.overview(scope, classId),
    queryFn: () => studentService.getOverview(scope, classId),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  });

export const useStudentStats = () => useQuery({ queryKey: studentQueryKeys.stats(), queryFn: studentService.getStats, staleTime: STALE });

export const useStudents = (query: StudentListQuery, { enabled = true }: { enabled?: boolean } = {}) =>
  useQuery({ queryKey: studentQueryKeys.list(query), queryFn: () => studentService.getStudents(query), placeholderData: keepPreviousData, staleTime: STALE, enabled });

export const useStudent = (id: string | undefined) =>
  useQuery({ queryKey: studentQueryKeys.detail(id ?? ""), queryFn: () => studentService.getStudent(id!), enabled: !!id, staleTime: STALE });

export const useStudentAttendance = (id: string) =>
  useQuery({ queryKey: studentQueryKeys.sub(id, "attendance"), queryFn: () => studentService.getAttendance(id), staleTime: STALE });
export const useStudentResults = (id: string) =>
  useQuery({ queryKey: studentQueryKeys.sub(id, "results"), queryFn: () => studentService.getResults(id), staleTime: STALE });
export const useStudentFees = (id: string) =>
  useQuery({ queryKey: studentQueryKeys.sub(id, "fees"), queryFn: () => studentService.getFees(id), staleTime: STALE });
export const useStudentDocuments = (id: string) =>
  useQuery({ queryKey: studentQueryKeys.sub(id, "documents"), queryFn: () => studentService.getDocuments(id), staleTime: STALE });
export const useStudentActivity = (id: string) =>
  useQuery({ queryKey: studentQueryKeys.sub(id, "activity"), queryFn: () => studentService.getActivity(id), staleTime: STALE });

export const useNextAdmissionNo = () =>
  useQuery({ queryKey: studentQueryKeys.nextAdmissionNo(), queryFn: studentService.getNextAdmissionNo, staleTime: STALE });

export const usePromotionCandidates = (scope: PromotionScope | null) =>
  useQuery({
    queryKey: studentQueryKeys.promotion(scope ?? { yearId: "", classId: "", sectionId: "" }),
    queryFn: () => studentService.getPromotionCandidates(scope!),
    enabled: !!scope,
  });

export const useIdCardData = (ids: string[]) =>
  useQuery({
    queryKey: studentQueryKeys.idCards(ids),
    queryFn: () => studentService.getIdCardData(ids),
    enabled: ids.length > 0,
    placeholderData: keepPreviousData,
  });

/* ── Mutations ────────────────────────────────────────────────────────── */

export function useCreateStudent() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (input: StudentInput) => studentService.createStudent(input), onSuccess: () => refreshAll(qc) });
}

export function useUpdateStudent(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: StudentInput) => studentService.updateStudent(id, input),
    onSuccess: (profile) => {
      qc.setQueryData(studentQueryKeys.detail(id), profile);
      refreshAll(qc);
    },
  });
}

/** Delete: rows vanish from every cached list at once and come back if the request fails. */
export function useDeleteStudents() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) await studentService.deleteStudent(id);
    },
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: studentQueryKeys.lists() });
      const previous = qc.getQueriesData<StudentPage>({ queryKey: studentQueryKeys.lists() });
      qc.setQueriesData<StudentPage>({ queryKey: studentQueryKeys.lists() }, (page) =>
        page ? { ...page, rows: page.rows.filter((r) => !ids.includes(r.id)), total: page.total - ids.length } : page,
      );
      return { previous };
    },
    onError: (_e, _ids, ctx) => ctx?.previous.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSettled: () => refreshAll(qc),
  });
}

export function useDeactivateStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => studentService.deactivateStudent(id, reason),
    onSuccess: () => refreshAll(qc),
  });
}

export function useImportStudents() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ rows, target, onProgress }: { rows: ImportRow[]; target: ImportTarget; onProgress: (done: number) => void }) =>
      studentService.importStudents(rows, target, onProgress),
    onSuccess: () => refreshAll(qc),
  });
}

export function usePromoteStudents() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (payload: PromotionPayload) => studentService.promoteStudents(payload), onSuccess: () => refreshAll(qc) });
}
