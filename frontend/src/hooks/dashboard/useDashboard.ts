import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  decideApproval,
  getAdmissionProgress,
  getClassPerformance,
  getDashboardStats,
  getExamSchedule,
  getFeeCollectionProgress,
  getFeeDefaulters,
  getFeeIncome,
  getCollection,
  getNavBadges,
  getNextExam,
  getNotices,
  getPendingApprovals,
  getPerformanceOverview,
  getRecentActivity,
  getRecentAdmissions,
  getRecentPayments,
  getTeachersToday,
  getTodayHighlight,
  getTopPerformers,
  getUpcomingEvents,
  getWeeklyAttendance,
  remindDefaulters,
} from "@/services/dashboard";
import type { Approval, ApprovalDecision, TimeRange } from "@/types/dashboard";

/** Query keys: everything under ["dashboard"] so one call can refetch or reset it all. */
export const dashboardKeys = {
  all: ["dashboard"] as const,
  stats: () => [...dashboardKeys.all, "stats"] as const,
  attendance: (range: TimeRange) => [...dashboardKeys.all, "attendance", range] as const,
  highlight: () => [...dashboardKeys.all, "highlight"] as const,
  events: () => [...dashboardKeys.all, "events"] as const,
  teachersToday: () => [...dashboardKeys.all, "teachers-today"] as const,
  feeProgress: () => [...dashboardKeys.all, "fee-progress"] as const,
  nextExam: () => [...dashboardKeys.all, "next-exam"] as const,
  navBadges: () => [...dashboardKeys.all, "nav-badges"] as const,
  performance: (range: TimeRange) => [...dashboardKeys.all, "performance", range] as const,
  feeIncome: (range: TimeRange) => [...dashboardKeys.all, "fee-income", range] as const,
  admissions: () => [...dashboardKeys.all, "admissions"] as const,
  classPerformance: () => [...dashboardKeys.all, "class-performance"] as const,
  admissionFunnel: () => [...dashboardKeys.all, "admission-funnel"] as const,
  examSchedule: (anchor: string) => [...dashboardKeys.all, "exam-schedule", anchor] as const,
  approvals: () => [...dashboardKeys.all, "approvals"] as const,
  defaulters: () => [...dashboardKeys.all, "defaulters"] as const,
  collection: (range: TimeRange) => [...dashboardKeys.all, "collection", range] as const,
  payments: () => [...dashboardKeys.all, "payments"] as const,
  topPerformers: () => [...dashboardKeys.all, "top-performers"] as const,
  activity: () => [...dashboardKeys.all, "activity"] as const,
  notices: () => [...dashboardKeys.all, "notices"] as const,
};

const STALE = 60_000;

/* ── Overview ─────────────────────────────────────────────────────────── */

export const useDashboardStats = () => useQuery({ queryKey: dashboardKeys.stats(), queryFn: getDashboardStats, staleTime: STALE });

export const useWeeklyAttendance = (range: TimeRange) =>
  useQuery({
    queryKey: dashboardKeys.attendance(range),
    queryFn: () => getWeeklyAttendance(range),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  });

export const useTodayHighlight = () => useQuery({ queryKey: dashboardKeys.highlight(), queryFn: getTodayHighlight, staleTime: STALE });
export const useUpcomingEvents = () => useQuery({ queryKey: dashboardKeys.events(), queryFn: getUpcomingEvents, staleTime: STALE });
export const useTeachersToday = () => useQuery({ queryKey: dashboardKeys.teachersToday(), queryFn: getTeachersToday, staleTime: STALE });
export const useFeeCollectionProgress = () =>
  useQuery({ queryKey: dashboardKeys.feeProgress(), queryFn: getFeeCollectionProgress, staleTime: STALE });
export const useNextExam = () => useQuery({ queryKey: dashboardKeys.nextExam(), queryFn: getNextExam, staleTime: STALE });

/** Sidebar counters (admin only). Kept quiet: no error UI, empty on failure. */
export const useNavBadges = (enabled: boolean) =>
  useQuery({ queryKey: dashboardKeys.navBadges(), queryFn: getNavBadges, enabled, staleTime: 5 * STALE });

/* ── Academics & admissions ───────────────────────────────────────────── */

export const usePerformanceOverview = (range: TimeRange) =>
  useQuery({
    queryKey: dashboardKeys.performance(range),
    queryFn: () => getPerformanceOverview(range),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  });

export const useFeeIncome = (range: TimeRange) =>
  useQuery({
    queryKey: dashboardKeys.feeIncome(range),
    queryFn: () => getFeeIncome(range),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  });

export const useRecentAdmissions = () => useQuery({ queryKey: dashboardKeys.admissions(), queryFn: getRecentAdmissions, staleTime: STALE });
export const useClassPerformance = () =>
  useQuery({ queryKey: dashboardKeys.classPerformance(), queryFn: getClassPerformance, staleTime: STALE });
export const useAdmissionProgress = () =>
  useQuery({ queryKey: dashboardKeys.admissionFunnel(), queryFn: getAdmissionProgress, staleTime: STALE });

/** Exam papers for the week containing `anchor` (YYYY-MM-DD). */
export const useExamSchedule = (anchor: string) =>
  useQuery({
    queryKey: dashboardKeys.examSchedule(anchor),
    queryFn: () => getExamSchedule(anchor),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  });

/* ── Finance & activity ───────────────────────────────────────────────── */

export const usePendingApprovals = () => useQuery({ queryKey: dashboardKeys.approvals(), queryFn: getPendingApprovals, staleTime: STALE });
export const useFeeDefaulters = () => useQuery({ queryKey: dashboardKeys.defaulters(), queryFn: getFeeDefaulters, staleTime: STALE });
export const useCollection = (range: TimeRange) =>
  useQuery({
    queryKey: dashboardKeys.collection(range),
    queryFn: () => getCollection(range),
    placeholderData: keepPreviousData,
    staleTime: STALE,
  });
export const useRecentPayments = () => useQuery({ queryKey: dashboardKeys.payments(), queryFn: getRecentPayments, staleTime: STALE });
export const useTopPerformers = () => useQuery({ queryKey: dashboardKeys.topPerformers(), queryFn: getTopPerformers, staleTime: STALE });
export const useRecentActivity = () => useQuery({ queryKey: dashboardKeys.activity(), queryFn: getRecentActivity, staleTime: STALE });
export const useNotices = () => useQuery({ queryKey: dashboardKeys.notices(), queryFn: getNotices, staleTime: STALE });

/* ── Mutations (optimistic) ───────────────────────────────────────────── */

/** Approve / reject: the row disappears at once and comes back if the request fails. */
export function useDecideApproval() {
  const qc = useQueryClient();
  const key = dashboardKeys.approvals();
  return useMutation({
    mutationFn: ({ approval, decision }: { approval: Approval; decision: ApprovalDecision }) => decideApproval(approval.id, decision),
    onMutate: async ({ approval }) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Approval[]>(key);
      qc.setQueryData<Approval[]>(key, (rows) => rows?.filter((r) => r.id !== approval.id));
      return { previous };
    },
    onError: (_err, { approval }, ctx) => {
      qc.setQueryData(key, ctx?.previous);
      toast.error(`Couldn't update "${approval.title}". Please try again.`);
    },
    onSuccess: (_data, { approval, decision }) => {
      toast.success(`${approval.title} ${decision === "approve" ? "approved" : "rejected"}.`);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}

type DefaulterRow = Awaited<ReturnType<typeof getFeeDefaulters>>[number];

/** Send fee reminders: rows flip to "Reminded" at once; rolled back on failure. */
export function useRemindDefaulters() {
  const qc = useQueryClient();
  const key = dashboardKeys.defaulters();
  return useMutation({
    mutationFn: (ids: string[]) => remindDefaulters(ids),
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<DefaulterRow[]>(key);
      qc.setQueryData<DefaulterRow[]>(key, (rows) => rows?.map((r) => (ids.includes(r.id) ? { ...r, reminded: true } : r)));
      return { previous };
    },
    onError: (_err, _ids, ctx) => {
      qc.setQueryData(key, ctx?.previous);
      toast.error("Couldn't send the reminder. Please try again.");
    },
    onSuccess: (_data, ids) => {
      toast.success(ids.length > 1 ? `Reminders sent to ${ids.length} families.` : "Reminder sent.");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}
