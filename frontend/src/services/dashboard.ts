/**
 * Dashboard data services. Every function returns the shared types from
 * src/types/dashboard.ts, whether the data is mocked or real, so swapping in
 * the backend only touches this file (add or edit a `real` fetcher).
 *
 * Object-shaped results are `T | null` (null = no data yet);
 * list results are `T[]` (empty = no data yet).
 */
import { captureSchool } from "@/lib/tenancy/context";
import { tenantSet } from "@/lib/tenancy/tenantStore";
import { scopedSubject, sectionLimit, sessionAccess } from "@/services/accessSession";
import { get } from "@/api/http";
import { isoDay, parseIsoDay, weekOf } from "@/lib/dates";
import { getTodayAttendanceStats } from "@/services/attendanceService";
import { upcomingItems } from "@/services/calendarService";
import { publishedNotices } from "@/services/noticeService";
import { getExamFacts } from "@/services/examService";
import { dashboardFeeStats, feeCollection, feeIncome, feeProgress, latestFeeReceipt, recentPayments, topDefaulters } from "@/services/dashboardFinance";
import { financeService } from "@/services/financeService";
import { getFinanceFacts } from "@/services/financeStore";
import {
  mockAttendance,
  mockHighlight,
  mockNavBadges,
  mockStats,
  mockTeachersToday,
} from "@/mocks/dashboard/overview";
import {
  mockAdmissionFunnel,
  mockAdmissions,
  mockClassPerformance,
  mockPerformance,
} from "@/mocks/dashboard/academics";
import {
  mockActivity,
  mockApprovals,
  mockTopPerformers,
} from "@/mocks/dashboard/finance";
import type {
  ActivityItem,
  Admission,
  AdmissionFunnel,
  Approval,
  ApprovalDecision,
  AttendancePoint,
  ClassPerformance,
  DashboardStats,
  ExamCountdown,
  ExamSlot,
  FeeCollectionProgress,
  FeeDefaulter,
  FeeIncome,
  Highlight,
  Collection,
  NavBadges,
  Notice,
  Payment,
  PerformanceOverview,
  SchoolEvent,
  SubjectIcon,
  TeacherToday,
  TimeRange,
  TopPerformer,
} from "@/types/dashboard";

import { fromSource, mockRequest, USE_MOCKS } from "./source";

/* ── Backend response shapes (reports app: /dashboard/summary|analytics/) ─ */

interface SummaryResponse {
  students: number;
  teachers: number;
  attendance_today_pct: number | null;
  attendance_marked_today: number;
  fee_collected_this_month: number | null;
}

interface AnalyticsResponse {
  fees_week: { day: string; amount: number }[] | null;
  attendance_series: { day: string; pct: number }[];
  fees_change_pct: number | null;
  students_change_pct: number | null;
}

const DAY_NAMES: Record<string, string> = {
  Sun: "Sunday", Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday",
};

/* ── Overview ─────────────────────────────────────────────────────────── */

export function getDashboardStats(): Promise<DashboardStats | null> {
  return fromSource<DashboardStats | null>({
    // Today's attendance comes from the Attendance module's store, so marking a register updates the dashboard.
    mock: () => {
      const today = getTodayAttendanceStats();
      const seesFees = !scopedSubject() || sessionAccess().scopes.fees.all;
      const fees = dashboardFeeStats();
      return { ...mockStats(), ...(seesFees ? fees : { ...fees, feesCollectedThisMonth: null, monthlyFeeTarget: null }), totalStudents: today.total, presentToday: today.present, attendanceTodayPct: today.pct };
    },
    empty: null,
    real: async () => {
      const [s, a] = await Promise.all([get<SummaryResponse>("/dashboard/summary/"), get<AnalyticsResponse>("/dashboard/analytics/")]);
      return {
        totalStudents: s.students,
        studentsChangePct: a.students_change_pct,
        totalTeachers: s.teachers,
        newTeachersThisTerm: null, // TODO(backend): not exposed yet
        attendanceTodayPct: s.attendance_today_pct,
        presentToday: s.attendance_today_pct === null ? 0 : Math.round((s.attendance_today_pct / 100) * s.attendance_marked_today),
        // The API speaks rupees; the app keeps paisa.
        feesCollectedThisMonth: s.fee_collected_this_month === null ? null : Math.round(s.fee_collected_this_month * 100),
        monthlyFeeTarget: null, // TODO(backend): fee targets not modelled yet
      };
    },
  });
}

export function getWeeklyAttendance(range: TimeRange): Promise<AttendancePoint[]> {
  return fromSource({
    mock: () => mockAttendance(range),
    empty: [],
    // The analytics endpoint only has the last 7 days; month/year stay mocked until it grows a range param.
    real:
      range === "week"
        ? async () => {
            const a = await get<AnalyticsResponse>("/dashboard/analytics/");
            return a.attendance_series.map((p) => ({
              label: p.day.charAt(0),
              fullLabel: DAY_NAMES[p.day] ?? p.day,
              percent: p.pct > 0 ? p.pct : null,
            }));
          }
        : undefined,
  });
}

export const getTodayHighlight = () => fromSource<Highlight | null>({ mock: () => mockHighlight(), empty: null });
/** The calendar's next events (holidays left out), from the communication store. */
export const getUpcomingEvents = () =>
  fromSource<SchoolEvent[]>({
    mock: () =>
      upcomingItems(8)
        .filter((e) => !e.holidayId)
        .slice(0, 4)
        .map((e) => ({ id: e.id, title: e.title, startsAt: `${e.start}T${e.startTime ?? "09:00"}:00`, location: e.location || e.audienceLabel, tone: e.category === "exams" ? ("violet" as const) : e.category === "sports" || e.category === "cultural" ? ("brand" as const) : ("info" as const) })),
    empty: [],
  });
export const getTeachersToday = () => fromSource<TeacherToday[]>({ mock: mockTeachersToday, empty: [] });
export const getFeeCollectionProgress = () => fromSource<FeeCollectionProgress | null>({ mock: feeProgress, empty: null });
/** Next exam countdown, from the exam store. */
function nextExamFromStore(): ExamCountdown | null {
  const e = getExamFacts().nextExam();
  return e ? { id: e.id, title: e.name, startsAt: new Date(`${e.startDate}T${e.startTime}:00`).toISOString() } : null;
}

export const getNextExam = () => fromSource<ExamCountdown | null>({ mock: nextExamFromStore, empty: null });
/** The new-admissions badge counts the whole school, so limited users don't get it. */
export const getNavBadges = () => fromSource<NavBadges>({ mock: () => (sectionLimit("students") ? {} : mockNavBadges()), empty: {} });

/* ── Academics & admissions ───────────────────────────────────────────── */

export const getPerformanceOverview = (range: TimeRange) =>
  fromSource<PerformanceOverview | null>({ mock: () => mockPerformance(range), empty: null });

export function getFeeIncome(range: TimeRange): Promise<FeeIncome | null> {
  return fromSource<FeeIncome | null>({
    mock: () => feeIncome(range),
    empty: null,
    real:
      range === "week"
        ? async () => {
            const a = await get<AnalyticsResponse>("/dashboard/analytics/");
            if (!a.fees_week) return null;
            return {
              changePct: a.fees_change_pct,
              points: a.fees_week.map((p) => ({ label: p.day.charAt(0), fullLabel: DAY_NAMES[p.day] ?? p.day, amount: Math.round(p.amount * 100) })),
            };
          }
        : undefined,
  });
}

// A user limited to some classes doesn't get the school-wide list of names.
export const getRecentAdmissions = () => fromSource<Admission[]>({ mock: () => (sectionLimit("students") ? [] : mockAdmissions()), empty: [] });
export const getClassPerformance = () => fromSource<ClassPerformance[]>({ mock: mockClassPerformance, empty: [] });
export const getAdmissionProgress = () => fromSource<AdmissionFunnel | null>({ mock: mockAdmissionFunnel, empty: null });
const SUBJECT_ICON: Record<string, SubjectIcon> = { math: "math", science: "science", english: "language", nepali: "language", social: "social", computer: "computer" };

/** Exam papers and approved class tests in the week containing `anchorIso` (Mon–Sun), from the exam store. */
function examScheduleFromStore(anchorIso: string): ExamSlot[] {
  const week = weekOf(parseIsoDay(anchorIso));
  return getExamFacts()
    .upcoming(isoDay(week[0]), isoDay(week[6]))
    .map((x, i) => ({
      id: x.id,
      title: x.title,
      subject: SUBJECT_ICON[x.subjectId] ?? "language",
      accent: i % 2 ? "pink" : "yellow",
      startsAt: new Date(`${x.date}T${x.start}:00`).toISOString(),
      endsAt: new Date(`${x.date}T${x.end}:00`).toISOString(),
    }));
}

export const getExamSchedule = (anchorIso: string) => fromSource<ExamSlot[]>({ mock: () => examScheduleFromStore(anchorIso), empty: [] });

/* ── Finance & activity ───────────────────────────────────────────────── */

/** Mock-mode memory of actions taken, so refetches don't bring decided items back. */
const decided = tenantSet<string>("dashboard-decided");

export const getPendingApprovals = () =>
  fromSource<Approval[]>({ mock: () => mockApprovals().filter((a) => !decided.has(a.id)), empty: [] });

export const getFeeDefaulters = () =>
  fromSource<(FeeDefaulter & { reminded: boolean })[]>({
    mock: () => topDefaulters().map((d) => ({ ...d, reminded: getFinanceFacts().remindedToday(d.id) })),
    empty: [],
  });

export const getCollection = (range: TimeRange) =>
  fromSource<Collection | null>({ mock: () => feeCollection(range), empty: null });
export const getRecentPayments = () => fromSource<Payment[]>({ mock: () => recentPayments(), empty: [] });
export const getTopPerformers = () => fromSource<TopPerformer[]>({ mock: mockTopPerformers, empty: [] });
export const getRecentActivity = () => fromSource<ActivityItem[]>({ mock: () => mockActivity(new Date(), latestFeeReceipt()?.studentName), empty: [] });
/** The newest published notices, from the communication store. */
export const getNotices = () =>
  fromSource<Notice[]>({
    mock: () =>
      publishedNotices()
        .sort((a, b) => b.publishAt.localeCompare(a.publishAt))
        .slice(0, 4)
        .map((n) => ({
          id: n.id,
          title: n.title,
          category: n.category === "holiday" ? "holiday" : n.category === "event" ? (n.eventId === "ev-ptm" ? "meeting" : "event") : "general",
          audience: n.audience.rules.every((r) => "role" in r && r.role === "teachers") ? "Teachers" : n.audience.rules.every((r) => "role" in r && r.role === "students") ? "Students" : n.audience.label === "All" ? "All" : "Parents",
          publishedAt: n.publishAt,
        })),
    empty: [],
  });

/* ── Mutations ────────────────────────────────────────────────────────── */

/** TODO(backend): POST /approvals/{id}/{decision}/ once the approvals service exists. */
export async function decideApproval(id: string, _decision: ApprovalDecision): Promise<void> {
  if (!USE_MOCKS) throw new Error("Approvals API is not available yet.");
  const here = captureSchool();
  await mockRequest(() => undefined, undefined);
  here(() => decided.add(id));
}

/** Reminders go through the finance module, so its logs and counts include them. */
export async function remindDefaulters(ids: string[]): Promise<void> {
  if (!USE_MOCKS) throw new Error("Fee reminders API is not available yet.");
  await financeService.sendReminders(ids);
}
