/**
 * Scheduler input: everything the engine needs, as plain data. Built by the
 * timetable service (or a backend) — the engine never reads a store.
 */
import type { CellRef, Lesson, Room, RoomType, SchoolDay, TimetableRules } from "@/types/timetable";

export interface SchedTeacher {
  id: string;
  name: string;
  department: string;
  maxPerWeek: number;
  active: boolean;
  /** "day:slotId" cells the teacher can't teach. */
  unavailable: Set<string>;
  /** "day:slotId" cells the teacher prefers. */
  preferred: Set<string>;
}

export interface SchedSection {
  id: string;
  classId: string;
  name: string;
  grade: number;
  homeRoomId: string | null;
}

export interface SchedSubject {
  id: string;
  name: string;
  department: string;
  core: boolean;
  /** Room type some of its periods need, and how many per week ("Science": lab ×2). */
  specialRoom: { type: RoomType; periods: number; double: boolean } | null;
}

export interface SchedAssignment {
  sectionId: string;
  subjectId: string;
  teacherId: string | null;
  periodsPerWeek: number;
  /** Optional subjects taught in the same periods (parallel block). */
  alongside?: { subjectId: string; teacherId: string | null }[];
}

export interface SchedulerContext {
  days: SchoolDay[];
  /** Class slot ids per day, in order (Friday may be shorter). */
  slotsByDay: Record<SchoolDay, string[]>;
  teachers: SchedTeacher[];
  sections: SchedSection[];
  subjects: SchedSubject[];
  rooms: Room[];
  assignments: SchedAssignment[];
  rules: TimetableRules;
}

export const cellKey = (day: SchoolDay, slotId: string) => `${day}:${slotId}`;
const at = (owner: string, day: SchoolDay, slotId: string) => `${owner}|${day}|${slotId}`;

/** Lookups over a set of lessons: who/what is where. O(1) checks for drag validation. */
export interface LessonIndex {
  byId: Map<string, Lesson>;
  teacherAt: Map<string, string[]>;
  roomAt: Map<string, string[]>;
  classAt: Map<string, string[]>;
  /** teacher|day → periods that day */
  teacherDay: Map<string, number>;
  teacherWeek: Map<string, number>;
  /** section|day|subject → count */
  subjectDay: Map<string, number>;
}

const push = (m: Map<string, string[]>, k: string, v: string) => {
  const list = m.get(k);
  if (list) list.push(v);
  else m.set(k, [v]);
};
const inc = (m: Map<string, number>, k: string, n = 1) => m.set(k, (m.get(k) ?? 0) + n);

/** Everyone teaching in a lesson (a parallel block has more than one teacher). */
export const teachersOf = (l: Pick<Lesson, "teacherId" | "parallel">): string[] =>
  [l.teacherId, ...(l.parallel?.map((p) => p.teacherId) ?? [])].filter((t): t is string => Boolean(t));

export function indexLessons(lessons: Lesson[]): LessonIndex {
  const idx: LessonIndex = { byId: new Map(), teacherAt: new Map(), roomAt: new Map(), classAt: new Map(), teacherDay: new Map(), teacherWeek: new Map(), subjectDay: new Map() };
  for (const l of lessons) addToIndex(idx, l);
  return idx;
}

export function addToIndex(idx: LessonIndex, l: Lesson) {
  idx.byId.set(l.id, l);
  push(idx.classAt, at(l.sectionId, l.day, l.slotId), l.id);
  for (const teacherId of teachersOf(l)) {
    push(idx.teacherAt, at(teacherId, l.day, l.slotId), l.id);
    inc(idx.teacherDay, `${teacherId}|${l.day}`);
    inc(idx.teacherWeek, teacherId);
  }
  if (l.roomId) push(idx.roomAt, at(l.roomId, l.day, l.slotId), l.id);
  inc(idx.subjectDay, `${l.sectionId}|${l.day}|${l.subjectId}`);
}

export function removeFromIndex(idx: LessonIndex, l: Lesson) {
  idx.byId.delete(l.id);
  const drop = (m: Map<string, string[]>, k: string) => {
    const list = m.get(k)?.filter((x) => x !== l.id);
    if (!list?.length) m.delete(k);
    else m.set(k, list);
  };
  drop(idx.classAt, at(l.sectionId, l.day, l.slotId));
  for (const teacherId of teachersOf(l)) {
    drop(idx.teacherAt, at(teacherId, l.day, l.slotId));
    inc(idx.teacherDay, `${teacherId}|${l.day}`, -1);
    inc(idx.teacherWeek, teacherId, -1);
  }
  if (l.roomId) drop(idx.roomAt, at(l.roomId, l.day, l.slotId));
  inc(idx.subjectDay, `${l.sectionId}|${l.day}|${l.subjectId}`, -1);
}

export const lessonsAt = {
  teacher: (idx: LessonIndex, teacherId: string, c: CellRef) => idx.teacherAt.get(at(teacherId, c.day, c.slotId)) ?? [],
  room: (idx: LessonIndex, roomId: string, c: CellRef) => idx.roomAt.get(at(roomId, c.day, c.slotId)) ?? [],
  klass: (idx: LessonIndex, sectionId: string, c: CellRef) => idx.classAt.get(at(sectionId, c.day, c.slotId)) ?? [],
};

/** Name lookups for messages. */
export function namesOf(ctx: SchedulerContext) {
  const t = new Map(ctx.teachers.map((x) => [x.id, x]));
  const s = new Map(ctx.sections.map((x) => [x.id, x]));
  const sub = new Map(ctx.subjects.map((x) => [x.id, x]));
  const r = new Map(ctx.rooms.map((x) => [x.id, x]));
  return {
    teacher: (id: string | null) => (id ? t.get(id) : undefined),
    section: (id: string) => s.get(id),
    subject: (id: string) => sub.get(id),
    room: (id: string | null) => (id ? r.get(id) : undefined),
    teacherName: (id: string | null) => (id ? (t.get(id)?.name ?? "A teacher") : "Unassigned"),
    sectionName: (id: string) => s.get(id)?.name ?? id,
    subjectName: (id: string) => sub.get(id)?.name ?? id,
  };
}

/** Slot position (1-based) on that day; used for "morning" and "last period". */
export function slotPosition(ctx: SchedulerContext, day: SchoolDay, slotId: string): number {
  return (ctx.slotsByDay[day]?.indexOf(slotId) ?? -1) + 1;
}
