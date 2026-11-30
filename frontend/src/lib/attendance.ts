/** Small pure helpers shared by the attendance service, automation and UI. */
import { formatSlot as formatClockSlot, formatTime as formatClockTime } from "@/lib/format";
import type { AttendanceRules, StatusCounts, WeekdayKey } from "@/types/attendance";

const pad = (n: number) => String(n).padStart(2, "0");

/** "HH:MM" → minutes after midnight. */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
}

/** Minutes after midnight → "HH:MM". */
export function fromMinutes(min: number): string {
  const m = Math.max(0, Math.round(min));
  return `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
}

/** "09:10" → "9:10 AM" in the school's clock (also accepts "09:10:22"). */
export const formatTime = (hhmm: string | null | undefined): string => formatClockTime(hhmm, { seconds: !!hhmm && hhmm.split(":").length === 3 });

/** Short axis label: "07:30" → "7:30", "08:00" → "8 AM". */
export const formatSlot = (hhmm: string): string => formatClockSlot(hhmm);

export const WEEKDAY_ORDER: WeekdayKey[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export const WEEKDAY_LABEL: Record<WeekdayKey, string> = { sun: "Sun", mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat" };

export const weekdayKeyOf = (d: Date): WeekdayKey => WEEKDAY_ORDER[d.getDay()];

export function isWorkingDay(d: Date, rules: Pick<AttendanceRules, "workingDays">): boolean {
  return rules.workingDays.includes(weekdayKeyOf(d));
}

/** Attendance rate: (present + late) / enrolled, one decimal. */
export function ratePct(c: Pick<StatusCounts, "enrolled" | "present" | "late">): number {
  if (!c.enrolled) return 0;
  return Math.round(((c.present + c.late) / c.enrolled) * 1000) / 10;
}

/** Order the rules' times must follow: gate ≤ start < late ≤ absent < end. */
export function validateHours(h: AttendanceRules["hours"]): Partial<Record<keyof AttendanceRules["hours"], string>> {
  const errors: Partial<Record<keyof AttendanceRules["hours"], string>> = {};
  const m = (k: keyof AttendanceRules["hours"]) => toMinutes(h[k]);
  if (m("gateOpens") > m("schoolStart")) errors.gateOpens = "Gate must open before school starts.";
  if (m("lateAfter") <= m("schoolStart")) errors.lateAfter = "Late cut-off must be after school starts.";
  if (m("absentAfter") < m("lateAfter")) errors.absentAfter = "Absent cut-off can't be before the late cut-off.";
  if (m("schoolEnds") <= m("absentAfter")) errors.schoolEnds = "School must end after the absent cut-off.";
  return errors;
}
