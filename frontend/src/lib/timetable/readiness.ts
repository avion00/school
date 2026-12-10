/**
 * Generation readiness: for each class in scope, the subjects the curriculum
 * asks for, who teaches them and how many periods they need — against the
 * periods the bell schedule offers. Pure; reads the scheduler input only.
 */
import type { SchedulerContext } from "@/lib/scheduler/context";
import type { SchoolDay } from "@/types/timetable";

export interface ReadinessRow {
  subjectId: string;
  subject: string;
  teacherId: string | null;
  teacher: string | null;
  periods: number;
  /** Optional subjects taught in the same periods ("Optional Math with T. Rai"). */
  alongside: { subject: string; teacher: string | null }[];
}

export interface SectionReadiness {
  sectionId: string;
  name: string;
  classId: string;
  grade: number;
  rows: ReadinessRow[];
  required: number;
  available: number;
  /** Subjects with nobody assigned. */
  missing: string[];
  /** Teachers of this class who are over their weekly limit. */
  overLimit: string[];
}

export interface Readiness {
  sections: SectionReadiness[];
  /** Teachers over their weekly limit, school-wide (load / limit). */
  overLimit: { teacherId: string; name: string; load: number; limit: number }[];
  missing: number;
  overfull: number;
  teachers: number;
  rooms: number;
  periods: number;
  ready: boolean;
}

export function readinessOf(ctx: SchedulerContext, sectionIds: string[], days: SchoolDay[]): Readiness {
  const scope = new Set(sectionIds.length ? sectionIds : ctx.sections.map((s) => s.id));
  const subject = new Map(ctx.subjects.map((s) => [s.id, s.name]));
  const teacher = new Map(ctx.teachers.map((t) => [t.id, t]));
  const available = days.reduce<number>((n, d) => n + (ctx.slotsByDay[d]?.length ?? 0), 0);

  // Weekly load across the whole school (a teacher's other classes count too).
  const load = new Map<string, number>();
  for (const a of ctx.assignments) {
    const ids = [a.teacherId, ...(a.alongside ?? []).map((x) => x.teacherId)].filter((x): x is string => Boolean(x));
    for (const id of new Set(ids)) load.set(id, (load.get(id) ?? 0) + a.periodsPerWeek);
  }
  const over = [...load].flatMap(([id, n]) => {
    const t = teacher.get(id);
    return t && n > t.maxPerWeek ? [{ teacherId: id, name: t.name, load: n, limit: t.maxPerWeek }] : [];
  });
  const overIds = new Set(over.map((o) => o.teacherId));

  const staff = new Set<string>();
  const sections = ctx.sections
    .filter((s) => scope.has(s.id))
    .map((s): SectionReadiness => {
      const rows = ctx.assignments
        .filter((a) => a.sectionId === s.id && a.periodsPerWeek > 0)
        .map((a): ReadinessRow => {
          for (const id of [a.teacherId, ...(a.alongside ?? []).map((x) => x.teacherId)]) if (id) staff.add(id);
          return {
            subjectId: a.subjectId,
            subject: subject.get(a.subjectId) ?? a.subjectId,
            teacherId: a.teacherId,
            teacher: a.teacherId ? (teacher.get(a.teacherId)?.name ?? null) : null,
            periods: a.periodsPerWeek,
            alongside: (a.alongside ?? []).map((x) => ({ subject: subject.get(x.subjectId) ?? x.subjectId, teacher: x.teacherId ? (teacher.get(x.teacherId)?.name ?? null) : null })),
          };
        });
      const missing = rows.flatMap((r) => [...(r.teacherId ? [] : [r.subject]), ...r.alongside.filter((x) => !x.teacher).map((x) => x.subject)]);
      const mine = new Set(rows.flatMap((r) => [r.teacherId, ...ctx.assignments.filter((a) => a.sectionId === s.id && a.subjectId === r.subjectId).flatMap((a) => (a.alongside ?? []).map((x) => x.teacherId))]).filter((x): x is string => Boolean(x)));
      return {
        sectionId: s.id,
        name: s.name,
        classId: s.classId,
        grade: s.grade,
        rows,
        required: rows.reduce((n, r) => n + r.periods, 0),
        available,
        missing,
        overLimit: [...mine].filter((id) => overIds.has(id)).map((id) => teacher.get(id)?.name ?? id),
      };
    });

  const missing = sections.reduce((n, s) => n + s.missing.length, 0);
  const overfull = sections.filter((s) => s.required > s.available).length;
  return {
    sections,
    overLimit: over.filter((o) => [...staff].includes(o.teacherId)),
    missing,
    overfull,
    teachers: staff.size,
    rooms: ctx.rooms.length,
    periods: sections.reduce((n, s) => n + s.required, 0),
    ready: sections.length > 0 && overfull === 0,
  };
}
