/**
 * The Teacher service: every teacher read and write goes through here.
 *
 * Today it is an in-memory store seeded from mocks/teachers.ts, with a
 * simulated network delay and the dev-panel scenarios (services/source.ts).
 * Every mutation changes the store, and all views (list, hub, profile,
 * substitutions, workload) are derived from it on read, so one change shows
 * up everywhere. To move to the backend, replace the bodies here; the hooks
 * and UI stay the same.
 */
import { idTag } from "@/lib/tenancy/ids";
import { resetSequences, seedSequence, peekSequence, nextSequence } from "@/lib/tenancy/sequences";
import { captureSchool, currentSchoolId } from "@/lib/tenancy/context";
import { scopedService } from "@/services/tenantClient";
import { seedProfile } from "@/mocks/schools";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { toMinutes } from "@/lib/attendance";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { DEPARTMENTS, WEEKDAYS, departmentName, weekdayOf } from "@/lib/teachers";
import { STAFF_DAY_START } from "@/lib/timetable/bellDefaults";
import { weekStart } from "@/lib/timetable/week";
import { createTeacherSeed, type PendingCheckin, type ScorePeriod, type SeedLeave, type SeedScores, type SeedSyllabus } from "@/mocks/teachers";
import {
  autoBalanceWorkload,
  calculatePerformance,
  detectConflicts,
  generateEmployeeId,
  generateLogin,
  workloads,
  type AutomationTeacher,
} from "@/services/automationService";
import { emitAccessEvent } from "@/services/accessEvents";
import { schoolNow } from "@/services/clock";
import { currentSubject } from "@/services/accessSession";
import { auditService } from "@/services/auditService";
import { fieldChanges } from "@/lib/audit/changes";
import { emitNotification, resolveNotification } from "@/services/notify";
import { toPeople } from "@/services/outbox";
import { mockRequest, ServiceError } from "@/services/source";
import { stampTenant } from "@/lib/tenancy/guard";
import { academicsVersion, activeSections, classLevel, classNameOf, curriculumOf, operationalSections, resetAcademicsStore, sectionById as academicSection, shortOf, teachingSubjects } from "@/services/academicsStore";
import { behindSections, sectionSyllabus } from "@/services/syllabusStore";
import { getExamFacts, resetExamStore } from "@/services/examService";
import { getTimetableFacts, resetTimetableStore } from "@/services/timetableService";
import type {
  AssignmentBoard,
  AttendanceDaySummary,
  AttendanceHeatRow,
  AttendanceStatus,
  ChangeLog,
  CheckInMethod,
  ClassAssignment,
  DepartmentId,
  Evaluation,
  Feedback,
  LeaveBalance,
  LeaveCalendarDay,
  LeaveInput,
  LeaveOverview,
  LeaveRequest,
  LeaveStatus,
  LiveCheckin,
  LiveStaffRow,
  MarkAttendanceInput,
  PerformanceOverview,
  PersonRef,
  Presence,
  SectionRef,
  SubjectRef,
  SubstitutePlanItem,
  Substitution,
  Teacher,
  TeacherActivity,
  TeacherAttendance,
  TeacherAttendanceQuery,
  TeacherAttendanceResult,
  TeacherFormOptions,
  TeacherInput,
  TeacherListQuery,
  TeacherOverview,
  TeacherPage,
  TeacherPerformanceDetail,
  TeacherProfile,
  TeacherRow,
  TeacherSchedule,
  TeacherStats,
  TeacherTab,
  TeacherTimetable,
  Term,
  TimetableSlot,
  Workload,
} from "@/types/teacher";
import type { SchoolDay } from "@/types/timetable";
import { schoolName } from "@/services/branding";
import { formatDate, formatDateRange } from "@/lib/format";

/* ── Store ────────────────────────────────────────────────────────────── */

interface Store {
  today: string;
  teachers: Teacher[];
  sections: SectionRef[];
  subjects: SubjectRef[];
  cells: ClassAssignment[];
  attendance: TeacherAttendance[];
  /** Arrival time (ms) of check-ins that came in live, for "newest first". */
  arrivals: Map<string, number>;
  pendingCheckins: PendingCheckin[];
  lastLiveCheckin: number;
  reminded: Set<string>;
  leaves: SeedLeave[];
  scores: SeedScores;
  feedback: Feedback[];
  syllabus: SeedSyllabus[];
  changes: ChangeLog[];
  activity: Record<string, TeacherActivity[]>;
  leaveUsedBase: Record<string, { sick: number; casual: number; annual: number }>;
  marksApprovals: number;
  seq: number;
  /** `cells` with their weekly slots from the timetable, rebuilt when the timetable changes. */
  derived?: { stamp: number; cells: ClassAssignment[] };
  /** The academic master version these sections, subjects and cells follow. */
  academics: number;
}

let store: Store | null = null;
tenantState("teachers", { init: () => null as Store | null, save: () => store, load: (s) => (store = s) });

/** How often a waiting teacher "checks in" during the demo. */
export const LIVE_CHECKIN_INTERVAL_MS = 20_000;

/** Sections, subjects and the assignment grid follow the academic master (sections × curriculum). */
function followAcademics(s: Store) {
  const version = academicsVersion();
  if (s.academics === version) return;
  s.academics = version;
  const seats = new Map(s.sections.map((x) => [x.id, x.students]));
  const sections = operationalSections();
  s.sections = sections.map((x) => {
    const short = shortOf(x);
    return { id: x.id, className: x.cls.name, section: x.name, short, label: `Class ${short}`, classOrder: x.cls.level, students: seats.get(x.id) ?? 0 };
  });
  s.subjects = teachingSubjects().map((x) => ({ id: x.id, name: x.shortName, department: (x.departmentId ?? "others") as DepartmentId, periodsPerWeek: curriculumOf(sections[0]?.classId ?? "").find((e) => e.subjectId === x.id)?.periodsPerWeek ?? 4 }));
  const wanted = new Map(sections.flatMap((x) => curriculumOf(x.classId, x.streamId).map((e) => [`${x.id}:${e.subjectId}`, { sectionId: x.id, subjectId: e.subjectId, periodsPerWeek: e.periodsPerWeek }] as const)));
  const kept = s.cells.filter((c) => wanted.has(c.id as `${string}:${string}`));
  for (const c of kept) c.periodsPerWeek = wanted.get(c.id as `${string}:${string}`)!.periodsPerWeek;
  const have = new Set(kept.map((c) => c.id));
  const added: ClassAssignment[] = [...wanted].filter(([id]) => !have.has(id as ClassAssignment["id"])).map(([id, w]) => ({ id: id as ClassAssignment["id"], ...w, teacherId: null, slots: [] }));
  stampTenant<object>(added, currentSchoolId());
  s.cells = [...kept, ...added];
  const live = new Set(s.sections.map((x) => x.id));
  const all = new Set(activeSections().map((x) => x.id));
  for (const t of s.teachers) if (t.classTeacherOf && !live.has(t.classTeacherOf) && !all.has(t.classTeacherOf)) t.classTeacherOf = null;
  s.derived = undefined;
}

function db(): Store {
  if (store) {
    followAcademics(store);
    return store;
  }
  const seed = createTeacherSeed(new Date());
  store = {
    today: isoDay(new Date()),
    teachers: seed.teachers,
    sections: seed.sections,
    subjects: seed.subjects,
    cells: seed.cells,
    attendance: seed.attendance,
    arrivals: new Map(),
    pendingCheckins: seed.pendingCheckins,
    lastLiveCheckin: Date.now(),
    reminded: new Set(),
    leaves: seed.leaves,
    scores: seed.scores,
    feedback: seed.feedback,
    syllabus: seed.syllabus,
    changes: seed.changes,
    activity: seed.activity,
    leaveUsedBase: seed.leaveUsedBase,
    marksApprovals: seed.marksApprovals,
    seq: 1,
    academics: -1,
  };
  followAcademics(store);
  return store;
}

/** Tests: start again from the seed. */
export function resetTeacherStore() {
  store = null;
  resetAcademicsStore();
  resetSequences(currentSchoolId(), "employee");
  // Stores built on the staff data start again too.
  resetTimetableStore();
  resetExamStore();
}

const nextId = (prefix: string) => `${prefix}-${idTag(currentSchoolId())}${Date.now().toString(36)}-${db().seq++}`;

/** The id the next teacher would get, from the school's "employee" sequence. */
function previewEmployeeId() {
  const taken = db().teachers.map((t) => t.employeeId);
  seedSequence(currentSchoolId(), "employee", Number(/-(\d+)$/.exec(generateEmployeeId(taken))?.[1] ?? 1) - 1);
  return generateEmployeeId([`-${peekSequence(currentSchoolId(), "employee")}`]);
}
function takeEmployeeId() {
  const id = previewEmployeeId();
  nextSequence(currentSchoolId(), "employee");
  return id;
}

/** The timetable store owns lessons, bells and substitutions (read lazily). */
const tt = () => getTimetableFacts();

/** Staff day start ("09:00"): check-ins after START + 15 min are late. */
const STAFF_START = toMinutes(STAFF_DAY_START);

const todayIso = () => isoDay(new Date());

/* ── Small lookups ────────────────────────────────────────────────────── */

const teacherById = (id: string) => db().teachers.find((t) => t.id === id);
/** A teaching section, or any academic section (pre-primary class teachers). */
const sectionById = (id: string): SectionRef | undefined => {
  const found = db().sections.find((s) => s.id === id);
  if (found) return found;
  const x = academicSection(id);
  if (!x) return undefined;
  const short = shortOf(x);
  return { id: x.id, className: classNameOf(x.classId), section: x.name, short, label: `Class ${short}`, classOrder: classLevel(x.classId), students: 0 };
};
const subjectById = (id: string) => db().subjects.find((s) => s.id === id);
const activeTeachers = () => db().teachers.filter((t) => t.status === "active");
const ref = (t: Teacher): PersonRef => ({ id: t.id, name: t.fullName, photoUrl: t.photoUrl });

function requireTeacher(id: string): Teacher {
  const t = teacherById(id);
  if (!t) throw new ServiceError("Teacher not found.");
  return t;
}

function automationTeachers(): AutomationTeacher[] {
  return db().teachers.map((t) => ({
    id: t.id,
    name: t.fullName,
    department: t.department,
    maxPeriods: t.maxPeriods,
    dutyPeriods: t.dutyPeriods,
    photoUrl: t.photoUrl,
    active: t.status === "active",
  }));
}

function workloadMap(): Map<string, Workload> {
  return workloads(db().cells, automationTeachers());
}

const approvedLeaveOn = (teacherId: string, date: string) =>
  db().leaves.find((l) => l.teacherId === teacherId && l.status === "approved" && l.from <= date && date <= l.to);

const absentOn = (date: string) =>
  new Set(db().leaves.filter((l) => l.status === "approved" && l.from <= date && date <= l.to).map((l) => l.teacherId));

const attendanceOn = (teacherId: string, date: string) =>
  db().attendance.find((a) => a.teacherId === teacherId && a.date === date);

/** Teaching assignments with their weekly slots from the published timetable. */
function cells(): ClassAssignment[] {
  const s = db();
  const stamp = tt().stamp();
  if (s.derived?.stamp === stamp) return s.derived.cells;
  const slots = tt().slotsByCell();
  const list = s.cells.map((c) => ({ ...c, slots: slots.get(`${c.sectionId}|${c.subjectId}`) ?? [] }));
  s.derived = { stamp, cells: list };
  return list;
}

/** Tell the timetable that who-teaches-what changed (its lessons follow the new teachers). */
function syncTimetable() {
  tt().assignmentsChanged(db().cells.map((c) => ({ sectionId: c.sectionId, subjectId: c.subjectId, teacherId: c.teacherId })));
}

const lessonLabel = (sectionId: string, subjectId: string) => `${sectionById(sectionId)?.short ?? sectionId} ${subjectById(subjectId)?.name ?? ""}`.trim();

/* ── Presence ─────────────────────────────────────────────────────────── */

function presenceOf(t: Teacher, at = schoolNow()): { presence: Presence; label: string; activity: string } {
  if (t.status === "inactive") return { presence: "inactive", label: "Inactive", activity: "Inactive" };
  const date = isoDay(at);
  const leave = approvedLeaveOn(t.id, date);
  if (leave) return { presence: "on-leave", label: "On Leave", activity: `On leave · ${capitalize(leave.type)}` };
  const record = attendanceOn(t.id, date);
  if (!record || record.status === "absent") return { presence: "absent", label: "Not checked in", activity: "Not checked in yet" };
  const period = tt().periodAt(at);
  const now = period ? tt().teacherAt(t.id, date, period.number) : null;
  if (now?.duty) return { presence: "in-class", label: now.duty, activity: now.duty };
  if (now) {
    const short = sectionById(now.sectionId)?.short ?? now.sectionId;
    const subject = subjectById(now.subjectId)?.name ?? "";
    return { presence: "in-class", label: `In Class · ${short} ${subject}`, activity: `${now.covering ? "Covering" : "Teaching"} ${short} · ${subject}` };
  }
  if (record.status === "late") return { presence: "late", label: `Late · ${record.checkIn ?? ""}`, activity: `Checked in ${record.checkIn} (${record.lateMinutes ?? 0} min late)` };
  return { presence: "free", label: "Free period", activity: period ? `Free in P${period.number}` : "Free · between periods" };
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* ── Attendance helpers ───────────────────────────────────────────────── */

function attendancePct(teacherId: string, days = 30): number {
  const since = isoDay(shift(new Date(), { days: -days }));
  const rows = db().attendance.filter((a) => a.teacherId === teacherId && a.date >= since && a.status !== "leave" && a.status !== "holiday");
  if (!rows.length) return 100;
  return Math.round((rows.filter((a) => a.status === "present" || a.status === "late").length / rows.length) * 100);
}

function dayPresentPct(date: string): number | null {
  const rows = db().attendance.filter((a) => a.date === date);
  if (!rows.length) return null;
  const counted = rows.filter((a) => a.status !== "leave");
  return Math.round((counted.filter((a) => a.status === "present" || a.status === "late").length / Math.max(1, counted.length)) * 100);
}

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** In the demo, one waiting teacher checks in every LIVE_CHECKIN_INTERVAL_MS (the last one never does). */
function tickLiveCheckins() {
  const s = db();
  if (s.pendingCheckins.length <= 1) return;
  if (Date.now() - s.lastLiveCheckin < LIVE_CHECKIN_INTERVAL_MS) return;
  const next = s.pendingCheckins.shift();
  if (!next) return;
  s.lastLiveCheckin = Date.now();
  const late = minutesOf(next.checkIn) > STAFF_START + 15;
  const id = `${next.teacherId}-${todayIso()}`;
  s.attendance = s.attendance.filter((a) => a.id !== id);
  s.attendance.push({
    id,
    teacherId: next.teacherId,
    date: todayIso(),
    status: late ? "late" : "present",
    checkIn: next.checkIn,
    checkOut: null,
    method: next.method,
    lateMinutes: late ? minutesOf(next.checkIn) - STAFF_START : undefined,
  });
  s.arrivals.set(id, Date.now());
}

/* ── Leave helpers ────────────────────────────────────────────────────── */

function schoolDays(from: string, to: string): number {
  let n = 0;
  for (let d = parseIsoDay(from); d <= parseIsoDay(to); d = shift(d, { days: 1 })) if (weekdayOf(d) !== null) n++;
  return Math.max(1, n);
}

const LEAVE_TOTALS = { sick: 12, casual: 10, annual: 18 } as const;

function balanceOf(teacherId: string): LeaveBalance {
  const t = requireTeacher(teacherId);
  const base = db().leaveUsedBase[teacherId] ?? { sick: 0, casual: 0, annual: 0 };
  const year = String(new Date().getFullYear());
  const used = { ...base };
  for (const l of db().leaves) {
    if (l.teacherId !== teacherId || l.status !== "approved" || !l.from.startsWith(year)) continue;
    const days = schoolDays(l.from, l.to);
    if (l.type === "sick") used.sick += days;
    else if (l.type === "annual") used.annual += days;
    else used.casual += days;
  }
  return {
    teacherId,
    name: t.fullName,
    photoUrl: t.photoUrl,
    sick: { total: LEAVE_TOTALS.sick, used: Math.min(LEAVE_TOTALS.sick, used.sick) },
    casual: { total: LEAVE_TOTALS.casual, used: Math.min(LEAVE_TOTALS.casual, used.casual) },
    annual: { total: LEAVE_TOTALS.annual, used: Math.min(LEAVE_TOTALS.annual, used.annual) },
  };
}

function remainingFor(teacherId: string, type: SeedLeave["type"]): number {
  const b = balanceOf(teacherId);
  const bucket = type === "sick" ? b.sick : type === "annual" ? b.annual : b.casual;
  return bucket.total - bucket.used;
}

function toLeaveRequest(l: SeedLeave): LeaveRequest {
  const t = teacherById(l.teacherId);
  return {
    id: l.id,
    teacherId: l.teacherId,
    teacherName: t?.fullName ?? "Former teacher",
    photoUrl: t?.photoUrl ?? null,
    type: l.type,
    from: l.from,
    to: l.to,
    days: schoolDays(l.from, l.to),
    reason: l.reason,
    status: l.status,
    appliedAt: l.appliedAt,
    rejectReason: l.rejectReason,
    attachment: l.attachment,
    balance: t ? remainingFor(l.teacherId, l.type) : 0,
  };
}

/** Substitute plan preview for a leave (the timetable picks free colleagues). */
const planFor = (leave: SeedLeave): SubstitutePlanItem[] => tt().planLeave(leave);

/* ── Row building ─────────────────────────────────────────────────────── */

function rowOf(t: Teacher, loads: Map<string, Workload>, at: Date): TeacherRow {
  const classes = Array.from(
    new Set(db().cells.filter((c) => c.teacherId === t.id).map((c) => sectionById(c.sectionId))),
  )
    .filter((x): x is SectionRef => Boolean(x))
    .sort((a, b) => a.classOrder - b.classOrder || a.section.localeCompare(b.section))
    .map((x) => x.short);
  return {
    id: t.id,
    employeeId: t.employeeId,
    name: `${t.title} ${t.fullName}`,
    photoUrl: t.photoUrl,
    department: t.department,
    departmentName: departmentName(t.department),
    subjects: t.subjects,
    classes,
    workload: loads.get(t.id) ?? { used: t.dutyPeriods, limit: t.maxPeriods },
    attendancePct: attendancePct(t.id),
    presence: presenceOf(t, at).presence,
    status: t.status,
    employmentType: t.employmentType,
    phone: t.phone,
    email: t.email,
    joinedOn: t.joinedOn,
  };
}

const TAB_TEST: Record<TeacherTab, (r: TeacherRow) => boolean> = {
  all: () => true,
  present: (r) => r.presence === "in-class" || r.presence === "free" || r.presence === "late",
  "on-leave": (r) => r.presence === "on-leave",
  overloaded: (r) => r.workload.used > r.workload.limit,
  inactive: (r) => r.status === "inactive",
};

function freeIn(teacherId: string, period: number, at: Date): boolean {
  if (weekdayOf(at) === null) return false;
  return !tt().teacherAt(teacherId, isoDay(at), period);
}

function listRows(q: TeacherListQuery): TeacherPage {
  const at = schoolNow();
  const loads = workloadMap();
  const needle = q.q.trim().toLowerCase();
  let rows = db().teachers.map((t) => rowOf(t, loads, at));
  rows = rows.filter(
    (r) =>
      (!needle || `${r.name} ${r.employeeId} ${r.subjects.join(" ")} ${r.departmentName} ${r.classes.join(" ")}`.toLowerCase().includes(needle)) &&
      (!q.department || r.department === q.department) &&
      (!q.subject || r.subjects.includes(q.subject)) &&
      (!q.employment || r.employmentType === q.employment) &&
      (!q.status || r.status === q.status) &&
      (q.freePeriod == null || ((r.presence === "free" || r.presence === "in-class" || r.presence === "late") && freeIn(r.id, q.freePeriod, at))),
  );
  const counts = Object.fromEntries((Object.keys(TAB_TEST) as TeacherTab[]).map((k) => [k, rows.filter(TAB_TEST[k]).length])) as Record<TeacherTab, number>;
  rows = rows.filter(TAB_TEST[q.tab]);
  const dir = q.dir === "desc" ? -1 : 1;
  const sorters: Record<string, (a: TeacherRow, b: TeacherRow) => number> = {
    name: (a, b) => a.name.replace(/^\S+\s/, "").localeCompare(b.name.replace(/^\S+\s/, "")),
    employeeId: (a, b) => a.employeeId.localeCompare(b.employeeId),
    department: (a, b) => a.departmentName.localeCompare(b.departmentName),
    workload: (a, b) => a.workload.used - b.workload.used,
    attendance: (a, b) => a.attendancePct - b.attendancePct,
    joined: (a, b) => a.joinedOn.localeCompare(b.joinedOn),
  };
  const sorter = sorters[q.sort] ?? ((a: TeacherRow, b: TeacherRow) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  rows.sort((a, b) => sorter(a, b) * dir);
  const total = rows.length;
  const start = (q.page - 1) * q.pageSize;
  return { rows: rows.slice(start, start + q.pageSize), total, counts };
}

/** A gentle series ending at `end` (sparklines). */
function series(end: number, seedKey: string, points = 8, spread = 0.12): number[] {
  let h = 0;
  for (const ch of seedKey) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return Array.from({ length: points }, (_, i) => {
    if (i === points - 1) return end;
    const wobble = (((h >> i) & 7) / 7 - 0.5) * spread;
    return Math.max(0, Math.round(end * (0.84 + (i / (points - 1)) * 0.14 + wobble) * 10) / 10);
  });
}

/* ── Overview & stats ─────────────────────────────────────────────────── */

function overview(): TeacherOverview {
  const s = db();
  const at = schoolNow();
  const date = isoDay(at);
  const active = activeTeachers();
  const presences = active.map((t) => presenceOf(t, at).presence);
  const present = presences.filter((p) => p === "in-class" || p === "free" || p === "late").length;
  const onLeave = active.filter((t) => approvedLeaveOn(t.id, date));
  const loads = workloadMap();
  const avg = Math.round(active.reduce((sum, t) => sum + (loads.get(t.id)?.used ?? 0), 0) / Math.max(1, active.length));
  const start = weekStart(at);
  const week = WEEKDAYS.map((label, i) => {
    const iso = isoDay(shift(start, { days: i }));
    const isToday = iso === date;
    const value = iso > date ? null : isToday ? Math.round((present / Math.max(1, active.length - onLeave.length)) * 100) : dayPresentPct(iso);
    return { label, value, today: isToday };
  });
  const recent = Array.from({ length: 10 }, (_, i) => isoDay(shift(at, { days: -(9 - i) })))
    .filter((d) => weekdayOf(parseIsoDay(d)) !== null && d < date)
    .map((d) => db().attendance.filter((a) => a.date === d && (a.status === "present" || a.status === "late")).length);
  const in30 = isoDay(shift(at, { days: 30 }));
  const termStart = isoDay(shift(at, { days: -120 }));
  return {
    total: s.teachers.length,
    newThisTerm: s.teachers.filter((t) => t.joinedOn >= termStart).length,
    present: { count: present, total: active.length, pct: Math.round((present / Math.max(1, active.length)) * 100), trend: [...recent, present] },
    onLeave: { count: onLeave.length, people: onLeave.map(ref) },
    avgWorkload: { value: avg, trend: series(avg, "avg-workload") },
    week,
    departments: DEPARTMENTS.map((d) => {
      const people = s.teachers.filter((t) => t.department === d.id);
      return { id: d.id, name: d.short, count: people.length, people: people.slice(0, 4).map(ref) };
    }),
    pending: {
      leaveRequests: s.leaves.filter((l) => l.status === "pending").length,
      marksApprovals: s.marksApprovals,
      documentsExpiring: s.teachers.flatMap((t) => t.documents).filter((d) => d.expiresOn && d.expiresOn >= date && d.expiresOn <= in30).length,
      timetableConflicts: detectConflicts(cells()).length,
    },
  };
}

function stats(): TeacherStats {
  const s = db();
  const yearStart = `${new Date().getFullYear()}-01-01`;
  const in45 = isoDay(shift(new Date(), { days: 45 }));
  const today = todayIso();
  const count = (fn: (t: Teacher) => boolean) => s.teachers.filter(fn).length;
  const fullTime = count((t) => t.employmentType === "full-time" && t.status === "active");
  const partTime = count((t) => t.employmentType !== "full-time" && t.status === "active");
  const newThisYear = count((t) => t.joinedOn >= yearStart);
  const expiring = count((t) => Boolean(t.contract.endDate && t.contract.endDate >= today && t.contract.endDate <= in45));
  return {
    total: s.teachers.length,
    departments: DEPARTMENTS.length,
    fullTime: { value: fullTime, trend: series(fullTime, "ft") },
    partTime: { value: partTime, trend: series(partTime, "pt") },
    newThisYear: { value: newThisYear, trend: series(newThisYear, "new", 8, 0.4) },
    contractsExpiring: { value: expiring, trend: series(Math.max(expiring, 1), "exp", 8, 0.5) },
  };
}

/** Five people for the hub's Live Staff Status: one of each state first. */
function liveStaff(): LiveStaffRow[] {
  const at = schoolNow();
  const rows = activeTeachers().map((t) => ({ ...ref(t), name: `${t.title} ${t.fullName}`, ...presenceOf(t, at) }));
  const order: Presence[] = ["in-class", "free", "on-leave", "late", "in-class", "absent"];
  const picked: typeof rows = [];
  for (const p of order) {
    const next = rows.find((r) => r.presence === p && !picked.includes(r));
    if (next) picked.push(next);
    if (picked.length === 5) break;
  }
  for (const r of rows) {
    if (picked.length >= 5) break;
    if (!picked.includes(r)) picked.push(r);
  }
  return picked.map(({ id, name, photoUrl, presence, activity }) => ({ id, name, photoUrl, presence, activity }));
}

/* ── Profile ──────────────────────────────────────────────────────────── */

/** A teacher added this session has no results or feedback yet. */
const NEW_TEACHER_SCORES = { results: 0, attendance: 100, syllabus: 0, feedback: 0, punctuality: 100, activities: 0 };

/**
 * A teacher's scores for a period. Term 1's "results" is the pass rate of their
 * classes in their subjects in the published First Terminal (exam store); the
 * year averages it with Term 2. Other parts come from the seed.
 */
function scoresOf(period: ScorePeriod, teacherId: string): Evaluation["scores"] | undefined {
  const base = db().scores[period][teacherId];
  if (!base || (period !== "term1" && period !== "year")) return base;
  const pass = getExamFacts().teacherPassRate(teacherId);
  if (pass === null) return base;
  const term2 = db().scores.term2[teacherId]?.results ?? pass;
  return { ...base, results: Math.round(period === "term1" ? pass : (pass + term2) / 2) };
}

function evaluation(t: Teacher, term: ScorePeriod): Evaluation {
  const scores = scoresOf(term, t.id) ?? scoresOf("term1", t.id) ?? NEW_TEACHER_SCORES;
  const { overall, grade } = calculatePerformance(scores);
  const strongest = (["results", "attendance", "syllabus"] as const).reduce((best, k) => (scores[k] > scores[best] ? k : best), "results" as "results" | "attendance" | "syllabus");
  const subject = t.subjects[0] ?? departmentName(t.department);
  return {
    teacherId: t.id,
    name: t.fullName,
    photoUrl: t.photoUrl,
    department: t.department,
    subject,
    term: term === "lastYear" ? "year" : term,
    scores,
    overall,
    grade,
    trend: series(overall, `${t.id}-${term}`, 6, 0.08),
    note:
      overall >= 4.5
        ? `Consistently strong performance in ${subject}. Consider adding more interactive activities.`
        : scores.syllabus < 75
          ? `Syllabus is behind plan (${scores.syllabus}%). A short catch-up plan for the next four weeks is suggested.`
          : `Solid ${strongest === "results" ? "student results" : strongest}; parent feedback (${scores.feedback}/5) has room to grow.`,
  };
}

function profile(id: string): TeacherProfile | null {
  const t = teacherById(id);
  if (!t) return null;
  const s = db();
  const at = schoolNow();
  const loads = workloadMap();
  const own = cells().filter((c) => c.teacherId === t.id);
  const { presence, label } = presenceOf(t, at);
  const days = Array.from({ length: 28 }, (_, i) => isoDay(shift(weekStart(at), { days: i - 21 })));
  const pct = attendancePct(t.id);
  const term1 = evaluation(t, "term1");
  const term2 = evaluation(t, "term2");
  return {
    teacher: structuredClone(t),
    presence,
    presenceLabel: label,
    workload: loads.get(t.id) ?? { used: t.dutyPeriods, limit: t.maxPeriods },
    workloadByDay: WEEKDAYS.map((day, i) => ({ day, used: own.reduce((n, c) => n + c.slots.filter((x) => x.day === i).length, 0), limit: tt().periodsOfDay(i as SchoolDay).length })),
    attendancePct: pct,
    rating: term1.scores.feedback,
    assignments: own
      .map((c) => {
        const section = sectionById(c.sectionId);
        return {
          sectionId: c.sectionId,
          sectionShort: section?.short ?? c.sectionId,
          subjectId: c.subjectId,
          subjectName: t.subjects[0] && subjectById(c.subjectId)?.department === t.department ? t.subjects[0] : subjectById(c.subjectId)?.name ?? "",
          periodsPerWeek: c.periodsPerWeek,
          students: section?.students ?? 0,
          isClassTeacher: t.classTeacherOf === c.sectionId,
        };
      })
      .sort((a, b) => a.sectionShort.localeCompare(b.sectionShort, undefined, { numeric: true })),
    // The same figures as Academics › Syllabus; subjects without chapters are left out.
    syllabus: own.flatMap((c) => {
      const row = sectionSyllabus(c.sectionId, c.subjectId);
      return row ? [{ sectionId: c.sectionId, subjectId: c.subjectId, sectionShort: sectionById(c.sectionId)?.short ?? "", subjectName: subjectById(c.subjectId)?.name ?? "", percent: row.actual, expected: row.expected }] : [];
    }),
    activity: s.activity[t.id] ?? [],
    attendanceMonth: {
      pct,
      delta: Math.round((pct - attendancePct(t.id, 60)) * 10) / 10,
      days: days.map((date) => {
        if (date > isoDay(at)) return { date, status: null };
        if (weekdayOf(parseIsoDay(date)) === null) return { date, status: "holiday" as AttendanceStatus };
        return { date, status: attendanceOn(t.id, date)?.status ?? null };
      }),
    },
    performance: {
      score: term1.overall,
      delta: Math.round((term1.overall - term2.overall) * 10) / 10,
      metrics: [
        { label: "Results", value: term1.scores.results },
        { label: "Syllabus", value: term1.scores.syllabus },
        { label: "Attendance", value: term1.scores.attendance },
        { label: "Feedback", value: Math.round(term1.scores.feedback * 20) },
      ],
    },
  };
}

function schedule(id: string, date: string): TeacherSchedule {
  const t = requireTeacher(id);
  const onLeave = Boolean(approvedLeaveOn(t.id, date));
  if (weekdayOf(parseIsoDay(date)) === null) return { date, onLeave, slots: [] };
  const slots = tt()
    .teacherDay(t.id, date)
    .map(({ period, own, replaced, covering, event, duty }): TimetableSlot => {
      if (duty) return { period, kind: "class", label: duty };
      if (covering) return { period, kind: "substitution", label: lessonLabel(covering.sectionId, covering.subjectId), ...covering };
      if (own && (onLeave || replaced?.type === "substitution")) return { period, kind: "leave", label: lessonLabel(own.sectionId, own.subjectId), ...own, coveredBy: replaced?.by ?? null };
      if (own && replaced) return { period, kind: "free", label: `${lessonLabel(own.sectionId, own.subjectId)} · Cancelled` };
      if (own) return { period, kind: "class", label: lessonLabel(own.sectionId, own.subjectId), ...own };
      return { period, kind: "free", label: event?.name ?? "Free" };
    });
  return { date, onLeave, slots };
}

function timetable(id: string): TeacherTimetable {
  requireTeacher(id);
  const week = tt().weekOf(id);
  return {
    days: WEEKDAYS.map((day, d) => ({
      day,
      slots: tt()
        .periodsOfDay(d as SchoolDay)
        .map((period): TimetableSlot => {
          const l = week.find((x) => x.day === d && x.period === period.number);
          return l
            ? { period, kind: "class", label: lessonLabel(l.sectionId, l.subjectId), sectionId: l.sectionId, subjectId: l.subjectId }
            : { period, kind: "free", label: "Free" };
        }),
    })),
  };
}

/* ── Attendance views ─────────────────────────────────────────────────── */

function daySummary(date: string): AttendanceDaySummary {
  const s = db();
  const active = activeTeachers();
  const rows = active.map((t) => ({ t, rec: attendanceOn(t.id, date), leave: approvedLeaveOn(t.id, date) }));
  const methods = new Map<CheckInMethod, number>();
  for (const r of rows) if (r.rec?.method && (r.rec.status === "present" || r.rec.status === "late")) methods.set(r.rec.method, (methods.get(r.rec.method) ?? 0) + 1);
  const pending = rows.filter((r) => !r.leave && (!r.rec || r.rec.status === "absent"));
  return {
    date,
    present: rows.filter((r) => r.rec?.status === "present" || r.rec?.status === "late").length,
    late: rows.filter((r) => r.rec?.status === "late").length,
    onLeave: rows.filter((r) => r.leave).length,
    notCheckedIn: pending.length,
    total: active.length,
    methods: (["biometric", "app-geo", "wifi", "qr", "manual"] as CheckInMethod[]).map((method) => ({ method, count: methods.get(method) ?? 0 })),
    pending: pending.map(({ t }) => ({ ...ref(t), reminded: s.reminded.has(`${t.id}|${date}`) })),
  };
}

function heatmap(month: string, teacherId?: string): AttendanceHeatRow[] {
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const today = todayIso();
  const teachers = (teacherId ? db().teachers.filter((t) => t.id === teacherId) : activeTeachers());
  return teachers.map((t) => ({
    teacherId: t.id,
    name: t.fullName,
    photoUrl: t.photoUrl,
    days: Array.from({ length: daysInMonth }, (_, i) => {
      const date = `${month}-${String(i + 1).padStart(2, "0")}`;
      if (weekdayOf(parseIsoDay(date)) === null) return { date, status: "holiday" as AttendanceStatus };
      if (date > today) return { date, status: null };
      return { date, status: attendanceOn(t.id, date)?.status ?? null };
    }),
  }));
}

function liveCheckins(date: string): LiveCheckin[] {
  if (date === todayIso()) tickLiveCheckins();
  const s = db();
  return s.attendance
    .filter((a) => a.date === date && (a.status === "present" || a.status === "late") && a.checkIn)
    .map((a) => {
      const t = teacherById(a.teacherId);
      const hours = a.checkIn && a.checkOut ? Math.round(((minutesOf(a.checkOut) - minutesOf(a.checkIn)) / 60) * 10) / 10 : null;
      const arrival = s.arrivals.get(a.id);
      return {
        id: a.id,
        teacherId: a.teacherId,
        name: t?.fullName ?? "",
        photoUrl: t?.photoUrl ?? null,
        checkIn: a.checkIn ?? "",
        checkOut: a.checkOut,
        method: a.method ?? "manual",
        status: a.status === "late" ? ("late" as const) : ("on-time" as const),
        lateMinutes: a.lateMinutes ?? 0,
        hours,
        at: new Date(arrival ?? parseIsoDay(date).getTime() + minutesOf(a.checkIn ?? STAFF_DAY_START) * 60_000).toISOString(),
      };
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}

/* ── Performance views ────────────────────────────────────────────────── */

function performance(term: Term): PerformanceOverview {
  const s = db();
  const active = activeTeachers();
  const evals = active.map((t) => evaluation(t, term)).sort((a, b) => b.overall - a.overall);
  // Term 2 is compared with Term 1; Term 1 and the whole year with last year.
  const prev: ScorePeriod = term === "term2" ? "term1" : "lastYear";
  const avg = (list: number[]) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
  const avgOf = (t: ScorePeriod, k: keyof Evaluation["scores"]) => avg(active.map((x) => scoresOf(t, x.id)?.[k] ?? 0));
  const score = avg(evals.map((e) => e.overall));
  const prevScore = avg(active.map((t) => evaluation(t, prev).overall));
  const fmtDelta = (v: number, unit = "") => `${v >= 0 ? "+" : ""}${Math.round(v * 10) / 10}${unit}`;
  const syllabus = avgOf(term, "syllabus");
  // Term 1 (and the year) use the exam store's real pass rates; other periods are estimated from the seed score.
  const passOf = (t: ScorePeriod) => Math.min(99, Math.round(avgOf(t, "results") + (t === "term1" || t === "year" ? 0 : 12)));
  const pass = passOf(term);
  const satisfaction = avgOf(term, "feedback");
  return {
    term,
    stats: [
      { key: "score", label: "Avg. Score", value: `${score.toFixed(1)}/5`, delta: fmtDelta(score - prevScore), trend: series(score, `score-${term}`) },
      { key: "syllabus", label: "Syllabus Completion", value: `${Math.round(syllabus)}%`, delta: fmtDelta(syllabus - avgOf(prev, "syllabus"), "%"), trend: series(syllabus, `syl-${term}`) },
      { key: "pass", label: "Student Pass Rate", value: `${pass}%`, delta: fmtDelta(pass - passOf(prev), "%"), trend: series(pass, `pass-${term}`) },
      { key: "satisfaction", label: "Parent Satisfaction", value: `${satisfaction.toFixed(1)}/5`, delta: fmtDelta(satisfaction - avgOf(prev, "feedback")), trend: series(satisfaction, `sat-${term}`) },
    ],
    top: evals.slice(0, 3),
    breakdown: [
      { axis: "Results", value: Math.round(avgOf(term, "results")) },
      { axis: "Attendance", value: Math.round(avgOf(term, "attendance")) },
      { axis: "Syllabus", value: Math.round(syllabus) },
      { axis: "Feedback", value: Math.round(satisfaction * 20) },
      { axis: "Punctuality", value: Math.round(avgOf(term, "punctuality")) },
      { axis: "Activities", value: Math.round(avgOf(term, "activities")) },
    ],
    scorecards: evals,
    departments: DEPARTMENTS.filter((d) => d.id !== "others").map((d) => {
      const people = active.filter((t) => t.department === d.id);
      const pct = (t: ScorePeriod) => Math.round(avg(people.map((p) => (evaluation(p, t).overall / 5) * 100)));
      return { department: d.short, thisTerm: pct(term), lastTerm: pct(prev) };
    }),
    feedback: [...s.feedback].sort((a, b) => b.rating - a.rating || b.date.localeCompare(a.date)).slice(0, 6),
  };
}

/* ── Writes ───────────────────────────────────────────────────────────── */

/** Simulated network delay + dev scenario (Slow / Error), then the change. */
async function write<T>(change: () => T): Promise<T> {
  const here = captureSchool();
  await mockRequest(() => null, null);
  return here(change);
}

/**
 * Gives a section its class teacher (Academics). The teacher record is the only
 * copy, so the teacher profile and the class pages can't disagree.
 */
export function setClassTeacher(sectionId: string, teacherId: string | null): { before: string | null; after: string | null } {
  const s = db();
  const previous = s.teachers.find((t) => t.classTeacherOf === sectionId) ?? null;
  const next = teacherId ? requireTeacher(teacherId) : null;
  if (previous?.id === next?.id) return { before: previous?.fullName ?? null, after: next?.fullName ?? null };
  const short = sectionById(sectionId)?.short ?? sectionId;
  if (previous) {
    previous.classTeacherOf = null;
    logChange(previous.id, `No longer class teacher of ${short}`);
  }
  if (next) {
    next.classTeacherOf = sectionId;
    logChange(next.id, `Class teacher of ${short}`);
  }
  s.derived = undefined;
  emitAccessEvent({ type: "class-teachers-changed" });
  return { before: previous?.fullName ?? null, after: next?.fullName ?? null };
}

function logChange(teacherId: string, summary: string, by: string = seedProfile().principal.name) {
  db().changes.unshift({ id: nextId("ch"), teacherId, summary, by, at: new Date().toISOString() });
}

const FIELD_LABELS: Partial<Record<keyof TeacherInput, string>> = {
  phone: "Phone number",
  email: "Email",
  address: "Address",
  photoUrl: "Profile picture",
  department: "Department",
  subjects: "Subjects",
  designation: "Designation",
  basicSalary: "Salary",
  employmentType: "Employment type",
  qualifications: "Qualifications",
  dateOfBirth: "Date of birth",
  citizenshipNo: "Citizenship number",
};

function applyInput(t: Teacher, input: TeacherInput) {
  Object.assign(t, {
    title: input.title,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    fullName: `${input.firstName.trim()} ${input.lastName.trim()}`,
    gender: input.gender,
    dateOfBirth: input.dateOfBirth,
    phone: input.phone,
    email: input.email,
    address: input.address,
    citizenshipNo: input.citizenshipNo,
    bloodGroup: input.bloodGroup,
    photoUrl: input.photoUrl,
    department: input.department,
    designation: input.designation,
    subjects: input.subjects,
    qualifications: input.qualifications,
    experience: input.experience,
    experienceYears: input.experienceYears,
    classTeacherOf: input.classTeacherOf,
    employmentType: input.employmentType,
    joinedOn: input.joinedOn,
    contract: { type: input.employmentType, startDate: input.joinedOn, endDate: input.contractEnd },
    salary: { ...t.salary, basic: input.basicSalary, allowances: input.allowances, bankName: input.bankName, accountNo: input.accountNo, panNo: input.panNo },
  });
}

/** Puts the teacher on the chosen sections (their department's subject) where the slot is free. */
function assignSections(t: Teacher, sectionIds: string[]) {
  const s = db();
  const subject = s.subjects.find((x) => x.department === t.department);
  if (!subject) return;
  for (const cell of s.cells) {
    if (cell.subjectId !== subject.id) continue;
    const wanted = sectionIds.includes(cell.sectionId);
    if (wanted && !cell.teacherId) cell.teacherId = t.id;
    if (!wanted && cell.teacherId === t.id) cell.teacherId = null;
  }
}

/** Input view of an existing teacher (edit form defaults). */
export function teacherToInput(t: Teacher, cells: ClassAssignment[] = db().cells): TeacherInput {
  return {
    title: t.title,
    firstName: t.firstName,
    lastName: t.lastName,
    gender: t.gender,
    dateOfBirth: t.dateOfBirth,
    phone: t.phone,
    email: t.email,
    address: t.address,
    citizenshipNo: t.citizenshipNo,
    bloodGroup: t.bloodGroup,
    photoUrl: t.photoUrl,
    department: t.department,
    designation: t.designation,
    subjects: t.subjects,
    qualifications: t.qualifications,
    experience: t.experience,
    experienceYears: t.experienceYears,
    sectionIds: cells.filter((c) => c.teacherId === t.id).map((c) => c.sectionId),
    classTeacherOf: t.classTeacherOf,
    employmentType: t.employmentType,
    joinedOn: t.joinedOn,
    contractEnd: t.contract.endDate,
    basicSalary: t.salary.basic,
    allowances: t.salary.allowances,
    bankName: t.salary.bankName ?? "",
    accountNo: t.salary.accountNo ?? "",
    panNo: t.salary.panNo ?? "",
    loginEmail: t.login.email,
    sendLoginDetails: false,
  };
}

/* ── Facts for the AI service (mock) ──────────────────────────────────── */

/** Read-only facts the mock AI turns into insights. Not for UI use. */
export function getAutomationFacts() {
  const s = db();
  const at = schoolNow();
  const date = isoDay(at);
  const loads = workloadMap();
  const active = activeTeachers();
  const openSubs = tt().substitutions(date).filter((x) => !x.substituteId);
  const behind = behindSections()
    .sort((a, b) => a.actual - a.expected - (b.actual - b.expected))
    .map((row) => ({ row, cell: s.cells.find((c) => c.sectionId === row.sectionId && c.subjectId === row.subjectId) }))
    .find((x) => x.cell?.teacherId);
  const overloaded = active
    .map((t) => ({ t, w: loads.get(t.id) ?? { used: 0, limit: t.maxPeriods } }))
    .filter((x) => x.w.used > x.w.limit)
    .sort((a, b) => b.w.used - a.w.used);
  const avgLoad = Math.round(active.reduce((n, t) => n + (loads.get(t.id)?.used ?? 0), 0) / Math.max(1, active.length));
  const monthStart = `${date.slice(0, 7)}-01`;
  const lateCounts = new Map<string, number>();
  for (const a of s.attendance) if (a.status === "late" && a.date >= monthStart) lateCounts.set(a.teacherId, (lateCounts.get(a.teacherId) ?? 0) + 1);
  const lateTop = [...lateCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  const fridays = s.attendance.filter((a) => parseIsoDay(a.date).getDay() === 5);
  const others = s.attendance.filter((a) => parseIsoDay(a.date).getDay() !== 5 && parseIsoDay(a.date).getDay() !== 0);
  const rate = (rows: TeacherAttendance[]) => rows.filter((a) => a.status === "present" || a.status === "late").length / Math.max(1, rows.filter((a) => a.status !== "leave").length);
  return {
    date,
    onLeaveToday: active.filter((t) => approvedLeaveOn(t.id, date)).map((t) => ({ id: t.id, name: `${t.title} ${t.fullName}`, department: t.department })),
    openSubstitutions: openSubs.map((x) => ({ ...x })),
    freeFor: (sub: Substitution) => {
      const id = tt().bestSubstitute(sub.id);
      const t = id ? teacherById(id) : undefined;
      return t ? { id: t.id, name: `${t.title} ${t.fullName}` } : null;
    },
    syllabusBehind: behind?.cell
      ? {
          section: sectionById(behind.cell.sectionId)?.className ?? "",
          subject: subjectById(behind.cell.subjectId)?.name ?? "",
          gap: behind.row.expected - behind.row.actual,
          teacherId: behind.cell.teacherId ?? "",
          teacherName: teacherById(behind.cell.teacherId ?? "")?.fullName ?? "",
        }
      : null,
    overloaded: overloaded.map(({ t, w }) => ({ id: t.id, name: `${t.title} ${t.fullName}`, used: w.used, limit: w.limit })),
    avgLoad,
    balanceSuggestions: autoBalanceWorkload(cells(), automationTeachers(), s.sections, s.subjects),
    lateTop: lateTop ? { id: lateTop[0], name: `${teacherById(lateTop[0])?.title} ${teacherById(lateTop[0])?.fullName}`, count: lateTop[1], photoUrl: teacherById(lateTop[0])?.photoUrl ?? null } : null,
    fridayDrop: Math.round((rate(others) - rate(fridays)) * 100),
    topDepartment: DEPARTMENTS.map((d) => ({ d, rate: rate(s.attendance.filter((a) => a.date >= isoDay(weekStart(at)) && teacherById(a.teacherId)?.department === d.id)) }))
      .sort((a, b) => b.rate - a.rate)[0],
    teacher: (id: string) => {
      const t = teacherById(id);
      return t ? { teacher: t, profile: profile(id), evaluation: evaluation(t, "term1") } : null;
    },
    evaluations: (term: Term) => active.map((t) => evaluation(t, term)),
  };
}

export type AutomationFacts = ReturnType<typeof getAutomationFacts>;

/**
 * Read-only staff facts other modules build on (Attendance: class teachers,
 * "Teachers Present"). Synchronous; callers wrap their own request.
 */
export function getStaffFacts() {
  return {
    classTeacherOf: (sectionId: string) => {
      const t = db().teachers.find((x) => x.classTeacherOf === sectionId && x.status === "active");
      return t ? { id: t.id, name: `${t.title} ${t.fullName}`, photoUrl: t.photoUrl } : null;
    },
    teacher: (id: string) => {
      const t = teacherById(id);
      return t ? { id: t.id, name: `${t.title} ${t.fullName}`, photoUrl: t.photoUrl } : null;
    },
    daySummary: (date: string) => daySummary(date),
    presentPct: (date: string) => dayPresentPct(date),
    /** What the timetable is built from: staff, classes, subjects, who teaches what, approved leave. */
    timetableInput: () => {
      const st = db();
      return {
        teachers: st.teachers.map((t) => ({
          id: t.id,
          name: `${t.title} ${t.fullName}`,
          fullName: t.fullName,
          photoUrl: t.photoUrl,
          department: t.department as string,
          maxPerWeek: t.maxPeriods,
          active: t.status === "active",
          partTime: t.employmentType === "part-time",
          classTeacherOf: t.classTeacherOf,
        })),
        sections: st.sections.map((x) => ({ id: x.id, classId: x.id.slice(0, x.id.lastIndexOf("-")), name: x.label, grade: x.classOrder, short: x.short, className: x.className, section: x.section })),
        subjects: st.subjects.map((x) => ({ id: x.id, name: x.name, department: x.department as string, periodsPerWeek: x.periodsPerWeek })),
        assignments: st.cells.map((c) => ({ sectionId: c.sectionId, subjectId: c.subjectId, teacherId: c.teacherId, periodsPerWeek: c.periodsPerWeek })),
        approvedLeaves: st.leaves.filter((l) => l.status === "approved").map((l) => ({ id: l.id, teacherId: l.teacherId, from: l.from, to: l.to, type: l.type })),
      };
    },
  };
}

/** Read-only staff records for Reports. Not for UI use. */
export function getStaffReportFacts() {
  const s = db();
  const loads = workloadMap();
  return {
    today: s.today,
    teachers: () => s.teachers,
    active: activeTeachers,
    teacher: (id: string) => teacherById(id) ?? null,
    sections: s.sections,
    subjects: s.subjects,
    assignments: () => s.cells,
    /** Check-in records (the last few weeks). */
    attendance: () => s.attendance,
    leaves: () => s.leaves,
    workload: (id: string) => loads.get(id) ?? { used: 0, limit: 0 },
    attendancePct,
    daySummary,
    onLeave: approvedLeaveOn,
  };
}

export type StaffReportFacts = ReturnType<typeof getStaffReportFacts>;

/* ── Public API ───────────────────────────────────────────────────────── */

const EMPTY_OVERVIEW: TeacherOverview = {
  total: 0,
  newThisTerm: 0,
  present: { count: 0, total: 0, pct: 0, trend: [] },
  onLeave: { count: 0, people: [] },
  avgWorkload: { value: 0, trend: [] },
  week: [],
  departments: [],
  pending: { leaveRequests: 0, marksApprovals: 0, documentsExpiring: 0, timetableConflicts: 0 },
};

const EMPTY_COUNTS: Record<TeacherTab, number> = { all: 0, present: 0, "on-leave": 0, overloaded: 0, inactive: 0 };

export const teacherService = scopedService({
  /* Reads */
  getTeacherOverview: () => mockRequest(overview, EMPTY_OVERVIEW),
  getLiveStaffStatus: () => mockRequest(liveStaff, []),
  getTeachers: (q: TeacherListQuery) => mockRequest(() => listRows(q), { rows: [], total: 0, counts: EMPTY_COUNTS }),
  getTeacherStats: () => mockRequest(stats, null),
  getTeacherById: (id: string) => mockRequest(() => profile(id), null),
  getTeacherFormOptions: (): Promise<TeacherFormOptions> =>
    mockRequest(
      () => ({ sections: db().sections, subjects: db().subjects, nextEmployeeId: previewEmployeeId() }),
      { sections: [], subjects: [], nextEmployeeId: "" },
    ),
  getTeacherInput: (id: string) => mockRequest(() => (teacherById(id) ? teacherToInput(requireTeacher(id)) : null), null),
  getTeacherSchedule: (id: string, date: string) => mockRequest(() => schedule(id, date), { date, onLeave: false, slots: [] }),
  getTeacherAttendance: (params: TeacherAttendanceQuery): Promise<TeacherAttendanceResult> =>
    mockRequest(
      () => {
        const date = params.date ?? todayIso();
        const month = params.month ?? date.slice(0, 7);
        return {
          summary: daySummary(date),
          heatmap: heatmap(month, params.teacherId),
          records: params.teacherId ? db().attendance.filter((a) => a.teacherId === params.teacherId && a.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date)) : [],
        };
      },
      {
        summary: { date: params.date ?? "", present: 0, late: 0, onLeave: 0, notCheckedIn: 0, total: 0, methods: [], pending: [] },
        heatmap: [],
        records: [],
      },
    ),
  getLiveCheckins: (date: string) => mockRequest(() => liveCheckins(date), []),
  getAssignments: (): Promise<AssignmentBoard> =>
    mockRequest(
      () => ({
        sections: db().sections,
        subjects: db().subjects,
        cells: structuredClone(cells()),
        teachers: activeTeachers().map((t) => ({
          id: t.id,
          name: t.fullName,
          photoUrl: t.photoUrl,
          department: t.department,
          subjectLabel: departmentName(t.department),
          maxPeriods: t.maxPeriods,
          dutyPeriods: t.dutyPeriods,
        })),
      }),
      { sections: [], subjects: [], cells: [], teachers: [] },
    ),
  getLeaveRequests: (filter: { status?: LeaveStatus; teacherId?: string } = {}) =>
    mockRequest(
      () =>
        db()
          .leaves.filter((l) => (!filter.status || l.status === filter.status) && (!filter.teacherId || l.teacherId === filter.teacherId))
          .sort((a, b) => (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1) || b.appliedAt.localeCompare(a.appliedAt))
          .map(toLeaveRequest),
      [],
    ),
  getLeaveOverview: (): Promise<LeaveOverview | null> =>
    mockRequest(() => {
      const date = todayIso();
      const onLeave = activeTeachers().filter((t) => approvedLeaveOn(t.id, date));
      const lastWeek = absentOn(isoDay(shift(new Date(), { days: -7 }))).size;
      const subs = (d: string) => tt().substitutions(d).length;
      const balances = activeTeachers().map((t) => balanceOf(t.id));
      const left = balances.map((b) => b.sick.total - b.sick.used + (b.casual.total - b.casual.used) + (b.annual.total - b.annual.used));
      const avgLeft = Math.round(left.reduce((a, b) => a + b, 0) / Math.max(1, left.length) / 3);
      const months = Array.from({ length: 12 }, (_, i) => shift(new Date(new Date().getFullYear(), new Date().getMonth(), 15), { days: -30 * (11 - i) }));
      return {
        pending: db().leaves.filter((l) => l.status === "pending").length,
        onLeaveToday: { count: onLeave.length, deltaVsLastWeek: onLeave.length - lastWeek, people: onLeave.map(ref) },
        substitutionsToday: { count: subs(date), deltaVsYesterday: subs(date) - subs(isoDay(shift(new Date(), { days: -1 }))), trend: series(Math.max(subs(date), 1), "subs", 10, 0.5) },
        balanceAvg: { days: avgLeft, deltaVsLastMonth: 1, usedPct: Math.round(100 - (avgLeft / 13.3) * 100) },
        trend: months.map((m) => {
          const key = isoDay(m).slice(0, 7);
          const regular = db().leaves.filter((l) => l.status === "approved" && l.from.startsWith(key)).reduce((n, l) => n + schoolDays(l.from, l.to), 0);
          return { label: formatDate(m, { style: "month" }), regular, vacation: [5, 9].includes(m.getMonth()) };
        }),
      };
    }, null),
  getLeaveBalances: () => mockRequest(() => activeTeachers().map((t) => balanceOf(t.id)), []),
  getLeaveCalendar: (month: string): Promise<LeaveCalendarDay[]> =>
    mockRequest(() => {
      const [y, m] = month.split("-").map(Number);
      return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => {
        const date = `${month}-${String(i + 1).padStart(2, "0")}`;
        return { date, people: activeTeachers().filter((t) => approvedLeaveOn(t.id, date)).map(ref) };
      }).filter((d) => d.people.length > 0);
    }, []),
  getSubstitutePlan: (leaveId: string) =>
    mockRequest(() => {
      const leave = db().leaves.find((l) => l.id === leaveId);
      return leave ? planFor(leave) : [];
    }, []),
  getSubstitutions: (date: string) =>
    mockRequest(() => tt().substitutions(date), []),
  getPerformance: (term: Term) => mockRequest(() => performance(term), null),
  getTeacherPerformance: (id: string): Promise<TeacherPerformanceDetail | null> =>
    mockRequest(() => {
      const t = teacherById(id);
      if (!t) return null;
      return {
        terms: { term1: evaluation(t, "term1"), term2: evaluation(t, "term2"), year: evaluation(t, "year") },
        feedback: db().feedback.filter((f) => f.teacherId === id),
      };
    }, null),
  getTeacherTimetable: (id: string) => mockRequest(() => (teacherById(id) ? timetable(id) : null), null),
  getLeaveBalance: (id: string) => mockRequest(() => (teacherById(id) ? balanceOf(id) : null), null),
  getTeacherChangeHistory: (id: string) =>
    mockRequest(() => db().changes.filter((c) => c.teacherId === id).sort((a, b) => b.at.localeCompare(a.at)), []),

  /* Writes */
  createTeacher: (input: TeacherInput) =>
    write(() => {
      const s = db();
      const id = nextId("t");
      const employeeId = takeEmployeeId();
      const taken = s.teachers.map((t) => t.login.email.toLowerCase());
      const wanted = input.loginEmail.trim().toLowerCase();
      const login = wanted && !taken.includes(wanted) ? wanted : generateLogin(input, taken).email;
      const teacher: Teacher = {
        id,
        schoolId: currentSchoolId(),
        employeeId,
        title: input.title,
        firstName: "",
        lastName: "",
        fullName: "",
        gender: input.gender,
        dateOfBirth: "",
        phone: "",
        email: "",
        address: "",
        citizenshipNo: "",
        bloodGroup: "",
        photoUrl: null,
        department: input.department,
        designation: "Teacher",
        subjects: [],
        employmentType: input.employmentType,
        status: "active",
        joinedOn: input.joinedOn,
        experienceYears: 0,
        qualifications: [],
        experience: [],
        contract: { type: input.employmentType, startDate: input.joinedOn, endDate: input.contractEnd },
        salary: { basic: 0, allowances: 0 },
        maxPeriods: 30,
        dutyPeriods: 4,
        classTeacherOf: null,
        login: { email: login, role: "Teacher", hasLogin: true, lastLogin: null },
        documents: [],
      };
      applyInput(teacher, input);
      s.teachers.push(teacher);
      assignSections(teacher, input.sectionIds);
      syncTimetable();
      s.activity[id] = [{ id: nextId("ac"), message: `Joined ${schoolName()}`, at: new Date().toISOString() }];
      logChange(id, "Profile created");
      emitAccessEvent({ type: "teacher-added", teacherId: id, send: input.sendLoginDetails });
      return structuredClone(teacher);
    }),
  updateTeacher: (id: string, input: TeacherInput) =>
    write(() => {
      const t = requireTeacher(id);
      const before = teacherToInput(t);
      applyInput(t, input);
      assignSections(t, input.sectionIds);
      syncTimetable();
      const changed = (Object.keys(FIELD_LABELS) as (keyof TeacherInput)[]).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(input[k]));
      for (const k of changed) logChange(id, `${FIELD_LABELS[k]} updated`);
      if (JSON.stringify(before.sectionIds.sort()) !== JSON.stringify([...input.sectionIds].sort())) logChange(id, "Classes updated");
      if (before.classTeacherOf !== t.classTeacherOf) emitAccessEvent({ type: "class-teachers-changed" });
      const changes = fieldChanges(before, input, { ...FIELD_LABELS, firstName: "First name", lastName: "Last name", classTeacherOf: "Class teacher of", sectionIds: "Classes" });
      if (changes.length) auditService.record({ module: "teachers", area: "profile", action: "updated", item: `Profile of ${t.fullName}: ${changes.map((c) => c.label.toLowerCase()).join(", ")}`, record: teacherRecord(t), changes, targets: [id] });
      return structuredClone(t);
    }),
  deleteTeacher: (id: string) =>
    write(() => {
      const s = db();
      requireTeacher(id);
      s.teachers = s.teachers.filter((t) => t.id !== id);
      for (const c of s.cells) if (c.teacherId === id) c.teacherId = null;
      tt().teacherRemoved(id);
      s.leaves = s.leaves.filter((l) => l.teacherId !== id || l.status !== "pending");
      emitAccessEvent({ type: "teacher-exited", teacherId: id });
    }),
  deactivateTeacher: (id: string) =>
    write(() => {
      const t = requireTeacher(id);
      t.status = "inactive";
      for (const c of db().cells) if (c.teacherId === id) c.teacherId = null;
      tt().teacherRemoved(id);
      logChange(id, "Deactivated");
      emitAccessEvent({ type: "teacher-exited", teacherId: id });
      return structuredClone(t);
    }),
  resetTeacherPassword: (id: string) =>
    write(() => {
      const t = requireTeacher(id);
      const { tempPassword } = generateLogin(t);
      t.login.hasLogin = true;
      logChange(id, "Password reset");
      return { email: t.login.email, tempPassword };
    }),
  markAttendance: (input: MarkAttendanceInput) =>
    write(() => {
      const s = db();
      requireTeacher(input.teacherId);
      const id = `${input.teacherId}-${input.date}`;
      s.attendance = s.attendance.filter((a) => a.id !== id);
      const late = input.status === "late";
      s.attendance.push({
        id,
        teacherId: input.teacherId,
        date: input.date,
        status: input.status,
        checkIn: input.status === "present" || late ? input.checkIn ?? STAFF_DAY_START : null,
        checkOut: null,
        method: input.status === "present" || late ? "manual" : null,
        lateMinutes: late && input.checkIn ? Math.max(0, minutesOf(input.checkIn) - STAFF_START) : undefined,
      });
      s.arrivals.set(id, Date.now());
      s.pendingCheckins = s.pendingCheckins.filter((p) => p.teacherId !== input.teacherId || input.date !== todayIso());
    }),
  sendAttendanceReminder: (teacherIds: string[], date: string) =>
    write(() => {
      for (const id of teacherIds) db().reminded.add(`${id}|${date}`);
      toPeople(teacherIds, { source: "teachers", trigger: "Attendance reminder", channels: ["app"], title: "Please check in", body: `Your attendance for ${date} isn't marked yet. Please check in at the gate or in the app.`, label: "Teachers not checked in" });
      return teacherIds.length;
    }),
  saveAssignments: (cells: ClassAssignment[]) =>
    write(() => {
      const s = db();
      const byId = new Map(cells.map((c) => [c.id, c.teacherId]));
      const touched = new Set<string>();
      for (const c of s.cells) {
        if (!byId.has(c.id)) continue;
        const next = byId.get(c.id) ?? null;
        if (next !== c.teacherId) {
          if (c.teacherId) touched.add(c.teacherId);
          if (next) touched.add(next);
          c.teacherId = next;
        }
      }
      for (const id of touched) logChange(id, "Classes updated");
      if (touched.size) syncTimetable();
      return { changed: touched.size };
    }),
  approveLeave: (id: string) =>
    write(() => {
      const s = db();
      const leave = s.leaves.find((l) => l.id === id);
      if (!leave) throw new ServiceError("Leave request not found.");
      if (leave.status !== "pending") throw new ServiceError("This request was already handled.");
      leave.status = "approved";
      // One store with the Timetable's Daily Adjustments.
      const created = tt().applyLeave(leave);
      leaveDecided(leave, true);
      const today = todayIso();
      if (leave.from <= today && today <= leave.to) {
        const recId = `${leave.teacherId}-${today}`;
        s.attendance = s.attendance.filter((a) => a.id !== recId);
        s.attendance.push({ id: recId, teacherId: leave.teacherId, date: today, status: "leave", checkIn: null, checkOut: null, method: null });
        s.pendingCheckins = s.pendingCheckins.filter((p) => p.teacherId !== leave.teacherId);
      }
      s.activity[leave.teacherId] = [
        { id: nextId("ac"), message: `Leave approved: ${capitalize(leave.type)} Leave`, at: new Date().toISOString() },
        ...(s.activity[leave.teacherId] ?? []),
      ];
      return { leave: toLeaveRequest(leave), covered: created.filter((a) => a.newTeacherId).length, open: created.filter((a) => !a.newTeacherId).length };
    }),
  rejectLeave: (id: string, reason: string) =>
    write(() => {
      const leave = db().leaves.find((l) => l.id === id);
      if (!leave) throw new ServiceError("Leave request not found.");
      leave.status = "rejected";
      leave.rejectReason = reason.trim() || undefined;
      leaveDecided(leave, false);
      return toLeaveRequest(leave);
    }),
  addLeave: (input: LeaveInput) =>
    write(() => {
      requireTeacher(input.teacherId);
      const leave: SeedLeave = { id: nextId("lv"), ...input, status: "pending", appliedAt: new Date().toISOString() };
      db().leaves.unshift(leave);
      const teacher = requireTeacher(input.teacherId);
      emitNotification("teacher-leave-requested", { id: leave.id, data: { person: teacher.fullName, dates: formatDateRange(leave.from, leave.to), reason: leave.reason } });
      return toLeaveRequest(leave);
    }),
  /** Assigns a substitute to an open period; without `teacherId` the best free teacher is picked. */
  assignSubstitute: ({ substitutionId, teacherId }: { substitutionId: string; teacherId?: string }) =>
    write(() => {
      if (teacherId) requireTeacher(teacherId);
      return tt().assignSubstitute(substitutionId, teacherId);
    }),
});

export type TeacherService = typeof teacherService;

const teacherRecord = (t: Pick<Teacher, "id" | "fullName">) => ({ module: "teachers" as const, type: "teacher", id: t.id, label: t.fullName, route: `/teachers/${t.id}` });

/** A leave request was answered: close it everywhere and tell the teacher. */
function leaveDecided(leave: SeedLeave, approved: boolean) {
  const teacher = requireTeacher(leave.teacherId);
  auditService.record({ module: "teachers", area: "leave", action: approved ? "approved" : "rejected", item: `Leave of ${teacher.fullName}, ${formatDateRange(leave.from, leave.to)}`, record: { ...teacherRecord(teacher), type: "leave of" }, changes: [{ field: "status", label: "Leave request", before: "Pending", after: approved ? "Approved" : "Rejected" }], reason: leave.rejectReason ?? null, targets: [leave.teacherId, leave.id] });
  resolveNotification({ module: "teachers", recordId: leave.id, types: ["teacher-leave-requested"], outcome: approved ? "Approved" : "Rejected" });
  emitNotification(approved ? "leave-approved" : "leave-rejected", { id: leave.id, to: { teacherIds: [leave.teacherId] }, data: { dates: formatDateRange(leave.from, leave.to), by: currentSubject().name, reason: leave.rejectReason ?? "" } });
}

/** Backup and restore (Settings › Data & Backup). */
export const teacherSnapshot = {
  read: () => db(),
  write(data: unknown) {
    store = data as Store;
  },
};
