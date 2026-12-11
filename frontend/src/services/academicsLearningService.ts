/** Syllabus (chapters and progress) and houses: the second half of the Academics services. */
import { autoAssignHouses, standings } from "@/lib/academics/houses";
import { coverageByTerm } from "@/lib/academics/syllabus";
import { currentSchoolId } from "@/lib/tenancy/context";
import { stampTenant } from "@/lib/tenancy/guard";
import { idTag } from "@/lib/tenancy/ids";
import { activeYears } from "@/lib/settings/academicYear";
import { unitKeyOf } from "@/mocks/academics";
import { seedProfile } from "@/mocks/schools";
import { assertCan, currentSubject, sectionLimit, sessionAccess, sessionCan } from "@/services/accessSession";
import { academicData, academicsToday, activeClasses, curriculumOf, currentAcademicYearId, shortOf, touchAcademics } from "@/services/academicsStore";
import { houseData, isCurrentYear, sectionViews } from "@/services/academicsFacts";
import { allSyllabus, chaptersOf, progressData, sectionSyllabus, writeProgress } from "@/services/syllabusStore";
import { getRosterFacts } from "@/services/attendanceService";
import { auditService } from "@/services/auditService";
import { db as commDb } from "@/services/commStore";
import { emitNotification } from "@/services/notify";
import { QUICK_DELAY, ServiceError, mockRequest } from "@/services/source";
import { getStaffFacts } from "@/services/teacherService";
import { scopedService } from "@/services/tenantClient";
import type { AuditFieldChange } from "@/types/access";
import type { House, HouseColor, ProgressStatus, SyllabusChapter } from "@/types/academics";
import { siblingKeyOf } from "@/services/parentsStore";

const read = <T>(build: () => T, empty: T) => mockRequest(build, empty, QUICK_DELAY);

async function write<T>(change: () => T): Promise<T> {
  const school = currentSchoolId();
  await mockRequest(() => null, null, QUICK_DELAY);
  if (currentSchoolId() !== school) throw new ServiceError("The school changed while saving. Try again.");
  return change();
}

let seq = 0;
const nextId = (prefix: string) => `${prefix}-${idTag(currentSchoolId())}${Date.now().toString(36)}${(++seq).toString(36)}`;

function audit(area: string, action: string, item: string, record: { type: string; id: string; label: string; route: string }, changes: AuditFieldChange[] = [], targets: string[] = []) {
  auditService.record({ module: "academics", area, action, item, record: { module: "academics", ...record }, changes, targets: [record.id, ...targets] });
}

const classNameOf = (id: string) => academicData().classes.find((c) => c.id === id)?.name ?? id;
const subjectNameOf = (id: string) => academicData().subjects.find((s) => s.id === id)?.name ?? id;
const syllabusRecord = (classId: string, subjectId: string) => ({
  type: "syllabus",
  id: `syl-${classId}-${subjectId}`,
  label: `${subjectNameOf(subjectId)}, ${classNameOf(classId)}`,
  route: `/academics/syllabus?class=${classId}&subject=${subjectId}`,
});

const teacherFor = (sectionId: string, subjectId: string) =>
  getStaffFacts().timetableInput().assignments.find((a) => a.sectionId === sectionId && a.subjectId === subjectId)?.teacherId ?? null;

/** Admins update on behalf; a teacher only the sections and subjects they teach. */
function mayUpdate(sectionId: string, subjectId: string): boolean {
  if (!sessionCan("academics.syllabus.progress.update", { sectionId })) return false;
  return sessionAccess().scopes.academics.all || teacherFor(sectionId, subjectId) === currentSubject().links.recordId;
}

const visibleSectionViews = (yearId?: string) => {
  const allowed = sectionLimit("academics");
  return sectionViews(yearId).filter((s) => s.dailyOps && (!allowed || allowed.has(s.id)));
};

const termsOf = (yearId?: string) => {
  const year = activeYears().find((y) => y.id === (yearId ?? currentAcademicYearId()));
  return (year?.terms ?? []).map((t, i) => ({ index: i, name: t.name }));
};

/** The latest term that has started. */
const currentTermOf = (yearId?: string) => {
  const terms = activeYears().find((y) => y.id === (yearId ?? currentAcademicYearId()))?.terms ?? [];
  const today = academicsToday();
  return Math.max(0, terms.reduce((n, t, i) => (t.start <= today ? i : n), 0));
};

export interface ChapterInput {
  id?: string;
  classId: string;
  subjectId: string;
  unit: string;
  title: string;
  topics: string[];
  periodsPlanned: number;
  term: number;
  targetMonth: string;
  weightagePercent: number;
}

/** Unit and chapter numbers follow the order on screen. */
function renumberChapters(classId: string, subjectId: string, ordered?: string[]) {
  const list = chaptersOf(classId, subjectId);
  if (ordered) list.sort((a, b) => ordered.indexOf(a.id) - ordered.indexOf(b.id));
  const units: string[] = [];
  for (const c of list) if (!units.includes(c.unitKey)) units.push(c.unitKey);
  list.sort((a, b) => units.indexOf(a.unitKey) - units.indexOf(b.unitKey) || (ordered ? ordered.indexOf(a.id) - ordered.indexOf(b.id) : a.order - b.order));
  list.forEach((c, i) => {
    c.unitNo = units.indexOf(c.unitKey) + 1;
    c.number = i + 1;
    c.order = i;
  });
}

function storeChapter(input: ChapterInput): { chapter: SyllabusChapter; before: SyllabusChapter | null } {
  const d = progressData();
  const title = input.title.trim();
  const unit = input.unit.trim() || "General";
  if (title.length < 2) throw new ServiceError("Give the chapter a title.");
  if (input.weightagePercent < 0 || input.weightagePercent > 100) throw new ServiceError("Weightage is between 0 and 100%.");
  if (input.periodsPlanned < 0 || input.periodsPlanned > 200) throw new ServiceError("Periods must be between 0 and 200.");
  const found = input.id ? (d.chapters.find((c) => c.id === input.id) ?? null) : null;
  const before = found ? { ...found } : null;
  const sameUnit = d.chapters.find((c) => c.classId === input.classId && c.subjectId === input.subjectId && c.unit.toLowerCase() === unit.toLowerCase() && c.status === "active");
  const chapter: SyllabusChapter = {
    ...(found ?? { id: nextId("chp"), unitNo: 99, number: 999, order: 999, status: "active" as const }),
    ...input,
    id: found?.id ?? nextId("chp"),
    title,
    unit: sameUnit?.unit ?? unit,
    unitKey: sameUnit?.unitKey ?? unitKeyOf(input.subjectId, unit),
    topics: input.topics.map((t) => t.trim()).filter(Boolean),
  };
  stampTenant([chapter], currentSchoolId());
  if (found) d.chapters[d.chapters.indexOf(found)] = chapter;
  else d.chapters.push(chapter);
  return { chapter, before };
}

export interface ChapterImportRow {
  unit: string;
  title: string;
  topics: string;
  periods: string;
  term: string;
  month: string;
  weightage: string;
}

function parseChapters(classId: string, subjectId: string, rows: ChapterImportRow[]) {
  const have = new Set(chaptersOf(classId, subjectId).map((c) => c.title.toLowerCase()));
  const terms = Math.max(1, termsOf().length);
  const chapters: ChapterInput[] = [];
  const problems: string[] = [];
  rows.forEach((r, i) => {
    const title = r.title.trim();
    if (!title) return;
    const periods = Number(r.periods || 0);
    const weightage = Number(r.weightage || 0);
    const term = Number(r.term || 1) - 1;
    if (have.has(title.toLowerCase())) problems.push(`Row ${i + 1}: "${title}" is already there.`);
    else if (!Number.isFinite(periods) || !Number.isFinite(weightage) || weightage < 0 || weightage > 100) problems.push(`Row ${i + 1}: periods and weightage must be numbers.`);
    else if (!Number.isInteger(term) || term < 0 || term >= terms) problems.push(`Row ${i + 1}: term is 1 to ${terms}.`);
    else {
      have.add(title.toLowerCase());
      chapters.push({ classId, subjectId, unit: r.unit, title, topics: r.topics.split(/[;|]/), periodsPlanned: periods, term, targetMonth: /^\d{4}-\d{2}$/.test(r.month.trim()) ? r.month.trim() : academicsToday().slice(0, 7), weightagePercent: weightage });
    }
  });
  return { chapters, problems };
}

/* ── Houses ───────────────────────────────────────────────────────────── */

const houseRecord = (h: Pick<House, "id" | "name">) => ({ type: "house", id: h.id, label: h.name, route: "/academics/houses" });

const houseOfId = (id: string) => {
  const h = houseData().houses.find((x) => x.id === id);
  if (!h) throw new ServiceError("House not found.");
  return h;
};

function studentsBySection() {
  const roster = getRosterFacts();
  return sectionViews().flatMap((s) => roster.rosterOf(s.id).map((st) => ({ ...st, classId: s.classId, sectionShort: s.short })));
}

function autoPlan() {
  const data = houseData();
  const current = new Map(data.members.map((m) => [m.studentId, m.houseId]));
  const students = studentsBySection();
  const assigned = autoAssignHouses(
    students.map((s) => ({ id: s.id, classId: s.classId, gender: s.gender, siblingKey: siblingKeyOf(s.id), houseId: current.get(s.id) })),
    data.houses.map((h) => h.id),
    5,
  );
  const by = new Map(students.map((s) => [s.id, s]));
  return [...assigned].map(([studentId, houseId]) => ({ studentId, houseId, name: by.get(studentId)?.name ?? "Student", section: by.get(studentId)?.sectionShort ?? "", house: data.houses.find((h) => h.id === houseId)?.name ?? houseId }));
}

export interface HouseInput {
  id?: string;
  name: string;
  colorToken: HouseColor;
  motto?: string;
  houseMasterIds: string[];
  captainIds: string[];
  viceCaptainIds: string[];
}

export interface PointsInput {
  houseId: string;
  points: number;
  reason: string;
  eventId: string | null;
  date: string;
}

export const academicsSyllabusService = scopedService({
  /** Classes with sections, each with the subjects of its curriculum. */
  getOptions: (yearId?: string) =>
    read(() => {
      const d = academicData(yearId);
      const sections = visibleSectionViews(yearId);
      const limited = !!sectionLimit("academics");
      return {
        terms: termsOf(yearId),
        classes: activeClasses()
          .filter((c) => !limited || sections.some((s) => s.classId === c.id))
          .map((c) => {
            const entries = curriculumOf(c.id);
            return {
              id: c.id,
              name: c.name,
              level: c.level,
              streams: d.streams.filter((s) => s.classId === c.id).map((s) => ({ id: s.id, name: s.name })),
              subjects: [...new Set(entries.map((e) => e.subjectId))].flatMap((id) => {
                const s = d.subjects.find((x) => x.id === id);
                if (!s) return [];
                const streamIds = entries.filter((e) => e.subjectId === id).map((e) => e.streamId);
                return [{ id: s.id, name: s.name, short: s.shortName, colorIndex: s.colorIndex, streamIds, chapters: d.chapters.filter((x) => x.classId === c.id && x.subjectId === s.id && x.status === "active").length }];
              }),
            };
          })
          .filter((c) => c.subjects.length),
      };
    }, { terms: [], classes: [] }),

  getSyllabus: (classId: string, subjectId: string, yearId?: string) =>
    read(() => {
      progressData(yearId);
      const staff = getStaffFacts();
      const chapters = chaptersOf(classId, subjectId, yearId);
      const current = isCurrentYear(yearId);
      const sections = visibleSectionViews(yearId)
        .filter((s) => s.classId === classId)
        .map((section) => {
          const teacherId = teacherFor(section.id, subjectId);
          const row = sectionSyllabus(section.id, subjectId, yearId);
          return {
            section,
            teacher: teacherId ? staff.teacher(teacherId) : null,
            progress: row && { done: row.done, total: row.total, actual: row.actual, expected: row.expected, state: row.state, lastUpdated: row.lastUpdated },
            statuses: Object.fromEntries(chapters.map((c) => [c.id, row?.rows.get(c.id)?.status ?? "not-started"])) as Record<string, ProgressStatus>,
            canUpdate: current && mayUpdate(section.id, subjectId),
          };
        });
      return {
        chapters,
        weightTotal: Math.round(chapters.reduce((n, c) => n + c.weightagePercent, 0)),
        coverage: coverageByTerm(chapters),
        terms: termsOf(yearId),
        currentTerm: currentTermOf(yearId),
        sections,
      };
    }, null),

  /** Sections × subjects, for the school-wide view and the KPI strip. */
  getMatrix: (yearId?: string) =>
    read(() => {
      const d = academicData(yearId);
      const sections = visibleSectionViews(yearId);
      const visible = new Set(sections.map((s) => s.id));
      const rows = allSyllabus(yearId).filter((r) => visible.has(r.sectionId));
      const subjects = [...new Set(rows.map((r) => r.subjectId))].map((id) => ({ id, name: d.subjects.find((s) => s.id === id)?.shortName ?? id }));
      return {
        sections: sections.filter((s) => rows.some((r) => r.sectionId === s.id)),
        subjects,
        terms: termsOf(yearId),
        currentTerm: currentTermOf(yearId),
        cells: rows.map((r) => ({
          sectionId: r.sectionId,
          subjectId: r.subjectId,
          actual: r.actual,
          expected: r.expected,
          state: r.state,
          remainingByTerm: r.chapters.reduce<Record<number, number>>((out, c) => {
            if (r.rows.get(c.id)?.status !== "completed") out[c.term] = (out[c.term] ?? 0) + 1;
            return out;
          }, {}),
        })),
      };
    }, null),

  saveChapter: (input: ChapterInput) =>
    write(() => {
      assertCan("academics.syllabus.edit");
      const { chapter, before } = storeChapter(input);
      renumberChapters(input.classId, input.subjectId);
      touchAcademics();
      const changes: AuditFieldChange[] = before
        ? (["title", "unit", "periodsPlanned", "term", "targetMonth", "weightagePercent"] as const).filter((k) => before[k] !== chapter[k]).map((k) => ({ field: k, label: k, before: String(before[k]), after: String(chapter[k]) }))
        : [];
      audit("syllabus", before ? "updated" : "created", `Chapter "${chapter.title}"`, syllabusRecord(input.classId, input.subjectId), changes);
      return chapter.id;
    }),

  /** Chapters are kept for history; they leave the plan. */
  removeChapter: (chapterId: string) =>
    write(() => {
      assertCan("academics.syllabus.edit");
      const chapter = progressData().chapters.find((c) => c.id === chapterId);
      if (!chapter) throw new ServiceError("Chapter not found.");
      chapter.status = "removed";
      renumberChapters(chapter.classId, chapter.subjectId);
      touchAcademics();
      audit("syllabus", "archived", `Chapter "${chapter.title}"`, syllabusRecord(chapter.classId, chapter.subjectId));
    }),

  reorderChapters: (classId: string, subjectId: string, ids: string[]) =>
    write(() => {
      assertCan("academics.syllabus.edit");
      progressData();
      renumberChapters(classId, subjectId, ids);
      touchAcademics();
      audit("syllabus", "updated", "Chapter order", syllabusRecord(classId, subjectId));
    }),

  /** A unit's name, for every chapter in it. */
  renameUnit: (classId: string, subjectId: string, unitKey: string, name: string) =>
    write(() => {
      assertCan("academics.syllabus.edit");
      const unit = name.trim();
      if (unit.length < 2) throw new ServiceError("Give the unit a name.");
      const list = chaptersOf(classId, subjectId).filter((c) => c.unitKey === unitKey);
      if (!list.length) throw new ServiceError("Unit not found.");
      const before = list[0].unit;
      list.forEach((c) => (c.unit = unit));
      touchAcademics();
      audit("syllabus", "updated", `Unit "${unit}"`, syllabusRecord(classId, subjectId), [{ field: "unit", label: "unit", before, after: unit }]);
    }),

  /** Shares 100% between the chapters by their planned periods. */
  balanceWeightage: (classId: string, subjectId: string) =>
    write(() => {
      assertCan("academics.syllabus.edit");
      const list = chaptersOf(classId, subjectId);
      if (!list.length) throw new ServiceError("Add chapters first.");
      const total = list.reduce((n, c) => n + Math.max(1, c.periodsPlanned), 0);
      let left = 100;
      list.forEach((c, i) => {
        const share = i === list.length - 1 ? left : Math.round((Math.max(1, c.periodsPlanned) / total) * 100);
        c.weightagePercent = Math.max(0, Math.min(left, share));
        left -= c.weightagePercent;
      });
      touchAcademics();
      audit("syllabus", "updated", "Chapter weightage", syllabusRecord(classId, subjectId));
    }),

  previewImportChapters: (classId: string, subjectId: string, rows: ChapterImportRow[]) => read(() => parseChapters(classId, subjectId, rows), { chapters: [], problems: [] }),

  importChapters: (classId: string, subjectId: string, rows: ChapterImportRow[]) =>
    write(() => {
      assertCan("academics.syllabus.edit");
      const { chapters } = parseChapters(classId, subjectId, rows);
      for (const c of chapters) storeChapter(c);
      renumberChapters(classId, subjectId);
      touchAcademics();
      audit("syllabus", "created", `Imported ${chapters.length} chapters`, syllabusRecord(classId, subjectId));
      return chapters.length;
    }),

  copyChaptersFromLastYear: (classId: string, subjectId: string) =>
    write(() => {
      assertCan("academics.syllabus.edit");
      const previous = activeYears().filter((y) => y.id < currentAcademicYearId()).sort((a, b) => b.id.localeCompare(a.id))[0];
      if (!previous) throw new ServiceError("There is no earlier year to copy from.");
      const have = new Set(chaptersOf(classId, subjectId).map((c) => c.title.toLowerCase()));
      const incoming = chaptersOf(classId, subjectId, previous.id).filter((c) => !have.has(c.title.toLowerCase()));
      for (const c of incoming) storeChapter({ classId, subjectId, unit: c.unit, title: c.title, topics: c.topics, periodsPlanned: c.periodsPlanned, term: c.term, targetMonth: c.targetMonth, weightagePercent: c.weightagePercent });
      if (incoming.length) {
        renumberChapters(classId, subjectId);
        touchAcademics();
        audit("syllabus", "created", `Copied ${incoming.length} chapters from ${previous.name}`, syllabusRecord(classId, subjectId));
      }
      return { year: previous.name, added: incoming.length };
    }),

  setProgress: (sectionId: string, subjectId: string, chapterIds: string[], status: ProgressStatus, note?: string) =>
    write(() => {
      if (!mayUpdate(sectionId, subjectId)) throw new ServiceError("You can only update the sections and subjects you teach.");
      const section = academicData().sections.find((s) => s.id === sectionId);
      if (!section) throw new ServiceError("Section not found.");
      const before = sectionSyllabus(sectionId, subjectId);
      const titles = new Map(before?.chapters.map((c) => [c.id, c.title]) ?? []);
      const changes: AuditFieldChange[] = [];
      for (const id of chapterIds) {
        const old = before?.rows.get(id)?.status ?? "not-started";
        if (old === status && note === undefined) continue;
        writeProgress(sectionId, subjectId, id, status, currentSubject().name, note);
        changes.push({ field: id, label: titles.get(id) ?? "Chapter", before: old, after: status });
      }
      if (!changes.length) return;
      const onBehalf = teacherFor(sectionId, subjectId) !== currentSubject().links.recordId;
      const record = syllabusRecord(section.classId, subjectId);
      audit("syllabus", "updated", `Progress of ${shortOf(section)} in ${record.label}${onBehalf ? " (on behalf of the teacher)" : ""}`, record, changes, [sectionId]);
      const after = sectionSyllabus(sectionId, subjectId);
      if (after?.state === "behind" && before?.state !== "behind") {
        emitNotification("syllabus-behind", { id: `syl-${sectionId}-${subjectId}`, data: { subject: subjectNameOf(subjectId), section: shortOf(section), actual: after.actual, expected: after.expected, classId: section.classId, subjectId }, to: { teacherIds: [teacherFor(sectionId, subjectId) ?? ""].filter(Boolean) }, auto: "Syllabus fell behind plan" });
      }
    }),

  remindTeacher: (sectionId: string, subjectId: string) =>
    write(() => {
      assertCan("academics.syllabus.edit");
      const section = academicData().sections.find((s) => s.id === sectionId);
      const teacherId = teacherFor(sectionId, subjectId);
      if (!section || !teacherId) throw new ServiceError("No teacher is assigned to remind.");
      const row = sectionSyllabus(sectionId, subjectId);
      emitNotification("syllabus-behind", { id: `rem-${sectionId}-${subjectId}-${Date.now()}`, data: { subject: subjectNameOf(subjectId), section: shortOf(section), actual: row?.actual ?? 0, expected: row?.expected ?? 0, classId: section.classId, subjectId }, to: { teacherIds: [teacherId] } });
      audit("syllabus", "updated", `Reminded the teacher of ${shortOf(section)}`, syllabusRecord(section.classId, subjectId), [], [teacherId]);
      return getStaffFacts().teacher(teacherId)?.name ?? "the teacher";
    }),
});

export const academicsHousesService = scopedService({
  getHouses: (yearId?: string) =>
    read(() => {
      const data = houseData(yearId);
      const roster = getRosterFacts();
      const staff = getStaffFacts();
      const students = isCurrentYear(yearId) ? studentsBySection() : [];
      const memberOf = new Map(data.members.map((m) => [m.studentId, m.houseId]));
      const person = (id: string) => {
        const s = roster.student(id);
        return s ? { id: s.id, name: s.name, photoUrl: s.photoUrl } : null;
      };
      const events = commDb().events.map((e) => ({ id: e.id, title: e.title }));
      const eventTitle = new Map(events.map((e) => [e.id, e.title]));
      const totals = standings(data.houses.map((h) => h.id), data.points);
      return {
        houses: data.houses.map((h) => {
          const mine = students.filter((s) => memberOf.get(s.id) === h.id);
          return {
            ...h,
            members: mine.length,
            boys: mine.filter((s) => s.gender === "Male").length,
            girls: mine.filter((s) => s.gender === "Female").length,
            points: totals.find((t) => t.houseId === h.id)?.points ?? 0,
            masters: h.houseMasterIds.flatMap((id) => staff.teacher(id) ?? []),
            captains: h.captainIds.flatMap((id) => person(id) ?? []),
            viceCaptains: h.viceCaptainIds.flatMap((id) => person(id) ?? []),
          };
        }),
        unassigned: data.houses.length ? students.filter((s) => !memberOf.has(s.id)).map((s) => ({ id: s.id, name: s.name, section: s.sectionShort })) : [],
        students: students.map((s) => ({ id: s.id, name: s.name, section: s.sectionShort, houseId: memberOf.get(s.id) ?? null })),
        ledger: [...data.points].sort((a, b) => b.date.localeCompare(a.date)).map((p) => ({ ...p, house: data.houses.find((h) => h.id === p.houseId)?.name ?? "", eventTitle: p.eventId ? (eventTitle.get(p.eventId) ?? null) : null })),
        events,
        terms: (activeYears().find((y) => y.id === (yearId ?? currentAcademicYearId()))?.terms ?? []).map((t) => ({ name: t.name, start: t.start, end: t.end })),
        today: academicsToday(),
      };
    }, null),

  saveHouse: (input: HouseInput) =>
    write(() => {
      assertCan("academics.houses.manage");
      const data = houseData();
      const name = input.name.trim();
      if (name.length < 2) throw new ServiceError("Give the house a name.");
      if (data.houses.some((h) => h.id !== input.id && h.name.toLowerCase() === name.toLowerCase())) throw new ServiceError("A house with that name already exists.");
      const found = input.id ? houseOfId(input.id) : null;
      const next: House = { ...input, id: found?.id ?? nextId("house"), name };
      stampTenant([next], currentSchoolId());
      if (found) data.houses[data.houses.indexOf(found)] = next;
      else data.houses.push(next);
      touchAcademics();
      audit("houses", found ? "updated" : "created", name, houseRecord(next));
      return next.id;
    }),

  previewAutoAssign: () => read(autoPlan, []),

  applyAutoAssign: () =>
    write(() => {
      assertCan("academics.houses.manage");
      const plan = autoPlan();
      if (!plan.length) return 0;
      const data = houseData();
      const rows = plan.map((p) => ({ studentId: p.studentId, houseId: p.houseId, assignedBy: "auto" as const }));
      stampTenant(rows, currentSchoolId());
      data.members.push(...rows);
      touchAcademics();
      audit("houses", "updated", `Auto-assigned ${rows.length} students to houses`, { type: "house", id: "houses", label: "Houses", route: "/academics/houses" }, [], rows.map((r) => r.studentId));
      return rows.length;
    }),

  assignHouse: (studentIds: string[], houseId: string) =>
    write(() => {
      assertCan("academics.houses.manage");
      const house = houseOfId(houseId);
      const data = houseData();
      const ids = new Set(studentIds);
      const rows = studentIds.map((studentId) => ({ studentId, houseId, assignedBy: "manual" as const }));
      stampTenant(rows, currentSchoolId());
      data.members = [...data.members.filter((m) => !ids.has(m.studentId)), ...rows];
      // A captain who changes house stops being captain of the old one.
      for (const h of data.houses) {
        if (h.id === houseId) continue;
        h.captainIds = h.captainIds.filter((id) => !ids.has(id));
        h.viceCaptainIds = h.viceCaptainIds.filter((id) => !ids.has(id));
      }
      touchAcademics();
      audit("houses", "updated", `Put ${studentIds.length} ${studentIds.length === 1 ? "student" : "students"} in ${house.name}`, houseRecord(house), [], studentIds);
      return studentIds.length;
    }),

  /** The ledger is append-only: a mistake is corrected by a new, negative entry. */
  awardPoints: (input: PointsInput) =>
    write(() => {
      assertCan("academics.houses.manage");
      const house = houseOfId(input.houseId);
      if (!Number.isInteger(input.points) || input.points === 0 || Math.abs(input.points) > 500) throw new ServiceError("Points are a whole number from −500 to 500, not zero.");
      if (input.reason.trim().length < 3) throw new ServiceError("Say what the points are for.");
      const entry = { ...input, id: nextId("hp"), reason: input.reason.trim(), date: input.date || academicsToday(), awardedBy: currentSubject().name || seedProfile().principal.name };
      stampTenant([entry], currentSchoolId());
      houseData().points.push(entry);
      touchAcademics();
      audit("houses", "created", `${entry.points > 0 ? "+" : ""}${entry.points} points to ${house.name}: ${entry.reason}`, houseRecord(house));
      return entry.id;
    }),
});
