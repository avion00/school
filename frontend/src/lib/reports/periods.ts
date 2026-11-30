/**
 * A term is picked once ("Term 2 · 2025–26") and each module resolves it against
 * its own "today". Years and terms come from Settings › Academic Year; without
 * them the school year runs April → March.
 */
import { formatMonth } from "@/lib/format";
import { activeYears } from "@/lib/settings/academicYear";
import type { TermId } from "@/types/reports";

const settingsTerm = (id: TermId, date?: string) => {
  const years = activeYears();
  const year = (date ? years.find((y) => date >= y.start && date <= y.end) : undefined) ?? years.find((y) => y.status === "current");
  return year?.terms.find((t) => t.id === id) ?? null;
};

const term = (id: TermId, fallback: string, startMonth: number, endMonth: number) => ({
  id,
  startMonth,
  endMonth,
  get label() {
    return settingsTerm(id)?.name ?? fallback;
  },
});

export const TERMS: { id: TermId; label: string; startMonth: number; endMonth: number }[] = [term("t2", "Term 2", 8, 11), term("t1", "Term 1", 4, 7)];

const SESSION_START_MONTH = 4;
const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (year: number, month: number) => new Date(year, month, 0).getDate();

const yearOf = (date: string) => activeYears().find((y) => date.slice(0, 10) >= y.start && date.slice(0, 10) <= y.end) ?? null;

/** The calendar year the session containing `date` started in. */
export function sessionStartYear(date: string): number {
  const year = yearOf(date);
  if (year) return Number(year.start.slice(0, 4));
  const [y, m] = date.split("-").map(Number);
  return m >= SESSION_START_MONTH ? y : y - 1;
}

/** The first day of the session containing `date`. */
export const sessionStart = (date: string) => yearOf(date)?.start ?? `${sessionStartYear(date)}-04-01`;

export const sessionName = (date: string) => {
  const year = yearOf(date);
  if (year) return year.name;
  const y = sessionStartYear(date);
  return `${y}–${pad((y + 1) % 100)}`;
};

export const termOf = (term: TermId) => TERMS.find((t) => t.id === term) ?? TERMS[0];

export const previousTerm = (term: TermId): TermId | null => (term === "t2" ? "t1" : null);

export const termLabel = (term: TermId, session: string) => `${termOf(term).label} · ${session}`;

/** The term's dates in the session of `today`, never past `today`. */
export function termRange(term: TermId, today: string): { from: string; to: string } {
  const t = termOf(term);
  const year = sessionStartYear(today);
  const saved = settingsTerm(term, today);
  const from = saved?.start ?? `${year}-${pad(t.startMonth)}-01`;
  const end = saved?.end ?? `${year}-${pad(t.endMonth)}-${pad(lastDay(year, t.endMonth))}`;
  return { from, to: end < today ? end : today < from ? from : today };
}

/** "2025-08", "2025-09" … for every month the range touches. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number);
  const end = to.slice(0, 7);
  while (`${y}-${pad(m)}` <= end && out.length < 36) {
    out.push(`${y}-${pad(m)}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  return { from: `${month}-01`, to: `${month}-${pad(lastDay(y, m))}` };
}

/** "Aug" */
export const shortMonth = (month: string) => formatMonth(month, { style: "month", compact: true });
/** "August 2025" */
export const longMonth = (month: string) => formatMonth(month, { style: "monthYearLong" });
