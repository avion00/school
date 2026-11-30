/** Display maps for the Teacher module (labels and chip tones). */
import { formatDate, formatTime } from "@/lib/format";
import type { HeatTone } from "@/components/charts/heat";
import type { ChipTone } from "@/components/ui/StatusChip";
import type {
  AttendanceStatus,
  CheckInMethod,
  DepartmentId,
  EmploymentType,
  LeaveStatus,
  LeaveType,
  TeacherStatus,
  TeacherTab,
} from "@/types/teacher";

/** One tone per department so the chip reads the same on every page. */
export const DEPARTMENT_TONE: Record<DepartmentId, ChipTone> = {
  mathematics: "success",
  science: "info",
  english: "violet",
  social: "orange",
  computer: "info",
  nepali: "brand",
  others: "neutral",
};

export const EMPLOYMENT_LABEL: Record<EmploymentType, string> = {
  "full-time": "Full-time",
  "part-time": "Part-time",
  contract: "Contract",
};

export const STATUS_LABEL: Record<TeacherStatus, string> = { active: "Active", inactive: "Inactive" };

export const TEACHER_TABS: TeacherTab[] = ["all", "present", "on-leave", "overloaded", "inactive"];

export const TAB_LABEL: Record<TeacherTab, string> = {
  all: "All",
  present: "Present",
  "on-leave": "On Leave",
  overloaded: "Overloaded",
  inactive: "Inactive",
};

/** "24 Nov 2025" */
export const formatDay = (iso: string) => formatDate(iso);
/** "Apr 2021" */
export const formatMonthYear = (iso: string) => formatDate(iso, { style: "monthYear" });
/** "24 Nov" */
export const formatDayMonth = (iso: string) => formatDate(iso, { style: "dayMonth" });

/** "Today, 9:02 AM" · "Yesterday, 4:30 PM" · "2 Nov, 4:30 PM" */
export function formatWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  const prefix = days === 0 ? "Today" : days === 1 ? "Yesterday" : formatDayMonth(iso);
  return `${prefix}, ${formatTime(iso)}`;
}

/** "26–27 Nov · 2 days" */
export function formatLeaveRange(from: string, to: string, days: number): string {
  const range = from === to ? formatDayMonth(from) : `${formatDayMonth(from)} – ${formatDayMonth(to)}`;
  return `${range} · ${days} ${days === 1 ? "day" : "days"}`;
}

export const ATTENDANCE_META: Record<AttendanceStatus, { label: string; tone: ChipTone; heat: HeatTone }> = {
  present: { label: "Present", tone: "present", heat: "present" },
  late: { label: "Late", tone: "late", heat: "late" },
  absent: { label: "Absent", tone: "absent", heat: "absent" },
  leave: { label: "On leave", tone: "excused", heat: "leave" },
  holiday: { label: "Holiday", tone: "holiday", heat: "holiday" },
};

export const LEAVE_TYPE: Record<LeaveType, { label: string; tone: ChipTone }> = {
  sick: { label: "Sick", tone: "success" },
  casual: { label: "Casual", tone: "brand" },
  personal: { label: "Personal", tone: "info" },
  annual: { label: "Annual", tone: "violet" },
};

export const LEAVE_STATUS: Record<LeaveStatus, { label: string; tone: ChipTone }> = {
  pending: { label: "Pending", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
};

export const METHOD_LABEL: Record<CheckInMethod, string> = {
  qr: "QR",
  biometric: "Biometric",
  "app-geo": "App · Geo",
  wifi: "App · Wi-Fi",
  manual: "Manual",
};
