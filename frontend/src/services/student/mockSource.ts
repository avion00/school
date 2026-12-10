/**
 * In-memory student store backing the mock data source. Mutations (create,
 * edit, delete, deactivate, import, promote) change the store, so lists,
 * stats and the overview reflect them for the rest of the session.
 */
import { linksOfStudent, primaryGuardianFact, removeStudentLinks, siblingKeyOf, studentGuardians, syncStudentGuardians } from "@/services/parentsStore";
import { assertPlanLimit } from "@/services/platform/plan";
import { getRosterFacts } from "@/services/attendanceService";
import { idTag } from "@/lib/tenancy/ids";
import { setSequence, nextSequence, peekSequence } from "@/lib/tenancy/sequences";
import { captureSchool, currentSchoolId } from "@/lib/tenancy/context";
import { seedProfile } from "@/mocks/schools";
import { tenantMap, tenantState } from "@/lib/tenancy/tenantStore";
import { downloadCsv } from "@/lib/csv";
import { normalizeDate, normalizeGender, normalizePhone, matchClass } from "@/lib/studentImport";
import {
  createMockStudents,
  mockActivityFor,
  mockAttendanceFor,
  mockDocumentsFor,
  mockSchoolActivity,
  mockAcademics,
} from "@/mocks/students";
import { balanceSections } from "@/lib/academics/balance";
import { houseData, houseOf, optionalSubjectsOf } from "@/services/academicsFacts";
import { academicData, activeClasses, activeSections } from "@/services/academicsStore";
import { getExamFacts } from "@/services/examService";
import { getFinanceFacts } from "@/services/financeStore";
import { formatMoney } from "@/lib/format";
import { PAYMENT_METHOD } from "@/lib/finance/paymentMethods";
import { maskPhone } from "@/lib/access/evaluate";
import { fieldChanges } from "@/lib/audit/changes";
import { emitAccessEvent } from "@/services/accessEvents";
import { auditService } from "@/services/auditService";
import { scopedSubject, sessionAccess, studentFilter } from "@/services/accessSession";
import { mockRequest } from "@/services/source";
import type {
  IdCardData,
  ImportResult,
  OverviewScope,
  PromotionCandidate,
  ResultRecord,
  StudentActivity,
  StudentAttendance,
  StudentDocument,
  StudentFees,
  StudentInput,
  StudentListQuery,
  StudentOverview,
  StudentPage,
  StudentProfile,
  StudentResults,
  StudentRow,
  StudentStats,
  StudentTab,
  AcademicOptions,
} from "@/types/student";

import type { StudentDataSource } from "./source";
import { schoolSetting } from "@/services/settingsStore";
import { followingYear } from "@/lib/settings/academicYear";

interface Records {
  attendance: StudentAttendance;
  documents: StudentDocument[];
  activity: StudentActivity[];
}

const NEW_ADMISSION_DAYS = 30;
const DAY_MS = 86_400_000;

/* ── Store ────────────────────────────────────────────────────────────── */

let students: StudentProfile[] = createMockStudents();
const records = tenantMap<string, Records>("student-records");
let schoolActivity: StudentActivity[] = mockSchoolActivity();
/** Admission numbers are the school's "admission" sequence (`A{year}-{n}`). */
function seedAdmissions(list: StudentProfile[]) {
  const school = seedProfile();
  const highest = list.reduce((max, s) => Math.max(max, Number(/-(\d+)$/.exec(s.admissionNo)?.[1] ?? 0)), 0);
  setSequence(school.schoolId, "admission", school.pinned ? 1048 + list.length : highest);
}
seedAdmissions(students);

const freshStudents = () => {
  const list = createMockStudents();
  seedAdmissions(list);
  return { students: list, schoolActivity: mockSchoolActivity() };
};
tenantState("students", {
  init: freshStudents,
  save: () => ({ students, schoolActivity }),
  load: (s) => ({ students, schoolActivity } = s),
});

/** The school's classes and sections, as the academic master has them now. */
function liveAcademics(): AcademicOptions {
  const classes = activeClasses();
  const names = new Map(classes.map((c) => [c.id, c.name]));
  return {
    years: mockAcademics().years,
    classes: classes.map((c) => ({ id: c.id, name: c.name, order: c.level })),
    sections: activeSections().map((x) => ({ id: x.id, name: x.name, classId: x.classId, className: names.get(x.classId) ?? x.classId, capacity: x.capacity })),
  };
}

/** Moves students between sections; their records, results and fees stay with them. */
export function placeStudents(moves: { studentId: string; classId: string; sectionId: string; roll: number | null }[]) {
  const byId = new Map(moves.map((m) => [m.studentId, m]));
  const academics = liveAcademics();
  const now = new Date().toISOString();
  students = students.map((s) => {
    const m = byId.get(s.id);
    if (!m) return s;
    const section = academics.sections.find((x) => x.id === m.sectionId);
    if (s.sectionId !== m.sectionId) recordsOf(s).activity.unshift({ id: `${s.id}-move-${Date.now()}`, kind: "profile", title: `Moved to ${section?.className ?? ""} ${section?.name ?? ""}`.trim(), detail: "Section change", at: now });
    return { ...s, classId: m.classId, className: section?.className ?? s.className, sectionId: m.sectionId, section: section?.name ?? s.section, roll: m.roll, updatedAt: now };
  });
}

/** Resets the store (tests). */
export function resetMockStudents() {
  students = createMockStudents();
  records.clear();
  schoolActivity = mockSchoolActivity();
  seedAdmissions(students);
}

function recordsOf(s: StudentProfile): Records {
  let r = records.get(s.id);
  if (!r) {
    const lastPayment = feesOf(s)?.ledger.filter((l) => l.type === "payment").pop();
    r = { attendance: mockAttendanceFor(s), documents: mockDocumentsFor(s), activity: mockActivityFor(s, lastPayment) };
    records.set(s.id, r);
  }
  return r;
}

/** A student's fees, from the finance store (null: not billed, e.g. just admitted). */
function feesOf(s: StudentProfile): StudentFees | null {
  const facts = getFinanceFacts();
  if (!facts.knows(s.id)) return null;
  const f = facts.student(s.id);
  return { billed: f.billed, paid: f.paid, due: f.due, nextDueDate: f.nextDueDate, ledger: f.ledger };
}

const feeStatusOf = (id: string) => (getFinanceFacts().knows(id) ? getFinanceFacts().status(id) : null);

/** The school-wide feed with the latest fee receipt in it. */
function activityFeed(): StudentActivity[] {
  const r = getFinanceFacts().receipts()[0];
  const fee: StudentActivity[] = r ? [{ id: `sa-${r.id}`, kind: "fee", title: `Fee received: ${formatMoney(r.amount)} from ${r.studentName}`, detail: PAYMENT_METHOD[r.method].label, at: new Date(Date.now() - 4 * 3_600_000).toISOString() }] : [];
  return [...schoolActivity, ...fee].sort((a, b) => b.at.localeCompare(a.at));
}

/** A student's published exam results (the exam store is the source). */
function resultsOf(s: StudentProfile): StudentResults {
  const facts = getExamFacts();
  const subjectName = (id: string) => facts.subjectName(id);
  const terms: ResultRecord[] = facts.studentResults(s.id).map(({ exam, result }) => ({
    examId: exam.id,
    term: exam.name.replace(" Exam", ""),
    percentage: result.percentage,
    gpa: result.gpa ?? 0,
    rank: result.rank,
    result: result.result === "fail" ? "fail" : "pass",
    subjects: result.subjects.map((x) => ({ subject: subjectName(x.subjectId), fullMarks: x.full, marks: x.total, grade: x.absent ? "AB" : x.grade })),
  }));
  const latest = terms[terms.length - 1];
  const prev = terms[terms.length - 2];
  return { terms, latest: latest?.percentage ?? null, change: latest && prev ? Math.round((latest.percentage - prev.percentage) * 10) / 10 : null, rank: latest?.rank ?? null };
}

/** Guardians are read from the parents store (the one source of parent data). */
function withParents(s: StudentProfile): StudentProfile {
  if (!linksOfStudent(s.id).length) return s;
  const primary = primaryGuardianFact(s.id);
  return { ...s, guardians: studentGuardians(s.id), guardianName: primary?.name ?? s.guardianName, guardianPhone: primary?.phone ?? s.guardianPhone };
}

function withDerived(s: StudentProfile): StudentProfile {
  const r = recordsOf(s);
  return redact({ ...withParents(s), attendancePct: r.attendance.percent, feeStatus: feeStatusOf(s.id) });
}

const toRow = (s: StudentProfile): StudentRow => {
  const d = withDerived(s);
  return {
    id: d.id, admissionNo: d.admissionNo, firstName: d.firstName, lastName: d.lastName, name: d.name, gender: d.gender,
    dateOfBirth: d.dateOfBirth, academicYearId: d.academicYearId, academicYear: d.academicYear, classId: d.classId,
    className: d.className, sectionId: d.sectionId, section: d.section, roll: d.roll, guardianName: d.guardianName,
    guardianPhone: d.guardianPhone, phone: d.phone, email: d.email, attendancePct: d.attendancePct, feeStatus: d.feeStatus,
    status: d.status, photoUrl: d.photoUrl, admissionDate: d.admissionDate,
  };
};

const isNew = (s: StudentProfile, now = Date.now()) => now - new Date(s.admissionDate).getTime() <= NEW_ADMISSION_DAYS * DAY_MS;
const classOrder = (classId: string) => liveAcademics().classes.find((c) => c.id === classId)?.order ?? 0;
const find = (id: string) => students.find((s) => s.id === id) ?? null;

/* ── Data scope: what the acting user may see (lib/access) ────────────── */

/** The students this user may see (a class teacher: their class; a parent: their children). */
function visible(): StudentProfile[] {
  const allowed = studentFilter("students");
  return allowed ? students.filter((s) => allowed({ studentId: s.id, sectionId: s.sectionId })) : students;
}
const findVisible = (id: string) => visible().find((s) => s.id === id) ?? null;

/** Field rules of a demo / viewed user; null = nothing is hidden. */
const fieldRules = () => (scopedSubject() ? sessionAccess().fields : null);

/** Hides what the user's roles don't show: phone numbers, fee status. */
function redact<T extends Partial<StudentProfile>>(s: T): T {
  const fields = fieldRules();
  if (!fields) return s;
  const out: Partial<StudentProfile> = { ...s };
  if (!fields.studentPhones) {
    const hide = (v: string | undefined) => (v ? maskPhone(v) : v);
    out.phone = hide(out.phone);
    out.guardianPhone = hide(out.guardianPhone);
    if (out.emergencyContactPhone) out.emergencyContactPhone = maskPhone(out.emergencyContactPhone);
    if (out.guardians) out.guardians = out.guardians.map((g) => ({ ...g, phone: g.phone ? maskPhone(g.phone) : g.phone }));
  }
  if (fields.fees === "hidden") out.feeStatus = null;
  return out as T;
}

/** Fees as this user may see them: amounts, the status alone, or nothing. */
function visibleFees(s: StudentProfile): StudentFees | null {
  const fields = fieldRules();
  if (fields?.fees === "hidden") return null;
  const fees = feesOf(s);
  if (!fees || fields?.fees !== "status") return fees;
  const status = feeStatusOf(s.id);
  return { billed: 0, paid: 0, due: 0, nextDueDate: null, ledger: [], statusOnly: status === "overdue" ? "overdue" : fees.due > 0 ? "due" : "paid" };
}

/** Writes outside the user's scope are refused. */
function requireVisible(id: string): StudentProfile {
  const s = findVisible(id);
  if (!s) throw new Error("Student not found");
  return s;
}

function log(entry: Omit<StudentActivity, "id" | "at">) {
  schoolActivity = [{ ...entry, id: `sa-${Date.now()}-${schoolActivity.length}`, at: new Date().toISOString() }, ...schoolActivity];
}

/** Simulated network delay + dev scenario, then the mutation itself. */
async function mutate<T>(fn: () => T): Promise<T> {
  const here = captureSchool();
  await mockRequest(() => null, null);
  return here(fn);
}

/* ── Queries ──────────────────────────────────────────────────────────── */

function matchesTab(s: StudentProfile, tab: StudentTab) {
  if (tab === "active") return s.status === "active";
  if (tab === "inactive") return s.status !== "active";
  if (tab === "new") return isNew(s);
  return true;
}

function filterStudents(q: Omit<StudentListQuery, "page" | "pageSize">, withTab = true): StudentProfile[] {
  const term = q.search?.trim().toLowerCase();
  const phones = fieldRules()?.studentPhones ?? true;
  const streams = q.streamId ? new Set(academicData().sections.filter((x) => x.streamId === q.streamId).map((x) => x.id)) : null;
  const housemates = q.houseId ? new Set(houseData().members.filter((m) => m.houseId === q.houseId).map((m) => m.studentId)) : null;
  return visible().filter((raw) => {
    const s = term ? withParents(raw) : raw;
    if (streams && !streams.has(s.sectionId ?? "")) return false;
    if (housemates && !housemates.has(s.id)) return false;
    if (q.subjectId && !optionalSubjectsOf(s.id, s.classId).some((x) => x.subjectId === q.subjectId)) return false;
    if (q.ids?.length && !q.ids.includes(s.id)) return false;
    if (q.classId && s.classId !== q.classId) return false;
    if (q.sectionId && s.sectionId !== q.sectionId) return false;
    if (q.gender && s.gender !== q.gender) return false;
    if (q.status && s.status !== q.status) return false;
    if (withTab && q.tab && !matchesTab(s, q.tab)) return false;
    if (term && ![s.name, s.admissionNo, s.guardianName, ...(phones ? [s.phone, s.guardianPhone] : [])].some((v) => v.toLowerCase().includes(term))) return false;
    return true;
  });
}

function page(q: StudentListQuery): StudentPage {
  const base = filterStudents(q, false);
  const counts: Record<StudentTab, number> = {
    all: base.length,
    active: base.filter((s) => matchesTab(s, "active")).length,
    inactive: base.filter((s) => matchesTab(s, "inactive")).length,
    new: base.filter((s) => matchesTab(s, "new")).length,
  };
  let rows = base.filter((s) => !q.tab || matchesTab(s, q.tab)).map(toRow);
  const sort = q.sort ?? { key: "className" as const, dir: "desc" as const };
  const factor = sort.dir === "asc" ? 1 : -1;
  rows = [...rows].sort((a, b) => {
    switch (sort.key) {
      case "name": return a.name.localeCompare(b.name) * factor;
      case "roll": return ((a.roll ?? 0) - (b.roll ?? 0)) * factor;
      case "attendancePct": return ((a.attendancePct ?? 0) - (b.attendancePct ?? 0)) * factor;
      case "admissionDate": return a.admissionDate.localeCompare(b.admissionDate) * factor;
      default:
        return (classOrder(a.classId) - classOrder(b.classId)) * factor || (a.section ?? "").localeCompare(b.section ?? "") || (a.roll ?? 0) - (b.roll ?? 0);
    }
  });
  const start = (q.page - 1) * q.pageSize;
  return { rows: rows.slice(start, start + q.pageSize), total: rows.length, counts };
}

function stats(): StudentStats {
  const students = visible();
  const active = students.filter((s) => s.status === "active");
  return {
    total: students.length,
    totalChangePct: 5.2,
    boys: students.filter((s) => s.gender === "Male").length,
    girls: students.filter((s) => s.gender === "Female").length,
    newThisMonth: students.filter((s) => isNew(s)).length,
    newChangePct: 12,
    inactive: students.length - active.length,
    inactiveChangePct: 1.2,
  };
}

/** Cumulative headcount over the last 7 months (for the sparkline). */
function trend(list: StudentProfile[], pickDate: (s: StudentProfile) => string, cumulative: boolean) {
  const now = new Date();
  return Array.from({ length: 7 }, (_, i) => {
    const end = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1).getTime();
    const start = new Date(now.getFullYear(), now.getMonth() - 6 + i, 1).getTime();
    return list.filter((s) => {
      const t = new Date(pickDate(s)).getTime();
      return cumulative ? t < end : t >= start && t < end;
    }).length;
  });
}

function overview(scope: OverviewScope, classId?: string): StudentOverview {
  const inScope = visible().filter(
    (s) => (scope === "all" || (scope === "active" ? s.status === "active" : s.status !== "active")) && (!classId || s.classId === classId),
  );
  const enriched = inScope.map((s) => ({ s, r: recordsOf(s), latest: resultsOf(s).latest }));
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
  const top = [...enriched].sort((a, b) => (b.latest ?? 0) - (a.latest ?? 0))[0];
  const newOnes = inScope.filter((s) => isNew(s));
  const byClass = liveAcademics().classes
    .map((c) => ({ c, xs: enriched.filter((e) => e.s.classId === c.id).map((e) => e.r.attendance.percent) }))
    .filter((x) => x.xs.length)
    .map((x) => ({ classId: x.c.id, className: x.c.name, pct: Math.round(avg(x.xs) ?? 0) }));
  const fees = enriched.reduce(
    (acc, { s }) => {
      const f = feesOf(s);
      if (!f) return acc;
      acc.collected += f.paid;
      if (feeStatusOf(s.id) === "overdue") acc.overdue += f.due;
      else acc.pending += f.due;
      return acc;
    },
    { collected: 0, pending: 0, overdue: 0 },
  );
  return {
    total: inScope.length,
    totalChangePct: 5.2,
    totalTrend: trend(inScope, (s) => s.admissionDate, true),
    newAdmissions: newOnes.length,
    newAdmissionsChangePct: 12,
    newAdmissionsTrend: trend(inScope, (s) => s.admissionDate, false),
    newStudents: [...newOnes]
      .sort((a, b) => b.admissionDate.localeCompare(a.admissionDate))
      .slice(0, 5)
      .map((s) => ({ id: s.id, name: s.name, photoUrl: s.photoUrl })),
    attendanceRate: avg(enriched.map((e) => e.r.attendance.percent)),
    attendanceChangePct: 1.8,
    topStudent: top
      ? { id: top.s.id, name: top.s.name, className: top.s.className, scorePct: top.latest ?? 0, photoUrl: top.s.photoUrl }
      : null,
    classStrength: byClass,
    // The school-wide feed names students outside a limited user's classes.
    activity: scopedSubject() && studentFilter("students") ? [] : activityFeed().slice(0, 4),
    admissions: [...inScope]
      .sort((a, b) => b.admissionDate.localeCompare(a.admissionDate))
      .slice(0, 4)
      .map((s) => ({
        id: s.id,
        name: s.name,
        className: s.className,
        date: s.admissionDate,
        // Admissions from the last two days are still awaiting confirmation.
        status: Date.now() - new Date(s.admissionDate).getTime() <= 2 * DAY_MS ? "pending" : "admitted",
      })),
    fees,
  };
}

/* ── Writes ───────────────────────────────────────────────────────────── */

function classLabel(classId: string) {
  return liveAcademics().classes.find((c) => c.id === classId)?.name ?? "";
}
function sectionLabel(sectionId: string) {
  return liveAcademics().sections.find((s) => s.id === sectionId)?.name ?? null;
}
function yearLabel(yearId: string) {
  return academics().years.find((y) => y.id === yearId)?.name ?? "";
}

/** The school's classes with the academic years from Settings (plus the next one, for promotions). */
function academics(): AcademicOptions {
  const saved = schoolSetting("academic.years");
  const latest = [...saved].sort((a, b) => b.start.localeCompare(a.start))[0];
  const years = [...saved, ...(latest && latest.status !== "next" ? [followingYear(latest)] : [])]
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((y) => ({ id: studentYearId(y.start), name: y.name, isCurrent: y.status === "current" }));
  return years.length ? { ...liveAcademics(), years } : liveAcademics();
}

export const studentYearId = (start: string) => `y-${start.slice(0, 4)}`;

/** The class one level up. */
const nextClassId = (classId: string) => liveAcademics().classes.filter((c) => c.order > classOrder(classId)).sort((a, b) => a.order - b.order)[0]?.id ?? null;
/** The same section letter in a class, else its first section. */
const sectionLike = (classId: string, name: string | null) => {
  const own = liveAcademics().sections.filter((x) => x.classId === classId);
  return (own.find((x) => x.name === name) ?? own[0])?.id ?? null;
};

/**
 * Spreads promoted students over the sections of the new class, even by gender
 * and last result (the same rules as Classes › Balance sections).
 */
function reshuffle(ids: string[], classId: string): Map<string, string> {
  const sectionIds = liveAcademics().sections.filter((x) => x.classId === classId).map((x) => x.id);
  const wanted = new Set(ids);
  const list = students
    .filter((s) => wanted.has(s.id))
    .map((s) => {
      const terms = resultsOf(s).terms;
      return { id: s.id, gender: s.gender, band: Math.floor((100 - (terms[terms.length - 1]?.percentage ?? 60)) / 20), siblingKey: siblingKeyOf(s.id), sectionId: null };
    });
  return balanceSections(list, sectionIds, { byGender: true, byResult: true, keepSiblings: false }).assignment;
}

/**
 * The suggested promotions of every class (failed students repeat, Class 10
 * leaves), for the new year rollover. With `apply`, they are carried out; a
 * student already in the new year is left alone, so running twice changes nothing.
 */
export function rolloverPromotions(fromYearId: string, toYearId: string, apply: boolean) {
  const waiting = students.filter((s) => s.academicYearId === fromYearId && s.status === "active");
  const classes = liveAcademics().classes.map((c) => ({ classId: c.id, className: c.name, promote: 0, retain: 0, leave: 0 }));
  const actions = new Map(
    waiting.map((s) => {
      const terms = resultsOf(s).terms;
      const failed = terms[terms.length - 1]?.result === "fail";
      const action = failed ? ("retain" as const) : classOrder(s.classId) >= Math.max(...liveAcademics().classes.map((c) => c.order)) ? ("leave" as const) : ("promote" as const);
      const row = classes.find((c) => c.classId === s.classId);
      if (row) row[action]++;
      return [s.id, action] as const;
    }),
  );
  if (apply) {
    const now = new Date().toISOString();
    students = students.map((s) => {
      const action = actions.get(s.id);
      if (!action) return s;
      if (action === "leave") {
        emitAccessEvent({ type: "student-withdrawn", studentId: s.id });
        return { ...s, status: "inactive" as const, updatedAt: now };
      }
      if (action === "retain") return { ...s, academicYearId: toYearId, academicYear: yearLabel(toYearId), updatedAt: now };
      const classId = nextClassId(s.classId) ?? s.classId;
      const sectionId = s.sectionId ? sectionLike(classId, sectionLabel(s.sectionId)) : null;
      recordsOf(s).activity.unshift({ id: `${s.id}-roll-${toYearId}`, kind: "promotion", title: `Promoted to ${classLabel(classId)}`, detail: yearLabel(toYearId), at: now });
      return { ...s, academicYearId: toYearId, academicYear: yearLabel(toYearId), classId, className: classLabel(classId), sectionId, section: sectionId ? sectionLabel(sectionId) : null, updatedAt: now };
    });
  }
  return classes.filter((c) => c.promote + c.retain + c.leave > 0);
}

function fromInput(input: StudentInput, base: Partial<StudentProfile>): StudentProfile {
  const primary = input.guardians.find((g) => g.isPrimary) ?? input.guardians[0];
  return {
    ...(base as StudentProfile),
    firstName: input.firstName,
    lastName: input.lastName,
    name: `${input.firstName} ${input.lastName}`.trim(),
    gender: input.gender,
    dateOfBirth: input.dateOfBirth,
    academicYearId: input.academicYearId,
    academicYear: yearLabel(input.academicYearId),
    classId: input.classId,
    className: classLabel(input.classId),
    sectionId: input.sectionId || null,
    section: input.sectionId ? sectionLabel(input.sectionId) : null,
    roll: input.roll,
    guardianName: primary?.name ?? "",
    guardianPhone: primary?.phone ?? "",
    phone: input.phone,
    email: input.email,
    photoUrl: input.photo?.url ?? null,
    admissionDate: input.admissionDate,
    bloodGroup: input.bloodGroup,
    religion: input.religion,
    nationality: input.nationality,
    currentAddress: input.currentAddress,
    permanentAddress: input.permanentAddress,
    previousSchool: input.previousSchool,
    guardians: input.guardians,
    emergencyContactName: input.emergencyContactName,
    emergencyContactPhone: input.emergencyContactPhone,
    updatedAt: new Date().toISOString(),
    updatedBy: seedProfile().principal.name,
  };
}

function newAdmissionNo() {
  return `A${new Date().getFullYear()}-${nextSequence(currentSchoolId(), "admission")}`;
}

/** Everyone counted against the plan: the roll, plus newcomers not on it yet. */
export function studentCount(): number {
  const roll = getRosterFacts().students();
  const known = new Set(roll.map((s) => s.id));
  return roll.length + students.filter((s) => s.status === "active" && !known.has(s.id) && s.id.includes("-", 4)).length;
}

function addStudent(input: StudentInput, source: "admission" | "import" = "admission"): StudentProfile {
  assertPlanLimit("students", studentCount(), 1);
  const id = `stu-${idTag(currentSchoolId())}${Date.now().toString(36)}-${students.length}`;
  const created = fromInput(input, {
    id, admissionNo: newAdmissionNo(), status: "active", attendancePct: null, feeStatus: null,
  });
  created.schoolId = currentSchoolId();
  students = [created, ...students];
  // The guardians go to the parents store; a sibling's parent (same number) is reused.
  syncStudentGuardians(id, input.guardians, source, source === "import" ? "Bulk import" : "Admission");
  const r = recordsOf(created);
  r.documents = input.documents.map((d, i) => ({
    id: `${id}-doc${i}`, kind: d.kind, fileName: d.fileName, size: d.size, uploadedAt: new Date().toISOString(), verified: false, url: null,
  }));
  log({ kind: "admission", title: `New student admission: ${created.name}`, detail: `${created.className} · Section ${created.section ?? "—"}` });
  // Users & Access creates the student's account and the guardian's.
  emitAccessEvent({ type: "student-admitted", student: { id, name: created.name, sectionId: created.sectionId ?? `${created.classId}-A`, roll: created.roll ?? 0, guardianName: created.guardianName, guardianPhone: created.guardianPhone, admissionNo: created.admissionNo } });
  return withDerived(created);
}

/* ── Source ───────────────────────────────────────────────────────────── */

const studentOrNull = (id: string) => {
  const s = findVisible(id);
  if (!s) return null;
  const house = houseOf(s.id);
  const subjects = academicData().subjects;
  return {
    ...withDerived(s),
    house: house ? { id: house.id, name: house.name } : null,
    optionalSubjects: optionalSubjectsOf(s.id, s.classId).map((x) => ({ id: x.subjectId, name: subjects.find((y) => y.id === x.subjectId)?.name ?? x.subjectId })),
  };
};

export const mockSource: StudentDataSource = {
  getAcademicOptions: () => mockRequest(() => academics(), liveAcademics()),
  getOverview: (scope, classId) => mockRequest(() => overview(scope, classId), null),
  getStats: () => mockRequest(stats, null),
  getStudents: (q) => mockRequest(() => page(q), { rows: [], total: 0, counts: { all: 0, active: 0, inactive: 0, new: 0 } }),
  getStudent: (id) => mockRequest(() => studentOrNull(id), null),

  createStudent: (input) => mutate(() => addStudent(input)),

  updateStudent: (id, input) =>
    mutate(() => {
      const current = requireVisible(id);
      const updated = fromInput(input, current);
      // A masked number coming back from the form never overwrites the real one.
      if (updated.phone.includes("•")) updated.phone = current.phone;
      if (updated.guardianPhone.includes("•") || updated.guardians.some((g) => g.phone.includes("•"))) {
        updated.guardianPhone = current.guardianPhone;
        updated.guardians = current.guardians;
      } else syncStudentGuardians(id, updated.guardians, "manual", seedProfile().principal.name);
      students = students.map((s) => (s.id === id ? updated : s));
      if (updated.guardianPhone && updated.guardianPhone !== current.guardianPhone) emitAccessEvent({ type: "guardian-added", studentId: id, name: updated.guardianName, phone: updated.guardianPhone });
      const r = recordsOf(updated);
      r.activity = [{ id: `${id}-edit-${Date.now()}`, kind: "profile", title: "Profile updated", detail: `by ${seedProfile().principal.name}`, at: updated.updatedAt }, ...r.activity];
      const changes = fieldChanges(current, updated, { name: "Name", className: "Class", section: "Section", roll: "Roll number", gender: "Gender", dateOfBirth: "Date of birth", phone: "Phone", email: "Email", guardianName: "Guardian", guardianPhone: "Guardian phone", currentAddress: "Address", bloodGroup: "Blood group", status: "Status" });
      if (changes.length) auditService.record({ module: "students", area: "profile", action: "updated", item: `Profile of ${updated.name}: ${changes.map((c) => c.label.toLowerCase()).join(", ")}`, record: { module: "students", type: "student", id, label: updated.name, route: `/students/${id}` }, changes, targets: [id] });
      return withDerived(updated);
    }),

  deleteStudent: (id) =>
    mutate(() => {
      const s = requireVisible(id);
      students = students.filter((x) => x.id !== id);
      records.delete(id);
      removeStudentLinks(id);
      if (s) log({ kind: "status", title: `Student record deleted: ${s.name}`, detail: s.className });
      if (s) emitAccessEvent({ type: "student-withdrawn", studentId: id });
    }),

  deactivateStudent: (id, reason) =>
    mutate(() => {
      requireVisible(id);
      students = students.map((s) => (s.id === id ? { ...s, status: "inactive", updatedAt: new Date().toISOString() } : s));
      const s = find(id);
      if (s) {
        recordsOf(s).activity.unshift({ id: `${id}-deact-${Date.now()}`, kind: "status", title: "Deactivated", detail: reason || "No reason given", at: new Date().toISOString() });
        auditService.record({ module: "students", area: "profile", action: "deactivated", item: `Student deactivated: ${s.name}`, record: { module: "students", type: "student", id, label: s.name, route: `/students/${id}` }, reason: reason || null, targets: [id] });
        log({ kind: "status", title: `Student deactivated: ${s.name}`, detail: s.className });
        emitAccessEvent({ type: "student-withdrawn", studentId: id });
      }
    }),

  getAttendance: (id) => mockRequest(() => (findVisible(id) ? recordsOf(find(id)!).attendance : null), null),
  getResults: (id) => mockRequest(() => (findVisible(id) ? resultsOf(find(id)!) : null), null),
  getFees: (id) => mockRequest(() => (findVisible(id) ? visibleFees(find(id)!) : null), null),
  getDocuments: (id) => mockRequest(() => (findVisible(id) ? recordsOf(find(id)!).documents : []), []),
  getActivity: (id) => mockRequest(() => (findVisible(id) ? recordsOf(find(id)!).activity : []), []),
  getNextAdmissionNo: () => mockRequest(() => `A${new Date().getFullYear()}-${peekSequence(currentSchoolId(), "admission") + 1}`, ""),

  importStudents: async (rows, target, onProgress): Promise<ImportResult> => {
    const here = captureSchool();
    await mockRequest(() => null, null);
    const classNames = here(liveAcademics).classes.map((c) => c.name);
    const result: ImportResult = { imported: 0, skipped: 0, failed: [] };
    // The whole file must fit the plan: nothing is imported past the limit.
    here(() => assertPlanLimit("students", studentCount(), rows.length));
    const importRow = (row: (typeof rows)[number]) => {
      const v = row.values;
      const [firstName, ...rest] = v.name.trim().split(/\s+/);
      const cls = v.className ? liveAcademics().classes.find((c) => c.name === matchClass(v.className, classNames)) : null;
      const classId = cls?.id ?? target.classId;
      const section = v.section ? liveAcademics().sections.find((s) => s.classId === classId && s.name.toLowerCase() === v.section.toLowerCase()) : null;
      addStudent({
        firstName, lastName: rest.join(" "), dateOfBirth: normalizeDate(v.dateOfBirth) ?? "", gender: normalizeGender(v.gender) ?? "Other",
        bloodGroup: v.bloodGroup, religion: "", nationality: "Nepali", phone: normalizePhone(v.phone) ?? v.phone, email: v.email,
        currentAddress: v.address, permanentAddress: v.address, photo: null, academicYearId: target.yearId, classId,
        sectionId: section?.id ?? (cls ? "" : target.sectionId), roll: null, admissionDate: new Date().toISOString().slice(0, 10),
        previousSchool: "", guardians: [{ relation: "guardian", name: v.guardianName, phone: normalizePhone(v.phone) ?? v.phone, email: "", occupation: "", isPrimary: true }],
        emergencyContactName: v.guardianName, emergencyContactPhone: normalizePhone(v.phone) ?? v.phone, documents: [],
      }, "import");
    };
    for (const [i, row] of rows.entries()) {
      here(() => importRow(row));
      result.imported++;
      onProgress(i + 1);
      // Small pause so the progress bar visibly advances on large files.
      if (i % 10 === 9) await new Promise((r) => setTimeout(r, 40));
    }
    here(() => log({ kind: "admission", title: `${result.imported} students imported`, detail: "Bulk import" }));
    return result;
  },

  getPromotionCandidates: (scope) =>
    mockRequest(
      () =>
        visible()
          .filter((s) => s.academicYearId === scope.yearId && s.classId === scope.classId && (!scope.sectionId || s.sectionId === scope.sectionId) && s.status === "active")
          .sort((a, b) => (a.roll ?? 99) - (b.roll ?? 99))
          .map((s): PromotionCandidate => {
            const r = recordsOf(s);
            const terms = resultsOf(s).terms;
            const final = terms[terms.length - 1];
            return { id: s.id, name: s.name, roll: s.roll, photoUrl: s.photoUrl, finalPct: final?.percentage ?? null, result: final?.result ?? null, attendancePct: r.attendance.percent };
          }),
      [],
    ),

  promoteStudents: (payload) =>
    mutate(() => {
      const result = { promoted: 0, retained: 0, left: 0 };
      const now = new Date().toISOString();
      // "auto" spreads the promoted students evenly over the new class's sections.
      const spread = payload.to.sectionId === "auto" ? reshuffle(Object.keys(payload.actions).filter((id) => payload.actions[id] === "promote"), payload.to.classId) : null;
      students = students.map((s) => {
        const action = payload.actions[s.id];
        if (!action) return s;
        const r = recordsOf(s);
        if (action === "promote") {
          result.promoted++;
          const sectionId = spread ? (spread.get(s.id) ?? null) : payload.to.sectionId || null;
          r.activity.unshift({ id: `${s.id}-promo-${Date.now()}`, kind: "promotion", title: `Promoted to ${classLabel(payload.to.classId)}`, detail: yearLabel(payload.to.yearId), at: now });
          return {
            ...s, academicYearId: payload.to.yearId, academicYear: yearLabel(payload.to.yearId), classId: payload.to.classId,
            className: classLabel(payload.to.classId), sectionId,
            section: sectionId ? sectionLabel(sectionId) : null, updatedAt: now,
          };
        }
        if (action === "retain") {
          result.retained++;
          return { ...s, academicYearId: payload.to.yearId, academicYear: yearLabel(payload.to.yearId), updatedAt: now };
        }
        result.left++;
        emitAccessEvent({ type: "student-withdrawn", studentId: s.id });
        return { ...s, status: "left", updatedAt: now };
      });
      log({ kind: "promotion", title: `${result.promoted} students promoted to ${classLabel(payload.to.classId)}`, detail: `${result.retained} retained · ${result.left} leaving` });
      return result;
    }),

  getIdCardData: (ids) =>
    mockRequest(
      () =>
        ids
          .map(findVisible)
          .filter((s): s is StudentProfile => !!s)
          .map((s) => redact(s))
          .map((s): IdCardData => ({
            id: s.id, name: s.name, className: s.className, section: s.section, roll: s.roll, admissionNo: s.admissionNo,
            dateOfBirth: s.dateOfBirth, bloodGroup: s.bloodGroup, phone: s.phone, emergencyPhone: s.emergencyContactPhone,
            address: s.currentAddress, photoUrl: s.photoUrl,
          })),
      [],
    ),

  exportStudents: async (q) => {
    const rows = page({ ...q, page: 1, pageSize: Number.MAX_SAFE_INTEGER }).rows;
    auditService.logExport({ module: "students", what: "Student list with guardian phone numbers exported", rows: rows.length });
    downloadCsv(
      `students-${new Date().toISOString().slice(0, 10)}`,
      ["Admission No.", "Name", "Class", "Section", "Roll", "Gender", "Guardian", "Guardian Phone", "Attendance %", "Fee Status", "Status"],
      rows.map((r) => [r.admissionNo, r.name, r.className, r.section, r.roll, r.gender, r.guardianName, r.guardianPhone, r.attendancePct, r.feeStatus, r.status]),
    );
  },
};

/** Backup and restore (Settings › Data & Backup). */
export const studentSnapshot = {
  read: () => ({ students, records, schoolActivity, nextSeq: peekSequence(currentSchoolId(), "admission") + 1 }),
  write(data: unknown) {
    const restored = data as { students: typeof students; records: typeof records; schoolActivity: typeof schoolActivity; nextSeq: number };
    students = restored.students;
    schoolActivity = restored.schoolActivity;
    setSequence(currentSchoolId(), "admission", restored.nextSeq - 1);
    records.clear();
    restored.records.forEach((value, key) => records.set(key, value));
  },
};
