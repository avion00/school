import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { teacherService } from "@/services/teacherService";
import type {
  ClassAssignment,
  LeaveInput,
  LeaveRequest,
  LeaveStatus,
  MarkAttendanceInput,
  TeacherAttendanceQuery,
  TeacherInput,
  TeacherListQuery,
  TeacherPage,
  Term,
} from "@/types/teacher";

/** Query keys. Everything is under ["teachers"], so one invalidation refreshes the module (AI insights included). */
export const teacherQueryKeys = {
  all: ["teachers"] as const,
  overview: () => ["teachers", "overview"] as const,
  live: () => ["teachers", "live-staff"] as const,
  lists: () => ["teachers", "list"] as const,
  list: (q: TeacherListQuery) => ["teachers", "list", q] as const,
  stats: () => ["teachers", "stats"] as const,
  formOptions: () => ["teachers", "form-options"] as const,
  detail: (id: string) => ["teachers", "detail", id] as const,
  input: (id: string) => ["teachers", "detail", id, "input"] as const,
  schedule: (id: string, date: string) => ["teachers", "detail", id, "schedule", date] as const,
  history: (id: string) => ["teachers", "detail", id, "history"] as const,
  timetable: (id: string) => ["teachers", "detail", id, "timetable"] as const,
  balance: (id: string) => ["teachers", "detail", id, "leave-balance"] as const,
  teacherPerformance: (id: string) => ["teachers", "detail", id, "performance"] as const,
  attendance: (q: TeacherAttendanceQuery) => ["teachers", "attendance", q] as const,
  checkins: (date: string) => ["teachers", "checkins", date] as const,
  assignments: () => ["teachers", "assignments"] as const,
  leaves: (filter: { status?: LeaveStatus; teacherId?: string }) => ["teachers", "leaves", filter] as const,
  leaveOverview: () => ["teachers", "leave-overview"] as const,
  balances: () => ["teachers", "leave-balances"] as const,
  calendar: (month: string) => ["teachers", "leave-calendar", month] as const,
  plan: (leaveId: string) => ["teachers", "leave-plan", leaveId] as const,
  substitutions: (date: string) => ["teachers", "substitutions", date] as const,
  performance: (term: Term) => ["teachers", "performance", term] as const,
};

const STALE = 30_000;
/** Live staff status refresh (hub). */
export const LIVE_STAFF_REFRESH_MS = 30_000;
/** Live check-ins polling (attendance page). */
export const CHECKIN_REFRESH_MS = 10_000;

/** After any write: refresh every teacher view and the dashboard. */
function refreshAll(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: teacherQueryKeys.all });
  void qc.invalidateQueries({ queryKey: ["dashboard"] });
}

/* ── Queries ──────────────────────────────────────────────────────────── */

export const useTeacherOverview = () => useQuery({ queryKey: teacherQueryKeys.overview(), queryFn: teacherService.getTeacherOverview, staleTime: STALE });

export const useLiveStaffStatus = () =>
  useQuery({
    queryKey: teacherQueryKeys.live(),
    queryFn: teacherService.getLiveStaffStatus,
    refetchInterval: LIVE_STAFF_REFRESH_MS,
    placeholderData: keepPreviousData,
  });

export const useTeachers = (q: TeacherListQuery) =>
  useQuery({ queryKey: teacherQueryKeys.list(q), queryFn: () => teacherService.getTeachers(q), placeholderData: keepPreviousData, staleTime: STALE });

export const useTeacherStats = () => useQuery({ queryKey: teacherQueryKeys.stats(), queryFn: teacherService.getTeacherStats, staleTime: STALE });

export const useTeacherFormOptions = () =>
  useQuery({ queryKey: teacherQueryKeys.formOptions(), queryFn: teacherService.getTeacherFormOptions, staleTime: 5 * 60_000 });

export const useTeacher = (id: string | undefined) =>
  useQuery({ queryKey: teacherQueryKeys.detail(id ?? ""), queryFn: () => teacherService.getTeacherById(id ?? ""), enabled: Boolean(id) });

export const useTeacherInput = (id: string | undefined) =>
  useQuery({ queryKey: teacherQueryKeys.input(id ?? ""), queryFn: () => teacherService.getTeacherInput(id ?? ""), enabled: Boolean(id), staleTime: Infinity });

export const useTeacherSchedule = (id: string, date: string) =>
  useQuery({ queryKey: teacherQueryKeys.schedule(id, date), queryFn: () => teacherService.getTeacherSchedule(id, date), placeholderData: keepPreviousData });

export const useTeacherTimetable = (id: string) =>
  useQuery({ queryKey: teacherQueryKeys.timetable(id), queryFn: () => teacherService.getTeacherTimetable(id) });

export const useTeacherLeaveBalance = (id: string) =>
  useQuery({ queryKey: teacherQueryKeys.balance(id), queryFn: () => teacherService.getLeaveBalance(id) });

export const useTeacherChangeHistory = (id: string) =>
  useQuery({ queryKey: teacherQueryKeys.history(id), queryFn: () => teacherService.getTeacherChangeHistory(id) });

export const useTeacherPerformance = (id: string) =>
  useQuery({ queryKey: teacherQueryKeys.teacherPerformance(id), queryFn: () => teacherService.getTeacherPerformance(id) });

/** `live`: poll with the check-ins so today's counts follow new arrivals. */
export const useTeacherAttendance = (q: TeacherAttendanceQuery, { live = false }: { live?: boolean } = {}) =>
  useQuery({
    queryKey: teacherQueryKeys.attendance(q),
    queryFn: () => teacherService.getTeacherAttendance(q),
    placeholderData: keepPreviousData,
    refetchInterval: live ? CHECKIN_REFRESH_MS : false,
  });

export const useLiveCheckins = (date: string, { live = true }: { live?: boolean } = {}) =>
  useQuery({
    queryKey: teacherQueryKeys.checkins(date),
    queryFn: () => teacherService.getLiveCheckins(date),
    refetchInterval: live ? CHECKIN_REFRESH_MS : false,
    placeholderData: keepPreviousData,
  });

export const useAssignments = () => useQuery({ queryKey: teacherQueryKeys.assignments(), queryFn: teacherService.getAssignments, staleTime: Infinity });

export const useLeaveRequests = (filter: { status?: LeaveStatus; teacherId?: string } = {}) =>
  useQuery({ queryKey: teacherQueryKeys.leaves(filter), queryFn: () => teacherService.getLeaveRequests(filter) });

export const useLeaveOverview = () => useQuery({ queryKey: teacherQueryKeys.leaveOverview(), queryFn: teacherService.getLeaveOverview });
export const useLeaveBalances = () => useQuery({ queryKey: teacherQueryKeys.balances(), queryFn: teacherService.getLeaveBalances });

export const useLeaveCalendar = (month: string) =>
  useQuery({ queryKey: teacherQueryKeys.calendar(month), queryFn: () => teacherService.getLeaveCalendar(month), placeholderData: keepPreviousData });

export const useSubstitutePlan = (leaveId: string, enabled: boolean) =>
  useQuery({ queryKey: teacherQueryKeys.plan(leaveId), queryFn: () => teacherService.getSubstitutePlan(leaveId), enabled });

export const useSubstitutions = (date: string) =>
  useQuery({ queryKey: teacherQueryKeys.substitutions(date), queryFn: () => teacherService.getSubstitutions(date) });

export const usePerformance = (term: Term) =>
  useQuery({ queryKey: teacherQueryKeys.performance(term), queryFn: () => teacherService.getPerformance(term), placeholderData: keepPreviousData });

/* ── Mutations ────────────────────────────────────────────────────────── */

export function useCreateTeacher() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (input: TeacherInput) => teacherService.createTeacher(input), onSuccess: () => refreshAll(qc) });
}

export function useUpdateTeacher(id: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (input: TeacherInput) => teacherService.updateTeacher(id, input), onSuccess: () => refreshAll(qc) });
}

/** Rows change in every cached list at once and roll back if the request fails. */
function useOptimisticListChange(run: (ids: string[]) => Promise<void>, patch: "remove" | "deactivate") {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onMutate: async (ids: string[]) => {
      await qc.cancelQueries({ queryKey: teacherQueryKeys.lists() });
      const previous = qc.getQueriesData<TeacherPage>({ queryKey: teacherQueryKeys.lists() });
      qc.setQueriesData<TeacherPage>({ queryKey: teacherQueryKeys.lists() }, (page) => {
        if (!page) return page;
        if (patch === "remove") return { ...page, rows: page.rows.filter((r) => !ids.includes(r.id)), total: page.total - ids.length };
        return { ...page, rows: page.rows.map((r) => (ids.includes(r.id) ? { ...r, status: "inactive" as const, presence: "inactive" as const } : r)) };
      });
      return { previous };
    },
    onError: (_e, _ids, ctx) => ctx?.previous.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSettled: () => refreshAll(qc),
  });
}

export const useDeleteTeachers = () =>
  useOptimisticListChange(async (ids) => {
    for (const id of ids) await teacherService.deleteTeacher(id);
  }, "remove");

export const useDeactivateTeachers = () =>
  useOptimisticListChange(async (ids) => {
    for (const id of ids) await teacherService.deactivateTeacher(id);
  }, "deactivate");

export function useResetTeacherPassword() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => teacherService.resetTeacherPassword(id), onSuccess: () => refreshAll(qc) });
}

export function useMarkAttendance() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (input: MarkAttendanceInput) => teacherService.markAttendance(input), onSuccess: () => refreshAll(qc) });
}

export function useSendAttendanceReminder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ teacherIds, date }: { teacherIds: string[]; date: string }) => teacherService.sendAttendanceReminder(teacherIds, date),
    onSuccess: () => refreshAll(qc),
  });
}

export function useSaveAssignments() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (cells: ClassAssignment[]) => teacherService.saveAssignments(cells), onSuccess: () => refreshAll(qc) });
}

/** Approve / reject: the request flips state in every cached leave list right away. */
function useLeaveDecision<V, R>(run: (v: V) => Promise<R>, idOf: (v: V) => string, status: LeaveStatus) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onMutate: async (v: V) => {
      await qc.cancelQueries({ queryKey: ["teachers", "leaves"] });
      const previous = qc.getQueriesData<LeaveRequest[]>({ queryKey: ["teachers", "leaves"] });
      qc.setQueriesData<LeaveRequest[]>({ queryKey: ["teachers", "leaves"] }, (list) => list?.map((l) => (l.id === idOf(v) ? { ...l, status } : l)));
      return { previous };
    },
    onError: (_e, _v, ctx) => ctx?.previous.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSettled: () => refreshAll(qc),
  });
}

export const useApproveLeave = () => useLeaveDecision((id: string) => teacherService.approveLeave(id), (id) => id, "approved");

export const useRejectLeave = () =>
  useLeaveDecision(({ id, reason }: { id: string; reason: string }) => teacherService.rejectLeave(id, reason), (v) => v.id, "rejected");

export function useAddLeave() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (input: LeaveInput) => teacherService.addLeave(input), onSuccess: () => refreshAll(qc) });
}

export function useAssignSubstitute() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { substitutionId: string; teacherId?: string }) => teacherService.assignSubstitute(v),
    onSuccess: () => refreshAll(qc),
  });
}
