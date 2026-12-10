/** Substitute finder: who can cover a lesson. Pure. */
import type { Lesson, SchoolDay } from "@/types/timetable";

import { cellKey, namesOf, type SchedulerContext } from "./context";

export interface SubstituteRequest {
  day: SchoolDay;
  slotId: string;
  sectionId: string;
  subjectId: string;
}

export interface SubstituteState {
  /** The timetable that day (published lessons). */
  lessons: Lesson[];
  /** Teachers away that date. */
  absent: Set<string>;
  /** Extra periods teachers already cover that date: teacherId → slot ids. */
  covering: Map<string, Set<string>>;
}

export interface RankedSubstitute {
  teacherId: string;
  score: number;
  reason: string;
}

/**
 * Free teachers for one lesson, best first: teaches that subject → same
 * department → lightest day → prefers that slot. Excludes anyone away,
 * teaching or already covering then, or unavailable in that slot.
 */
export function findSubstitutes(req: SubstituteRequest, ctx: SchedulerContext, state: SubstituteState, limit = 5): RankedSubstitute[] {
  const names = namesOf(ctx);
  const subject = names.subject(req.subjectId);
  const teachesSubject = new Set(ctx.assignments.filter((a) => a.subjectId === req.subjectId && a.teacherId).map((a) => a.teacherId as string));
  // Co-teachers of a parallel block (optional subjects) are busy too.
  const busy = new Set(
    state.lessons
      .filter((l) => l.day === req.day && l.slotId === req.slotId)
      .flatMap((l) => [l.teacherId, ...(l.parallel?.map((p) => p.teacherId) ?? [])])
      .filter((t): t is string => Boolean(t)),
  );
  const loadToday = new Map<string, number>();
  for (const l of state.lessons) if (l.day === req.day && l.teacherId) loadToday.set(l.teacherId, (loadToday.get(l.teacherId) ?? 0) + 1);
  for (const [id, slots] of state.covering) loadToday.set(id, (loadToday.get(id) ?? 0) + slots.size);
  const key = cellKey(req.day, req.slotId);

  return ctx.teachers
    .filter((t) => t.active && !state.absent.has(t.id) && !busy.has(t.id) && !state.covering.get(t.id)?.has(req.slotId) && !t.unavailable.has(key))
    .filter((t) => (loadToday.get(t.id) ?? 0) < ctx.rules.teacher.maxPerDay)
    .map((t) => {
      const same = teachesSubject.has(t.id);
      const dept = t.department === subject?.department;
      const load = loadToday.get(t.id) ?? 0;
      const score = (same ? 40 : 0) + (dept ? 20 : 0) - load * 4 + (t.preferred.has(key) ? 3 : 0);
      const reason = same ? `Teaches ${subject?.name ?? "this subject"} · ${load} periods today` : dept ? `Same department · ${load} periods today` : `Free · ${load} periods today`;
      return { teacherId: t.id, score, reason };
    })
    .sort((a, b) => b.score - a.score || a.teacherId.localeCompare(b.teacherId))
    .slice(0, limit);
}
