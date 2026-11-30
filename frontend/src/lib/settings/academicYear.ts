/**
 * Academic years and terms from Settings: what "this year" and "this term" mean
 * to every module. Pure functions over the stored list.
 */
import type { AcademicTerm, AcademicYearSetting } from "@/types/settings";

const pad = (n: number) => String(n).padStart(2, "0");

export const currentYear = (years: AcademicYearSetting[]) => years.find((y) => y.status === "current") ?? years[0] ?? null;
export const nextYear = (years: AcademicYearSetting[]) => years.find((y) => y.status === "next") ?? null;

/** The year containing a date, else the current one. */
export const yearOn = (years: AcademicYearSetting[], date: string) => years.find((y) => date >= y.start && date <= y.end) ?? currentYear(years);

/** The term containing a date; between or after terms, the last one that has started. */
export function termOn(year: AcademicYearSetting | null, date: string): AcademicTerm | null {
  if (!year?.terms.length) return null;
  const sorted = [...year.terms].sort((a, b) => a.start.localeCompare(b.start));
  return sorted.find((t) => date >= t.start && date <= t.end) ?? [...sorted].reverse().find((t) => t.start <= date) ?? sorted[0];
}

/** "Term 2 · 2025–26" */
export function termTitle(years: AcademicYearSetting[], date: string): string {
  const year = yearOn(years, date);
  const term = termOn(year, date);
  return [term?.name, year?.name].filter(Boolean).join(" · ");
}

const shiftYear = (iso: string, by: number) => `${Number(iso.slice(0, 4)) + by}${iso.slice(4)}`;
const leapSafe = (iso: string) => (iso.endsWith("-02-29") ? `${iso.slice(0, 4)}-02-28` : iso);

/** "2025–26" for a year starting in 2025. */
export const yearName = (start: string) => `${start.slice(0, 4)}–${pad((Number(start.slice(0, 4)) + 1) % 100)}`;

/** The year after another, with the same terms one year later (a starting point to edit). */
export function followingYear(year: AcademicYearSetting): AcademicYearSetting {
  const move = (iso: string) => leapSafe(shiftYear(iso, 1));
  const start = move(year.start);
  return {
    id: `ay-${start.slice(0, 4)}`,
    name: yearName(start),
    start,
    end: move(year.end),
    status: "next",
    terms: year.terms.map((t) => ({ ...t, start: move(t.start), end: move(t.end) })),
  };
}

export const daysUntil = (from: string, to: string) => Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / 86_400_000);

/** The current year ends within 30 days (or has ended) and the next isn't ready. */
export function yearEndStatus(years: AcademicYearSetting[], today: string, notice = 30) {
  const year = currentYear(years);
  if (!year) return { due: false, daysLeft: null as number | null, year: null };
  const daysLeft = daysUntil(today, year.end);
  return { due: daysLeft <= notice, daysLeft, year };
}

/* ── The years as they stand (kept in step by the settings store) ─────── */

let active: AcademicYearSetting[] = [];

export const setActiveYears = (years: AcademicYearSetting[]) => {
  active = years;
};
export const activeYears = () => active;

/** "2025–26": the current academic year's name. */
export const currentYearName = () => currentYear(active)?.name ?? "";
/** The first month ("2025-04") of the current academic year. */
export const currentYearStartMonth = (fallback = "2025-04") => currentYear(active)?.start.slice(0, 7) ?? fallback;
/** The name of the current year's n-th term (0 = first). */
export const termName = (index: number) => currentYear(active)?.terms[index]?.name ?? `Term ${index + 1}`;
