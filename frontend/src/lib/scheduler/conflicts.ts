/** Conflict detection, fast move validation and fix suggestions. Pure. */
import { DAY_LONG } from "@/lib/timetable/week";
import type { CellRef, Conflict, Lesson, MoveCheck, SchoolDay } from "@/types/timetable";

import { cellKey, indexLessons, lessonsAt, namesOf, slotPosition, type LessonIndex, type SchedulerContext } from "./context";

const dayName = (d: SchoolDay) => DAY_LONG[d];
const periodName = (ctx: SchedulerContext, day: SchoolDay, slotId: string) => `P${slotPosition(ctx, day, slotId)}`;

/**
 * Every problem in a set of lessons, with a readable message and a fix when
 * one is obvious. Errors are hard constraints (clashes, unavailability, lab
 * rooms); warnings are soft (limits, subject twice a day, missing periods).
 */
export function detectConflicts(lessons: Lesson[], ctx: SchedulerContext, scopeSectionIds?: string[]): Conflict[] {
  const idx = indexLessons(lessons);
  const names = namesOf(ctx);
  const out: Conflict[] = [];
  const seen = new Set<string>();
  const add = (c: Omit<Conflict, "id">) => {
    const id = `${c.type}:${[...c.lessonIds].sort().join(",")}:${c.message}`;
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ ...c, id });
  };
  const inScope = (sectionId: string) => !scopeSectionIds || scopeSectionIds.includes(sectionId);

  for (const [key, ids] of idx.classAt) {
    if (ids.length < 2) continue;
    const first = idx.byId.get(ids[0]);
    if (!first || !inScope(first.sectionId)) continue;
    add({ type: "class-clash", severity: "error", lessonIds: ids, sectionId: first.sectionId, message: `${names.sectionName(first.sectionId)} has two lessons in ${periodName(ctx, first.day, first.slotId)} on ${dayName(first.day)}`, suggestion: "Move one of them to a free period." });
    void key;
  }
  for (const ids of idx.teacherAt.values()) {
    if (ids.length < 2) continue;
    const ls = ids.map((id) => idx.byId.get(id)).filter((l): l is Lesson => Boolean(l));
    if (!ls.some((l) => inScope(l.sectionId))) continue;
    const [a, b] = ls;
    add({
      type: "teacher-clash",
      severity: "error",
      lessonIds: ids,
      teacherId: a.teacherId ?? undefined,
      sectionId: a.sectionId,
      message: `${names.teacherName(a.teacherId)} teaches ${names.sectionName(a.sectionId)} and ${names.sectionName(b.sectionId)} in ${periodName(ctx, a.day, a.slotId)} on ${dayName(a.day)}`,
      suggestion: "Move one lesson or assign another teacher.",
    });
  }
  for (const ids of idx.roomAt.values()) {
    if (ids.length < 2) continue;
    const ls = ids.map((id) => idx.byId.get(id)).filter((l): l is Lesson => Boolean(l));
    if (!ls.some((l) => inScope(l.sectionId))) continue;
    const [a] = ls;
    add({ type: "room-clash", severity: "error", lessonIds: ids, sectionId: a.sectionId, message: `${names.room(a.roomId)?.name ?? "A room"} is booked twice in ${periodName(ctx, a.day, a.slotId)} on ${dayName(a.day)}`, suggestion: "Use another free room." });
  }

  const { teacher: rules, subject: subjectRules } = ctx.rules;
  for (const l of lessons) {
    if (!inScope(l.sectionId)) continue;
    const t = names.teacher(l.teacherId);
    if (t && t.unavailable.has(cellKey(l.day, l.slotId))) {
      add({ type: "unavailable", severity: "error", lessonIds: [l.id], teacherId: t.id, sectionId: l.sectionId, message: `${t.name} is unavailable in ${periodName(ctx, l.day, l.slotId)} on ${dayName(l.day)}`, suggestion: "Move the lesson or pick a substitute teacher." });
    }
    const sub = names.subject(l.subjectId);
    if (sub?.specialRoom?.double && l.isDouble && names.room(l.roomId)?.type !== sub.specialRoom.type) {
      add({ type: "rule-violation", severity: "error", lessonIds: [l.id], sectionId: l.sectionId, message: `${sub.name} practical for ${names.sectionName(l.sectionId)} is not in a lab`, suggestion: "Move it to a free lab." });
    }
  }

  // Too few periods in the special room (labs, computer labs).
  for (const sub of ctx.subjects) {
    if (!sub.specialRoom) continue;
    for (const sec of ctx.sections) {
      if (!inScope(sec.id)) continue;
      const own = lessons.filter((l) => l.sectionId === sec.id && l.subjectId === sub.id);
      if (!own.length) continue;
      const inRoom = own.filter((l) => names.room(l.roomId)?.type === sub.specialRoom?.type).length;
      if (inRoom < Math.min(sub.specialRoom.periods, own.length)) {
        add({ type: "rule-violation", severity: "warning", lessonIds: own.map((l) => l.id), sectionId: sec.id, message: `${sec.name} has ${inRoom} of ${sub.specialRoom.periods} ${sub.name} periods in a ${sub.specialRoom.type === "lab" ? "lab" : "computer lab"}`, suggestion: "Book a free lab for one of them." });
      }
    }
  }

  for (const [key, n] of idx.teacherDay) {
    const [teacherId, day] = key.split("|");
    if (n <= rules.maxPerDay) continue;
    const ids = lessons.filter((l) => l.teacherId === teacherId && String(l.day) === day).map((l) => l.id);
    if (!lessons.some((l) => ids.includes(l.id) && inScope(l.sectionId))) continue;
    add({ type: "over-limit", severity: "warning", lessonIds: ids, teacherId, message: `${names.teacherName(teacherId)} has ${n} periods on ${dayName(Number(day) as SchoolDay)} (limit ${rules.maxPerDay})`, suggestion: "Move one of them to a lighter day." });
  }
  for (const [teacherId, n] of idx.teacherWeek) {
    const t = names.teacher(teacherId);
    const limit = Math.min(rules.maxPerWeek, t?.maxPerWeek ?? rules.maxPerWeek);
    if (n <= limit || rules.allowOvertime) continue;
    const ids = lessons.filter((l) => l.teacherId === teacherId).map((l) => l.id);
    if (!lessons.some((l) => ids.includes(l.id) && inScope(l.sectionId))) continue;
    add({ type: "over-limit", severity: "warning", lessonIds: ids.slice(0, 3), teacherId, message: `${names.teacherName(teacherId)} has ${n} periods this week (limit ${limit})`, suggestion: "Rebalance in Teachers › Assignments." });
  }

  // Same subject twice a day (not a double period, not an allowed exception).
  if (subjectRules.noSameSubjectTwiceADay) {
    for (const [key, n] of idx.subjectDay) {
      if (n < 2) continue;
      const [sectionId, day, subjectId] = key.split("|");
      if (!inScope(sectionId) || subjectRules.twiceADayExceptions.includes(subjectId)) continue;
      const ls = lessons.filter((l) => l.sectionId === sectionId && String(l.day) === day && l.subjectId === subjectId);
      if (ls.some((l) => l.isDouble) && n === 2) continue;
      add({ type: "rule-violation", severity: "warning", lessonIds: ls.map((l) => l.id), sectionId, message: `${names.subjectName(subjectId)} is twice on ${dayName(Number(day) as SchoolDay)} for ${names.sectionName(sectionId)}`, suggestion: "Spread it across the week." });
    }
  }

  // Missing periods vs what the assignments require.
  for (const a of ctx.assignments) {
    if (!inScope(a.sectionId)) continue;
    const placed = lessons.filter((l) => l.sectionId === a.sectionId && l.subjectId === a.subjectId).length;
    if (placed < a.periodsPerWeek) {
      add({ type: "missing-periods", severity: "warning", lessonIds: [], sectionId: a.sectionId, message: `${names.sectionName(a.sectionId)} has ${placed} of ${a.periodsPerWeek} ${names.subjectName(a.subjectId)} periods`, suggestion: "Add the missing periods from the Subjects panel." });
    }
  }
  return out;
}

/**
 * Fast check while dragging `lesson` to `target`: ok / warning / blocked +
 * the reason. Uses a prebuilt index (O(1) lookups).
 */
export function validateMove(lesson: Lesson, target: CellRef, ctx: SchedulerContext, idx: LessonIndex): MoveCheck {
  const names = namesOf(ctx);
  if (!ctx.slotsByDay[target.day]?.includes(target.slotId)) return { verdict: "blocked", reason: "No class in this slot" };
  if (target.day === lesson.day && target.slotId === lesson.slotId) return { verdict: "ok", reason: null };
  const others = (ids: string[]) => ids.filter((id) => id !== lesson.id).map((id) => idx.byId.get(id)).filter((l): l is Lesson => Boolean(l));
  if (others(lessonsAt.klass(idx, lesson.sectionId, target)).length) return { verdict: "warning", reason: "Swap with the lesson already here" };
  for (const co of lesson.parallel ?? []) {
    if (co.teacherId && others(lessonsAt.teacher(idx, co.teacherId, target)).length) return { verdict: "blocked", reason: `${names.teacherName(co.teacherId)} (parallel subject) is busy at this time` };
  }
  if (lesson.teacherId) {
    const clash = others(lessonsAt.teacher(idx, lesson.teacherId, target))[0];
    if (clash) return { verdict: "blocked", reason: `${names.teacherName(lesson.teacherId)} already teaches ${names.sectionName(clash.sectionId)} at this time` };
    const t = names.teacher(lesson.teacherId);
    if (t?.unavailable.has(cellKey(target.day, target.slotId))) return { verdict: "blocked", reason: `${t.name} is unavailable then` };
  }
  if (lesson.roomId) {
    const room = names.room(lesson.roomId);
    const busy = others(lessonsAt.room(idx, lesson.roomId, target))[0];
    if (busy && room && room.homeSectionId !== lesson.sectionId) return { verdict: "blocked", reason: `${room.name} is used by ${names.sectionName(busy.sectionId)} then` };
  }
  if (lesson.teacherId && target.day !== lesson.day && (idx.teacherDay.get(`${lesson.teacherId}|${target.day}`) ?? 0) >= ctx.rules.teacher.maxPerDay) {
    return { verdict: "warning", reason: `${names.teacherName(lesson.teacherId)} would have more than ${ctx.rules.teacher.maxPerDay} periods that day` };
  }
  if (target.day !== lesson.day && ctx.rules.subject.noSameSubjectTwiceADay && (idx.subjectDay.get(`${lesson.sectionId}|${target.day}|${lesson.subjectId}`) ?? 0) >= 1 && !ctx.rules.subject.twiceADayExceptions.includes(lesson.subjectId)) {
    return { verdict: "warning", reason: `${names.subjectName(lesson.subjectId)} is already on ${dayName(target.day)}` };
  }
  return { verdict: "ok", reason: null };
}

/** Can two lessons of the same class trade places? */
export function validateSwap(a: Lesson, b: Lesson, ctx: SchedulerContext, idx: LessonIndex): MoveCheck {
  const names = namesOf(ctx);
  const clashAt = (l: Lesson, c: CellRef, ignore: string[]) =>
    l.teacherId ? lessonsAt.teacher(idx, l.teacherId, c).filter((id) => !ignore.includes(id))[0] : undefined;
  const ignore = [a.id, b.id];
  const ca = clashAt(a, b, ignore);
  if (ca) return { verdict: "blocked", reason: `${names.teacherName(a.teacherId)} already teaches ${names.sectionName(idx.byId.get(ca)?.sectionId ?? "")} then` };
  const cb = clashAt(b, a, ignore);
  if (cb) return { verdict: "blocked", reason: `${names.teacherName(b.teacherId)} already teaches ${names.sectionName(idx.byId.get(cb)?.sectionId ?? "")} then` };
  const ua = a.teacherId && names.teacher(a.teacherId)?.unavailable.has(cellKey(b.day, b.slotId));
  const ub = b.teacherId && names.teacher(b.teacherId)?.unavailable.has(cellKey(a.day, a.slotId));
  if (ua || ub) return { verdict: "blocked", reason: `${names.teacherName(ua ? a.teacherId : b.teacherId)} is unavailable then` };
  return { verdict: "ok", reason: null };
}

/** Where else this lesson could go, best first (free class slot, teacher and room free, available). */
export function suggestFixes(lesson: Lesson, ctx: SchedulerContext, lessons: Lesson[], limit = 3): { cell: CellRef; score: number; label: string }[] {
  const idx = indexLessons(lessons);
  const out: { cell: CellRef; score: number; label: string }[] = [];
  for (const day of ctx.days) {
    for (const slotId of ctx.slotsByDay[day] ?? []) {
      const cell = { day, slotId };
      if (lessonsAt.klass(idx, lesson.sectionId, cell).some((id) => id !== lesson.id)) continue;
      const check = validateMove(lesson, cell, ctx, idx);
      if (check.verdict === "blocked") continue;
      const pos = slotPosition(ctx, day, slotId);
      const score = (check.verdict === "ok" ? 10 : 4) - (idx.subjectDay.get(`${lesson.sectionId}|${day}|${lesson.subjectId}`) ?? 0) * 3 - (pos > 6 ? 1 : 0);
      out.push({ cell, score, label: `${DAY_LONG[day]} P${pos}` });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}
