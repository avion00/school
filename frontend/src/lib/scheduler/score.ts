/** Timetable quality metrics (version compare, generation result). Pure. */
import type { Lesson, TimetableMetrics } from "@/types/timetable";

import { detectConflicts } from "./conflicts";
import { slotPosition, type SchedulerContext } from "./context";

export function scoreTimetable(lessons: Lesson[], ctx: SchedulerContext): TimetableMetrics {
  const subject = new Map(ctx.subjects.map((s) => [s.id, s]));
  const room = new Map(ctx.rooms.map((r) => [r.id, r]));
  const conflicts = detectConflicts(lessons, ctx).filter((c) => c.severity === "error").length;

  // Teacher load spread (±): half the gap between the busiest and lightest active teacher with any lessons.
  const load = new Map<string, number>();
  for (const l of lessons) if (l.teacherId) load.set(l.teacherId, (load.get(l.teacherId) ?? 0) + 1);
  const loads = [...load.values()];
  const loadSpread = loads.length ? Math.round((Math.max(...loads) - Math.min(...loads)) / 2) : 0;

  // Labs grouped: special-room subjects' periods that sit next to another period of the same subject that day.
  const special = lessons.filter((l) => subject.get(l.subjectId)?.specialRoom);
  const grouped = special.filter((l) => {
    const pos = slotPosition(ctx, l.day, l.slotId);
    return lessons.some((o) => o.id !== l.id && o.sectionId === l.sectionId && o.subjectId === l.subjectId && o.day === l.day && Math.abs(slotPosition(ctx, o.day, o.slotId) - pos) === 1) || room.get(l.roomId ?? "")?.type === subject.get(l.subjectId)?.specialRoom?.type;
  }).length;
  const labsGroupedPct = special.length ? Math.round((grouped / special.length) * 100) : 100;

  // Core subjects in the morning slots.
  const core = lessons.filter((l) => subject.get(l.subjectId)?.core);
  const morning = core.filter((l) => slotPosition(ctx, l.day, l.slotId) <= ctx.rules.subject.morningSlots).length;
  const coreMorningPct = core.length ? Math.round((morning / core.length) * 100) : 100;

  // Teacher gaps: free periods between a teacher's first and last lesson of a day.
  let teacherGaps = 0;
  const byTeacherDay = new Map<string, number[]>();
  for (const l of lessons) {
    if (!l.teacherId) continue;
    const k = `${l.teacherId}|${l.day}`;
    const list = byTeacherDay.get(k) ?? [];
    list.push(slotPosition(ctx, l.day, l.slotId));
    byTeacherDay.set(k, list);
  }
  for (const list of byTeacherDay.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a - b);
    teacherGaps += sorted[sorted.length - 1] - sorted[0] + 1 - sorted.length;
  }

  // Core subjects in the last period of a day.
  const lastPeriodCore = core.filter((l) => slotPosition(ctx, l.day, l.slotId) === (ctx.slotsByDay[l.day]?.length ?? 0)).length;

  const required = ctx.assignments.reduce((n, a) => n + a.periodsPerWeek, 0);
  return { conflicts, loadSpread, labsGroupedPct, coreMorningPct, teacherGaps, lastPeriodCore, placed: lessons.length, required };
}
