/**
 * Billing months and dates. Bills are monthly; each English month is shown
 * with the Bikram Sambat month it mostly overlaps (April ≈ Baisakh). Exact
 * day-level BS conversion arrives with the backend.
 */
import { formatDate as formatSchoolDate, formatMonth, formatTime } from "@/lib/format";
import { parseIsoDay, shift, isoDay } from "@/lib/dates";

export type CalendarSystem = "ad" | "bs";

export const monthOf = (isoDate: string) => isoDate.slice(0, 7);
const monthIndex = (month: string) => Number(month.slice(5, 7)) - 1;
const adYear = (month: string) => Number(month.slice(0, 4));

/** BS year of a billing month. */
export const bsYearOfMonth = (month: string) => adYear(month) + (monthIndex(month) >= 3 ? 57 : 56);
export const monthShort = (month: string) => formatMonth(month, { style: "month", compact: true });
export const bsMonthName = (month: string) => formatMonth(month, { style: "month", calendar: "bs" });

/** "Dec 2025" or "Poush 2082": the school's calendar unless one is asked for. */
export const monthLabel = (month: string, calendar?: CalendarSystem) => formatMonth(month, { calendar });

export function addMonths(month: string, count: number): string {
  const total = adYear(month) * 12 + monthIndex(month) + count;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** The 12 billing months of the academic year that starts in April of `startYear`. */
export const academicMonths = (startYear: number, startMonth = "04") => Array.from({ length: 12 }, (_, i) => addMonths(`${startYear}-${startMonth}`, i));

export const daysBetween = (from: string, to: string) => Math.round((parseIsoDay(to).getTime() - parseIsoDay(from).getTime()) / 86_400_000);
export const addDays = (iso: string, days: number) => isoDay(shift(parseIsoDay(iso), { days }));

/** "24 Nov 2025" */
export const formatDate = (iso: string) => formatSchoolDate(iso);
/** "24 Nov" */
export const formatDayMonth = (iso: string) => formatSchoolDate(iso, { style: "dayMonth" });

/** "10:15 AM" from an ISO timestamp. */
export const formatClock = (stamp: string) => formatTime(stamp);

/** "24 Nov 2025, 10:15 AM" */
export const formatDateTime = (stamp: string) => `${formatDate(isoDay(new Date(stamp)))}, ${formatClock(stamp)}`;
/** "24 Nov, 10:15 AM" */
export const formatShortDateTime = (stamp: string) => `${formatDayMonth(isoDay(new Date(stamp)))}, ${formatClock(stamp)}`;
