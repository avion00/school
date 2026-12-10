/** Completeness and consistency checks over a snapshot of the academic year. Pure. */
import type { AcademicIssue, CurriculumEntry, IssueGroup, IssueSeverity, OptionalGroup, Section, Subject, SyllabusChapter } from "@/types/academics";

export interface ValidationSection extends Section {
  /** "8A" */
  short: string;
  students: number;
  classTeacherId: string | null;
  /** Takes daily operations (assignments and timetable). */
  operational: boolean;
}

export interface ValidationInput {
  classes: { id: string; name: string }[];
  sections: ValidationSection[];
  subjects: Pick<Subject, "id" | "name" | "components">[];
  curriculum: CurriculumEntry[];
  groups: OptionalGroup[];
  chapters: Pick<SyllabusChapter, "classId" | "subjectId" | "weightagePercent" | "status">[];
  /** Who teaches what: one row per section and subject. */
  assignments: { sectionId: string; subjectId: string; teacherId: string | null }[];
  /** Teaching periods the bell schedule offers in a week. */
  slotsPerWeek: number;
  roomName: (id: string) => string;
  /** Students without a required optional choice, per group. */
  missingChoices: { groupId: string; count: number }[];
  behind: { classId: string; subjectId: string; section: string }[];
}

/** Weekly periods a section needs: parallel optional subjects share one block. */
export function sectionPeriods(entries: CurriculumEntry[], groups: OptionalGroup[]): number {
  const parallel = new Set(groups.flatMap((g) => g.subjectIds.filter((s) => s !== g.primarySubjectId).map((s) => `${g.classId}|${s}`)));
  return entries.filter((e) => !parallel.has(`${e.classId}|${e.subjectId}`)).reduce((n, e) => n + e.periodsPerWeek, 0);
}

export const entriesFor = (curriculum: CurriculumEntry[], classId: string, streamId: string | null) =>
  curriculum.filter((e) => e.classId === classId && (e.streamId === null || e.streamId === streamId));

export function validateAcademics(input: ValidationInput): AcademicIssue[] {
  const out: AcademicIssue[] = [];
  const add = (group: IssueGroup, severity: IssueSeverity, id: string, text: string, to: string, extra: Partial<AcademicIssue> = {}) =>
    out.push({ id, group, severity, text, to, ...extra });
  const subject = new Map(input.subjects.map((s) => [s.id, s]));
  const className = new Map(input.classes.map((c) => [c.id, c.name]));
  const sectionLink = (s: Section) => `/academics/classes/${s.classId}/sections/${s.id}`;
  const classLink = (classId: string, tab: string) => `/academics/classes/${classId}?tab=${tab}`;
  const taught = new Set(input.assignments.filter((a) => a.teacherId).map((a) => `${a.sectionId}|${a.subjectId}`));

  const rooms = new Map<string, ValidationSection[]>();
  for (const s of input.sections) {
    const at = { classId: s.classId, sectionId: s.id };
    if (!s.classTeacherId) add("Teachers", "warning", `ct:${s.id}`, `Section ${s.short} has no class teacher`, `${sectionLink(s)}?tab=teachers`, at);
    if (s.students > s.capacity) add("Capacity", "warning", `cap:${s.id}`, `Section ${s.short} has ${s.students} students for ${s.capacity} seats`, sectionLink(s), at);
    if (s.roomId) rooms.set(`${s.roomId}|${s.shift}`, [...(rooms.get(`${s.roomId}|${s.shift}`) ?? []), s]);
    if (!s.operational) continue;
    const entries = entriesFor(input.curriculum, s.classId, s.streamId);
    const missing = entries.filter((e) => !taught.has(`${s.id}|${e.subjectId}`));
    if (missing.length) {
      add("Teachers", "error", `sub:${s.id}`, `${s.short} has no teacher for ${missing.map((e) => subject.get(e.subjectId)?.name ?? e.subjectId).join(", ")}`, `/teachers/assignments?class=${s.classId}`, at);
    }
    const periods = sectionPeriods(entries, input.groups);
    if (periods > input.slotsPerWeek) add("Curriculum", "error", `slots:${s.id}`, `${s.short} needs ${periods} periods a week but the bell schedule has ${input.slotsPerWeek}`, classLink(s.classId, "curriculum"), at);
  }
  for (const [key, list] of rooms) {
    if (list.length > 1) add("Rooms", "error", `room:${key}`, `${input.roomName(list[0].roomId as string)} is the room of ${list.map((s) => s.short).join(" and ")} in the same shift`, "/academics/classes?view=table", { sectionId: list[1].id });
  }

  for (const e of input.curriculum) {
    const s = subject.get(e.subjectId);
    const label = `${s?.name ?? e.subjectId} in ${className.get(e.classId) ?? e.classId}`;
    const to = classLink(e.classId, "curriculum");
    if (e.practicalFM > 0 && s && !s.components.practical) add("Curriculum", "error", `prac:${e.id}`, `${label} has practical marks, but the subject has no practical`, to, { classId: e.classId });
    if (e.theoryPM > e.theoryFM || e.practicalPM > e.practicalFM) add("Curriculum", "error", `pass:${e.id}`, `${label} has pass marks above full marks`, to, { classId: e.classId });
  }

  const weights = new Map<string, number>();
  for (const c of input.chapters) if (c.status === "active") weights.set(`${c.classId}|${c.subjectId}`, (weights.get(`${c.classId}|${c.subjectId}`) ?? 0) + c.weightagePercent);
  for (const [key, total] of weights) {
    const [classId, subjectId] = key.split("|");
    if (total !== 100) add("Syllabus", "warning", `weight:${key}`, `Chapter weightage of ${subject.get(subjectId)?.name ?? subjectId}, ${className.get(classId) ?? classId} totals ${total}%, not 100%`, `/academics/syllabus?class=${classId}&subject=${subjectId}`, { classId });
  }

  for (const g of input.groups) {
    if (g.subjectIds.length < g.chooseCount) add("Optional subjects", "error", `grp:${g.id}`, `${g.name} in ${className.get(g.classId)} offers fewer subjects than students must choose`, classLink(g.classId, "optional"), { classId: g.classId });
  }
  for (const m of input.missingChoices) {
    const g = input.groups.find((x) => x.id === m.groupId);
    if (g && m.count) add("Optional subjects", "error", `choice:${g.id}`, `${m.count} ${className.get(g.classId)} students have not chosen ${g.name}`, classLink(g.classId, "optional"), { classId: g.classId });
  }
  for (const b of input.behind) {
    add("Syllabus", "warning", `behind:${b.section}:${b.subjectId}`, `${b.section} ${subject.get(b.subjectId)?.name ?? b.subjectId} is behind the syllabus plan`, `/academics/syllabus?class=${b.classId}&subject=${b.subjectId}&tab=progress`, { classId: b.classId });
  }
  return out;
}
