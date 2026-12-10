/**
 * Syllabus expectations: how much should be taught by a date (chapter target
 * months, weighted by planned periods and the teaching days gone) and how much
 * has been. Pure.
 */
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import type { ProgressStatus, SyllabusChapter, SyllabusState } from "@/types/academics";

export interface DateRange {
  from: string;
  to: string;
}

/** Sunday–Friday, without holidays, both ends included. */
export function teachingDays(from: string, to: string, holidays: DateRange[] = []): number {
  let n = 0;
  for (let d = from; d <= to; d = isoDay(shift(parseIsoDay(d), { days: 1 }))) {
    if (parseIsoDay(d).getDay() !== 6 && !holidays.some((h) => h.from <= d && d <= h.to)) n++;
  }
  return n;
}

/** The share of a calendar month's teaching days that are over by the end of `today`. */
export function monthElapsed(month: string, today: string, holidays: DateRange[] = []): number {
  const current = today.slice(0, 7);
  if (month < current) return 1;
  if (month > current) return 0;
  const [y, m] = month.split("-").map(Number);
  const last = isoDay(new Date(y, m, 0));
  const total = teachingDays(`${month}-01`, last, holidays);
  return total ? teachingDays(`${month}-01`, today, holidays) / total : 1;
}

type Planned = Pick<SyllabusChapter, "id" | "periodsPlanned" | "targetMonth" | "status">;

const active = <T extends Pick<SyllabusChapter, "status">>(chapters: T[]) => chapters.filter((c) => c.status === "active");
const weight = (c: Pick<SyllabusChapter, "periodsPlanned">) => Math.max(1, c.periodsPlanned);

/** Percent that should be complete by `today`. */
export function expectedPercent(chapters: Planned[], today: string, holidays: DateRange[] = []): number {
  const list = active(chapters);
  const total = list.reduce((n, c) => n + weight(c), 0);
  if (!total) return 0;
  const done = list.reduce((n, c) => n + weight(c) * monthElapsed(c.targetMonth, today, holidays), 0);
  return Math.round((done / total) * 100);
}

/** Percent taught: a chapter in progress counts half. */
export function actualPercent(chapters: Planned[], status: (chapterId: string) => ProgressStatus): number {
  const list = active(chapters);
  const total = list.reduce((n, c) => n + weight(c), 0);
  if (!total) return 0;
  const done = list.reduce((n, c) => n + weight(c) * (status(c.id) === "completed" ? 1 : status(c.id) === "in-progress" ? 0.5 : 0), 0);
  return Math.round((done / total) * 100);
}

/** More than 10 points either side of the plan is behind or ahead. */
export const TOLERANCE = 10;

export const syllabusState = (actual: number, expected: number): SyllabusState =>
  actual < expected - TOLERANCE ? "behind" : actual > expected + TOLERANCE ? "ahead" : "on-track";

export const SYLLABUS_STATE_LABEL: Record<SyllabusState, string> = { behind: "Behind", "on-track": "On track", ahead: "Ahead" };

/** Chapters planned per term (what an exam at the end of a term covers). */
export function coverageByTerm(chapters: (Planned & Pick<SyllabusChapter, "term" | "weightagePercent">)[]) {
  const out = new Map<number, { term: number; chapters: number; weightage: number }>();
  for (const c of active(chapters)) {
    const row = out.get(c.term) ?? { term: c.term, chapters: 0, weightage: 0 };
    row.chapters++;
    row.weightage += c.weightagePercent;
    out.set(c.term, row);
  }
  return [...out.values()].sort((a, b) => a.term - b.term);
}

/** Exam blueprint rows: one per unit, with the unit's share of marks. */
export function unitsOf(chapters: Pick<SyllabusChapter, "unitKey" | "unit" | "unitNo" | "weightagePercent" | "status">[]) {
  const out = new Map<string, { id: string; name: string; target: number; unitNo: number }>();
  for (const c of active(chapters)) {
    const row = out.get(c.unitKey) ?? { id: c.unitKey, name: c.unit, target: 0, unitNo: c.unitNo };
    row.target += c.weightagePercent;
    out.set(c.unitKey, row);
  }
  return [...out.values()].sort((a, b) => a.unitNo - b.unitNo);
}
