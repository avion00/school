/**
 * Exam routine engine (pure): spread each class's papers over the exam days,
 * one paper per class per day, hard subjects apart, different subjects for
 * neighbouring classes on the same day; plus live validation for drag-and-drop.
 */
import type { RoutineEntry, RoutineRules } from "@/types/exam";

export interface RoutineClassInput {
  classId: string;
  subjects: { subjectId: string; isPractical?: boolean }[];
}

export interface RoutineInput {
  examId: string;
  /** Exam days in order (holidays and Saturdays already left out). */
  days: string[];
  classes: RoutineClassInput[];
  rules: RoutineRules;
  start: string;
  end: string;
}

const dayIndex = (days: string[]) => new Map(days.map((d, i) => [d, i]));

/**
 * Deterministic: subjects alternate hard / other, the order rotates by class
 * so the same subject isn't written by every class on one day, and the papers
 * are spread over the available days (gaps land between hard subjects).
 */
export function generateRoutine(input: RoutineInput): RoutineEntry[] {
  const out: RoutineEntry[] = [];
  const hard = new Set(input.rules.hardSubjects);
  input.classes.forEach((klass, ci) => {
    const hards = klass.subjects.filter((s) => hard.has(s.subjectId));
    const others = klass.subjects.filter((s) => !hard.has(s.subjectId));
    const rot = <T,>(list: T[], by: number) => list.map((_, i) => list[(i + by) % list.length]);
    const h = hards.length ? rot(hards, ci) : [];
    const o = others.length ? rot(others, ci + 1) : [];
    const order: typeof klass.subjects = [];
    for (let i = 0; i < Math.max(h.length, o.length); i++) {
      if (h[i]) order.push(h[i]);
      if (o[i]) order.push(o[i]);
    }
    const n = order.length;
    const d = input.days.length;
    if (!n || !d) return;
    // Spread n papers over d days; shift the spread by class so days stay balanced.
    const slots = new Set<number>();
    for (let j = 0; j < n; j++) {
      // Three spread patterns (by class) so every exam day is used.
      const variant = d > n ? ci % 3 : 0;
      let pos = n === 1 ? 0 : variant === 2 ? 1 + Math.round((j * (d - 2)) / (n - 1)) : Math.round((j * (d - 1)) / (n - 1));
      if (variant === 1 && j > 0 && j < n - 1) pos = Math.min(d - 1, pos + 1);
      while (slots.has(pos) && pos < d - 1) pos++;
      while (slots.has(pos) && pos > 0) pos--;
      slots.add(pos);
      const s = order[j];
      const id = `${input.examId}:${klass.classId}:${s.subjectId}${s.isPractical ? ":practical" : ""}`;
      out.push({ id, examId: input.examId, date: input.days[pos], classId: klass.classId, subjectId: s.subjectId, start: input.start, end: input.end, isPractical: Boolean(s.isPractical) });
    }
  });
  return out;
}

export interface RoutineMoveCheck {
  verdict: "ok" | "warning" | "blocked";
  reason: string | null;
  /** The paper already on that date (the move swaps with it). */
  swapWith?: string;
}

/** Days between hard subjects of one class, in exam days. */
export function hardGaps(entries: RoutineEntry[], classId: string, days: string[], rules: RoutineRules) {
  const idx = dayIndex(days);
  const hard = entries.filter((e) => e.classId === classId && rules.hardSubjects.includes(e.subjectId)).sort((a, b) => (idx.get(a.date) ?? 0) - (idx.get(b.date) ?? 0));
  return hard.slice(1).map((e, i) => ({ from: hard[i].subjectId, to: e.subjectId, days: (idx.get(e.date) ?? 0) - (idx.get(hard[i].date) ?? 0) }));
}

/** Can this paper move to `date`? Holidays block; a taken day swaps; close hard subjects warn. */
export function validateRoutineMove(entry: RoutineEntry, date: string, entries: RoutineEntry[], days: string[], rules: RoutineRules, label: (subjectId: string) => string = (s) => s): RoutineMoveCheck {
  const idx = dayIndex(days);
  if (!idx.has(date)) return { verdict: "blocked", reason: "No exams on this day (holiday or weekend)" };
  if (date === entry.date) return { verdict: "ok", reason: null };
  const occupant = entries.find((e) => e.classId === entry.classId && e.date === date && e.id !== entry.id);
  const moved = entries.map((e) => (e.id === entry.id ? { ...e, date } : occupant && e.id === occupant.id ? { ...e, date: entry.date } : e));
  const close = hardGaps(moved, entry.classId, days, rules).find((g) => g.days < rules.gapDays && (g.from === entry.subjectId || g.to === entry.subjectId || g.from === occupant?.subjectId || g.to === occupant?.subjectId));
  if (close) return { verdict: "warning", reason: `${label(close.from)} and ${label(close.to)} would be only ${close.days} ${close.days === 1 ? "day" : "days"} apart`, swapWith: occupant?.id };
  if (occupant) return { verdict: "warning", reason: `Swaps with ${label(occupant.subjectId)}`, swapWith: occupant.id };
  return { verdict: "ok", reason: null };
}

/** Clashes: a class with two papers on one day, or a paper on a non-exam day. */
export function routineClashes(entries: RoutineEntry[], days: string[]): string[] {
  const idx = dayIndex(days);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of entries) {
    const k = `${e.classId}|${e.date}`;
    if (seen.has(k)) out.push(`${e.classId} has two papers on ${e.date}`);
    seen.add(k);
    if (!idx.has(e.date)) out.push(`${e.classId} ${e.subjectId} is on a non-exam day`);
  }
  return out;
}
