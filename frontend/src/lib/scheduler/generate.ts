/**
 * Timetable generator. Pure and deterministic for a given seed.
 *
 * 1. Required lessons from the teaching assignments (lab subjects get a
 *    double period in a lab, computer periods a computer lab).
 * 2. Most-constrained-first greedy placement over hard constraints (no class /
 *    teacher / room clash, availability, teacher day limit), scored by the
 *    soft preferences; when a lesson can't be placed, one blocking lesson of
 *    the same teacher is moved elsewhere (one level of backtracking).
 * 3. Local search: swaps / moves inside a class that lower the soft cost,
 *    until the time budget runs out.
 * Locked lessons and classes outside the scope stay where they are.
 */
import type { CellRef, GenerationConfig, GenerationProgress, GenerationResult, Lesson, RoomType, SchoolDay } from "@/types/timetable";

import { detectConflicts } from "./conflicts";
import { addToIndex, cellKey, indexLessons, lessonsAt, removeFromIndex, slotPosition, teachersOf, type SchedulerContext } from "./context";
import { scoreTimetable } from "./score";
import { formatNumber } from "@/lib/format";

export interface GenerateHooks {
  onProgress?: (p: GenerationProgress) => void;
  shouldCancel?: () => boolean;
  /** Clock for the time budget (performance.now in a worker). */
  now?: () => number;
}

export class GenerationCancelled extends Error {}

interface Unit {
  key: string;
  sectionId: string;
  subjectId: string;
  teacherId: string | null;
  size: 1 | 2;
  roomType: RoomType | null;
  alongside?: Lesson["parallel"];
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateTimetable(config: GenerationConfig, ctx: SchedulerContext, base: Lesson[], hooks: GenerateHooks = {}): GenerationResult {
  const now = hooks.now ?? (() => Date.now());
  const started = now();
  const rand = mulberry32(config.seed);
  const log: string[] = [];
  const report = (pct: number, message: string, logIt = true) => {
    if (logIt && log.at(-1) !== message) log.push(message);
    hooks.onProgress?.({ pct: Math.round(pct), message });
    if (hooks.shouldCancel?.()) throw new GenerationCancelled("Generation cancelled");
  };

  const scope = new Set(config.sectionIds.length ? config.sectionIds : ctx.sections.map((s) => s.id));
  const days = ctx.days.filter((d) => config.days.includes(d));
  const subjectBy = new Map(ctx.subjects.map((s) => [s.id, s]));
  const teacherBy = new Map(ctx.teachers.map((t) => [t.id, t]));
  const sectionBy = new Map(ctx.sections.map((s) => [s.id, s]));
  const maxPerDay = Math.min(ctx.rules.teacher.maxPerDay, config.preferences.maxPerTeacherPerDay);
  const prefs = config.preferences;

  report(2, "Reading teacher assignments…");
  const fixed = base.filter((l) => !scope.has(l.sectionId) || (config.keepLocked && l.locked));
  // "Start from the current version": where each subject sits today, to prefer the same cells.
  const previous = new Set(config.startFrom === "current" ? base.filter((l) => scope.has(l.sectionId)).map((l) => `${l.sectionId}|${l.subjectId}|${l.day}|${l.slotId}`) : []);
  const lessons: Lesson[] = fixed.map((l) => ({ ...l }));
  const idx = indexLessons(lessons);
  let seq = 0;

  // ── 1. Required units ────────────────────────────────────────────────
  const units: Unit[] = [];
  for (const a of ctx.assignments) {
    if (!scope.has(a.sectionId)) continue;
    const already = lessons.filter((l) => l.sectionId === a.sectionId && l.subjectId === a.subjectId).length;
    let left = a.periodsPerWeek - already;
    if (left <= 0) continue;
    const special = subjectBy.get(a.subjectId)?.specialRoom ?? null;
    const base0 = { sectionId: a.sectionId, subjectId: a.subjectId, teacherId: a.teacherId, alongside: a.alongside };
    if (special?.double && ctx.rules.subject.doublePeriodForLabs && config.preferences.labsBackToBack && left >= 2) {
      units.push({ ...base0, key: `${a.sectionId}:${a.subjectId}:d`, size: 2, roomType: special.type });
      left -= 2;
    } else if (special && !special.double) {
      for (let i = 0; i < Math.min(left, special.periods); i++) units.push({ ...base0, key: `${a.sectionId}:${a.subjectId}:r${i}`, size: 1, roomType: special.type });
      left -= Math.min(left, special.periods);
    }
    for (let i = 0; i < left; i++) units.push({ ...base0, key: `${a.sectionId}:${a.subjectId}:${i}`, size: 1, roomType: null });
  }
  const teacherLoad = new Map<string, number>();
  for (const u of units) for (const t of teachersOf({ teacherId: u.teacherId, parallel: u.alongside })) teacherLoad.set(t, (teacherLoad.get(t) ?? 0) + u.size);
  for (const l of lessons) for (const t of teachersOf(l)) teacherLoad.set(t, (teacherLoad.get(t) ?? 0) + 1);
  /** Day cap: the rule, raised just enough for teachers whose week can't fit under it (overtime). */
  const dayLimit = (teacherId: string) => Math.max(maxPerDay, Math.ceil((teacherLoad.get(teacherId) ?? 0) / Math.max(1, days.length)) + 1);
  const tightness = (u: Unit) => (u.size === 2 ? 1000 : 0) + (u.roomType ? 500 : 0) + (u.teacherId ? (teacherLoad.get(u.teacherId) ?? 0) * 4 + (teacherBy.get(u.teacherId)?.unavailable.size ?? 0) * 3 : 0);
  const jitter = new Map(units.map((u) => [u.key, rand()]));
  units.sort((a, b) => tightness(b) - tightness(a) || (jitter.get(a.key) ?? 0) - (jitter.get(b.key) ?? 0));
  report(6, `${units.length} lessons to place for ${scope.size} ${scope.size === 1 ? "class" : "classes"}`);

  // ── helpers ──────────────────────────────────────────────────────────
  const roomsOf = (type: RoomType) => ctx.rooms.filter((r) => r.type === type);
  const homeRoom = (sectionId: string) => sectionBy.get(sectionId)?.homeRoomId ?? null;
  const slotsOf = (day: SchoolDay) => ctx.slotsByDay[day] ?? [];
  const classFree = (sectionId: string, c: CellRef, ignore?: string) => lessonsAt.klass(idx, sectionId, c).every((id) => id === ignore);
  const teacherFree = (teacherId: string | null, c: CellRef, ignore?: string) => {
    if (!teacherId) return true;
    if (teacherBy.get(teacherId)?.unavailable.has(cellKey(c.day, c.slotId))) return false;
    return lessonsAt.teacher(idx, teacherId, c).every((id) => id === ignore);
  };
  /** Every teacher of a lesson (or unit) is free at the cell. */
  const staffFree = (teacherId: string | null, parallel: Lesson["parallel"], c: CellRef, ignore?: string) =>
    teachersOf({ teacherId, parallel }).every((t) => teacherFree(t, c, ignore));
  const freeRoom = (type: RoomType, cells: CellRef[], ignore?: string) =>
    roomsOf(type).find((r) => cells.every((c) => lessonsAt.room(idx, r.id, c).every((id) => id === ignore))) ?? null;

  /** Soft cost of a lesson of (section, subject, teacher) at a cell, given the current index (lower is better). */
  const cost = (sectionId: string, subjectId: string, teacherId: string | null, c: CellRef, size: number): number => {
    const subject = subjectBy.get(subjectId);
    const pos = slotPosition(ctx, c.day, c.slotId);
    const last = slotsOf(c.day).length;
    let x = previous.has(`${sectionId}|${subjectId}|${c.day}|${c.slotId}`) ? -4 : 0;
    const sameDay = idx.subjectDay.get(`${sectionId}|${c.day}|${subjectId}`) ?? 0;
    if (sameDay > 0 && !ctx.rules.subject.twiceADayExceptions.includes(subjectId)) x += prefs.spreadAcrossWeek ? 9 : 4;
    if (subject?.core && prefs.coreInMorning && pos + size - 1 > ctx.rules.subject.morningSlots) x += 3;
    if (subject?.core && pos + size - 1 === last) x += 4;
    // Balance the class's day.
    let classDay = 0;
    for (const s of slotsOf(c.day)) if (lessonsAt.klass(idx, sectionId, { day: c.day, slotId: s }).length) classDay++;
    x += classDay * 0.8;
    if (teacherId) {
      const t = teacherBy.get(teacherId);
      const tDay = idx.teacherDay.get(`${teacherId}|${c.day}`) ?? 0;
      x += tDay * 0.7;
      const weight = prefs.priority / 50;
      if (t?.preferred.has(cellKey(c.day, c.slotId))) x -= 2 * weight;
      // Fewer gaps: next to the teacher's other lessons that day.
      const prev = slotsOf(c.day)[pos - 2];
      const next = slotsOf(c.day)[pos - 1 + size];
      if ((prev && lessonsAt.teacher(idx, teacherId, { day: c.day, slotId: prev }).length) || (next && lessonsAt.teacher(idx, teacherId, { day: c.day, slotId: next }).length)) x -= 0.8;
      if (prefs.teacherFreePeriodDaily && tDay + size >= slotsOf(c.day).length) x += 6;
    }
    if (prefs.noSameSubjectInARow && size === 1) {
      const prev = slotsOf(c.day)[pos - 2];
      const next = slotsOf(c.day)[pos];
      const same = (sid?: string) => sid && lessonsAt.klass(idx, sectionId, { day: c.day, slotId: sid }).some((id) => idx.byId.get(id)?.subjectId === subjectId);
      if (same(prev) || same(next)) x += 3;
    }
    return x;
  };

  const place = (u: Unit, cells: CellRef[], roomId: string | null) => {
    for (const c of cells) {
      const l: Lesson = {
        id: `gen-${u.sectionId}-${u.subjectId}-${seq++}`,
        versionId: "gen",
        classId: sectionBy.get(u.sectionId)?.classId ?? "",
        sectionId: u.sectionId,
        day: c.day,
        slotId: c.slotId,
        subjectId: u.subjectId,
        teacherId: u.teacherId,
        roomId,
        ...(u.alongside?.length ? { parallel: u.alongside.map((x) => ({ ...x })) } : {}),
        ...(u.size === 2 ? { isDouble: true } : {}),
      };
      lessons.push(l);
      addToIndex(idx, l);
    }
  };

  const candidates = (u: Unit, ignore?: string) => {
    const out: { cells: CellRef[]; roomId: string | null; score: number }[] = [];
    for (const day of days) {
      const slots = slotsOf(day);
      const tDay = u.teacherId ? (idx.teacherDay.get(`${u.teacherId}|${day}`) ?? 0) : 0;
      if (u.teacherId && tDay + u.size > dayLimit(u.teacherId)) continue;
      for (let i = 0; i + u.size <= slots.length; i++) {
        const cells = Array.from({ length: u.size }, (_, k) => ({ day, slotId: slots[i + k] }));
        if (!cells.every((c) => classFree(u.sectionId, c, ignore) && staffFree(u.teacherId, u.alongside, c, ignore))) continue;
        let roomId = homeRoom(u.sectionId);
        if (u.roomType) {
          const room = freeRoom(u.roomType, cells, ignore);
          if (!room) continue;
          roomId = room.id;
        }
        const score = cells.reduce((n, c) => n + cost(u.sectionId, u.subjectId, u.teacherId, c, u.size), 0) + rand() * 0.3;
        out.push({ cells, roomId, score });
      }
    }
    return out.sort((a, b) => a.score - b.score);
  };

  // ── 2. Greedy + one-level repair ─────────────────────────────────────
  const unplaced: Unit[] = [];
  units.forEach((u, n) => {
    if (n % 40 === 0) report(6 + (n / Math.max(1, units.length)) * 64, n < units.length * 0.35 ? "Placing core subjects and labs…" : n < units.length * 0.7 ? "Placing the remaining periods…" : "Balancing teacher load…", n % 120 === 0);
    const best = candidates(u)[0];
    if (best) {
      place(u, best.cells, best.roomId);
      return;
    }
    // Repair: free a slot for this unit by moving one single lesson of the same teacher elsewhere.
    if (u.size === 1 && u.teacherId) {
      for (const day of days) {
        for (const slotId of slotsOf(day)) {
          const c = { day, slotId };
          if (!classFree(u.sectionId, c)) continue;
          const blockers = lessonsAt.teacher(idx, u.teacherId, c).map((id) => idx.byId.get(id)).filter((l): l is Lesson => Boolean(l) && !l?.locked && !l?.isDouble && scope.has(l?.sectionId ?? ""));
          if (blockers.length !== 1) continue;
          const b = blockers[0];
          const bUnit: Unit = { key: b.id, sectionId: b.sectionId, subjectId: b.subjectId, teacherId: b.teacherId, size: 1, roomType: null, alongside: b.parallel };
          removeFromIndex(idx, b);
          const alt = candidates(bUnit).find((x) => !(x.cells[0].day === day && x.cells[0].slotId === slotId));
          if (alt && classFree(u.sectionId, c) && staffFree(u.teacherId, u.alongside, c)) {
            Object.assign(b, { day: alt.cells[0].day, slotId: alt.cells[0].slotId });
            addToIndex(idx, b);
            place(u, [c], homeRoom(u.sectionId));
            return;
          }
          addToIndex(idx, b);
        }
      }
    }
    unplaced.push(u);
  });
  if (unplaced.length) report(72, `${unplaced.length} ${unplaced.length === 1 ? "lesson" : "lessons"} couldn't be placed`);

  // ── 3. Local search ──────────────────────────────────────────────────
  const budget = config.timeBudgetMs;
  if (budget > 0) {
    report(74, "Reducing teacher gaps…");
    const movable = lessons.filter((l) => scope.has(l.sectionId) && !l.locked && !l.isDouble);
    let improved = 0;
    let iter = 0;
    while (now() - started < budget && movable.length) {
      iter++;
      const a = movable[Math.floor(rand() * movable.length)];
      const day = days[Math.floor(rand() * days.length)];
      const target = { day, slotId: slotsOf(day)[Math.floor(rand() * slotsOf(day).length)] };
      if (!target.slotId || (target.day === a.day && target.slotId === a.slotId)) continue;
      const occupant = lessonsAt.klass(idx, a.sectionId, target).map((id) => idx.byId.get(id)).find(Boolean);
      if (occupant && (occupant.locked || occupant.isDouble || !scope.has(occupant.sectionId))) continue;
      const from = { day: a.day, slotId: a.slotId };
      // Hard checks for a at target (and occupant at from).
      if (!staffFree(a.teacherId, a.parallel, target, a.id)) continue;
      if (occupant && !staffFree(occupant.teacherId, occupant.parallel, from, occupant.id)) continue;
      if (a.teacherId && target.day !== a.day && (idx.teacherDay.get(`${a.teacherId}|${target.day}`) ?? 0) + 1 > dayLimit(a.teacherId)) continue;
      if (occupant?.teacherId && target.day !== a.day && (idx.teacherDay.get(`${occupant.teacherId}|${a.day}`) ?? 0) + 1 > dayLimit(occupant.teacherId)) continue;
      if (a.roomId && a.roomId !== homeRoom(a.sectionId) && lessonsAt.room(idx, a.roomId, target).some((id) => id !== a.id && id !== occupant?.id)) continue;
      if (occupant?.roomId && occupant.roomId !== homeRoom(occupant.sectionId) && lessonsAt.room(idx, occupant.roomId, from).some((id) => id !== a.id && id !== occupant.id)) continue;

      removeFromIndex(idx, a);
      if (occupant) removeFromIndex(idx, occupant);
      const before = cost(a.sectionId, a.subjectId, a.teacherId, from, 1) + (occupant ? cost(occupant.sectionId, occupant.subjectId, occupant.teacherId, target, 1) : 0);
      const after = cost(a.sectionId, a.subjectId, a.teacherId, target, 1) + (occupant ? cost(occupant.sectionId, occupant.subjectId, occupant.teacherId, from, 1) : 0);
      if (after < before - 0.01) {
        Object.assign(a, target);
        if (occupant) Object.assign(occupant, from);
        improved++;
      }
      addToIndex(idx, a);
      if (occupant) addToIndex(idx, occupant);
      if (iter % 2000 === 0) report(74 + Math.min(22, ((now() - started) / budget) * 22), improved ? "Spreading subjects across the week…" : "Reducing teacher gaps…", false);
    }
    report(96, `Improved ${improved} placements in ${formatNumber(iter)} tries`);
  }

  // ── 4. Result ────────────────────────────────────────────────────────
  report(98, "Checking conflicts…");
  const conflicts = detectConflicts(lessons, ctx, [...scope]);
  const metrics = scoreTimetable(lessons, ctx);
  report(100, `Done: ${metrics.conflicts} conflicts`);
  return { lessons, metrics, conflicts, durationMs: Math.round(now() - started), log };
}
