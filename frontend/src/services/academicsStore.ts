/**
 * The ONE store of academic master data, per school and academic year. Other
 * stores read it (never copy it) and re-sync when `academicsVersion()` moves.
 * It imports no other store, so any of them can import it.
 */
import { levelOfClassId, sectionShort } from "@/lib/academics/levels";
import { activeYears, currentYear } from "@/lib/settings/academicYear";
import { stampTenant } from "@/lib/tenancy/guard";
import { currentSchoolId } from "@/lib/tenancy/context";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { academicSeed, CORE_SUBJECT_IDS, seededChoice } from "@/mocks/academics";
import type { AcademicClass, AcademicYearData, CurriculumEntry, OptionalGroup, Section, Subject } from "@/types/academics";

export const SEED_YEAR_ID = "ay-2025";
/** Where the demo year sits when the real date is outside it. */
const DEMO_TODAY = "2025-11-26";

interface State {
  years: Map<string, AcademicYearData>;
  version: number;
}

let counter = 0;
let state: State | null = null;
tenantState("academics-master", { init: () => null as State | null, save: () => state, load: (s) => (state = s) });

function db(): State {
  state ??= { years: new Map([[SEED_YEAR_ID, structuredClone(academicSeed())]]), version: ++counter };
  return state;
}

export const currentAcademicYearId = () => currentYear(activeYears())?.id ?? SEED_YEAR_ID;

/** A year's structure without what happened in it (choices, progress, points). Students keep their house. */
export function carryForward(source: AcademicYearData): AcademicYearData {
  const copy = structuredClone(source);
  return {
    ...copy,
    sections: copy.sections.filter((s) => s.status === "active"),
    choices: [],
    progress: [],
    points: [],
    groups: copy.groups.map((g) => ({ ...g, locked: false, choiceWindow: null })),
    houses: copy.houses.map((h) => ({ ...h, captainIds: [], viceCaptainIds: [] })),
  };
}

/** "ay-2025" or the year's start date → 2025. */
const yearOf = (yearId: string) => Number((activeYears().find((y) => y.id === yearId)?.start ?? yearId.replace(/\D+/, "")).slice(0, 4)) || 0;

/** Chapter target months move with the year they are copied into. */
function shiftPlan(data: AcademicYearData, years: number) {
  if (!years) return;
  data.chapters = data.chapters.filter((c) => c.status === "active").map((c) => ({ ...c, targetMonth: `${Number(c.targetMonth.slice(0, 4)) + years}${c.targetMonth.slice(4)}` }));
}

/** A year's data (default: the current one). A year seen for the first time starts as a copy. */
export function academicData(yearId = currentAcademicYearId()): AcademicYearData {
  const s = db();
  let data = s.years.get(yearId);
  if (!data) {
    const nearest = [...s.years.keys()].sort().filter((k) => k < yearId).pop() ?? SEED_YEAR_ID;
    data = carryForward(s.years.get(nearest) as AcademicYearData);
    shiftPlan(data, yearOf(yearId) - yearOf(nearest));
    stampTenant(Object.values(data).flat() as object[], currentSchoolId());
    s.years.set(yearId, data);
  }
  return data;
}

export const academicsVersion = () => db().version;
export function touchAcademics() {
  db().version = ++counter;
}

/** Tests: start again from the seed. */
export function resetAcademicsStore() {
  state = null;
}

/** The date syllabus expectations are measured against. */
export function academicsToday(now = new Date()): string {
  const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const year = currentYear(activeYears()) ?? { start: "2025-04-01", end: "2026-03-31" };
  if (iso >= year.start && iso <= year.end) return iso;
  return DEMO_TODAY >= year.start && DEMO_TODAY <= year.end ? DEMO_TODAY : year.start;
}

/* ── Reads every module uses ──────────────────────────────────────────── */

export const classById = (id: string) => academicData().classes.find((c) => c.id === id) ?? null;
export const sectionById = (id: string) => academicData().sections.find((s) => s.id === id) ?? null;
export const subjectById = (id: string) => academicData().subjects.find((s) => s.id === id) ?? null;
export const classLevel = (classId: string) => classById(classId)?.level ?? levelOfClassId(classId);
export const classNameOf = (classId: string) => classById(classId)?.name ?? classId;
export const subjectName = (id: string) => subjectById(id)?.name ?? id;
export const shortOf = (section: Pick<Section, "classId" | "name">) => sectionShort(section.classId, section.name);

export const activeClasses = () => academicData().classes.filter((c) => c.status === "active").sort((a, b) => a.level - b.level);

/** Active sections in class order. */
export function activeSections(): (Section & { cls: AcademicClass })[] {
  const classes = new Map(activeClasses().map((c) => [c.id, c]));
  return academicData()
    .sections.filter((s) => s.status === "active" && classes.has(s.classId))
    .map((s) => ({ ...s, cls: classes.get(s.classId) as AcademicClass }))
    .sort((a, b) => a.cls.level - b.cls.level || a.order - b.order);
}

/** Sections with daily attendance, a timetable and exams. */
export const operationalSections = () => activeSections().filter((s) => s.cls.dailyOps);

/** The classes on the daily registers, for class filters across the app. */
export const classOptions = () => activeClasses().filter((c) => c.dailyOps).map((c) => ({ value: c.id, label: c.name }));
/** Every section letter in use ("A", "B", "C"…). */
export const sectionLetters = () => [...new Set(operationalSections().map((s) => s.name))].sort();

export const curriculumOf = (classId: string, streamId: string | null = null): CurriculumEntry[] =>
  academicData()
    .curriculum.filter((e) => e.classId === classId && (e.streamId === null || streamId === null || e.streamId === streamId))
    .sort((a, b) => a.order - b.order);

export const groupsOf = (classId: string): OptionalGroup[] => academicData().groups.filter((g) => g.classId === classId);

/** The optional group a subject belongs to in a class. */
export const groupFor = (classId: string, subjectId: string) => groupsOf(classId).find((g) => g.subjectIds.includes(subjectId)) ?? null;

/** What a student studies in a group: the recorded choice, else the seeded one. */
export function choiceOf(studentId: string, group: OptionalGroup): string | null {
  const record = academicData().choices.find((c) => c.studentId === studentId && c.groupId === group.id);
  if (record) return record.status === "waitlisted" || record.status === "requested" ? null : record.subjectId;
  // Only the first year comes with choices already made; a new year starts with none.
  return currentAcademicYearId() === SEED_YEAR_ID ? seededChoice(studentId, group.subjectIds) : null;
}

/** Does this student study the subject? Compulsory subjects: always. */
export function studies(studentId: string, classId: string, subjectId: string): boolean {
  const group = groupFor(classId, subjectId);
  return !group || choiceOf(studentId, group) === subjectId;
}

/**
 * Whether a student sits a subject in an exam. Choices apply only when the exam
 * has two or more subjects of the optional group for the class.
 */
export function sits(studentId: string, classId: string, subjectId: string, examSubjectIds: string[]): boolean {
  const group = groupFor(classId, subjectId);
  if (!group || group.subjectIds.filter((id) => examSubjectIds.includes(id)).length < 2) return true;
  return (choiceOf(studentId, group) ?? group.primarySubjectId) === subjectId;
}

/**
 * A fee tied to a subject (Subject.linkedFeeCategoryId). Where the class offers
 * that subject only as a choice, it is billed to the students who chose it.
 * "billed": the usual rules apply.
 */
export function subjectFee(studentId: string, classId: string, categoryId: string): "billed" | "chosen" | "not-taken" {
  const taught = new Set(curriculumOf(classId).map((e) => e.subjectId));
  const linked = academicData().subjects.filter((s) => s.linkedFeeCategoryId === categoryId && taught.has(s.id));
  if (!linked.length || linked.some((s) => !groupFor(classId, s.id))) return "billed";
  return linked.some((s) => studies(studentId, classId, s.id)) ? "chosen" : "not-taken";
}

/** Subjects taught to daily-operations sections, core ones first. */
export function teachingSubjects(): Subject[] {
  const classes = new Set(operationalSections().map((s) => s.classId));
  const used = new Set(academicData().curriculum.filter((e) => classes.has(e.classId)).map((e) => e.subjectId));
  const rank = (id: string) => {
    const i = (CORE_SUBJECT_IDS as readonly string[]).indexOf(id);
    return i < 0 ? CORE_SUBJECT_IDS.length : i;
  };
  return academicData()
    .subjects.filter((s) => s.status === "active" && used.has(s.id))
    .sort((a, b) => rank(a.id) - rank(b.id));
}
