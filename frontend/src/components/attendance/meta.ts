/** Labels, tones and formatters shared by the Attendance pages. */
import { formatDate, formatPercent } from "@/lib/format";
import { DEFAULT_PCT_THRESHOLDS, pctBand, type PctThresholds } from "@/components/charts/heat";
import type { ChipTone } from "@/components/ui/StatusChip";
import type { AttendanceStatus, CheckInMethod, CheckInResult, MarkStatus, RegisterState, Shift, StudentLeaveStatus, StudentLeaveType } from "@/types/attendance";

export const STATUS_META: Record<AttendanceStatus, { label: string; short: string; tone: ChipTone }> = {
  present: { label: "Present", short: "P", tone: "present" },
  late: { label: "Late", short: "L", tone: "late" },
  absent: { label: "Absent", short: "A", tone: "absent" },
  excused: { label: "Excused", short: "E", tone: "excused" },
  holiday: { label: "Holiday", short: "H", tone: "holiday" },
};

export const MARK_ORDER: MarkStatus[] = ["present", "late", "absent", "excused"];

export const REGISTER_STATE: Record<RegisterState, { label: string; tone: ChipTone }> = {
  completed: { label: "Completed", tone: "present" },
  "in-progress": { label: "In progress", tone: "present" },
  "not-marked": { label: "Not marked", tone: "absent" },
};

export const METHOD_LABEL: Record<CheckInMethod, string> = { face: "Face ID", rfid: "RFID Card", qr: "QR", manual: "Manual" };

export const RESULT_META: Record<CheckInResult, { label: string; tone: ChipTone }> = {
  "on-time": { label: "On time", tone: "present" },
  late: { label: "Late", tone: "late" },
  unknown: { label: "Unknown", tone: "absent" },
};

export const SHIFT_LABEL: Record<Shift, string> = { morning: "Morning (1–5)", day: "Day (6–10)" };

/** Attendance % → status tone (≥95 present green, 90–94 late amber, <90 absent rose). */
export function pctTone(pct: number, t: PctThresholds = DEFAULT_PCT_THRESHOLDS): "present" | "late" | "absent" {
  const band = pctBand(pct, t);
  return band === "good" ? "present" : band === "watch" ? "late" : "absent";
}

export const formatPct = (n: number, digits = 1) => formatPercent(n, digits);

/** "Tue, 24 Nov" */
export const formatDayLong = (iso: string) => formatDate(iso, { style: "weekdayDay" });
/** "24 Nov" */
export const formatDayShort = (iso: string) => formatDate(iso, { style: "dayMonth" });
/** "November 2026" */
export const formatMonth = (iso: string) => formatDate(iso, { style: "monthYearLong" });

/** Signed change for KPI trend chips: "+1.8%", "-2". */
export const signed = (n: number, suffix = "") => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}${suffix}`;

/** Register route for a section. */
export const registerPath = (classId: string, section: string, date?: string) => `/attendance/students/${classId}/${section}${date ? `?date=${date}` : ""}`;

/** "Class 8 · A" */
export const classTitle = (c: { className: string; section: string }) => `${c.className} · ${c.section}`;

export const STUDENT_LEAVE_TYPE: Record<StudentLeaveType, { label: string; tone: ChipTone }> = {
  sick: { label: "Sick", tone: "late" },
  family: { label: "Family", tone: "excused" },
  event: { label: "Event", tone: "present" },
  other: { label: "Other", tone: "neutral" },
};

export const STUDENT_LEAVE_STATUS: Record<StudentLeaveStatus, { label: string; tone: ChipTone }> = {
  pending: { label: "Pending", tone: "late" },
  approved: { label: "Approved", tone: "present" },
  rejected: { label: "Rejected", tone: "absent" },
};
