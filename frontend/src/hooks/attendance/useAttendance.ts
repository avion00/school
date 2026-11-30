import { useEffect } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";

import { attendanceService, isAutoMarkingPaused, nextLiveCheckin } from "@/services/attendanceService";
import { simulateCheckins } from "@/services/automationService";
import { USE_MOCKS } from "@/services/source";
import type {
  AttendanceRules,
  AttendanceUpdate,
  CheckInEvent,
  DeviceInput,
  FollowUp,
  FollowUpQuery,
  NotificationTemplate,
  ReportConfig,
  ScheduledReport,
  StudentAttendanceQuery,
  StudentLeaveInput,
  StudentLeaveRequest,
  StudentLeaveStatus,
  TrendRange,
} from "@/types/attendance";
import { isOnline } from "@/services/connectivity";
import { queueAttendance } from "@/hooks/offlineWrites";

/**
 * Query keys. Everything is under ["attendance"]; views of one date live
 * under ["attendance", "day", date] so a live check-in refreshes only today.
 */
export const attendanceKeys = {
  all: ["attendance"] as const,
  day: (date: string) => ["attendance", "day", date] as const,
  overview: (date: string) => ["attendance", "day", date, "overview"] as const,
  hourly: (date: string) => ["attendance", "day", date, "hourly"] as const,
  methods: (date: string) => ["attendance", "day", date, "methods"] as const,
  heatmap: (date: string) => ["attendance", "day", date, "heatmap"] as const,
  needs: (date: string) => ["attendance", "day", date, "needs"] as const,
  lowest: (date: string) => ["attendance", "day", date, "lowest"] as const,
  summary: (q: StudentAttendanceQuery) => ["attendance", "day", q.date, "summary", q] as const,
  register: (classId: string, sectionId: string, date: string) => ["attendance", "day", date, "register", classId, sectionId] as const,
  periods: (sectionId: string, date: string) => ["attendance", "day", date, "periods", sectionId] as const,
  arrivals: (date: string) => ["attendance", "day", date, "arrivals"] as const,
  trend: (p: { range: TrendRange; classId?: string; sectionId?: string }) => ["attendance", "trend", p] as const,
  calendar: (p: { month: string; classId?: string; sectionId?: string }) => ["attendance", "calendar", p] as const,
  sections: () => ["attendance", "sections"] as const,
  spotlight: (id: string) => ["attendance", "spotlight", id] as const,
  live: () => ["attendance", "live"] as const,
  liveOverview: () => ["attendance", "live", "overview"] as const,
  feed: () => ["attendance", "live", "feed"] as const,
  devices: () => ["attendance", "live", "devices"] as const,
  alerts: () => ["attendance", "alerts"] as const,
  followUps: (q: FollowUpQuery) => ["attendance", "alerts", "follow-ups", q] as const,
  atRisk: () => ["attendance", "alerts", "at-risk"] as const,
  templates: () => ["attendance", "alerts", "templates"] as const,
  leave: () => ["attendance", "leave"] as const,
  leaves: (status: StudentLeaveStatus | "all") => ["attendance", "leave", "list", status] as const,
  leaveStats: () => ["attendance", "leave", "stats"] as const,
  leaveCalendar: (month: string) => ["attendance", "leave", "calendar", month] as const,
  leaveTypes: () => ["attendance", "leave", "types"] as const,
  preview: (config: ReportConfig | null) => ["attendance", "reports", "preview", config] as const,
  scheduled: () => ["attendance", "reports", "scheduled"] as const,
  rules: () => ["attendance", "rules"] as const,
  holidays: () => ["attendance", "holidays"] as const,
  search: (q: string) => ["attendance", "search", q] as const,
};

const STALE = 30_000;
/** How often the dev simulation sends a check-in. */
export const LIVE_CHECKIN_MS = 6_000;

/** After any write: refresh every attendance view, the dashboard and the teacher module (follow-ups, staff). */
function refreshAll(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: attendanceKeys.all });
  void qc.invalidateQueries({ queryKey: ["dashboard"] });
}

/** "Today" for the module (the mock store's date). */
export const attendanceToday = () => attendanceService.today();

/* ── Live simulation ──────────────────────────────────────────────────── */

/**
 * Starts the dev check-in simulation while the page is mounted (Hub,
 * Students, Live Monitor). Each event lands in the feed cache at once and
 * refreshes today's numbers; paused while the tab is hidden or auto-marking
 * is paused; stopped on unmount.
 */
export function useLiveAttendance(enabled = true) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled || !USE_MOCKS) return;
    return simulateCheckins<CheckInEvent>({
      next: nextLiveCheckin,
      isPaused: isAutoMarkingPaused,
      intervalMs: LIVE_CHECKIN_MS,
      onEvent: (event) => {
        qc.setQueryData<CheckInEvent[]>(attendanceKeys.feed(), (list) => (list ? [event, ...list.filter((e) => e.id !== event.id)].slice(0, 30) : list));
        void qc.invalidateQueries({ queryKey: attendanceKeys.day(attendanceToday()) });
        void qc.invalidateQueries({ queryKey: attendanceKeys.liveOverview() });
        void qc.invalidateQueries({ queryKey: attendanceKeys.devices() });
        void qc.invalidateQueries({ queryKey: ["dashboard"] });
      },
    });
  }, [enabled, qc]);
}

/* ── Queries ──────────────────────────────────────────────────────────── */

const live = { placeholderData: keepPreviousData, staleTime: STALE } as const;

export const useAttendanceOverview = (date: string) => useQuery({ queryKey: attendanceKeys.overview(date), queryFn: () => attendanceService.getAttendanceOverview(date), ...live });
export const useHourlyCheckins = (date: string) => useQuery({ queryKey: attendanceKeys.hourly(date), queryFn: () => attendanceService.getHourlyCheckins(date), ...live });
export const useMethodBreakdown = (date: string) => useQuery({ queryKey: attendanceKeys.methods(date), queryFn: () => attendanceService.getMethodBreakdown(date), ...live });
export const useClassHeatmap = (date: string) => useQuery({ queryKey: attendanceKeys.heatmap(date), queryFn: () => attendanceService.getClassHeatmap(date), ...live });
export const useNeedsAttention = (date: string) => useQuery({ queryKey: attendanceKeys.needs(date), queryFn: () => attendanceService.getNeedsAttention(date), ...live });
export const useLowestClasses = (date: string) => useQuery({ queryKey: attendanceKeys.lowest(date), queryFn: () => attendanceService.getLowestClasses(date), ...live });
export const useStudentAttendanceSummary = (q: StudentAttendanceQuery) =>
  useQuery({ queryKey: attendanceKeys.summary(q), queryFn: () => attendanceService.getStudentAttendanceSummary(q), ...live });
export const useAttendanceTrend = (p: { range: TrendRange; classId?: string; sectionId?: string }) =>
  useQuery({ queryKey: attendanceKeys.trend(p), queryFn: () => attendanceService.getAttendanceTrend(p), ...live });
export const useAttendanceCalendar = (p: { month: string; classId?: string; sectionId?: string }, enabled = true) =>
  useQuery({ queryKey: attendanceKeys.calendar(p), queryFn: () => attendanceService.getAttendanceCalendar(p), enabled, ...live });
export const useAttendanceSections = () => useQuery({ queryKey: attendanceKeys.sections(), queryFn: attendanceService.getSections, staleTime: Infinity });

export const useClassRegister = (classId: string, sectionId: string, date: string) =>
  useQuery({ queryKey: attendanceKeys.register(classId, sectionId, date), queryFn: () => attendanceService.getClassRegister(classId, sectionId, date), staleTime: Infinity });
export const usePeriodAttendance = (sectionId: string, date: string) =>
  useQuery({ queryKey: attendanceKeys.periods(sectionId, date), queryFn: () => attendanceService.getPeriodAttendance(sectionId, date), enabled: Boolean(sectionId), ...live });
export const useStudentSpotlight = (studentId: string | null) =>
  useQuery({ queryKey: attendanceKeys.spotlight(studentId ?? ""), queryFn: () => attendanceService.getStudentSpotlight(studentId ?? ""), enabled: Boolean(studentId), ...live });

export const useLiveOverview = () => useQuery({ queryKey: attendanceKeys.liveOverview(), queryFn: attendanceService.getLiveOverview, ...live });
export const useLiveFeed = () => useQuery({ queryKey: attendanceKeys.feed(), queryFn: () => attendanceService.getLiveFeed(30), ...live });
export const useDevices = () => useQuery({ queryKey: attendanceKeys.devices(), queryFn: attendanceService.getDevices, ...live });
export const useArrivalsFlow = (date: string) => useQuery({ queryKey: attendanceKeys.arrivals(date), queryFn: () => attendanceService.getArrivalsFlow(date), ...live });
export const useStudentSearch = (q: string, enabled = true) =>
  useQuery({ queryKey: attendanceKeys.search(q), queryFn: () => attendanceService.searchStudents(q), enabled, placeholderData: keepPreviousData });

export const useAlertsOverview = () => useQuery({ queryKey: [...attendanceKeys.alerts(), "overview"], queryFn: attendanceService.getAlertsOverview, ...live });
export const useFollowUps = (q: FollowUpQuery = {}) => useQuery({ queryKey: attendanceKeys.followUps(q), queryFn: () => attendanceService.getFollowUps(q), ...live });
export const useAtRiskStudents = () => useQuery({ queryKey: attendanceKeys.atRisk(), queryFn: attendanceService.getAtRiskStudents, ...live });
export const useTemplates = () => useQuery({ queryKey: attendanceKeys.templates(), queryFn: attendanceService.getTemplates, staleTime: Infinity });

export const useStudentLeaves = (status: StudentLeaveStatus | "all") =>
  useQuery({ queryKey: attendanceKeys.leaves(status), queryFn: () => attendanceService.getStudentLeaveRequests(status), ...live });
export const useLeaveStats = () => useQuery({ queryKey: attendanceKeys.leaveStats(), queryFn: attendanceService.getLeaveStats, ...live });
export const useStudentLeaveCalendar = (month: string) =>
  useQuery({ queryKey: attendanceKeys.leaveCalendar(month), queryFn: () => attendanceService.getLeaveCalendar(month), ...live });
export const useLeaveByType = () => useQuery({ queryKey: attendanceKeys.leaveTypes(), queryFn: attendanceService.getLeaveByType, ...live });

export const useReportPreview = (config: ReportConfig | null) =>
  useQuery({ queryKey: attendanceKeys.preview(config), queryFn: () => (config ? attendanceService.previewReport(config) : Promise.resolve(null)), enabled: Boolean(config), staleTime: STALE });
export const useScheduledReports = () => useQuery({ queryKey: attendanceKeys.scheduled(), queryFn: attendanceService.getScheduledReports, staleTime: STALE });

export const useAttendanceRules = () => useQuery({ queryKey: attendanceKeys.rules(), queryFn: attendanceService.getRules, staleTime: Infinity });
export const useHolidays = () => useQuery({ queryKey: attendanceKeys.holidays(), queryFn: attendanceService.getHolidays, staleTime: Infinity });

/* ── Mutations ────────────────────────────────────────────────────────── */

function useWrite<V, R>(run: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: run, onSuccess: () => refreshAll(qc) });
}

/** Optimistic patch of every cached list under `key`, rolled back on error. */
function useOptimistic<V, R, T>(run: (v: V) => Promise<R>, key: QueryKey, patch: (list: T[], v: V) => T[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onMutate: async (v: V) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueriesData<T[]>({ queryKey: key });
      qc.setQueriesData<T[]>({ queryKey: key }, (list) => (Array.isArray(list) ? patch(list, v) : list));
      return { previous };
    },
    onError: (_e, _v, ctx) => ctx?.previous.forEach(([k, data]) => qc.setQueryData(k, data)),
    onSettled: () => refreshAll(qc),
  });
}

/** Works offline: the changes are queued and sent when the connection returns. */
export const useUpdateAttendance = () => {
  const qc = useQueryClient();
  return useWrite((records: AttendanceUpdate[]): Promise<{ saved: number; queued?: true }> => (isOnline() ? attendanceService.updateAttendance(records) : queueAttendance(qc, records)));
};
export const useRestartDevice = () => useWrite((id: string) => attendanceService.restartDevice(id));
export const useAddDevice = () => useWrite((input: DeviceInput) => attendanceService.addDevice(input));
export const useUpdateDevice = () => useWrite(({ id, input }: { id: string; input: DeviceInput }) => attendanceService.updateDevice(id, input));
export const useRemoveDevice = () => useWrite((id: string) => attendanceService.removeDevice(id));
export const useToggleAutoMarking = () => useWrite((paused: boolean) => attendanceService.toggleAutoMarking(paused));
export const useResolveUnknown = () => useWrite(({ eventId, studentId }: { eventId: string; studentId: string | null }) => attendanceService.resolveUnknownCheckin(eventId, studentId));

export const useResolveFollowUp = () =>
  useOptimistic((id: string) => attendanceService.resolveFollowUp(id), ["attendance", "alerts", "follow-ups"], (list: FollowUp[], id) => list.map((f) => (f.id === id ? { ...f, status: "resolved" as const } : f)));
export const useCallParent = () => useWrite((id: string) => attendanceService.callParent(id));
export const useNotifyTeacher = () => useWrite(({ sectionId, note }: { sectionId: string; note?: string }) => attendanceService.notifyTeacher(sectionId, note));
export const useNotifyTeachersFor = () => useWrite(({ studentIds, note }: { studentIds: string[]; note: string }) => attendanceService.notifyTeachersFor(studentIds, note));
export const useNotifyParents = () => useWrite(({ studentIds, reason }: { studentIds: string[]; reason?: string }) => attendanceService.notifyParentsOf(studentIds, reason));
export const useSendMessage = () => useWrite((v: { audience: "parents" | "teachers"; sectionIds: string[]; body: string }) => attendanceService.sendMessage(v));
export const useSaveTemplate = () => useWrite((t: NotificationTemplate) => attendanceService.saveTemplate(t));
export const useCreatePlan = () => useWrite((studentId: string) => attendanceService.createPlan(studentId));

const leaveDecision = (status: StudentLeaveStatus) => (list: StudentLeaveRequest[], id: string) => list.map((l) => (l.id === id ? { ...l, status } : l));
export const useApproveStudentLeave = () => useOptimistic((id: string) => attendanceService.approveStudentLeave(id), attendanceKeys.leave(), leaveDecision("approved"));
export const useRejectStudentLeave = () =>
  useOptimistic(
    ({ id, reason }: { id: string; reason: string }) => attendanceService.rejectStudentLeave(id, reason),
    attendanceKeys.leave(),
    (list: StudentLeaveRequest[], v) => leaveDecision("rejected")(list, v.id),
  );
export const useAddStudentLeave = () => useWrite((input: StudentLeaveInput) => attendanceService.addStudentLeave(input));

export const useToggleScheduledReport = () =>
  useOptimistic((id: string) => attendanceService.toggleScheduledReport(id), attendanceKeys.scheduled(), (list: ScheduledReport[], id) => list.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
export const useUpdateScheduledReport = () =>
  useWrite(({ id, patch }: { id: string; patch: Partial<Pick<ScheduledReport, "schedule" | "scheduleLabel" | "recipient">> }) => attendanceService.updateScheduledReport(id, patch));
export const useRunScheduledReport = () => useWrite((id: string) => attendanceService.runScheduledReport(id));
export const useDeleteScheduledReport = () =>
  useOptimistic((id: string) => attendanceService.deleteScheduledReport(id), attendanceKeys.scheduled(), (list: ScheduledReport[], id) => list.filter((r) => r.id !== id));
export const useScheduleReport = () => useWrite((v: Pick<ScheduledReport, "name" | "recipient" | "schedule" | "scheduleLabel" | "config">) => attendanceService.scheduleReport(v));
export const useGenerateReport = () => useMutation({ mutationFn: (config: ReportConfig) => attendanceService.generateReport(config) });

/** Saving rules re-classifies records, so everything refreshes. The rules cache updates at once. */
export function useSaveRules() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rules: AttendanceRules) => attendanceService.saveRules(rules),
    onMutate: (rules) => {
      const previous = qc.getQueryData<AttendanceRules | null>(attendanceKeys.rules());
      qc.setQueryData(attendanceKeys.rules(), rules);
      return { previous };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(attendanceKeys.rules(), ctx?.previous ?? null),
    onSettled: () => refreshAll(qc),
  });
}
export const useResetRules = () => useWrite(() => attendanceService.resetRules());
