/**
 * Homework and submissions, per school. Students see and send their own
 * work only (the id comes from the session, never from the page); the
 * teacher-side methods (create, check, return) are used by the mocks and the
 * dev panel until the teacher pages exist.
 */
import { formatDate, formatTime } from "@/lib/format";
import { isoDay } from "@/lib/dates";
import { stampTenant } from "@/lib/tenancy/guard";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { currentSchoolId } from "@/lib/tenancy/context";
import { createHomeworkSeed } from "@/mocks/homework";
import { currentSubject, studentFilter } from "@/services/accessSession";
import { academicData, subjectById } from "@/services/academicsStore";
import { getRosterFacts } from "@/services/attendanceService";
import { schoolNow } from "@/services/clock";
import { emitNotification } from "@/services/notify";
import { mockRequest, QUICK_DELAY, ServiceError } from "@/services/source";
import { chaptersOf } from "@/services/syllabusStore";
import { getStaffFacts } from "@/services/teacherService";
import { scopedService } from "@/services/tenantClient";
import { DEFAULT_SUBJECT_COLORS } from "@/lib/timetable/subjectColors";
import { onTimeStreak } from "@/lib/student/homework";
import type { Homework, HomeworkFile, HomeworkState, HomeworkSummary, MyHomework, StudentHomeworkStats, Submission, SubmitInput } from "@/types/homework";

interface Store {
  homework: Homework[];
  submissions: Submission[];
  /** clientIds already applied (idempotent submit). */
  applied: Set<string>;
  version: number;
}

let store: Store | null = null;
const listeners = new Set<() => void>();

tenantState("homework", { init: () => null as Store | null, save: () => store, load: (s) => (store = s) });

const now = () => schoolNow();

function db(): Store {
  if (store) return store;
  const staff = getStaffFacts().timetableInput();
  const roster = getRosterFacts();
  const sections = staff.sections
    .map((sec) => ({
      id: sec.id,
      classId: sec.classId,
      grade: sec.grade,
      subjects: staff.assignments.filter((a) => a.sectionId === sec.id).map((a) => ({ subjectId: a.subjectId, teacherId: a.teacherId })),
      studentIds: roster.rosterOf(sec.id).map((st) => st.id),
    }))
    .filter((s) => s.studentIds.length && s.subjects.length);
  const demoSection = sections.find((s) => s.id === "c8-A") ?? null;
  const demoStudent = demoSection ? (roster.student("stu-0001")?.sectionId === demoSection.id ? "stu-0001" : demoSection.studentIds[0]) : null;
  const teacherName = (id: string | null) => (id ? (getStaffFacts().teacher(id)?.name ?? "Your teacher") : "Your teacher");
  const seed = createHomeworkSeed({
    now: now(),
    sections,
    demo: demoSection && demoStudent ? { sectionId: demoSection.id, studentId: demoStudent } : null,
    chapters: (classId, subjectId) => chaptersOf(classId, subjectId).map((c) => ({ id: c.id, title: c.title })),
    teacherName,
  });
  stampTenant([...seed.homework, ...seed.submissions], currentSchoolId());
  store = { ...seed, applied: new Set(), version: 1 };
  return store;
}

function touch() {
  db().version++;
  listeners.forEach((l) => l());
}

/** Tests: start again from the seed. */
export function resetHomeworkStore() {
  store = null;
}

/* ── Access ───────────────────────────────────────────────────────────── */

/** The signed-in student (student accounts only). */
function myId(): string {
  const id = currentSubject().links?.studentId ?? null;
  if (!id) throw new ServiceError("Only a student can do this.");
  return id;
}

/** Staff may read a student's homework when they may see that student. */
function assertMayRead(studentId: string) {
  const me = currentSubject().links?.studentId ?? null;
  if (me && me !== studentId) throw new ServiceError("You can only see your own homework.");
  const sectionId = getRosterFacts().student(studentId)?.sectionId ?? null;
  const allowed = studentFilter("students");
  if (!me && allowed && !allowed({ studentId, sectionId })) throw new ServiceError("You don't have access to this student.");
}

const sectionOfStudent = (studentId: string) => getRosterFacts().student(studentId)?.sectionId ?? null;

/* ── Views ────────────────────────────────────────────────────────────── */

const DAY = 86_400_000;

export function homeworkState(hw: Homework, sub: Submission | null, at: Date = now()): HomeworkState {
  if (sub && sub.status !== "not-submitted") {
    if (sub.status === "submitted") return "submitted";
    return sub.status;
  }
  const due = new Date(hw.dueAt);
  if (at <= due) return isoDay(at) === isoDay(due) ? "due-today" : "to-do";
  if (hw.status === "closed") return "closed";
  if (hw.allowLate && (!hw.lateUntil || at <= new Date(hw.lateUntil))) return "late-open";
  return hw.allowLate ? "closed" : "overdue";
}

/** May the student send now? Before due, in the late window, or when work was returned. */
function canSubmit(hw: Homework, sub: Submission | null, at: Date): boolean {
  if (hw.status === "closed") return false;
  if (sub?.status === "checked") return false;
  if (sub?.status === "returned") return true;
  const due = new Date(hw.dueAt);
  if (at <= due) return true;
  return hw.allowLate && (!hw.lateUntil || at <= new Date(hw.lateUntil));
}

/** A subject's name, short code and colour (for any student-app list). */
export function subjectInfo(subjectId: string) {
  const s = subjectById(subjectId);
  return { id: subjectId, name: s?.name ?? subjectId, short: s?.code ?? subjectId.slice(0, 4), colorIndex: s?.colorIndex ?? DEFAULT_SUBJECT_COLORS[subjectId] ?? 10 };
}

/**
 * The class's average mark for a homework (one decimal), from checked work
 * with marks. Only an aggregate leaves the store, and only once the
 * student's own work is checked.
 */
function classAverage(hw: Homework, own: Submission | null): number | null {
  if (own?.status !== "checked" || hw.maxMarks === null) return null;
  const marks = db().submissions.filter((x) => x.homeworkId === hw.id && x.status === "checked" && x.marks !== null).map((x) => x.marks!);
  return marks.length >= 3 ? Math.round((marks.reduce((a, b) => a + b, 0) / marks.length) * 10) / 10 : null;
}

function view(hw: Homework, studentId: string): MyHomework {
  const at = now();
  const sub = db().submissions.find((x) => x.homeworkId === hw.id && x.studentId === studentId) ?? null;
  const chapter = hw.chapterId ? (academicData().chapters.find((c) => c.id === hw.chapterId) ?? null) : null;
  const open = sub && sub.status !== "not-submitted";
  return {
    homework: { ...hw },
    submission: sub ? structuredClone(sub) : null,
    state: homeworkState(hw, sub, at),
    subject: subjectInfo(hw.subjectId),
    teacher: hw.teacherId ? getStaffFacts().teacher(hw.teacherId) : null,
    chapter: chapter ? { id: chapter.id, title: chapter.title, number: chapter.number } : null,
    canSubmit: canSubmit(hw, sub, at),
    canUnsubmit: !!open && (sub!.status === "submitted" || sub!.status === "late") && at <= new Date(hw.dueAt),
    classAverage: classAverage(hw, sub),
  };
}

function forStudent(studentId: string): Homework[] {
  const sectionId = sectionOfStudent(studentId);
  if (!sectionId) return [];
  const at = now().toISOString();
  // Only published homework that has been set (never a scheduled one ahead of time).
  return db().homework.filter((h) => h.sectionIds.includes(sectionId) && h.assignedAt <= at);
}

function mine(): MyHomework[] {
  const id = myId();
  return forStudent(id)
    .map((h) => view(h, id))
    .sort((a, b) => a.homework.dueAt.localeCompare(b.homework.dueAt));
}

function summaryOf(list: MyHomework[]): HomeworkSummary {
  return {
    toDo: list.filter((x) => x.state === "to-do" || x.state === "due-today" || x.state === "late-open" || x.state === "returned").length,
    dueToday: list.filter((x) => x.state === "due-today").length,
    // Past due but still open for late work; missed work can't be sent, so it isn't counted.
    overdue: list.filter((x) => x.state === "late-open").length,
  };
}

function requireMine(homeworkId: string): Homework {
  const id = myId();
  const hw = forStudent(id).find((h) => h.id === homeworkId);
  if (!hw) throw new ServiceError("This homework isn't available.");
  return hw;
}

/* ── Student actions ──────────────────────────────────────────────────── */

function submit(homeworkId: string, input: SubmitInput): MyHomework {
  const s = db();
  const me = myId();
  const hw = requireMine(homeworkId);
  if (s.applied.has(input.clientId)) return view(hw, me);
  const at = now();
  let sub = s.submissions.find((x) => x.homeworkId === hw.id && x.studentId === me) ?? null;
  if (!canSubmit(hw, sub, at)) throw new ServiceError(sub?.status === "checked" ? "This homework is already checked." : "Submission is closed for this homework.");
  const text = input.text?.trim() || null;
  const files = input.files ?? [];
  if (hw.submissionType === "text" && !text) throw new ServiceError("Write your answer first.");
  if ((hw.submissionType === "photo" || hw.submissionType === "file") && !files.length) throw new ServiceError(hw.submissionType === "photo" ? "Add at least one photo." : "Add your file first.");
  const late = at > new Date(hw.dueAt);
  if (!sub) {
    sub = { id: `sub-${hw.id}-${me}`, homeworkId: hw.id, studentId: me, status: "not-submitted", text: null, files: [], submittedAt: null, marks: null, feedback: null, checkedAt: null, checkedBy: null, attempts: 0 };
    stampTenant([sub], currentSchoolId());
    s.submissions.push(sub);
  }
  Object.assign(sub, { status: late ? "late" : "submitted", text, files, note: input.note?.trim() || null, submittedAt: at.toISOString(), attempts: sub.attempts + 1, marks: null, annotatedPages: [], checkedAt: null, checkedBy: null });
  s.applied.add(input.clientId);
  touch();
  const pages = hw.submissionType === "photo" ? ` · ${files.length} ${files.length === 1 ? "page" : "pages"}` : "";
  emitNotification("homework-submitted", { id: hw.id, member: `${me}:${sub.attempts}`, actor: null, to: { studentIds: [me] }, data: { subject: subjectInfo(hw.subjectId).name, title: hw.title, when: `${late ? "Late" : "On time"}${pages}` } });
  return view(hw, me);
}

function unsubmit(homeworkId: string): MyHomework {
  const s = db();
  const me = myId();
  const hw = requireMine(homeworkId);
  const sub = s.submissions.find((x) => x.homeworkId === hw.id && x.studentId === me);
  if (!sub || (sub.status !== "submitted" && sub.status !== "late")) throw new ServiceError("There's nothing to take back.");
  if (now() > new Date(hw.dueAt)) throw new ServiceError("The due time has passed, so this can't be taken back.");
  Object.assign(sub, { status: "not-submitted", submittedAt: null });
  touch();
  return view(hw, me);
}

/* ── Teacher side (mocks and dev tools for now) ───────────────────────── */

export interface HomeworkInput {
  sectionIds: string[];
  subjectId: string;
  title: string;
  instructions: string;
  dueAt: string;
  submissionType: Homework["submissionType"];
  maxMarks: number | null;
  allowLate: boolean;
  lateUntil: string | null;
  chapterId?: string | null;
  attachments?: HomeworkFile[];
}

function create(input: HomeworkInput): Homework {
  const s = db();
  const sec = getStaffFacts().timetableInput().sections.find((x) => x.id === input.sectionIds[0]);
  if (!sec) throw new ServiceError("Choose a class.");
  if (!input.title.trim()) throw new ServiceError("Give the homework a title.");
  const teacherId = getStaffFacts().timetableInput().assignments.find((a) => a.sectionId === sec.id && a.subjectId === input.subjectId)?.teacherId ?? null;
  const hw: Homework = {
    id: `hw-${sec.id}-${Date.now().toString(36)}`,
    classId: sec.classId,
    sectionIds: input.sectionIds,
    subjectId: input.subjectId,
    teacherId,
    title: input.title.trim(),
    instructions: input.instructions.trim(),
    attachments: input.attachments ?? [],
    chapterId: input.chapterId ?? null,
    assignedAt: now().toISOString(),
    dueAt: input.dueAt,
    submissionType: input.submissionType,
    maxMarks: input.maxMarks,
    allowLate: input.allowLate,
    lateUntil: input.lateUntil,
    status: "published",
  };
  stampTenant([hw], currentSchoolId());
  s.homework.push(hw);
  touch();
  const students = input.sectionIds.flatMap((id) => getRosterFacts().rosterOf(id).map((st) => st.id));
  emitNotification("homework-assigned", { id: hw.id, to: { studentIds: students }, data: { subject: subjectInfo(hw.subjectId).name, title: hw.title, due: `${formatDate(hw.dueAt)}, ${formatTime(hw.dueAt)}` } });
  return hw;
}

function check(homeworkId: string, studentId: string, input: { marks: number | null; feedback: string; returnForCorrection?: boolean }): Submission {
  const s = db();
  const hw = s.homework.find((h) => h.id === homeworkId);
  if (!hw) throw new ServiceError("Homework not found.");
  if (currentSubject().links?.studentId) throw new ServiceError("Only a teacher can check homework.");
  const sub = s.submissions.find((x) => x.homeworkId === homeworkId && x.studentId === studentId);
  if (!sub || sub.status === "not-submitted") throw new ServiceError("Nothing was submitted yet.");
  if (input.marks !== null && hw.maxMarks !== null && (input.marks < 0 || input.marks > hw.maxMarks)) throw new ServiceError(`Marks are out of ${hw.maxMarks}.`);
  const back = !!input.returnForCorrection;
  Object.assign(sub, { status: back ? "returned" : "checked", marks: back ? null : input.marks, feedback: input.feedback.trim() || null, checkedAt: now().toISOString(), checkedBy: currentSubject().name });
  touch();
  const data = { subject: subjectInfo(hw.subjectId).name, title: hw.title, feedback: sub.feedback ?? "", marks: sub.marks !== null && hw.maxMarks ? `${sub.marks}/${hw.maxMarks}` : "" };
  emitNotification(back ? "homework-returned" : "homework-checked", { id: hw.id, member: `${studentId}:${sub.attempts}`, to: { studentIds: [studentId] }, data });
  return structuredClone(sub);
}

/**
 * Dev panel: the subject teacher checks the student's latest sent homework
 * (8 out of 10, a short comment), so the student side can be tried end to end.
 */
export function devCheckLatest(studentId: string): string | null {
  const s = db();
  const sub = s.submissions
    .filter((x) => x.studentId === studentId && (x.status === "submitted" || x.status === "late"))
    .sort((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? ""))[0];
  const hw = sub ? s.homework.find((h) => h.id === sub.homeworkId) : null;
  if (!sub || !hw) return null;
  const marks = hw.maxMarks ? Math.max(1, Math.round(hw.maxMarks * 0.8)) : null;
  Object.assign(sub, { status: "checked", marks, feedback: "Good work. Neat and clear.", checkedAt: now().toISOString(), checkedBy: hw.teacherId ? (getStaffFacts().teacher(hw.teacherId)?.name ?? "Your teacher") : "Your teacher" });
  touch();
  emitNotification("homework-checked", { id: hw.id, member: `${studentId}:${sub.attempts}`, actor: null, to: { studentIds: [studentId] }, data: { subject: subjectInfo(hw.subjectId).name, title: hw.title, feedback: sub.feedback ?? "", marks: marks !== null && hw.maxMarks ? `${marks}/${hw.maxMarks}` : "" } });
  return hw.title;
}

/* ── Records (admin Student Profile) ──────────────────────────────────── */

function statsOf(studentId: string): StudentHomeworkStats {
  assertMayRead(studentId);
  const at = now();
  const list = forStudent(studentId);
  const subs = new Map(db().submissions.filter((x) => x.studentId === studentId).map((x) => [x.homeworkId, x]));
  const due = list.filter((h) => new Date(h.dueAt) < at);
  const handed = due.filter((h) => {
    const st = subs.get(h.id)?.status;
    return st && st !== "not-submitted";
  });
  const late = handed.filter((h) => {
    const sub = subs.get(h.id);
    return sub?.status === "late" || (!!sub?.submittedAt && sub.submittedAt > h.dueAt);
  });
  const checked = list.filter((h) => subs.get(h.id)?.status === "checked");
  const marked = checked.filter((h) => h.maxMarks && subs.get(h.id)?.marks !== null);
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
  return {
    assigned: list.length,
    submitted: handed.length,
    late: late.length,
    checked: checked.length,
    missing: due.length - handed.length,
    submittedPct: pct(handed.length, due.length),
    latePct: pct(late.length, handed.length),
    avgMarkPct: marked.length ? Math.round(marked.reduce((n, h) => n + (subs.get(h.id)!.marks! / h.maxMarks!) * 100, 0) / marked.length) : null,
  };
}

/** Where a student's homework stands today (Home card and streak). Sync; own record only. */
export function myHomeworkNow(): { list: MyHomework[]; summary: HomeworkSummary; onTimeStreak: number } | null {
  const id = currentSubject().links?.studentId ?? null;
  if (!id) return null;
  const list = mine();
  return { list, summary: summaryOf(list), onTimeStreak: onTimeStreak(list, now()) };
}

/** Homework facts for other services (search, notifications). */
export function homeworkFacts() {
  return {
    version: () => db().version,
    all: () => db().homework,
    subjectName: (id: string) => subjectInfo(id).name,
  };
}

export function subscribeHomework(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const req = <T,>(build: () => T, empty: T) => mockRequest(build, empty, QUICK_DELAY);

export const homeworkService = scopedService({
  // Student
  listMine: () => req(mine, []),
  getMine: (homeworkId: string) => req(() => view(requireMine(homeworkId), myId()), null),
  summary: () => req(() => summaryOf(mine()), { toDo: 0, dueToday: 0, overdue: 0 }),
  submit: (homeworkId: string, input: SubmitInput) => req(() => submit(homeworkId, input), null),
  unsubmit: (homeworkId: string) => req(() => unsubmit(homeworkId), null),
  // Staff
  getStudentStats: (studentId: string) => req(() => statsOf(studentId), null),
  create: (input: HomeworkInput) => req(() => create(input), null),
  markChecked: (homeworkId: string, studentId: string, input: { marks: number | null; feedback: string; returnForCorrection?: boolean }) => req(() => check(homeworkId, studentId, input), null),
}, ["summary"]);

/** For a day `n` days from now (tests and dev tools). */
export const daysFromNow = (n: number) => new Date(now().getTime() + n * DAY);
