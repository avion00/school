/** What a mid-year change would affect, and whether it is allowed at all. Pure. */
import type { CurriculumEntry, Impact } from "@/types/academics";

export interface ExamUse {
  name: string;
  /** Marks have been entered or results published: its setup never changes. */
  locked: boolean;
}

export interface CurriculumContext {
  subjectName: string;
  /** Sections of the class with lessons in the published timetable, "9A". */
  timetableSections: string[];
  /** Exams that include this class and subject. */
  exams: ExamUse[];
}

const MARK_FIELDS = ["theoryFM", "practicalFM", "theoryPM", "practicalPM", "examDurationMinutes"] as const;

export function curriculumImpact(before: CurriculumEntry | null, after: CurriculumEntry | null, ctx: CurriculumContext): Impact {
  const lines: string[] = [];
  const periods = (before?.periodsPerWeek ?? 0) !== (after?.periodsPerWeek ?? 0);
  if (periods && ctx.timetableSections.length) {
    lines.push(`The published timetable of ${ctx.timetableSections.join(", ")} has ${before?.periodsPerWeek ?? 0} ${ctx.subjectName} periods a week; ${after?.periodsPerWeek ?? 0} are needed. Regenerate these classes.`);
  }
  const marks = MARK_FIELDS.some((f) => (before?.[f] ?? 0) !== (after?.[f] ?? 0));
  if (marks) {
    const locked = ctx.exams.filter((e) => e.locked);
    const open = ctx.exams.filter((e) => !e.locked);
    if (locked.length) lines.push(`${locked.map((e) => e.name).join(", ")} already has marks entered or published and keeps its own setup.`);
    if (open.length) lines.push(`${open.map((e) => e.name).join(", ")} keeps its current setup; edit it in Exam setup to use the new marks.`);
    lines.push("New exams are filled in with the new marks.");
  }
  if (!after && before) {
    const locked = ctx.exams.filter((e) => e.locked);
    if (locked.length) return { blocked: true, lines: [`${ctx.subjectName} can't be removed: ${locked.map((e) => e.name).join(", ")} has marks for it.`] };
  }
  return { blocked: false, lines };
}

export function archiveSectionImpact(name: string, students: number, lessons: number): Impact {
  if (students > 0) return { blocked: true, lines: [`${name} still has ${students} students. Move them to another section first.`] };
  return { blocked: false, lines: lessons ? [`${lessons} timetable lessons of ${name} are removed.`] : [] };
}

export function archiveSubjectImpact(name: string, classes: string[]): Impact {
  return classes.length ? { blocked: true, lines: [`${name} is in this year's curriculum of ${classes.join(", ")}. Remove it there first.`] } : { blocked: false, lines: [] };
}
