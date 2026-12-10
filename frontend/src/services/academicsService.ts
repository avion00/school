/**
 * Academics: the only place academic master data is changed. Writes always go
 * to the current year (past years are read-only), are audited, and move the
 * master version so every other module follows.
 */
import { balanceSections, type BalanceRules } from "@/lib/academics/balance";
import { archiveSectionImpact, archiveSubjectImpact, curriculumImpact } from "@/lib/academics/impact";
import { classIdFor, classNameFor, levelGroupOf, sectionShort } from "@/lib/academics/levels";
import { allocate } from "@/lib/academics/allocate";
import { renumber, type RollOrder } from "@/lib/academics/roll";
import { CURRICULUM_TEMPLATES, passMarks } from "@/lib/academics/templates";
import { entriesFor, sectionPeriods } from "@/lib/academics/validate";
import { currentSchoolId } from "@/lib/tenancy/context";
import { stampTenant } from "@/lib/tenancy/guard";
import { idTag } from "@/lib/tenancy/ids";
import { activeYears } from "@/lib/settings/academicYear";
import { assertCan, currentSubject, sectionLimit } from "@/services/accessSession";
import { academicData, activeClasses, choiceOf, currentAcademicYearId, groupsOf, SEED_YEAR_ID, touchAcademics } from "@/services/academicsStore";
import { academicIssues, houseData, isCurrentYear, optionalSubjectsOf, sectionViews, type SectionView, audienceGroups } from "@/services/academicsFacts";
import { allSyllabus } from "@/services/syllabusStore";
import { getRosterFacts, moveRosterStudents } from "@/services/attendanceService";
import { auditService } from "@/services/auditService";
import { examUsesOf, getExamReportFacts } from "@/services/examService";
import { getFinanceFacts, refreshFinanceStudents } from "@/services/financeStore";
import { postNotice } from "@/services/noticeService";
import { emitNotification } from "@/services/notify";
import { QUICK_DELAY, ServiceError, mockRequest } from "@/services/source";
import { resetStudentDirectory } from "@/services/student/directory";
import { placeStudents, studentSnapshot } from "@/services/student/mockSource";
import { getStaffFacts, setClassTeacher } from "@/services/teacherService";
import { scopedService } from "@/services/tenantClient";
import { publishedLessonsOf, refreshParallelLessons, roomList, weeklySlots } from "@/services/timetableService";
import type { AuditFieldChange } from "@/types/access";
import type { AcademicClass, AllocationRule, CurriculumEntry, Impact, LevelGroup, OptionalGroup, Section, ShiftId, Stream, Subject } from "@/types/academics";
import { siblingKeyOf } from "@/services/parentsStore";

/* ── Shared helpers ───────────────────────────────────────────────────── */

const read = <T>(build: () => T, empty: T) => mockRequest(build, empty, QUICK_DELAY);

/** Writes wait for the "network", then change the store of the school that asked. */
async function write<T>(change: () => T): Promise<T> {
  const school = currentSchoolId();
  await mockRequest(() => null, null, QUICK_DELAY);
  if (currentSchoolId() !== school) throw new ServiceError("The school changed while saving. Try again.");
  return change();
}

let seq = 0;
const nextId = (prefix: string) => `${prefix}-${idTag(currentSchoolId())}${Date.now().toString(36)}${(++seq).toString(36)}`;
const stamp = <T extends object>(row: T): T => {
  stampTenant([row], currentSchoolId());
  return row;
};

const data = () => academicData();

const classOf = (id: string) => {
  const c = data().classes.find((x) => x.id === id);
  if (!c) throw new ServiceError("Class not found.");
  return c;
};
const sectionOf = (id: string) => {
  const s = data().sections.find((x) => x.id === id);
  if (!s) throw new ServiceError("Section not found.");
  return s;
};
const subjectOf = (id: string) => {
  const s = data().subjects.find((x) => x.id === id);
  if (!s) throw new ServiceError("Subject not found.");
  return s;
};
const shortName = (s: Pick<Section, "classId" | "name">) => sectionShort(s.classId, s.name);

export const classRecord = (c: Pick<AcademicClass, "id" | "name">) => ({ module: "academics" as const, type: "class", id: c.id, label: c.name, route: `/academics/classes/${c.id}` });
export const sectionRecord = (s: Section) => ({ module: "academics" as const, type: "section", id: s.id, label: `Section ${shortName(s)}`, route: `/academics/classes/${s.classId}/sections/${s.id}` });
type Record_ = ReturnType<typeof classRecord> | { module: "academics"; type: string; id: string; label: string; route: string };

function audit(action: string, item: string, record: Record_, changes: AuditFieldChange[] = [], targets: string[] = []) {
  auditService.record({ module: "academics", area: record.type, action, item, record, changes, targets: [record.id, ...targets] });
}

function diff<T extends object>(before: T, after: T, labels: Partial<Record<keyof T, string>>): AuditFieldChange[] {
  const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));
  return (Object.keys(labels) as (keyof T)[])
    .filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
    .map((k) => ({ field: String(k), label: labels[k] as string, before: show(before[k]), after: show(after[k]) }));
}

const notifyNoTeacher = (s: Section) => emitNotification("class-teacher-missing", { id: `nct-${s.id}`, data: { section: shortName(s), classId: s.classId }, auto: "A section has no class teacher" });

/** Sections the acting person may see; null = all of them. */
const limit = () => sectionLimit("academics");
const mySections = (yearId?: string) => {
  const allowed = limit();
  return sectionViews(yearId).filter((s) => !allowed || allowed.has(s.id));
};

/* ── Years and classes ────────────────────────────────────────────────── */

export interface ClassView extends AcademicClass {
  streams: Stream[];
  sections: SectionView[];
  students: number;
  capacity: number;
  issues: number;
}

function classViews(yearId?: string): ClassView[] {
  const d = academicData(yearId);
  const sections = mySections(yearId);
  const issues = isCurrentYear(yearId) ? academicIssues() : [];
  const restricted = !!limit();
  return d.classes
    .filter((c) => c.status === "active")
    .sort((a, b) => a.level - b.level)
    .map((c) => {
      const own = sections.filter((s) => s.classId === c.id);
      return {
        ...c,
        streams: d.streams.filter((s) => s.classId === c.id),
        sections: own,
        students: own.reduce((n, s) => n + s.students, 0),
        capacity: own.reduce((n, s) => n + s.capacity, 0),
        issues: issues.filter((i) => i.classId === c.id).length,
      };
    })
    .filter((c) => !restricted || c.sections.length > 0);
}

export interface ClassInput {
  id?: string;
  level: number;
  hasStreams: boolean;
  dailyOps: boolean;
  levelGroup?: LevelGroup;
  streams?: string[];
  /** New class only: section names to create. */
  sections?: string[];
  capacity: number;
  shift: ShiftId;
}

const NAME = /^[A-Za-z0-9]{1,8}$/;
const checkCapacity = (capacity: number) => {
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 120) throw new ServiceError("Capacity must be between 1 and 120.");
};

/** A free id for a section name (an archived section of the same name comes back instead). */
function sectionIdFor(classId: string, name: string): string {
  const taken = new Set(data().sections.map((s) => s.id));
  let id = `${classId}-${name}`;
  for (let n = 2; taken.has(id); n++) id = `${classId}-${name}x${n}`;
  return id;
}

function createSection(classId: string, input: { name: string; capacity: number; shift: ShiftId; streamId: string | null; roomId: string | null }): Section {
  const d = data();
  const name = input.name.trim();
  if (!NAME.test(name)) throw new ServiceError("A section name is 1 to 8 letters or numbers.");
  checkCapacity(input.capacity);
  const same = d.sections.filter((s) => s.classId === classId);
  if (same.some((s) => s.status === "active" && s.name.toLowerCase() === name.toLowerCase())) throw new ServiceError(`Section ${name} already exists in ${classOf(classId).name}.`);
  const archived = same.find((s) => s.status === "archived" && s.name.toLowerCase() === name.toLowerCase());
  if (archived) {
    Object.assign(archived, { ...input, name, status: "active" });
    return archived;
  }
  const section = stamp<Section>({ id: sectionIdFor(classId, name), classId, name, capacity: input.capacity, shift: input.shift, streamId: input.streamId, roomId: input.roomId, status: "active", order: Math.max(-1, ...same.map((s) => s.order)) + 1 });
  d.sections.push(section);
  return section;
}

export interface SectionInput {
  id?: string;
  classId: string;
  name: string;
  capacity: number;
  shift: ShiftId;
  streamId: string | null;
  roomId: string | null;
  /** Left out: unchanged. */
  classTeacherId?: string | null;
}

const SECTION_LABELS = { name: "Name", capacity: "Capacity", shift: "Shift", roomId: "Room", streamId: "Stream" } as const;

function applyClassTeacher(section: Section, teacherId: string | null) {
  const change = setClassTeacher(section.id, teacherId);
  if (change.before === change.after) return;
  audit("updated", `Class teacher of ${shortName(section)}`, sectionRecord(section), [{ field: "classTeacher", label: "Class teacher", before: change.before ?? "—", after: change.after ?? "—" }], teacherId ? [teacherId] : []);
  if (!teacherId) notifyNoTeacher(section);
}

/* ── Moving students ──────────────────────────────────────────────────── */

export interface PlannedMove {
  studentId: string;
  name: string;
  from: string;
  to: string;
  fromShort: string;
  toShort: string;
}

/** Moves with new roll numbers at the end of the target section; history stays with the student. */
function carryOut(moves: { studentId: string; to: string }[]) {
  const roster = getRosterFacts();
  const next = new Map<string, number>();
  const rows = moves.map((m) => {
    const section = sectionOf(m.to);
    const roll = (next.get(m.to) ?? Math.max(0, ...roster.rosterOf(m.to).map((s) => s.roll))) + 1;
    next.set(m.to, roll);
    return { studentId: m.studentId, sectionId: m.to, classId: section.classId, roll };
  });
  moveRosterStudents(rows);
  placeStudents(rows);
  refreshPeople();
}

function refreshPeople() {
  refreshFinanceStudents();
  resetStudentDirectory();
  touchAcademics();
}

/** Latest published result of each student of a class: 1 (top quarter) … 4. */
function resultBands(sectionIds: string[]): Map<string, number> {
  const facts = getExamReportFacts();
  const exam = facts.latestPublished();
  const rows = exam ? sectionIds.flatMap((id) => facts.results(exam.id, id)) : [];
  const ranked = [...rows].sort((a, b) => b.percentage - a.percentage);
  return new Map(ranked.map((r, i) => [r.studentId, 1 + Math.floor((i * 4) / Math.max(1, ranked.length))]));
}

export interface BalanceInput extends BalanceRules {
  classId: string;
  streamId?: string | null;
  /** How many sections the students are spread over. */
  count: number;
}

function balancePlan(input: BalanceInput) {
  const cls = classOf(input.classId);
  const all = data()
    .sections.filter((s) => s.classId === cls.id && s.status === "active" && (!input.streamId || s.streamId === input.streamId))
    .sort((a, b) => a.order - b.order);
  if (!all.length) throw new ServiceError("Add a section first.");
  if (input.count < 1 || input.count > 12) throw new ServiceError("Choose between 1 and 12 sections.");
  const targets = all.slice(0, input.count).map((s) => ({ id: s.id, name: s.name, isNew: false }));
  const names = new Set(data().sections.filter((s) => s.classId === cls.id && s.status === "active").map((s) => s.name.toUpperCase()));
  for (let code = 65; targets.length < input.count && code <= 90; code++) {
    const name = String.fromCharCode(code);
    if (!names.has(name)) targets.push({ id: `new:${name}`, name, isNew: true });
  }
  const roster = getRosterFacts();
  const bands = input.byResult ? resultBands(all.map((s) => s.id)) : new Map<string, number>();
  const students = all.flatMap((s) => roster.rosterOf(s.id));
  const result = balanceSections(
    students.map((s) => ({ id: s.id, gender: s.gender, band: bands.get(s.id) ?? 2, siblingKey: siblingKeyOf(s.id), sectionId: s.sectionId })),
    targets.map((t) => t.id),
    { ...input, seed: 7 },
  );
  const label = new Map([...all.map((s) => [s.id, shortName(s)] as const), ...targets.map((t) => [t.id, sectionShort(cls.id, t.name)] as const)]);
  const moves: PlannedMove[] = result.moves.map((m) => ({
    studentId: m.studentId,
    name: roster.student(m.studentId)?.name ?? "Student",
    from: m.from ?? "",
    to: m.to,
    fromShort: label.get(m.from ?? "") ?? "—",
    toShort: label.get(m.to) ?? m.to,
  }));
  const before = new Map(all.map((s) => [s.id, roster.rosterOf(s.id).length]));
  return {
    moves,
    targets,
    template: all[all.length - 1],
    counts: result.counts.map((c) => ({ ...c, short: label.get(c.sectionId) ?? c.sectionId, before: before.get(c.sectionId) ?? 0, isNew: c.sectionId.startsWith("new:") })),
    emptied: all.slice(input.count).map(shortName),
  };
}

/* ── Subjects ─────────────────────────────────────────────────────────── */

export interface SubjectView extends Subject {
  /** "Class 6, Class 7" */
  classIds: string[];
  classNames: string[];
  teachers: { id: string; name: string; photoUrl: string | null }[];
  feeName: string | null;
}

function subjectViews(yearId?: string): SubjectView[] {
  const d = academicData(yearId);
  const staff = getStaffFacts();
  const assignments = staff.timetableInput().assignments;
  const fees = new Map(getFinanceFacts().feeCategories().map((c) => [c.id, c.name]));
  const classes = activeClassesOf(yearId);
  return d.subjects.map((s) => {
    const used = classes.filter((c) => d.curriculum.some((e) => e.classId === c.id && e.subjectId === s.id));
    const ids = [...new Set(assignments.filter((a) => a.subjectId === s.id && a.teacherId).map((a) => a.teacherId as string))];
    return {
      ...s,
      classIds: used.map((c) => c.id),
      classNames: used.map((c) => c.name),
      teachers: ids.flatMap((id) => staff.teacher(id) ?? []),
      feeName: s.linkedFeeCategoryId ? (fees.get(s.linkedFeeCategoryId) ?? null) : null,
    };
  });
}

const activeClassesOf = (yearId?: string) => academicData(yearId).classes.filter((c) => c.status === "active").sort((a, b) => a.level - b.level);

export type SubjectInput = Omit<Subject, "id" | "status" | "schoolId"> & { id?: string };

const SUBJECT_LABELS = { name: "Name", shortName: "Short name", nameNe: "Nepali name", code: "Code", type: "Type", colorIndex: "Colour", departmentId: "Department", creditHoursDefault: "Credit hours", linkedFeeCategoryId: "Linked fee", components: "Components" } as const;

/* ── Curriculum ───────────────────────────────────────────────────────── */

export type CurriculumInput = Omit<CurriculumEntry, "id" | "order" | "schoolId"> & { id?: string };

const CURRICULUM_LABELS = { periodsPerWeek: "Periods a week", theoryFM: "Theory full marks", practicalFM: "Practical full marks", theoryPM: "Theory pass marks", practicalPM: "Practical pass marks", creditHours: "Credit hours", examDurationMinutes: "Exam duration", optionalGroupId: "Optional group", required: "Required" } as const;

function checkEntry(e: CurriculumInput) {
  const subject = subjectOf(e.subjectId);
  if (!Number.isInteger(e.periodsPerWeek) || e.periodsPerWeek < 0 || e.periodsPerWeek > 20) throw new ServiceError("Periods a week must be between 0 and 20.");
  if ([e.theoryFM, e.practicalFM, e.theoryPM, e.practicalPM].some((n) => !Number.isFinite(n) || n < 0 || n > 200)) throw new ServiceError("Marks must be between 0 and 200.");
  if (e.theoryPM > e.theoryFM || e.practicalPM > e.practicalFM) throw new ServiceError("Pass marks can't be more than full marks.");
  if (e.practicalFM > 0 && !subject.components.practical) throw new ServiceError(`${subject.name} has no practical. Turn it on in the subject first.`);
}

const existingEntry = (e: { id?: string; classId: string; streamId: string | null; subjectId: string }) =>
  data().curriculum.find((x) => (e.id ? x.id === e.id : x.classId === e.classId && x.streamId === e.streamId && x.subjectId === e.subjectId)) ?? null;

function impactOf(before: CurriculumEntry | null, after: CurriculumEntry | null): Impact {
  const entry = after ?? before;
  if (!entry) return { blocked: false, lines: [] };
  const sections = data().sections.filter((s) => s.classId === entry.classId && s.status === "active" && (!entry.streamId || s.streamId === entry.streamId));
  const impact = curriculumImpact(before, after, {
    subjectName: subjectOf(entry.subjectId).name,
    timetableSections: sections.filter((s) => publishedLessonsOf(s.id) > 0).map(shortName),
    exams: examUsesOf(entry.classId, entry.subjectId),
  });
  if (impact.blocked || !after) return impact;
  const others = entriesFor(data().curriculum, entry.classId, entry.streamId).filter((x) => x.subjectId !== entry.subjectId);
  const total = sectionPeriods([...others, after], groupsOf(entry.classId));
  const slots = weeklySlots();
  return total > slots ? { ...impact, lines: [...impact.lines, `${classOf(entry.classId).name} would need ${total} periods a week; the bell schedule has ${slots}.`] } : impact;
}

const asEntry = (input: CurriculumInput, before: CurriculumEntry | null): CurriculumEntry => ({
  ...input,
  id: before?.id ?? `cur-${input.classId}-${input.streamId ?? "all"}-${input.subjectId}`,
  order: before?.order ?? Math.max(-1, ...data().curriculum.filter((x) => x.classId === input.classId).map((x) => x.order)) + 1,
});

function storeEntry(input: CurriculumInput) {
  checkEntry(input);
  const before = existingEntry(input);
  const next = stamp(asEntry(input, before));
  const d = data();
  if (before) d.curriculum[d.curriculum.indexOf(before)] = next;
  else d.curriculum.push(next);
  const group = next.optionalGroupId ? d.groups.find((g) => g.id === next.optionalGroupId) : null;
  if (group && !group.subjectIds.includes(next.subjectId)) group.subjectIds.push(next.subjectId);
  return { before, next };
}

export type CopySource = { kind: "class"; classId: string } | { kind: "year"; yearId: string } | { kind: "template"; templateId: string };

/** The entries a copy would give a class (copied, never referenced). */
function copiedEntries(classId: string, streamId: string | null, source: CopySource): CurriculumInput[] {
  const d = data();
  const subjects = new Set(d.subjects.filter((s) => s.status === "active").map((s) => s.id));
  if (source.kind === "template") {
    const template = CURRICULUM_TEMPLATES.find((t) => t.id === source.templateId);
    if (!template) throw new ServiceError("Template not found.");
    const group = d.groups.find((g) => g.classId === classId) ?? null;
    return template.entries
      .filter((e) => subjects.has(e.subjectId))
      .map((e) => {
        const practical = subjectOf(e.subjectId).components.practical ? e.practicalFM : 0;
        const theory = e.theoryFM + (e.practicalFM - practical);
        return {
          classId, streamId, subjectId: e.subjectId, required: !e.optional, optionalGroupId: e.optional ? (group?.id ?? null) : null,
          periodsPerWeek: e.periodsPerWeek, theoryFM: theory, practicalFM: practical, theoryPM: passMarks(theory), practicalPM: passMarks(practical),
          creditHours: e.creditHours, examDurationMinutes: theory >= 75 ? 180 : 90,
        };
      });
  }
  const from = source.kind === "class" ? d.curriculum.filter((e) => e.classId === source.classId) : academicData(source.yearId).curriculum.filter((e) => e.classId === classId && (!streamId || e.streamId === streamId));
  return from
    .filter((e) => subjects.has(e.subjectId))
    .map(({ id: _id, order: _order, schoolId: _school, ...e }) => ({ ...e, classId, streamId, optionalGroupId: e.optionalGroupId ? (d.groups.find((g) => g.classId === classId)?.id ?? null) : null }));
}

function copyDiff(classId: string, streamId: string | null, source: CopySource) {
  const incoming = copiedEntries(classId, streamId, source);
  const current = data().curriculum.filter((e) => e.classId === classId && e.streamId === streamId);
  const name = (id: string) => subjectOf(id).name;
  const describe = (e: { periodsPerWeek: number; theoryFM: number; practicalFM: number }) => `${e.periodsPerWeek} periods · ${e.theoryFM}${e.practicalFM ? ` + ${e.practicalFM}` : ""} marks`;
  const rows = incoming.flatMap((e): { subjectId: string; subject: string; change: "added" | "changed"; before: string | null; after: string }[] => {
    const old = current.find((x) => x.subjectId === e.subjectId);
    if (!old) return [{ subjectId: e.subjectId, subject: name(e.subjectId), change: "added", before: null, after: describe(e) }];
    return describe(old) === describe(e) ? [] : [{ subjectId: e.subjectId, subject: name(e.subjectId), change: "changed", before: describe(old), after: describe(e) }];
  });
  return { incoming, rows, kept: current.filter((x) => !incoming.some((e) => e.subjectId === x.subjectId)).map((x) => name(x.subjectId)) };
}

/* ── Optional subject choices ─────────────────────────────────────────── */

const groupOf = (id: string) => {
  const g = data().groups.find((x) => x.id === id);
  if (!g) throw new ServiceError("Optional group not found.");
  return g;
};

function groupStudents(group: OptionalGroup) {
  const roster = getRosterFacts();
  return data()
    .sections.filter((s) => s.classId === group.classId && s.status === "active" && (!group.streamId || s.streamId === group.streamId))
    .flatMap((s) => roster.rosterOf(s.id).map((st) => ({ id: st.id, name: st.name, roll: st.roll, section: shortName(s), sectionId: s.id })));
}

function groupView(group: OptionalGroup) {
  const d = data();
  const students = groupStudents(group).map((s) => {
    const record = d.choices.find((c) => c.studentId === s.id && c.groupId === group.id);
    return {
      ...s,
      subjectId: choiceOf(s.id, group),
      requestedSubjectId: record?.status === "requested" || record?.status === "waitlisted" ? record.subjectId : null,
      status: record?.status ?? (choiceOf(s.id, group) ? "allocated" : null),
    };
  });
  return {
    ...group,
    subjects: group.subjectIds.map((id) => ({ id, name: subjectOf(id).name, colorIndex: subjectOf(id).colorIndex, taken: students.filter((s) => s.subjectId === id).length })),
    students,
  };
}

function setChoiceRecord(studentId: string, group: OptionalGroup, subjectId: string | null, status: "allocated" | "waitlisted" | "requested" | "changed", rank?: number) {
  const d = data();
  const rest = d.choices.filter((c) => !(c.studentId === studentId && c.groupId === group.id));
  const record = stamp({ id: `ch-${group.id}-${studentId}`, studentId, groupId: group.id, subjectId: subjectId ?? "", preferenceRank: rank, status: subjectId ? status : ("requested" as const), allocatedAt: status === "allocated" || status === "changed" ? new Date().toISOString() : null, locked: group.locked });
  d.choices = [...rest, record];
}

export interface GroupInput {
  id?: string;
  classId: string;
  streamId: string | null;
  name: string;
  subjectIds: string[];
  primarySubjectId: string;
  capacityPerSubject: number | null;
  allocationRule: AllocationRule;
}

function allocationPlan(groupId: string) {
  const group = groupOf(groupId);
  const d = data();
  const students = groupStudents(group);
  const bands = resultBands([...new Set(students.map((s) => s.sectionId))]);
  const requests = students.map((s, i) => {
    const record = d.choices.find((c) => c.studentId === s.id && c.groupId === group.id);
    const wanted = record?.subjectId || choiceOf(s.id, group) || group.primarySubjectId;
    return { studentId: s.id, preferences: [wanted, ...group.subjectIds.filter((x) => x !== wanted)], score: 5 - (bands.get(s.id) ?? 3), requestedAt: record?.allocatedAt ?? String(i).padStart(5, "0") };
  });
  const result = allocate(requests, group.subjectIds, group.capacityPerSubject, group.allocationRule);
  const names = new Map(students.map((s) => [s.id, s]));
  return {
    group,
    rows: result.map((r) => ({
      ...r,
      name: names.get(r.studentId)?.name ?? "Student",
      section: names.get(r.studentId)?.section ?? "",
      subject: subjectOf(r.subjectId).name,
      changed: choiceOf(r.studentId, group) !== (r.status === "allocated" ? r.subjectId : null),
    })),
  };
}

const groupRecord = (g: OptionalGroup) => ({ module: "academics" as const, type: "optional group", id: g.id, label: `${g.name}, ${classOf(g.classId).name}`, route: `/academics/classes/${g.classId}?tab=optional` });

const unlocked = (g: OptionalGroup) => {
  if (g.locked) throw new ServiceError("These choices are locked.");
};

/* ── Service ──────────────────────────────────────────────────────────── */

export const academicsService = scopedService({
  getYears: () => read(() => ({ current: currentAcademicYearId(), years: activeYears().filter((y) => y.id <= currentAcademicYearId() || y.id === SEED_YEAR_ID) }), { current: SEED_YEAR_ID, years: [] }),

  getClasses: (yearId?: string) => read(() => classViews(yearId), []),

  getSections: (yearId?: string) => read(() => mySections(yearId), []),

  getIssues: () => read(() => (limit() ? academicIssues().filter((i) => i.sectionId && limit()?.has(i.sectionId)) : academicIssues()), []),

  /** Groups a message can be addressed to. */
  getAudienceGroups: () => read(audienceGroups, { grades: [], sections: [], houses: [], streams: [], optional: [], volunteerSkills: [] }),
  getRooms: () => read(() => roomList().map((r) => ({ id: r.id, name: r.name })), []),

  getTeachers: () => read(() => getStaffFacts().timetableInput().teachers.filter((t) => t.active).map((t) => ({ id: t.id, name: t.name, photoUrl: t.photoUrl, classTeacherOf: t.classTeacherOf })), []),

  getClass: (classId: string, yearId?: string) =>
    read(() => {
      const d = academicData(yearId);
      const view = classViews(yearId).find((c) => c.id === classId);
      if (!view) return null;
      const staff = getStaffFacts();
      const assignments = staff.timetableInput().assignments;
      const matrix = view.sections.map((s) => ({
        section: s,
        cells: entriesFor(d.curriculum, classId, s.streamId).map((e) => {
          const teacherId = assignments.find((a) => a.sectionId === s.id && a.subjectId === e.subjectId)?.teacherId ?? null;
          return { subjectId: e.subjectId, teacher: teacherId ? staff.teacher(teacherId) : null };
        }),
      }));
      return {
        cls: view,
        curriculum: d.curriculum.filter((e) => e.classId === classId).sort((a, b) => a.order - b.order),
        groups: d.groups.filter((g) => g.classId === classId),
        subjects: d.subjects,
        matrix,
        slotsPerWeek: weeklySlots(),
      };
    }, null),

  getClassOverview: (classId: string) =>
    read(() => {
      const sections = mySections().filter((s) => s.classId === classId);
      const roster = getRosterFacts();
      const facts = getExamReportFacts();
      const exam = facts.latestPublished();
      const results = exam ? sections.flatMap((s) => facts.results(exam.id, s.id)) : [];
      const bySubject = new Map<string, number[]>();
      for (const r of results) for (const x of r.subjects) if (!x.absent && x.full) bySubject.set(x.subjectId, [...(bySubject.get(x.subjectId) ?? []), (x.total / x.full) * 100]);
      const average = (list: number[]) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : 0);
      const finance = getFinanceFacts();
      let billed = 0;
      let paid = 0;
      for (const s of sections) {
        for (const st of roster.rosterOf(s.id)) {
          if (!finance.knows(st.id)) continue;
          const f = finance.student(st.id);
          billed += f.billed;
          paid += f.paid;
        }
      }
      const syllabus = new Map<string, { actual: number[]; expected: number[] }>();
      for (const row of allSyllabus().filter((r) => sections.some((s) => s.id === r.sectionId))) {
        const entry = syllabus.get(row.subjectId) ?? { actual: [], expected: [] };
        entry.actual.push(row.actual);
        entry.expected.push(row.expected);
        syllabus.set(row.subjectId, entry);
      }
      return {
        attendance: sections.map((s) => ({ sectionId: s.id, short: s.short, percent: average(roster.rosterOf(s.id).map((st) => roster.attendancePct(st.id))), students: s.students })),
        exam: exam ? { id: exam.id, name: exam.name } : null,
        results: [...bySubject].map(([subjectId, list]) => ({ subjectId, subject: subjectOf(subjectId).shortName, percent: average(list) })),
        syllabus: [...syllabus].map(([subjectId, v]) => ({ subjectId, subject: subjectOf(subjectId).shortName, actual: average(v.actual), expected: average(v.expected) })),
        fees: { billed, paid },
      };
    }, null),

  getSection: (sectionId: string, yearId?: string) =>
    read(() => {
      const section = mySections(yearId).find((s) => s.id === sectionId);
      if (!section) return null;
      const d = academicData(yearId);
      const roster = getRosterFacts();
      const facts = getExamReportFacts();
      const exam = facts.latestPublished();
      const gpa = new Map((exam ? facts.results(exam.id, sectionId) : []).map((r) => [r.studentId, r.gpa]));
      const houses = houseData(yearId);
      const houseBy = new Map(houses.members.map((m) => [m.studentId, houses.houses.find((h) => h.id === m.houseId) ?? null]));
      const staff = getStaffFacts();
      const assignments = staff.timetableInput().assignments;
      return {
        section,
        groups: d.groups.filter((g) => g.classId === section.classId),
        subjects: d.subjects,
        houses: houses.houses,
        students: (isCurrentYear(yearId) ? roster.rosterOf(sectionId) : []).map((s) => ({
          id: s.id,
          roll: s.roll,
          name: s.name,
          gender: s.gender,
          photoUrl: s.photoUrl,
          hasProfile: s.hasProfile,
          optional: optionalSubjectsOf(s.id, section.classId),
          house: houseBy.get(s.id) ?? null,
          attendance: roster.attendancePct(s.id),
          gpa: gpa.get(s.id) ?? null,
        })),
        teachers: entriesFor(d.curriculum, section.classId, section.streamId).map((e) => {
          const teacherId = assignments.find((a) => a.sectionId === sectionId && a.subjectId === e.subjectId)?.teacherId ?? null;
          return { subjectId: e.subjectId, periodsPerWeek: e.periodsPerWeek, teacher: teacherId ? staff.teacher(teacherId) : null };
        }),
        syllabus: allSyllabus(yearId).filter((r) => r.sectionId === sectionId).map(({ subjectId, actual, expected, state, done, total }) => ({ subjectId, actual, expected, state, done, total })),
        examName: exam?.name ?? null,
      };
    }, null),

  /* Classes and sections */

  saveClass: (input: ClassInput) =>
    write(() => {
      assertCan("academics.classes.edit");
      const d = data();
      const id = input.id ?? classIdFor(input.level);
      const found = d.classes.find((c) => c.id === id) ?? null;
      if (!input.id && found?.status === "active") throw new ServiceError(`${found.name} already exists.`);
      if (input.level < -2 || input.level > 12) throw new ServiceError("Choose a class between Nursery and 12.");
      const streams = (input.streams ?? []).map((s) => s.trim()).filter(Boolean);
      if (input.hasStreams && !streams.length && !d.streams.some((s) => s.classId === id)) throw new ServiceError("Add at least one stream.");
      const next = stamp<AcademicClass>({
        id,
        name: classNameFor(input.level),
        level: input.level,
        levelGroup: input.levelGroup ?? levelGroupOf(input.level),
        hasStreams: input.hasStreams,
        dailyOps: input.dailyOps,
        status: "active",
        order: found?.order ?? input.level + 3,
      });
      const before = found ? { ...found } : null;
      if (found) Object.assign(found, next);
      else d.classes.push(next);
      for (const name of streams) {
        if (d.streams.some((s) => s.classId === id && s.name.toLowerCase() === name.toLowerCase())) continue;
        d.streams.push(stamp<Stream>({ id: nextId("str"), classId: id, name, code: name.slice(0, 3).toUpperCase() }));
      }
      if (!before || before.status === "archived") {
        const streamId = input.hasStreams ? (d.streams.find((s) => s.classId === id)?.id ?? null) : null;
        for (const name of input.sections ?? []) notifyNoTeacher(createSection(id, { name, capacity: input.capacity, shift: input.shift, streamId, roomId: null }));
      }
      touchAcademics();
      audit(before ? "updated" : "created", next.name, classRecord(next), before ? diff(before, next, { hasStreams: "Streams", dailyOps: "Daily attendance, timetable and exams", levelGroup: "Level" }) : []);
      return id;
    }),

  previewArchiveClass: (classId: string) =>
    read<Impact>(() => {
      const students = sectionViews().filter((s) => s.classId === classId).reduce((n, s) => n + s.students, 0);
      return students ? { blocked: true, lines: [`${classOf(classId).name} still has ${students} students. Move or promote them first.`] } : { blocked: false, lines: ["The class and its sections are archived. Their history is kept."] };
    }, { blocked: false, lines: [] }),

  archiveClass: (classId: string) =>
    write(() => {
      assertCan("academics.classes.edit");
      const cls = classOf(classId);
      if (sectionViews().some((s) => s.classId === classId && s.students > 0)) throw new ServiceError(`${cls.name} still has students.`);
      for (const s of data().sections.filter((x) => x.classId === classId && x.status === "active")) {
        setClassTeacher(s.id, null);
        s.status = "archived";
      }
      cls.status = "archived";
      touchAcademics();
      audit("archived", cls.name, classRecord(cls));
    }),

  saveSection: (input: SectionInput) =>
    write(() => {
      assertCan("academics.classes.edit");
      const cls = classOf(input.classId);
      let section: Section;
      if (input.id) {
        section = sectionOf(input.id);
        const before = { ...section };
        const name = input.name.trim();
        if (!NAME.test(name)) throw new ServiceError("A section name is 1 to 8 letters or numbers.");
        checkCapacity(input.capacity);
        if (data().sections.some((s) => s.id !== section.id && s.classId === cls.id && s.status === "active" && s.name.toLowerCase() === name.toLowerCase())) throw new ServiceError(`Section ${name} already exists.`);
        Object.assign(section, { name, capacity: input.capacity, shift: input.shift, roomId: input.roomId, streamId: input.streamId });
        const rooms = new Map(roomList().map((r) => [r.id, r.name]));
        const named = (s: Section) => ({ ...s, roomId: s.roomId ? (rooms.get(s.roomId) ?? s.roomId) : null });
        const changes = diff(named(before), named(section), SECTION_LABELS);
        if (changes.length) {
          audit("updated", `Section ${shortName(section)}`, sectionRecord(section), changes);
          emitNotification("class-teacher-changed", { id: `sec-${section.id}-${Date.now()}`, data: { section: shortName(section), what: changes.map((c) => `${c.label}: ${c.after}`).join(", ") }, to: { sectionIds: [section.id] } });
        }
      } else {
        section = createSection(cls.id, input);
        audit("created", `Section ${shortName(section)}`, sectionRecord(section), [{ field: "capacity", label: "Capacity", before: "—", after: String(section.capacity) }]);
      }
      touchAcademics();
      if (input.classTeacherId !== undefined) applyClassTeacher(section, input.classTeacherId);
      if (!input.id && !input.classTeacherId) notifyNoTeacher(section);
      return section.id;
    }),

  setClassTeacher: (sectionId: string, teacherId: string | null) =>
    write(() => {
      assertCan("academics.classes.edit");
      applyClassTeacher(sectionOf(sectionId), teacherId);
      touchAcademics();
    }),

  reorderSections: (classId: string, ids: string[]) =>
    write(() => {
      assertCan("academics.classes.edit");
      for (const s of data().sections) if (s.classId === classId && ids.includes(s.id)) s.order = ids.indexOf(s.id);
      touchAcademics();
      audit("updated", `Section order of ${classOf(classId).name}`, classRecord(classOf(classId)));
    }),

  previewArchiveSection: (sectionId: string) =>
    read<Impact>(() => archiveSectionImpact(shortName(sectionOf(sectionId)), getRosterFacts().rosterOf(sectionId).length, publishedLessonsOf(sectionId)), { blocked: false, lines: [] }),

  archiveSection: (sectionId: string) =>
    write(() => {
      assertCan("academics.classes.edit");
      const s = sectionOf(sectionId);
      const impact = archiveSectionImpact(shortName(s), getRosterFacts().rosterOf(sectionId).length, publishedLessonsOf(sectionId));
      if (impact.blocked) throw new ServiceError(impact.lines[0]);
      setClassTeacher(sectionId, null);
      s.status = "archived";
      touchAcademics();
      audit("archived", `Section ${shortName(s)}`, sectionRecord(s));
    }),

  previewBalance: (input: BalanceInput) => read(() => balancePlan(input), null),

  applyBalance: (input: BalanceInput) =>
    write(() => {
      assertCan("academics.classes.edit");
      const plan = balancePlan(input);
      const cls = classOf(input.classId);
      const created = new Map<string, string>();
      for (const t of plan.targets.filter((x) => x.isNew)) {
        const section = createSection(cls.id, { name: t.name, capacity: plan.template.capacity, shift: plan.template.shift, streamId: plan.template.streamId, roomId: null });
        created.set(t.id, section.id);
        notifyNoTeacher(section);
      }
      // Moves the version on, so the other modules know the new sections before anyone moves into them.
      touchAcademics();
      const moves = plan.moves.map((m) => ({ studentId: m.studentId, to: created.get(m.to) ?? m.to }));
      carryOut(moves);
      const touched = [...new Set([...plan.moves.map((m) => m.from), ...moves.map((m) => m.to)])].filter(Boolean);
      audit("updated", `Balanced the sections of ${cls.name}: ${moves.length} students moved`, classRecord(cls), plan.counts.map((c) => ({ field: c.sectionId, label: `Section ${c.short}`, before: String(c.before), after: String(c.total) })), moves.map((m) => m.studentId));
      for (const id of touched) {
        const section = sectionOf(id);
        emitNotification("class-teacher-changed", { id: `bal-${id}-${Date.now()}`, data: { section: shortName(section), what: `Sections of ${cls.name} were balanced. Check your class list.` }, to: { sectionIds: [id] } });
      }
      return moves.length;
    }),

  previewRenumber: (sectionId: string, rule: RollOrder) => read(() => renumberPlan(sectionId, rule), []),

  applyRenumber: (sectionIds: string[], rule: RollOrder) =>
    write(() => {
      assertCan("academics.classes.edit");
      let count = 0;
      for (const sectionId of sectionIds) {
        const changes = renumberPlan(sectionId, rule);
        if (!changes.length) continue;
        const section = sectionOf(sectionId);
        const rows = changes.map((c) => ({ studentId: c.studentId, sectionId, classId: section.classId, roll: c.to }));
        moveRosterStudents(rows);
        placeStudents(rows);
        count += rows.length;
        audit("updated", `Renumbered rolls of ${shortName(section)} by ${rule}: ${rows.length} changed`, sectionRecord(section), [], rows.map((r) => r.studentId));
      }
      if (count) refreshPeople();
      return count;
    }),

  previewMove: (studentIds: string[], targetId: string) =>
    read(() => {
      const roster = getRosterFacts();
      const target = sectionViews().find((s) => s.id === targetId);
      if (!target) return null;
      const moves = studentIds.flatMap((id) => {
        const s = roster.student(id);
        return s && s.sectionId !== targetId ? [{ studentId: id, name: s.name, from: s.sectionId, to: targetId, fromShort: shortName(sectionOf(s.sectionId)), toShort: target.short }] : [];
      });
      return { target, moves, free: target.capacity - target.students, overCapacity: target.students + moves.length > target.capacity };
    }, null),

  moveStudents: (studentIds: string[], targetId: string) =>
    write(() => {
      assertCan("academics.classes.edit");
      const target = sectionOf(targetId);
      if (target.status !== "active") throw new ServiceError("That section is archived.");
      const roster = getRosterFacts();
      const moving = studentIds.map((id) => roster.student(id)).filter((s) => !!s && s.sectionId !== targetId) as NonNullable<ReturnType<typeof roster.student>>[];
      if (!moving.length) return 0;
      if (roster.rosterOf(targetId).length + moving.length > target.capacity) throw new ServiceError(`Section ${shortName(target)} does not have ${moving.length} free seats.`);
      const from = [...new Set(moving.map((s) => s.sectionId))].map(sectionOf);
      carryOut(moving.map((s) => ({ studentId: s.id, to: targetId })));
      audit("updated", `Moved ${moving.length} ${moving.length === 1 ? "student" : "students"} to ${shortName(target)}`, sectionRecord(target), [{ field: "section", label: "Section", before: from.map(shortName).join(", "), after: shortName(target) }], moving.map((s) => s.id));
      return moving.length;
    }),

  /** Sections that existed last year and are missing now come back. */
  copyStructureFromLastYear: () =>
    write(() => {
      assertCan("academics.classes.edit");
      const previous = activeYears().filter((y) => y.id < currentAcademicYearId()).sort((a, b) => b.id.localeCompare(a.id))[0];
      if (!previous) throw new ServiceError("There is no earlier year to copy from.");
      const d = data();
      const have = new Set(d.sections.map((s) => s.id));
      const missing = academicData(previous.id).sections.filter((s) => s.status === "active" && !have.has(s.id));
      d.sections.push(...structuredClone(missing));
      if (missing.length) {
        touchAcademics();
        audit("created", `Copied ${missing.length} sections from ${previous.name}`, { module: "academics", type: "year", id: currentAcademicYearId(), label: "Classes", route: "/academics/classes" });
      }
      return { year: previous.name, added: missing.length };
    }),

  /* Subjects */

  getSubjects: (yearId?: string) => read(() => subjectViews(yearId), []),

  getFeeCategories: () => read(() => getFinanceFacts().feeCategories().map((c) => ({ id: c.id, name: c.name })), []),

  saveSubject: (input: SubjectInput) =>
    write(() => {
      assertCan("academics.subjects.edit");
      const d = data();
      const name = input.name.trim();
      const code = input.code.trim().toUpperCase();
      if (name.length < 2) throw new ServiceError("Give the subject a name.");
      if (!code) throw new ServiceError("Give the subject a code.");
      if (!input.components.theory && !input.components.practical) throw new ServiceError("Choose theory, practical or both.");
      if (d.subjects.some((s) => s.id !== input.id && s.status === "active" && (s.code === code || s.name.toLowerCase() === name.toLowerCase()))) throw new ServiceError("A subject with that name or code already exists.");
      const found = input.id ? subjectOf(input.id) : null;
      if (found && !input.components.practical && d.curriculum.some((e) => e.subjectId === found.id && e.practicalFM > 0)) throw new ServiceError("Remove its practical marks from the curriculum first.");
      const before = found ? { ...found } : null;
      const next = stamp<Subject>({ ...input, id: found?.id ?? nextId("sub"), name, code, shortName: input.shortName.trim() || name, status: "active" });
      if (found) Object.assign(found, next);
      else d.subjects.push(next);
      touchAcademics();
      audit(found ? "updated" : "created", name, subjectRecord(next), before ? diff(before, next, SUBJECT_LABELS) : []);
      return next.id;
    }),

  previewArchiveSubject: (subjectId: string) =>
    read<Impact>(() => {
      const view = subjectViews().find((s) => s.id === subjectId);
      return archiveSubjectImpact(view?.name ?? subjectId, view?.classNames ?? []);
    }, { blocked: false, lines: [] }),

  archiveSubject: (subjectId: string) =>
    write(() => {
      assertCan("academics.subjects.edit");
      const subject = subjectOf(subjectId);
      const used = activeClasses().filter((c) => data().curriculum.some((e) => e.classId === c.id && e.subjectId === subjectId));
      const impact = archiveSubjectImpact(subject.name, used.map((c) => c.name));
      if (impact.blocked) throw new ServiceError(impact.lines[0]);
      subject.status = "archived";
      touchAcademics();
      audit("archived", subject.name, subjectRecord(subject));
    }),

  /* Curriculum */

  getCurriculum: (yearId?: string) =>
    read(() => {
      const d = academicData(yearId);
      return {
        classes: activeClassesOf(yearId).map((c) => ({ ...c, streams: d.streams.filter((s) => s.classId === c.id) })),
        subjects: d.subjects.filter((s) => s.status === "active"),
        entries: d.curriculum,
        groups: d.groups,
        slotsPerWeek: weeklySlots(),
      };
    }, null),

  previewCurriculumChange: (input: CurriculumInput) => read<Impact>(() => {
    checkEntry(input);
    const before = existingEntry(input);
    return impactOf(before, asEntry(input, before));
  }, { blocked: false, lines: [] }),

  saveCurriculumEntry: (input: CurriculumInput) =>
    write(() => {
      assertCan("academics.curriculum.edit");
      const { before, next } = storeEntry(input);
      touchAcademics();
      refreshParallelLessons();
      const cls = classOf(next.classId);
      audit(before ? "updated" : "created", `${subjectOf(next.subjectId).name} in the ${cls.name} curriculum`, classRecord(cls), before ? diff(before, next, CURRICULUM_LABELS) : [], [next.subjectId]);
    }),

  previewRemoveCurriculumEntry: (id: string) => read<Impact>(() => {
    const entry = data().curriculum.find((e) => e.id === id) ?? null;
    return impactOf(entry, null);
  }, { blocked: false, lines: [] }),

  removeCurriculumEntry: (id: string) =>
    write(() => {
      assertCan("academics.curriculum.edit");
      const d = data();
      const entry = d.curriculum.find((e) => e.id === id);
      if (!entry) throw new ServiceError("That subject is not in the curriculum.");
      const impact = impactOf(entry, null);
      if (impact.blocked) throw new ServiceError(impact.lines[0]);
      d.curriculum = d.curriculum.filter((e) => e.id !== id);
      for (const g of d.groups) if (g.classId === entry.classId) g.subjectIds = g.subjectIds.filter((s) => s !== entry.subjectId);
      touchAcademics();
      refreshParallelLessons();
      const cls = classOf(entry.classId);
      audit("deleted", `${subjectOf(entry.subjectId).name} removed from the ${cls.name} curriculum`, classRecord(cls), [], [entry.subjectId]);
    }),

  previewCopyCurriculum: (classId: string, streamId: string | null, source: CopySource) =>
    read(() => {
      const { rows, kept } = copyDiff(classId, streamId, source);
      return { rows, kept };
    }, { rows: [], kept: [] }),

  copyCurriculum: (classId: string, streamId: string | null, source: CopySource) =>
    write(() => {
      assertCan("academics.curriculum.edit");
      const { incoming, rows } = copyDiff(classId, streamId, source);
      const changed = new Set(rows.map((r) => r.subjectId));
      for (const e of incoming.filter((x) => changed.has(x.subjectId))) storeEntry(e);
      if (!rows.length) return 0;
      touchAcademics();
      refreshParallelLessons();
      const cls = classOf(classId);
      audit("updated", `Copied curriculum into ${cls.name}: ${rows.length} subjects`, classRecord(cls), rows.map((r) => ({ field: r.subjectId, label: r.subject, before: r.before ?? "—", after: r.after })));
      return rows.length;
    }),

  /* Optional subjects */

  getGroups: (classId: string) => read(() => groupsOf(classId).map(groupView), []),

  saveGroup: (input: GroupInput) =>
    write(() => {
      assertCan("academics.choices.manage");
      const d = data();
      if (input.subjectIds.length < 2) throw new ServiceError("A group needs at least two subjects to choose from.");
      if (!input.name.trim()) throw new ServiceError("Give the group a name.");
      const found = input.id ? groupOf(input.id) : null;
      const primary = input.subjectIds.includes(input.primarySubjectId) ? input.primarySubjectId : input.subjectIds[0];
      const next = stamp<OptionalGroup>({ ...input, name: input.name.trim(), primarySubjectId: primary, chooseCount: 1, id: found?.id ?? nextId("grp"), choiceWindow: found?.choiceWindow ?? null, locked: found?.locked ?? false });
      if (found) Object.assign(found, next);
      else d.groups.push(next);
      for (const e of d.curriculum.filter((x) => x.classId === next.classId && x.streamId === next.streamId)) {
        if (next.subjectIds.includes(e.subjectId)) Object.assign(e, { optionalGroupId: next.id, required: false });
        else if (e.optionalGroupId === next.id) Object.assign(e, { optionalGroupId: null, required: true });
      }
      touchAcademics();
      refreshParallelLessons();
      audit(found ? "updated" : "created", `${next.name} in ${classOf(next.classId).name}`, groupRecord(next));
      return next.id;
    }),

  openChoiceWindow: (groupId: string, opensAt: string, closesAt: string, notify = false) =>
    write(() => {
      assertCan("academics.choices.manage");
      const g = groupOf(groupId);
      unlocked(g);
      if (!opensAt || !closesAt || closesAt < opensAt) throw new ServiceError("The closing date must be after the opening date.");
      g.choiceWindow = { opensAt, closesAt };
      touchAcademics();
      if (notify) {
        const cls = classOf(g.classId);
        const names = g.subjectIds.map((id) => subjectOf(id).name).join(" or ");
        postNotice({
          title: `${cls.name}: choose ${g.name} by ${closesAt}`,
          body: `Choose ${names} for ${cls.name} between ${opensAt} and ${closesAt}. Tell the class teacher your choice.`,
          category: "academic",
          rules: (["parents", "students"] as const).map((role) => ({ kind: "class" as const, role, grade: cls.level })),
          author: currentSubject().name,
        });
      }
      audit("updated", `Choice window of ${g.name}, ${classOf(g.classId).name}: ${opensAt} to ${closesAt}`, groupRecord(g));
    }),

  setChoice: (groupId: string, studentIds: string[], subjectId: string | null) =>
    write(() => {
      assertCan("academics.choices.manage");
      const g = groupOf(groupId);
      unlocked(g);
      if (subjectId && !g.subjectIds.includes(subjectId)) throw new ServiceError("That subject is not in this group.");
      const roster = getRosterFacts();
      const changes: AuditFieldChange[] = [];
      let waitlisted = 0;
      for (const studentId of studentIds) {
        const before = choiceOf(studentId, g);
        if (before === subjectId) continue;
        const full = subjectId && g.capacityPerSubject !== null && groupStudents(g).filter((s) => choiceOf(s.id, g) === subjectId).length >= g.capacityPerSubject;
        if (full) waitlisted++;
        setChoiceRecord(studentId, g, subjectId, full ? "waitlisted" : before ? "changed" : "allocated");
        changes.push({ field: studentId, label: roster.student(studentId)?.name ?? "Student", before: before ? subjectOf(before).name : "—", after: subjectId ? `${subjectOf(subjectId).name}${full ? " (waiting list)" : ""}` : "—" });
      }
      if (changes.length) {
        touchAcademics();
        refreshFinanceStudents();
        audit("updated", `${g.name}, ${classOf(g.classId).name}: ${changes.length} ${changes.length === 1 ? "choice" : "choices"} changed`, groupRecord(g), changes, studentIds);
      }
      return { changed: changes.length, waitlisted };
    }),

  previewImportChoices: (groupId: string, rows: { student: string; subject: string }[]) =>
    read(() => matchChoices(groupId, rows), { matched: [], problems: [] }),

  importChoices: (groupId: string, rows: { student: string; subject: string }[]) =>
    write(() => {
      assertCan("academics.choices.manage");
      const g = groupOf(groupId);
      unlocked(g);
      const { matched } = matchChoices(groupId, rows);
      for (const m of matched) setChoiceRecord(m.studentId, g, m.subjectId, "requested", 1);
      touchAcademics();
      audit("updated", `Imported ${matched.length} choices for ${g.name}, ${classOf(g.classId).name}`, groupRecord(g), [], matched.map((m) => m.studentId));
      return matched.length;
    }),

  previewAllocation: (groupId: string) => read(() => allocationPlan(groupId).rows, []),

  applyAllocation: (groupId: string) =>
    write(() => {
      assertCan("academics.choices.manage");
      const { group, rows } = allocationPlan(groupId);
      unlocked(group);
      for (const r of rows) setChoiceRecord(r.studentId, group, r.subjectId, r.status, r.rank);
      touchAcademics();
      refreshFinanceStudents();
      const waiting = rows.filter((r) => r.status === "waitlisted").length;
      audit("updated", `Auto-allocated ${group.name}, ${classOf(group.classId).name}: ${rows.length - waiting} allocated, ${waiting} waiting`, groupRecord(group), [], rows.map((r) => r.studentId));
      return { allocated: rows.length - waiting, waiting };
    }),

  lockChoices: (groupId: string) =>
    write(() => {
      assertCan("academics.choices.manage");
      const g = groupOf(groupId);
      unlocked(g);
      const students = groupStudents(g);
      const missing = students.filter((s) => !choiceOf(s.id, g)).length;
      if (missing) throw new ServiceError(`${missing} students still have no subject.`);
      // Write every choice down, so later changes to the seed or rule can't move anyone.
      for (const s of students) setChoiceRecord(s.id, g, choiceOf(s.id, g), "allocated");
      g.locked = true;
      for (const c of data().choices) if (c.groupId === g.id) c.locked = true;
      g.choiceWindow = null;
      touchAcademics();
      refreshFinanceStudents();
      audit("approved", `Locked ${g.name}, ${classOf(g.classId).name}`, groupRecord(g));
    }),
});

const subjectRecord = (s: Subject) => ({ module: "academics" as const, type: "subject", id: s.id, label: s.name, route: "/academics/subjects" });

function renumberPlan(sectionId: string, rule: RollOrder) {
  const roster = getRosterFacts();
  const admitted = new Map(studentSnapshot.read().students.map((s) => [s.id, s.admissionDate]));
  const facts = getExamReportFacts();
  const exam = facts.latestPublished();
  const rank = new Map((exam ? facts.results(exam.id, sectionId) : []).map((r) => [r.studentId, r.rank]));
  const students = roster.rosterOf(sectionId);
  const names = new Map(students.map((s) => [s.id, s.name]));
  return renumber(
    students.map((s) => ({ id: s.id, name: s.name, roll: s.roll, admissionDate: admitted.get(s.id) ?? "", rank: rank.get(s.id) ?? null })),
    rule,
  ).map((c) => ({ ...c, name: names.get(c.studentId) ?? "Student" }));
}

/** Matches imported rows ("roll or name", "subject") against the group. */
function matchChoices(groupId: string, rows: { student: string; subject: string }[]) {
  const g = groupOf(groupId);
  const students = groupStudents(g);
  const matched: { studentId: string; name: string; subjectId: string; subject: string }[] = [];
  const problems: string[] = [];
  rows.forEach((row, i) => {
    const who = row.student.trim().toLowerCase();
    const what = row.subject.trim().toLowerCase();
    if (!who && !what) return;
    const hits = students.filter((s) => s.id.toLowerCase() === who || s.name.toLowerCase() === who || `${s.section}-${s.roll}`.toLowerCase() === who);
    const subjectId = g.subjectIds.find((id) => [subjectOf(id).name, subjectOf(id).shortName, subjectOf(id).code].some((n) => n.toLowerCase() === what));
    if (hits.length !== 1) problems.push(`Row ${i + 1}: ${hits.length ? "more than one student is called" : "no student matches"} "${row.student}".`);
    else if (!subjectId) problems.push(`Row ${i + 1}: "${row.subject}" is not a subject of this group.`);
    else matched.push({ studentId: hits[0].id, name: hits[0].name, subjectId, subject: subjectOf(subjectId).name });
  });
  return { matched, problems };
}
