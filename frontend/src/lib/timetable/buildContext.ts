/** Turns timetable data into the scheduler's plain context (shared by the seed and the service). */
import type { SchedAssignment, SchedSubject, SchedulerContext } from "@/lib/scheduler/context";
import { cellKey } from "@/lib/scheduler/context";
import { classSlots } from "@/lib/timetable/bellDefaults";
import { SCHOOL_DAYS } from "@/lib/timetable/week";
import type { BellSchedule, Room, SchoolDay, TeacherAvailability, TimetableRules } from "@/types/timetable";

export interface ContextTeacher {
  id: string;
  /** "Mr. Bikash Rai" */
  name: string;
  department: string;
  maxPerWeek: number;
  active: boolean;
}

export interface ContextSection {
  id: string;
  classId: string;
  /** "Class 8A" */
  name: string;
  grade: number;
}

export interface ContextSubject {
  id: string;
  name: string;
  department: string;
}

export interface ContextInput {
  schedules: BellSchedule[];
  rules: TimetableRules;
  rooms: Room[];
  availability: TeacherAvailability[];
  teachers: ContextTeacher[];
  sections: ContextSection[];
  subjects: ContextSubject[];
  assignments: SchedAssignment[];
}

/**
 * Optional subjects of a group share the timetabled subject's periods: the
 * others travel with it as `alongside` instead of taking periods of their own.
 */
export function mergeParallel(assignments: SchedAssignment[], groups: { classId: string; primarySubjectId: string; subjectIds: string[] }[]): SchedAssignment[] {
  const classOf = (sectionId: string) => sectionId.slice(0, sectionId.lastIndexOf("-"));
  const merged = new Set<string>();
  const out = assignments.map((a) => {
    const group = groups.find((g) => g.classId === classOf(a.sectionId) && g.primarySubjectId === a.subjectId);
    if (!group) return a;
    const alongside = assignments
      .filter((x) => x.sectionId === a.sectionId && x.subjectId !== a.subjectId && group.subjectIds.includes(x.subjectId))
      .map((x) => {
        merged.add(`${x.sectionId}|${x.subjectId}`);
        return { subjectId: x.subjectId, teacherId: x.teacherId };
      });
    return alongside.length ? { ...a, alongside } : a;
  });
  return out.filter((a) => !merged.has(`${a.sectionId}|${a.subjectId}`));
}

/** The schedule that applies to a weekday by default. */
export function scheduleForDay(schedules: BellSchedule[], day: SchoolDay): BellSchedule | undefined {
  // Seasonal schedules (winter timing) only apply inside their date range; archived ones never.
  const usable = schedules.filter((s) => s.status !== "archived" && s.type !== "seasonal");
  return usable.find((s) => s.appliesToDays.includes(day)) ?? usable.find((s) => s.type === "regular") ?? schedules[0];
}

export function buildContext(input: ContextInput): SchedulerContext {
  const unavailable = new Map<string, Set<string>>();
  const preferred = new Map<string, Set<string>>();
  for (const a of input.availability) {
    const target = a.state === "unavailable" ? unavailable : a.state === "preferred" ? preferred : null;
    if (!target) continue;
    const set = target.get(a.teacherId) ?? new Set<string>();
    set.add(cellKey(a.day, a.slotId));
    target.set(a.teacherId, set);
  }
  const slotsByDay = Object.fromEntries(SCHOOL_DAYS.map((d) => [d, classSlots(scheduleForDay(input.schedules, d) ?? { slots: [] }).map((s) => s.id)])) as SchedulerContext["slotsByDay"];
  const subjects: SchedSubject[] = input.subjects.map((s) => ({
    id: s.id,
    name: s.name,
    department: s.department,
    core: input.rules.subject.coreSubjects.includes(s.id),
    specialRoom: input.rules.rooms.labSubjects.includes(s.id)
      ? { type: "lab", periods: 2, double: true }
      : input.rules.rooms.computerSubjects.includes(s.id)
        ? { type: "computer-lab", periods: 2, double: false }
        : null,
  }));
  return {
    days: SCHOOL_DAYS.filter((d) => (slotsByDay[d]?.length ?? 0) > 0),
    slotsByDay,
    teachers: input.teachers.map((t) => ({ ...t, unavailable: unavailable.get(t.id) ?? new Set(), preferred: preferred.get(t.id) ?? new Set() })),
    sections: input.sections.map((s) => ({ ...s, homeRoomId: input.rooms.find((r) => r.homeSectionId === s.id)?.id ?? null })),
    subjects,
    rooms: input.rooms,
    assignments: input.assignments,
    rules: input.rules,
  };
}
