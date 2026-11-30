/**
 * The one set of early-warning rules ("which students may need help"), used by
 * the Students tab, the Overview and the Attendance module. Pure.
 */
export interface WarningRules {
  /** Attendance below this %. */
  minAttendance: number;
  /** Average fell by more than this many points between exams. */
  maxDrop: number;
  /** Fees unpaid this many days after the due date, or longer. */
  overdueDays: number;
  /** Late this many times (or more) in one week. */
  lateInWeek: number;
}

export const WARNING_RULES: WarningRules = { minAttendance: 75, maxDrop: 15, overdueDays: 60, lateInWeek: 3 };

export type WarningReason = "attendance" | "marks" | "fees" | "late";

export interface StudentSignals {
  attendancePct?: number | null;
  previousAverage?: number | null;
  currentAverage?: number | null;
  /** Days since the oldest unpaid bill was due. */
  overdueDays?: number | null;
  lateThisWeek?: number | null;
}

export interface Warning {
  reason: WarningReason;
  /** Plain words for the screen. */
  text: string;
}

export const REASON_LABEL: Record<WarningReason, string> = { attendance: "Attendance", marks: "Marks", fees: "Fees", late: "Late arrivals" };

export const isLowAttendance = (pct: number, min: number = WARNING_RULES.minAttendance) => pct < min;

export const markDrop = (previous: number | null | undefined, current: number | null | undefined) =>
  previous === null || previous === undefined || current === null || current === undefined ? 0 : Math.round((previous - current) * 10) / 10;

export function evaluateStudent(s: StudentSignals, rules: WarningRules = WARNING_RULES): Warning[] {
  const out: Warning[] = [];
  if (s.attendancePct !== null && s.attendancePct !== undefined && isLowAttendance(s.attendancePct, rules.minAttendance)) {
    out.push({ reason: "attendance", text: `Attendance ${Math.round(s.attendancePct)}%` });
  }
  const drop = markDrop(s.previousAverage, s.currentAverage);
  if (drop > rules.maxDrop) out.push({ reason: "marks", text: `Marks down ${Math.round(drop)}%` });
  if ((s.overdueDays ?? 0) >= rules.overdueDays) out.push({ reason: "fees", text: `Fees overdue ${s.overdueDays} days` });
  if ((s.lateThisWeek ?? 0) >= rules.lateInWeek) out.push({ reason: "late", text: `Late ${s.lateThisWeek} times this week` });
  return out;
}

/** Students with at least one warning, those with the most reasons first. */
export function flagStudents<T>(students: T[], signals: (s: T) => StudentSignals, rules: WarningRules = WARNING_RULES): { student: T; warnings: Warning[] }[] {
  return students
    .map((student) => ({ student, warnings: evaluateStudent(signals(student), rules) }))
    .filter((x) => x.warnings.length)
    .sort((a, b) => b.warnings.length - a.warnings.length);
}
