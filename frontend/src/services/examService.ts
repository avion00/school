/**
 * Examinations service (mock-only for now): the ONE exam store — sessions,
 * exams and their lifecycle, subject setup, question papers, routine,
 * seating and invigilation, marks, grading, results, class tests and report
 * cards. Staff, classes, subjects and teaching assignments come from the
 * Teacher module; students, holidays and attendance from the Attendance
 * store; rooms from the timetable's room list. Every public call goes
 * through `mockRequest`. Other modules read it through `getExamFacts()`.
 */
import { currentSchoolId } from "@/lib/tenancy/context";
import { idTag } from "@/lib/tenancy/ids";
import { scopedService } from "@/services/tenantClient";
import { seedProfile, seedSection } from "@/mocks/schools";
import { tenantState, tenantMap } from "@/lib/tenancy/tenantStore";
import { branding, principalSignature, schoolCode, schoolName, signatureOf } from "@/services/branding";
import { schoolSetting } from "@/services/settingsStore";
import { fromMinutes, toMinutes } from "@/lib/attendance";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { calculateStudentResult, DESCRIPTIVE_BANDS, gradeFor, NEB_BANDS, rankStudents, validateScheme } from "@/lib/exams/grading";
import { assignInvigilators, suggestInvigilators } from "@/lib/exams/invigilation";
import { detectAnomalies, validateEntry } from "@/lib/exams/marksValidation";
import { examNow, toExamDate, toSchoolDate } from "@/lib/exams/examClock";
import { checkPaper } from "@/lib/exams/paperCheck";
import { hashSeed, mulberry32 } from "@/lib/exams/random";
import { generateRoutine, hardGaps, routineClashes, validateRoutineMove } from "@/lib/exams/routine";
import { generateSeating, validateSeatSwap } from "@/lib/exams/seating";
import { DEFAULT_SUBJECT_COLORS } from "@/lib/timetable/subjectColors";
import { createExamSeed, defaultSetup, EXAM_SUBJECTS, generateContent, type ExamSeed } from "@/mocks/exams";
import { buildRooms } from "@/mocks/timetable";
import { unitsOf } from "@/lib/academics/syllabus";
import { curriculumOf, sits, subjectById } from "@/services/academicsStore";
import { chaptersOf, sectionSyllabus } from "@/services/syllabusStore";
import { assertCan, scopedSubject, sectionLimit, sessionCan, currentSubject, studentLimit } from "@/services/accessSession";
import { getRosterFacts } from "@/services/attendanceService";
import { birthDateOf } from "@/services/student/directory";
import { assignPaperSetters, lockMarksAfter, onResultsPublished, schedulePaperReminders } from "@/services/automationService";
import { hasDues } from "@/services/feeStatusService";
import { auditService } from "@/services/auditService";
import { emitNotification, resolveNotification } from "@/services/notify";
import { toRoles } from "@/services/outbox";
import { mockRequest, QUICK_DELAY, ServiceError } from "@/services/source";
import { getStaffFacts } from "@/services/teacherService";
import { getTimetableFacts } from "@/services/timetableService";
import type {
  Chapter,
  AccessLogItem,
  AdmitCard,
  ClassInfo,
  ClassTestInput,
  ClassTestsView,
  DutyView,
  GradingSaveResult,
  GradingSettings,
  InvigilationDuty,
  MarksOverview,
  MarksSheet,
  MarksSheetRow,
  MarksSheetView,
  MatrixStatus,
  PaperBoard,
  PaperCardView,
  PaperCheck,
  PaperContent,
  PaperDetail,
  PaperSecurity,
  PaperStatus,
  ReportCardData,
  ReportCardListItem,
  ReportCardSettings,
  ResultRow,
  ResultsView,
  RoutineDay,
  RoutineView,
  SeatAssignment,
  SeatingRules,
  SeatingView,
  StudentResultView,
  TestPolicy,
  ClassTestView,
  Exam,
  ExamDraft,
  ExamHub,
  ExamReference,
  ExamSession,
  ExamStatus,
  ExamSubjectSetup,
  ExamSummary,
  GradingScheme,
  LifecycleStage,
  MarksEntry,
  QuestionPaper,
  SetupRow,
  StageId,
  StudentResult,
  SubjectRefLite,
  TimelineItem,
} from "@/types/exam";
import { activeYears, currentYear } from "@/lib/settings/academicYear";
import { formatDate, formatDateRange } from "@/lib/format";
import { siblingKeyOf } from "@/services/parentsStore";

/* ── Store ────────────────────────────────────────────────────────────── */

type Store = ExamSeed & {
  today: string;
  paperSecurity: PaperSecurity;
  accessLog: AccessLogItem[];
  marksLog: { id: string; key: string; at: string; by: string; text: string }[];
  /** Results as published (published results never change silently). */
  published: Record<string, StudentResult[]>;
  /** Exams whose results are held for students with unpaid fees. */
  holdUnpaid: Record<string, boolean>;
  /** Wizard state of draft exams. */
  drafts: Record<string, ExamDraft>;
  stamp: number;
  seq: number;
};

let store: Store | null = null;
tenantState("exams", { init: () => null as Store | null, save: () => store, load: (s) => (store = s) });

function staffInput() {
  return getStaffFacts().timetableInput();
}

function db(): Store {
  if (store) return store;
  const now = examNow();
  const staff = staffInput();
  const roster = getRosterFacts();
  const seed = createExamSeed({
    now,
    sections: staff.sections.map((s) => ({ id: s.id, classId: s.classId, grade: s.grade, short: s.short, className: s.className, section: s.section })),
    subjects: staff.subjects,
    teachers: staff.teachers.map((t) => ({ id: t.id, name: t.name, fullName: t.fullName, photoUrl: t.photoUrl, department: t.department, active: t.active })),
    assignments: staff.assignments,
    approvedLeaves: staff.approvedLeaves,
    students: roster.students(),
    holidays: roster.holidays,
    rooms: buildRooms(staff.sections),
    // The student app's demo class and student (as the homework seed picks them).
    demo: staff.sections.some((x) => x.id === "c8-A") ? { sectionId: "c8-A", studentId: roster.student("stu-0001")?.sectionId === "c8-A" ? "stu-0001" : (roster.rosterOf("c8-A")[0]?.id ?? "") } : null,
  });
  store = {
    ...seed,
    today: isoDay(now),
    drafts: {},
    stamp: 1,
    seq: 1,
    paperSecurity: { lockApproved: true, printOnlyOffice: true, watermark: true },
    accessLog: [{ id: "log-1", at: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 10, 12).toISOString(), by: seedProfile().principal.name, text: "Opened English · Class 10" }],
    marksLog: [],
    published: {},
    holdUnpaid: {},
  };
  return store;
}

/** Tests: start again from the seed. */
export function resetExamStore() {
  store = null;
  resultsCache.clear();
}

const touch = () => {
  db().stamp++;
};
const nextId = (p: string) => `${p}-${idTag(currentSchoolId())}${Date.now().toString(36)}-${db().seq++}`;
/** A timestamp in the exam calendar. */
const stampNow = () => examNow().toISOString();
const daysBetween = (a: string, b: string) => Math.round((parseIsoDay(b).getTime() - parseIsoDay(a).getTime()) / 86_400_000);
const add = (date: string, days: number) => isoDay(shift(parseIsoDay(date), { days }));

/* ── Reference ────────────────────────────────────────────────────────── */

const SUBJECT_SHORT: Record<string, string> = { math: "Math", science: "Sci", english: "Eng", nepali: "Nep", social: "Soc", computer: "Comp", hpe: "PE" };
const SUBJECT_FULL: Record<string, string> = { math: "Mathematics" };

function reference(): ExamReference {
  const staff = staffInput();
  const roster = getRosterFacts();
  const classIds = [...new Set(staff.sections.map((s) => s.classId))].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  const classes: ClassInfo[] = classIds.map((id) => {
    const secs = staff.sections.filter((s) => s.classId === id);
    return { id, name: secs[0]?.className ?? id, grade: Number(id.slice(1)), sections: secs.map((s) => ({ id: s.id, short: s.short, students: roster.rosterOf(s.id).length })) };
  });
  // The usual written subjects, then others the curriculum gives marks to or an exam already has.
  const ids = new Set<string>([...EXAM_SUBJECTS, ...classIds.flatMap((c) => curriculumOf(c).filter((e) => e.theoryFM + e.practicalFM > 0).map((e) => e.subjectId)), ...db().setups.map((x) => x.subjectId)]);
  const subjects: SubjectRefLite[] = [...ids].map((id) => {
    const s = staff.subjects.find((x) => x.id === id);
    const master = subjectById(id);
    const name = s?.name ?? master?.shortName ?? id;
    return { id, name, short: SUBJECT_SHORT[id] ?? master?.shortName ?? id, fullName: SUBJECT_FULL[id] ?? master?.name ?? name, colorIndex: master?.colorIndex ?? DEFAULT_SUBJECT_COLORS[id] ?? 10 };
  });
  return {
    classes,
    subjects,
    teachers: staff.teachers.filter((t) => t.active).map((t) => ({ id: t.id, name: t.name, photoUrl: t.photoUrl, department: t.department })),
    sessions: db().sessions,
  };
}

const teacherRef = (id: string | null) => {
  if (!id) return null;
  const t = staffInput().teachers.find((x) => x.id === id);
  return t ? { id: t.id, name: t.name, photoUrl: t.photoUrl } : null;
};

/* ── Lookups ──────────────────────────────────────────────────────────── */

function requireExam(id: string): Exam {
  const e = db().exams.find((x) => x.id === id);
  if (!e) throw new ServiceError("Exam not found.");
  return e;
}

const setupsOf = (examId: string, classId?: string) => db().setups.filter((s) => s.examId === examId && (!classId || s.classId === classId));
const papersOf = (examId: string) => db().papers.filter((p) => p.examId === examId);
/** The subjects this exam is written in. */
const examSubjects = (examId: string) => {
  const ids = new Set(setupsOf(examId).filter((x) => x.included).map((x) => x.subjectId));
  return reference().subjects.filter((s) => ids.has(s.id));
};
/** The subjects a student sits: optional choices decide between a group's subjects. */
const setupsFor = (studentId: string, classId: string, setups: ExamSubjectSetup[]) => {
  const ids = setups.filter((x) => x.included).map((x) => x.subjectId);
  return setups.filter((x) => sits(studentId, classId, x.subjectId, ids));
};
/** Syllabus units of the class, else the general list for the subject. */
function chaptersFor(classId: string, subjectId: string): Chapter[] {
  const units = unitsOf(chaptersOf(classId, subjectId));
  if (!units.length) return db().chapters.filter((c) => c.subjectId === subjectId);
  return units.map((u) => ({ id: u.id, subjectId, grade: Number(classId.slice(1)), name: u.name, target: u.target }));
}
const isReady = (p: QuestionPaper) => p.status === "approved" || p.status === "submitted";
/**
 * The exam session in progress. When Settings moves on to a newer academic year
 * (the rollover), exams move with it. The exam calendar may already be later
 * than Settings (demo dates), in which case its own session stands.
 */
function currentSession(): ExamSession {
  const s = db();
  const own = s.sessions.find((x) => x.current) ?? s.sessions[0];
  const year = currentYear(activeYears());
  if (!year || year.name === own.name || year.start < own.start) return own;
  let session = s.sessions.find((x) => x.name === year.name);
  if (!session) {
    session = { id: `ses-${year.start.slice(0, 4)}`, name: year.name, start: year.start, end: year.end, current: false };
    s.sessions.unshift(session);
  }
  for (const x of s.sessions) x.current = x === session;
  touch();
  return session;
}

function schemeFor(classId: string): GradingScheme {
  const g = db().grading;
  return g.schemes.find((s) => s.appliesTo.includes(classId)) ?? g.schemes[0];
}

/** The exam the school is working on: the next one without published results in the current session. */
function currentExam(): Exam | null {
  const s = db();
  const sid = currentSession().id;
  return s.exams.filter((e) => e.sessionId === sid && e.type === "terminal" && e.status !== "results-published" && e.status !== "archived" && e.status !== "draft").sort((a, b) => a.startDate.localeCompare(b.startDate))[0] ?? null;
}

/* ── Results (memoised by store stamp) ────────────────────────────────── */

const resultsCache = tenantMap<string, { stamp: number; results: StudentResult[] }>("exam-results");

/** Results as published, or live from approved marks (unpublished). */
function resultsFor(examId: string): StudentResult[] {
  const s = db();
  const exam = requireExam(examId);
  if (exam.resultsPublishedAt) {
    if (!s.published[examId]) s.published[examId] = computeResults(examId);
    return s.published[examId];
  }
  return computeResults(examId);
}

function computeResults(examId: string): StudentResult[] {
  const s = db();
  const hit = resultsCache.get(examId);
  if (hit && hit.stamp === s.stamp) return hit.results;
  const exam = requireExam(examId);
  const staff = staffInput();
  const roster = getRosterFacts();
  const marksBy = new Map<string, Map<string, Pick<MarksEntry, "theory" | "practical" | "absent">>>();
  for (const m of s.marks) {
    if (m.examId !== examId) continue;
    const map = marksBy.get(m.studentId) ?? new Map();
    map.set(m.subjectId, m);
    marksBy.set(m.studentId, map);
  }
  if (!marksBy.size) {
    resultsCache.set(examId, { stamp: s.stamp, results: [] });
    return [];
  }
  const results: StudentResult[] = [];
  for (const sec of staff.sections.filter((x) => exam.classIds.includes(x.classId))) {
    const setups = setupsOf(examId, sec.classId);
    const scheme = schemeFor(sec.classId);
    const pass = { ...s.grading.pass, separate: exam.rules.separatePass, graceMarks: exam.rules.graceMarks || s.grading.pass.graceMarks };
    const own = roster.rosterOf(sec.id).map((st) =>
      calculateStudentResult({ studentId: st.id, examId, sectionId: sec.id, attendance: roster.attendancePct(st.id) }, marksBy.get(st.id) ?? new Map(), setupsFor(st.id, sec.classId, setups), scheme, pass),
    );
    const ranks = rankStudents(own, s.grading.ranking);
    const hold = s.holdUnpaid[examId];
    for (const r of own) results.push({ ...r, rank: ranks.get(r.studentId) ?? null, result: hold && r.result === "pass" && hasDues(r.studentId) ? "withheld" : r.result });
  }
  resultsCache.set(examId, { stamp: s.stamp, results });
  return results;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function resultStats(examId: string) {
  const results = resultsFor(examId);
  if (!results.length) return null;
  const passed = results.filter((r) => r.result === "pass").length;
  const gpas = results.map((r) => r.gpa).filter((g): g is number => g !== null);
  return { passRate: round1((passed / results.length) * 100), avgGpa: Math.round((gpas.reduce((a, b) => a + b, 0) / Math.max(1, gpas.length)) * 100) / 100, results };
}

/* ── Lifecycle ────────────────────────────────────────────────────────── */

const STAGES: { id: StageId; label: string }[] = [
  { id: "setup", label: "Setup" },
  { id: "papers", label: "Question Papers" },
  { id: "routine", label: "Routine" },
  { id: "seating", label: "Seating & Invigilation" },
  { id: "conduct", label: "Exam Days" },
  { id: "marks", label: "Marks Entry" },
  { id: "verification", label: "Verification" },
  { id: "results", label: "Results & Report Cards" },
];

function lifecycle(exam: Exam): LifecycleStage[] {
  const s = db();
  const papers = papersOf(exam.id);
  const sheets = s.sheets.filter((x) => x.examId === exam.id);
  const examDates = [...new Set(s.routine.filter((r) => r.examId === exam.id).map((r) => r.date))];
  const duties = s.duties.filter((d) => d.examId === exam.id);
  const overdue = papers.some((p) => !isReady(p) && p.deadline < s.today);
  const raw: { id: StageId; done: number; total: number; count: string; started?: boolean }[] = [
    { id: "setup", done: setupsOf(exam.id).length ? 1 : 0, total: 1, count: setupsOf(exam.id).length ? "1" : "0" },
    { id: "papers", done: papers.filter(isReady).length, total: Math.max(1, papers.length), count: `${papers.filter(isReady).length}/${papers.length}` },
    { id: "routine", done: exam.routinePublishedAt ? 1 : 0, total: 1, count: exam.routinePublishedAt ? "1" : "0" },
    { id: "seating", done: exam.seatingConfirmedAt ? 1 : 0, total: 1, count: exam.seatingConfirmedAt ? "1" : "0", started: duties.length > 0 },
    { id: "conduct", done: examDates.filter((d) => d < s.today).length, total: Math.max(1, examDates.length), count: `${examDates.filter((d) => d < s.today).length}` },
    { id: "marks", done: sheets.filter((x) => x.status !== "not-started" && x.status !== "in-progress").length, total: Math.max(1, sheets.length || papers.length), count: `${sheets.filter((x) => x.status !== "not-started" && x.status !== "in-progress").length}` },
    { id: "verification", done: sheets.filter((x) => x.status === "approved").length, total: Math.max(1, sheets.length || papers.length), count: `${sheets.filter((x) => x.status === "approved").length}` },
    { id: "results", done: exam.resultsPublishedAt ? 1 : 0, total: 1, count: exam.resultsPublishedAt ? "1" : "0" },
  ];
  // The first unfinished stage is the active one; papers can be worked on while later stages progress.
  const firstOpen = raw.findIndex((r) => r.done < r.total);
  const to: Record<StageId, string> = {
    setup: `/exams/${exam.id}/setup`,
    papers: `/exams/${exam.id}/papers`,
    routine: `/exams/${exam.id}/routine`,
    seating: `/exams/${exam.id}/seating`,
    conduct: `/exams/${exam.id}/routine`,
    marks: `/exams/${exam.id}/marks`,
    verification: `/exams/${exam.id}/marks?status=verified`,
    results: `/exams/${exam.id}/results`,
  };
  return raw.map((r, i) => ({
    ...r,
    label: STAGES[i].label,
    status: r.done >= r.total ? "done" : i === firstOpen ? (r.id === "papers" && overdue ? "attention" : "active") : r.done > 0 || r.started ? "active" : "upcoming",
    to: to[r.id],
  }));
}

function summaryOf(exam: Exam, current: Exam | null): ExamSummary {
  const s = db();
  const staff = staffInput();
  const roster = getRosterFacts();
  const secs = staff.sections.filter((x) => exam.classIds.includes(x.classId));
  const papers = papersOf(exam.id);
  const stages = lifecycle(exam);
  const active = stages.find((x) => x.status === "active" || x.status === "attention") ?? stages[stages.length - 1];
  const stats = exam.resultsPublishedAt ? resultStats(exam.id) : null;
  return {
    exam,
    sections: secs.length,
    students: secs.reduce((n, x) => n + roster.rosterOf(x.id).length, 0),
    papers: { ready: papers.filter(isReady).length, total: papers.length },
    stage: active.id,
    progress: stages.filter((x) => x.status === "done").length / stages.length,
    startsInDays: exam.startDate >= s.today ? daysBetween(s.today, exam.startDate) : null,
    results: stats ? { passRate: stats.passRate, avgGpa: stats.avgGpa } : null,
    isCurrent: current?.id === exam.id,
  };
}

/* ── Hub ──────────────────────────────────────────────────────────────── */

function testView(t: ExamSeed["classTests"][number]): ClassTestView {
  const staff = staffInput();
  const subject = staff.subjects.find((x) => x.id === t.subjectId);
  return {
    ...t,
    teacher: teacherRef(t.teacherId),
    sectionShort: staff.sections.find((x) => x.id === t.sectionId)?.short ?? t.sectionId,
    subjectName: subject?.name ?? t.subjectId,
    colorIndex: subjectById(t.subjectId)?.colorIndex ?? DEFAULT_SUBJECT_COLORS[t.subjectId] ?? 10,
  };
}

function hub(sessionId?: string): ExamHub {
  const s = db();
  const session = s.sessions.find((x) => x.id === sessionId) ?? currentSession();
  const exams = s.exams.filter((e) => e.sessionId === session.id && e.type === "terminal" && e.status !== "draft");
  const current = session.current ? currentExam() : null;
  const cur = current ? summaryOf(current, current) : null;
  const papers = current ? papersOf(current.id) : [];
  const published = exams.filter((e) => e.resultsPublishedAt).sort((a, b) => (b.resultsPublishedAt ?? "").localeCompare(a.resultsPublishedAt ?? ""));
  const last = published[0];
  const stats = last ? resultStats(last.id) : null;
  const staff = staffInput();
  const byClass = stats
    ? [...new Set(staff.sections.map((x) => x.grade))]
        .filter((g) => g >= 6)
        .sort((a, b) => a - b)
        .map((grade) => {
          const rs = stats.results.filter((r) => Number(r.sectionId.slice(1, r.sectionId.indexOf("-"))) === grade);
          return { grade, passRate: rs.length ? round1((rs.filter((r) => r.result === "pass").length / rs.length) * 100) : 0 };
        })
    : [];
  const tests = s.classTests.filter((t) => t.sessionId === session.id);
  const months: TimelineItem[] = [];
  const first = parseIsoDay(session.start);
  for (let m = 0; m < 12; m++) {
    const date = isoDay(new Date(first.getFullYear(), first.getMonth() + m, 22));
    months.push({ id: `m-${date}`, kind: "monthly", label: "Monthly Test", start: date, end: date, state: date < s.today ? "done" : "upcoming" });
  }
  const timeline: TimelineItem[] = [
    ...months,
    ...exams.map((e) => ({
      id: e.id,
      kind: e.name.startsWith("Final") ? ("final" as const) : ("terminal" as const),
      label: e.name.replace(" Exam", ""),
      start: e.startDate,
      end: e.endDate,
      state: e.id === current?.id ? ("current" as const) : e.endDate < s.today ? ("done" as const) : ("upcoming" as const),
    })),
  ];
  return {
    session,
    current: cur,
    counts: { terminal: exams.length, classTests: tests.length, terminalDone: exams.filter((e) => e.resultsPublishedAt).length },
    papers: { ready: papers.filter(isReady).length, total: papers.length },
    results: { published: published.length, total: exams.length, latest: last?.name.replace(" Exam", "") ?? null },
    lifecycle: current ? lifecycle(current) : [],
    timeline,
    needs: {
      papersToReview: papers.filter((p) => p.status === "submitted").length,
      overduePapers: papers.filter((p) => !isReady(p) && p.deadline < s.today).length,
      marksToApprove: current ? s.sheets.filter((x) => x.examId === current.id && x.status === "verified").length : 0,
      invigilatorsUnassigned: current ? s.duties.filter((d) => d.examId === current.id && !d.teacherId).length : 0,
    },
    lastPerformance: last && stats ? { examId: last.id, examName: last.name.replace(" Exam", ""), passRate: stats.passRate, avgGpa: stats.avgGpa, byClass } : null,
    upcomingTests: tests.filter((t) => t.date >= s.today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4).map(testView),
  };
}

/* ── Exams list & setup rows ──────────────────────────────────────────── */

export interface ExamListQuery {
  tab: "terminal" | "archived";
  sessionId?: string;
  status?: ExamStatus | "";
  classId?: string;
  q?: string;
}

function listExams(query: ExamListQuery): ExamSummary[] {
  const s = db();
  const current = currentExam();
  const sessionId = query.sessionId || currentSession().id;
  // A past session is all archive, so choosing one shows its exams.
  const past = !s.sessions.find((x) => x.id === sessionId)?.current;
  return s.exams
    .filter((e) => e.type === "terminal")
    .filter((e) => (query.tab === "archived" ? e.status === "archived" : e.sessionId === sessionId && (past || e.status !== "archived")))
    .filter((e) => !query.status || e.status === query.status)
    .filter((e) => !query.classId || e.classIds.includes(query.classId))
    .filter((e) => !query.q || e.name.toLowerCase().includes(query.q.trim().toLowerCase()))
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((e) => summaryOf(e, current));
}

function setupRows(examId: string): SetupRow[] {
  const exam = requireExam(examId);
  const s = db();
  const ref = reference();
  return exam.classIds
    .map((classId) => {
      const klass = ref.classes.find((c) => c.id === classId);
      const setups = setupsOf(examId, classId).filter((x) => x.included);
      const papers = papersOf(examId).filter((p) => p.classId === classId);
      const setterIds = [...new Set(papers.map((p) => p.setterId).filter((x): x is string => Boolean(x)))];
      return {
        classId,
        className: klass?.name ?? classId,
        grade: klass?.grade ?? 0,
        subjects: setups.length,
        theoryFM: Math.max(0, ...setups.map((x) => x.theoryFM)),
        practicalFM: Math.max(0, ...setups.map((x) => x.practicalFM)),
        // Pass marks of the class's main (highest full marks) paper.
        passTheory: [...setups].sort((a, b) => b.theoryFM - a.theoryFM)[0]?.passTheory ?? 0,
        setters: setterIds.map(teacherRef).filter((x): x is NonNullable<typeof x> => Boolean(x)),
        papers: { ready: papers.filter(isReady).length, total: papers.length },
        routine: s.routine.filter((r) => r.examId === examId && r.classId === classId).length >= setups.length && setups.length > 0,
      };
    })
    .sort((a, b) => a.grade - b.grade);
}

/* ── Drafts & the setup wizard ────────────────────────────────────────── */

/** Setters from Teacher Assignments: who teaches the subject in the class. */
function settersFor(classIds: string[], setups: ExamSubjectSetup[], deadline: string, keep: ExamDraft["setters"] = []): ExamDraft["setters"] {
  const staff = staffInput();
  const auto = assignPaperSetters(
    setups.filter((x) => classIds.includes(x.classId) && x.included).map((x) => ({ classId: x.classId, subjectId: x.subjectId })),
    staff.sections.map((x) => ({ id: x.id, classId: x.classId })),
    staff.assignments,
  );
  return auto.map((a) => {
    const prev = keep.find((k) => k.classId === a.classId && k.subjectId === a.subjectId);
    return prev ? { ...prev, deadline: prev.deadline || deadline } : { ...a, deadline };
  });
}

function emptyDraft(): ExamDraft {
  const s = db();
  const start = add(s.today, 45);
  return {
    id: null,
    name: "",
    type: "terminal",
    startDate: start,
    endDate: add(start, 10),
    classIds: [],
    weightage: 30,
    rules: { separatePass: true, includeClassTests: true, graceMarks: 0, lockAfterDays: 3 },
    papersDeadline: add(start, -10),
    setups: [],
    setters: [],
    step: 0,
  };
}

function draftOf(examId: string | null): ExamDraft {
  const s = db();
  if (!examId) return emptyDraft();
  if (s.drafts[examId]) return structuredClone(s.drafts[examId]);
  const e = requireExam(examId);
  const setups = setupsOf(examId).map((x) => ({ ...x }));
  const papers = papersOf(examId);
  return {
    id: e.id,
    name: e.name,
    type: e.type,
    startDate: e.startDate,
    endDate: e.endDate,
    classIds: [...e.classIds],
    weightage: e.weightage,
    rules: { ...e.rules },
    papersDeadline: e.papersDeadline,
    setups,
    setters: papers.length ? papers.filter((p) => !p.isPractical).map((p) => ({ classId: p.classId, subjectId: p.subjectId, teacherId: p.setterId, deadline: p.deadline })) : settersFor(e.classIds, setups, e.papersDeadline),
    practicalPapers: papers.filter((p) => p.isPractical).length,
    step: e.setupStep,
  };
}

/** Setup rows for new exams, pre-filled from the curriculum and editable per exam. */
function defaultSetups(examId: string, classIds: string[]): ExamSubjectSetup[] {
  const order = (id: string) => {
    const i = (EXAM_SUBJECTS as readonly string[]).indexOf(id);
    return i < 0 ? EXAM_SUBJECTS.length : i;
  };
  return classIds.flatMap((classId) => {
    const entries = curriculumOf(classId).filter((e) => e.theoryFM + e.practicalFM > 0);
    if (!entries.length) return EXAM_SUBJECTS.map((subjectId) => defaultSetup(examId, classId, Number(classId.slice(1)), subjectId));
    return [...new Map(entries.map((e) => [e.subjectId, e])).values()]
      .sort((a, b) => order(a.subjectId) - order(b.subjectId))
      .map((e) => ({ examId, classId, subjectId: e.subjectId, theoryFM: e.theoryFM, practicalFM: e.practicalFM, passTheory: e.theoryPM, passPractical: e.practicalPM, duration: e.examDurationMinutes ?? (Number(classId.slice(1)) <= 3 ? 90 : 180), included: true }));
  });
}

function saveDraft(draft: ExamDraft): ExamDraft {
  const s = db();
  const id = draft.id ?? nextId("ex");
  const existing = s.exams.find((e) => e.id === id);
  if (!existing) {
    s.exams.push({
      id,
      sessionId: currentSession().id,
      name: draft.name.trim() || "Untitled exam",
      type: draft.type,
      startDate: draft.startDate,
      endDate: draft.endDate,
      classIds: draft.classIds,
      status: "draft",
      weightage: draft.weightage,
      rules: draft.rules,
      papersDeadline: draft.papersDeadline,
      startTime: "10:00",
      endTime: "13:00",
      shift: "day",
      routinePublishedAt: null,
      seatingConfirmedAt: null,
      marksLockedAt: null,
      resultsPublishedAt: null,
      resultsScheduledFor: null,
      createdAt: stampNow(),
      setupStep: draft.step,
    });
  } else if (existing.status === "draft") {
    Object.assign(existing, { name: draft.name.trim() || existing.name, startDate: draft.startDate, endDate: draft.endDate, classIds: draft.classIds, weightage: draft.weightage, rules: draft.rules, papersDeadline: draft.papersDeadline, setupStep: Math.max(existing.setupStep, draft.step) });
  }
  const saved = { ...structuredClone(draft), id };
  if (!existing || existing.status === "draft") s.drafts[id] = saved;
  touch();
  return saved;
}

export interface DraftProblem {
  step: number;
  field: string;
  message: string;
}

/** Server-side check before an exam is created (the wizard validates each step too). */
function problemsOf(d: ExamDraft): DraftProblem[] {
  const out: DraftProblem[] = [];
  if (d.name.trim().length < 3) out.push({ step: 0, field: "name", message: "Give the exam a name." });
  if (!d.startDate || !d.endDate || d.endDate < d.startDate) out.push({ step: 0, field: "endDate", message: "The last day must be on or after the first day." });
  if (!d.classIds.length) out.push({ step: 1, field: "classIds", message: "Choose at least one class." });
  for (const c of d.classIds) if (!d.setups.some((x) => x.classId === c && x.included)) out.push({ step: 1, field: "setups", message: `Class ${c.slice(1)} has no subjects.` });
  for (const x of d.setups) if (x.included && (x.passTheory > x.theoryFM || x.passPractical > x.practicalFM)) out.push({ step: 1, field: "setups", message: `Pass marks are above full marks in Class ${x.classId.slice(1)}.` });
  if (d.papersDeadline >= d.startDate) out.push({ step: 3, field: "papersDeadline", message: "Papers are due before the first exam day." });
  return out;
}

function createExam(draft: ExamDraft): Exam {
  const problems = problemsOf(draft);
  if (problems.length) throw new ServiceError(problems[0].message);
  const s = db();
  const saved = saveDraft({ ...draft, step: 4 });
  const exam = requireExam(saved.id as string);
  if (exam.status !== "draft") {
    // Editing an existing exam: setup and setters only.
    Object.assign(exam, { name: draft.name.trim(), startDate: draft.startDate, endDate: draft.endDate, classIds: draft.classIds, weightage: draft.weightage, rules: draft.rules, papersDeadline: draft.papersDeadline });
  } else {
    exam.status = daysBetween(s.today, draft.startDate) > 30 ? "planned" : "in-preparation";
  }
  s.setups = [...s.setups.filter((x) => x.examId !== exam.id), ...draft.setups.filter((x) => draft.classIds.includes(x.classId)).map((x) => ({ ...x, examId: exam.id }))];
  // Papers: one per included class-subject; keep work already done.
  const wanted = s.setups.filter((x) => x.examId === exam.id && x.included);
  const prev = papersOf(exam.id);
  const papers: QuestionPaper[] = wanted.map((x) => {
    const setter = draft.setters.find((p) => p.classId === x.classId && p.subjectId === x.subjectId);
    const old = prev.find((p) => p.classId === x.classId && p.subjectId === x.subjectId && !p.isPractical);
    if (old) return { ...old, setterId: setter?.teacherId ?? old.setterId, deadline: setter?.deadline ?? old.deadline };
    return {
      id: `pp-${exam.id}-${x.classId}-${x.subjectId}`,
      examId: exam.id,
      classId: x.classId,
      subjectId: x.subjectId,
      setterId: setter?.teacherId ?? null,
      deadline: setter?.deadline || draft.papersDeadline,
      status: "not-started",
      version: 0,
      pages: 0,
      content: null,
      versions: [],
      answerKey: false,
      comments: [],
      history: [{ id: nextId("h"), at: stampNow(), by: "System", text: `Assigned to ${teacherRef(setter?.teacherId ?? null)?.name ?? "—"}` }],
      locked: false,
      remindedAt: null,
    };
  });
  const practicals = prev.filter((p) => p.isPractical && wanted.some((x) => x.classId === p.classId && x.subjectId === p.subjectId && x.practicalFM > 0));
  s.papers = [...s.papers.filter((p) => p.examId !== exam.id), ...papers, ...practicals];
  delete s.drafts[exam.id];
  // Reminders before the deadline (automation).
  const staff = staffInput();
  const reminders = schedulePaperReminders(
    papers.map((p) => ({ id: p.id, setterId: p.setterId, deadline: p.deadline, status: p.status })),
    s.today,
    (id) => staff.teachers.find((t) => t.id === id)?.name ?? "the setter",
  );
  s.notifications.unshift(...reminders.map((r) => ({ id: nextId("en"), at: r.at, audience: "teachers" as const, message: r.message })));
  touch();
  return exam;
}

/** A draft copy of last year's exam, moved to this session (same weekdays). */
function copyFromLastYear(sourceId: string): ExamDraft {
  const src = requireExam(sourceId);
  const shiftBy = 364;
  const setups = setupsOf(src.id).map((x) => ({ ...x, examId: "" }));
  const draft: ExamDraft = {
    id: null,
    name: src.name,
    type: src.type,
    startDate: add(src.startDate, shiftBy),
    endDate: add(src.endDate, shiftBy),
    classIds: [...src.classIds],
    weightage: src.weightage,
    rules: { ...src.rules },
    papersDeadline: add(src.papersDeadline, shiftBy),
    setups,
    setters: [],
    step: 1,
  };
  draft.setters = settersFor(draft.classIds, setups, draft.papersDeadline);
  const saved = saveDraft(draft);
  saved.setups = saved.setups.map((x) => ({ ...x, examId: saved.id as string }));
  db().drafts[saved.id as string] = saved;
  return saved;
}

function duplicateExam(id: string): ExamDraft {
  const d = draftOf(id);
  const saved = saveDraft({ ...d, id: null, name: `${d.name} (copy)`, step: 0 });
  saved.setups = saved.setups.map((x) => ({ ...x, examId: saved.id as string }));
  db().drafts[saved.id as string] = saved;
  return saved;
}

function hasMarks(examId: string) {
  return db().marks.some((m) => m.examId === examId);
}

function archiveExam(id: string) {
  const e = requireExam(id);
  if (e.status === "in-progress" || e.status === "marking") throw new ServiceError("An exam in progress can't be archived.");
  e.status = "archived";
  touch();
}

function deleteExam(id: string) {
  const e = requireExam(id);
  if (hasMarks(id) || e.resultsPublishedAt) throw new ServiceError("This exam has marks. Archive it instead.");
  const s = db();
  s.exams = s.exams.filter((x) => x.id !== id);
  s.setups = s.setups.filter((x) => x.examId !== id);
  s.papers = s.papers.filter((x) => x.examId !== id);
  s.routine = s.routine.filter((x) => x.examId !== id);
  s.duties = s.duties.filter((x) => x.examId !== id);
  s.seats = s.seats.filter((x) => x.examId !== id);
  delete s.drafts[id];
  touch();
}

/* ── Question papers ──────────────────────────────────────────────────── */

const subjectLite = (id: string): SubjectRefLite => reference().subjects.find((s) => s.id === id) ?? { id, name: id, short: id, colorIndex: 10 };
const paperLabel = (p: QuestionPaper) => `${subjectLite(p.subjectId).name}${p.isPractical ? " (Practical)" : ""} · Class ${p.classId.slice(1)}`;
/** The marks a paper is written for: theory, or practical for a practical paper. */
const paperFullMarks = (p: Pick<QuestionPaper, "isPractical">, setup: ExamSubjectSetup | null) => (setup ? (p.isPractical ? setup.practicalFM : setup.theoryFM) : null);
const setupFor = (p: Pick<QuestionPaper, "examId" | "classId" | "subjectId">) => setupsOf(p.examId, p.classId).find((x) => x.subjectId === p.subjectId) ?? null;

function requirePaper(id: string): QuestionPaper {
  const p = db().papers.find((x) => x.id === id);
  if (!p) throw new ServiceError("Question paper not found.");
  return p;
}

function checkOf(p: QuestionPaper): PaperCheck | null {
  if (!p.content) return null;
  const setup = setupFor(p);
  const s = db();
  return checkPaper(p.content, {
    fullMarks: paperFullMarks(p, setup) ?? p.content.header.fullMarks,
    time: Number(p.classId.slice(1)) <= 3 ? "1.5 hrs" : "3 hrs",
    answerKey: p.answerKey,
    chapters: chaptersFor(p.classId, p.subjectId),
    pastQuestions: s.pastQuestions.filter((q) => q.subjectId === p.subjectId && q.grade === Number(p.classId.slice(1))),
  });
}

function cardOf(p: QuestionPaper): PaperCardView {
  const s = db();
  const check = p.status === "not-started" ? null : checkOf(p);
  const setup = setupFor(p);
  const outside = check?.outOfSyllabus[0];
  const repeat = check?.similar[0];
  const late = p.status !== "approved" && p.status !== "submitted" && p.deadline < s.today;
  const fullMarks = paperFullMarks(p, setup);
  const subject = subjectLite(p.subjectId);
  // How much of the chapter blueprint the paper carries.
  const covered = check ? check.blueprint.reduce((n, b) => n + Math.min(b.actual, b.target), 0) : 0;
  return {
    id: p.id,
    status: p.status,
    classId: p.classId,
    classLabel: `Class ${p.classId.slice(1)}`,
    subject: p.isPractical ? { ...subject, name: `${subject.name} (Practical)`, fullName: `${subject.name} (Practical)` } : subject,
    setter: teacherRef(p.setterId),
    deadline: p.deadline,
    overdue: late,
    overdueDays: late ? daysBetween(p.deadline, s.today) : 0,
    isPractical: Boolean(p.isPractical),
    coverage: check && (p.status === "submitted" || p.status === "approved") ? Math.min(100, Math.round(covered)) : null,
    pages: p.status === "not-started" ? 0 : p.pages,
    version: p.version,
    marksOk: check ? check.total === (fullMarks ?? check.total) : null,
    fullMarks: fullMarks ?? 100,
    aiNote: p.status === "redo" ? (p.comments.find((c) => !c.resolved)?.text ?? null) : outside ? `Q${outside.number} is out of syllabus` : repeat ? `Q${repeat.number} repeats ${repeat.source}` : null,
    locked: p.locked,
    remindedAt: p.remindedAt,
  };
}

function paperBoard(examId: string): PaperBoard {
  const s = db();
  const exam = requireExam(examId);
  const papers = papersOf(examId);
  const counts = { "not-started": 0, drafting: 0, submitted: 0, redo: 0, approved: 0 } as Record<PaperStatus, number>;
  for (const p of papers) counts[p.status]++;
  const submitted = papers.filter((p) => p.status === "submitted");
  const checks = submitted.map((p) => ({ p, c: checkOf(p) }));
  return {
    exam,
    deadline: exam.papersDeadline,
    daysLeft: daysBetween(s.today, exam.papersDeadline),
    counts,
    cards: [...papers]
      .map((p) => ({ card: cardOf(p), at: p.status === "submitted" ? (p.versions.at(-1)?.at ?? "") : p.status === "approved" ? (p.history.find((h) => h.text.startsWith("Approved"))?.at ?? "") : "" }))
      .filter((x) => canSeePaper(x.card.classId, x.card.subject.id))
      .sort((a, b) => Number(b.card.overdue) - Number(a.card.overdue) || b.at.localeCompare(a.at) || a.card.deadline.localeCompare(b.card.deadline) || a.card.classId.localeCompare(b.card.classId, undefined, { numeric: true }) || a.card.subject.name.localeCompare(b.card.subject.name))
      .map((x) => x.card),
    security: { ...s.paperSecurity },
    accessLog: s.accessLog.slice(0, 5),
    ai: {
      checked: submitted.length,
      totalsMismatch: checks.filter((x) => x.c && x.c.items.some((i) => !i.ok && (i.id === "total" || i.id.startsWith("mismatch")))).map((x) => x.p.id),
      repeats: checks.filter((x) => x.c && x.c.similar.length > 0).map((x) => x.p.id),
    },
  };
}

function paperDetail(examId: string, paperId: string): PaperDetail {
  const s = db();
  const p = requirePaper(paperId);
  if (p.examId !== examId) throw new ServiceError("This paper belongs to another exam.");
  const card = cardOf(p);
  if (!canSeePaper(card.classId, card.subject.id)) throw new ServiceError("You don't have access to this paper.");
  s.accessLog.unshift({ id: nextId("log"), at: stampNow(), by: seedProfile().principal.name, text: `Opened ${paperLabel(p)}` });
  return {
    paper: structuredClone(p),
    exam: requireExam(examId),
    classLabel: `Class ${p.classId.slice(1)}`,
    grade: Number(p.classId.slice(1)),
    subject: subjectLite(p.subjectId),
    setter: teacherRef(p.setterId),
    setup: setupFor(p),
    check: checkOf(p),
    chapters: chaptersFor(p.classId, p.subjectId),
    security: { ...s.paperSecurity },
  };
}

/** Which board moves are allowed (drag-and-drop and buttons share this). */
export function paperMoveRule(from: PaperStatus, to: PaperStatus): string | null {
  if (from === to) return null;
  const allowed: Record<PaperStatus, PaperStatus[]> = {
    "not-started": [],
    drafting: [],
    submitted: ["approved", "redo"],
    redo: [],
    approved: ["submitted"],
  };
  if (allowed[from].includes(to)) return null;
  if (from === "not-started" || from === "drafting" || from === "redo") return "Only the setter can submit a paper — send a reminder instead.";
  return `A paper can't go from "${PAPER_LABEL[from]}" to "${PAPER_LABEL[to]}".`;
}

const PAPER_LABEL: Record<PaperStatus, string> = { "not-started": "Not started", drafting: "Drafting", submitted: "In review", redo: "Redo", approved: "Approved" };

const history = (p: QuestionPaper, text: string) => p.history.unshift({ id: nextId("h"), at: stampNow(), by: seedProfile().principal.name, text });

/** The words a notification about a paper or a marks sheet needs. */
const paperData = (p: QuestionPaper) => ({ subject: subjectLite(p.subjectId).name, className: `Class ${p.classId.slice(1)}`, exam: requireExam(p.examId).name, examId: p.examId });
const sheetData = (x: MarksSheet) => ({ subject: subjectLite(x.subjectId).name, className: `Class ${sectionShortOf(x.sectionId)}`, exam: requireExam(x.examId).name });

function auditPaper(p: QuestionPaper, action: "approved" | "returned", before: string, after: string, reason?: string) {
  const data = paperData(p);
  const label = `${data.subject} ${data.className}`;
  auditService.record({ module: "exams", area: "papers", action, kind: action === "approved" ? "approve" : "reject", item: `Question paper ${label}: ${after}`, record: { module: "exams", type: "question paper", id: p.id, label, route: `/exams/${p.examId}/papers/${p.id}` }, changes: [{ field: "status", label: "Status", before, after }], reason: reason ?? null });
}
function auditSheet(x: MarksSheet, action: "approved" | "returned", after: string, reason?: string) {
  const data = sheetData(x);
  const label = `${data.className} ${data.subject}`;
  auditService.record({ module: "exams", area: "marks", action, kind: action === "approved" ? "approve" : "reject", item: `Marks ${label}: ${after}`, record: { module: "exams", type: "marks of", id: `${x.examId}:${x.sectionId}:${x.subjectId}`, label, route: `/exams/${x.examId}/marks` }, changes: [{ field: "status", label: "Status", before: "Submitted", after }], reason: reason ?? null });
}

function approvePaper(id: string) {
  const p = requirePaper(id);
  const rule = paperMoveRule(p.status, "approved");
  if (rule) throw new ServiceError(rule);
  p.status = "approved";
  p.locked = db().paperSecurity.lockApproved;
  for (const c of p.comments) c.resolved = true;
  history(p, p.locked ? "Approved and locked" : "Approved");
  notify("teachers", `${paperLabel(p)} approved`);
  touch();
  auditPaper(p, "approved", "Waiting for review", p.locked ? "Approved and locked" : "Approved");
  resolveNotification({ module: "exams", recordId: p.id, types: ["paper-submitted"], outcome: "Approved" });
  emitNotification("paper-approved", { id: p.id, to: { teacherIds: p.setterId ? [p.setterId] : [] }, data: paperData(p) });
  return cardOf(p);
}

function requestRedo(id: string, text: string, questionId: string | null) {
  const p = requirePaper(id);
  if (!text.trim()) throw new ServiceError("Say what needs to change.");
  const rule = paperMoveRule(p.status, "redo");
  if (rule) throw new ServiceError(rule);
  p.status = "redo";
  p.locked = false;
  p.comments.push({ id: nextId("cm"), questionId, author: PRINCIPAL, text: text.trim(), at: stampNow(), replies: [], resolved: false });
  history(p, "Redo requested");
  notify("teachers", `Redo requested: ${paperLabel(p)} — ${text.trim()}`);
  touch();
  auditPaper(p, "returned", "Waiting for review", "Sent back", text.trim());
  resolveNotification({ module: "exams", recordId: p.id, types: ["paper-submitted"], outcome: "Sent back" });
  emitNotification("paper-redo", { id: p.id, to: { teacherIds: p.setterId ? [p.setterId] : [] }, data: { ...paperData(p), note: text.trim() } });
  return cardOf(p);
}

/** Approved → back to review (unlocks; logged). */
function reopenPaper(id: string, reason: string) {
  const p = requirePaper(id);
  if (p.status !== "approved") throw new ServiceError("Only approved papers can be reopened.");
  p.status = "submitted";
  p.locked = false;
  history(p, `Unlocked for review: ${reason || "no reason given"}`);
  db().accessLog.unshift({ id: nextId("log"), at: stampNow(), by: seedProfile().principal.name, text: `Unlocked ${paperLabel(p)}` });
  touch();
  return cardOf(p);
}

/** Admin edits make a new version (the setter sees what changed). */
function updatePaperContent(id: string, content: PaperContent, note: string) {
  const p = requirePaper(id);
  if (p.locked) throw new ServiceError("This paper is locked. Unlock it first.");
  const version = p.version + 1;
  if (!p.versions.length && p.content) p.versions.push({ version: p.version || 1, content: p.content, at: stampNow(), note: "Before edit" });
  p.versions.push({ version, content: structuredClone(content), at: stampNow(), note: note || "Edited in review" });
  p.version = version;
  p.content = structuredClone(content);
  history(p, `Edited (v${version})`);
  touch();
  return paperDetail(p.examId, p.id);
}

const PRINCIPAL = { id: "principal", get name() { return seedProfile().principal.name; }, photoUrl: null };

function addComment(id: string, text: string, questionId: string | null) {
  const p = requirePaper(id);
  if (!text.trim()) throw new ServiceError("Write a comment first.");
  p.comments.push({ id: nextId("cm"), questionId, author: PRINCIPAL, text: text.trim(), at: stampNow(), replies: [], resolved: false });
  touch();
}

function replyComment(id: string, commentId: string, text: string) {
  const c = requirePaper(id).comments.find((x) => x.id === commentId);
  if (!c) throw new ServiceError("Comment not found.");
  c.replies.push({ id: nextId("rp"), author: PRINCIPAL, text: text.trim(), at: stampNow() });
  touch();
}

function resolveComment(id: string, commentId: string, resolved: boolean) {
  const c = requirePaper(id).comments.find((x) => x.id === commentId);
  if (!c) throw new ServiceError("Comment not found.");
  c.resolved = resolved;
  touch();
}

function remindPapers(examId: string, ids?: string[]) {
  const papers = papersOf(examId).filter((p) => (ids ? ids.includes(p.id) : p.status === "not-started" || p.status === "drafting" || p.status === "redo"));
  const teachers = new Set<string>();
  for (const p of papers) {
    p.remindedAt = stampNow();
    if (p.setterId) teachers.add(p.setterId);
  }
  for (const t of teachers) notify("teachers", `Paper reminder sent to ${teacherRef(t)?.name ?? "a setter"}`);
  touch();
  for (const p of papers.filter((x) => x.setterId && x.deadline < db().today)) emitNotification("paper-overdue", { id: p.id, to: { teacherIds: [p.setterId!] }, data: { ...paperData(p), due: formatDate(p.deadline) } });
  return { papers: papers.length, teachers: teachers.size };
}

/** Dev / demo: the setter submits (a redo comes back as the next version with the comment resolved). */
function simulateSubmission(id: string) {
  const p = requirePaper(id);
  if (p.status === "approved" || p.status === "submitted") throw new ServiceError("This paper is already in.");
  const setup = setupFor(p);
  const grade = Number(p.classId.slice(1));
  const content =
    p.content ??
    generateContent({ school: schoolName(), exam: requireExam(p.examId).name, grade, subjectId: p.subjectId, subjectName: subjectLite(p.subjectId).name, fm: paperFullMarks(p, setup) ?? 75, passMarks: (p.isPractical ? setup?.passPractical : setup?.passTheory) ?? 27, time: grade <= 3 ? "1.5 hrs" : "3 hrs", seed: `${p.id}-sim` });
  // A redo fixes the questions the comments point at.
  if (p.status === "redo") {
    for (const c of p.comments.filter((x) => !x.resolved)) {
      c.resolved = true;
      c.replies.push({ id: nextId("rp"), author: teacherRef(p.setterId) ?? PRINCIPAL, text: `Updated in v${p.version + 1} ✓`, at: stampNow() });
    }
    const known = chaptersFor(p.classId, p.subjectId);
    for (const sec of content.sections) for (const q of sec.questions) if (!known.some((c) => c.id === q.chapterId)) q.chapterId = known[0]?.id ?? "";
  }
  const version = Math.max(1, p.version + (p.status === "redo" ? 1 : p.version ? 0 : 1));
  p.versions.push({ version, content: structuredClone(content), at: stampNow(), note: p.status === "redo" ? "Resubmitted after redo" : "Submitted" });
  p.version = version;
  p.content = content;
  p.pages = p.pages || 4;
  p.answerKey = true;
  p.status = "submitted";
  p.history.unshift({ id: nextId("h"), at: stampNow(), by: teacherRef(p.setterId)?.name ?? "Setter", text: `Submitted v${version}` });
  touch();
  emitNotification("paper-submitted", { id: p.id, member: `${p.id}:v${version}`, actor: null, data: { ...paperData(p), person: teacherRef(p.setterId)?.name ?? "" } });
  return cardOf(p);
}

/* ── Routine ──────────────────────────────────────────────────────────── */

function examDayList(exam: Exam): RoutineDay[] {
  const roster = getRosterFacts();
  const out: RoutineDay[] = [];
  for (let d = exam.startDate; d <= exam.endDate; d = add(d, 1)) {
    const h = roster.holidays.find((x) => x.from <= d && d <= x.to);
    out.push(h ? { date: d, open: false, reason: h.name } : parseIsoDay(d).getDay() === 6 ? { date: d, open: false, reason: "Saturday" } : { date: d, open: true });
  }
  return out;
}

const openDays = (exam: Exam) => examDayList(exam).filter((d) => d.open).map((d) => d.date);

function routineView(examId: string): RoutineView {
  const s = db();
  const exam = requireExam(examId);
  const days = examDayList(exam);
  const open = days.filter((d) => d.open).map((d) => d.date);
  const entries = s.routine.filter((r) => r.examId === examId);
  const ref = reference();
  const classes = exam.classIds.map((id) => ({ id, name: ref.classes.find((c) => c.id === id)?.name ?? id, grade: Number(id.slice(1)) }));
  const clashes = routineClashes(entries, open);
  const label = (id: string) => subjectLite(id).short;
  return {
    exam,
    days,
    classes,
    entries: entries.map((e) => {
      const setup = setupsOf(examId, e.classId).find((x) => x.subjectId === e.subjectId);
      return { ...e, subject: subjectLite(e.subjectId), fullMarks: (e.isPractical ? setup?.practicalFM : setup?.theoryFM) ?? 0 };
    }),
    rules: s.routineRules,
    checks: { examDays: open.length, onePerDay: !clashes.some((c) => c.includes("two papers")), clashes, holidays: days.filter((d) => !d.open).map((d) => ({ date: d.date, reason: d.reason ?? "" })) },
    gaps: classes.map((c) => ({ classId: c.id, className: c.name, gaps: hardGaps(entries, c.id, open, s.routineRules).map((g) => ({ from: label(g.from), to: label(g.to), days: g.days, ok: g.days >= s.routineRules.gapDays })) })),
    // Students report half an hour before the paper starts, whichever shift it is.
    bell: { report: fromMinutes(toMinutes(exam.startTime) - 30), start: exam.startTime, end: exam.endTime },
    published: Boolean(exam.routinePublishedAt),
  };
}

function checkRoutineMove(examId: string, entryId: string, date: string) {
  const exam = requireExam(examId);
  const entries = db().routine.filter((r) => r.examId === examId);
  const e = entries.find((x) => x.id === entryId);
  if (!e) return { verdict: "blocked" as const, reason: "Paper not found" };
  return validateRoutineMove(e, date, entries, openDays(exam), db().routineRules, (id) => subjectLite(id).name);
}

function moveRoutineEntry(examId: string, entryId: string, date: string) {
  const check = checkRoutineMove(examId, entryId, date);
  if (check.verdict === "blocked") throw new ServiceError(check.reason ?? "Can't move there.");
  const s = db();
  const e = s.routine.find((x) => x.id === entryId);
  if (!e) throw new ServiceError("Paper not found.");
  const occupant = s.routine.find((x) => x.examId === examId && x.classId === e.classId && x.date === date && x.id !== e.id);
  if (occupant) occupant.date = e.date;
  e.date = date;
  afterRoutineChange(examId);
  return check;
}

function afterRoutineChange(examId: string) {
  const exam = requireExam(examId);
  touch();
  // A published routine is live in the timetable: keep the exam days in sync.
  if (exam.routinePublishedAt) getTimetableFacts().examsChanged();
}

function regenerateRoutine(examId: string) {
  const s = db();
  const exam = requireExam(examId);
  const fresh = generateRoutine({
    examId,
    days: openDays(exam),
    classes: exam.classIds.map((classId) => ({
      classId,
      subjects: [
        ...setupsOf(examId, classId).filter((x) => x.included).map((x) => ({ subjectId: x.subjectId, isPractical: false })),
        ...papersOf(examId).filter((p) => p.classId === classId && p.isPractical).map((p) => ({ subjectId: p.subjectId, isPractical: true })),
      ],
    })),
    rules: s.routineRules,
    start: exam.startTime,
    end: exam.endTime,
  });
  s.routine = [...s.routine.filter((r) => r.examId !== examId), ...fresh];
  afterRoutineChange(examId);
  return fresh.length;
}

function publishRoutine(examId: string, audience: { parents: boolean; students: boolean }) {
  const exam = requireExam(examId);
  if (!db().routine.some((r) => r.examId === examId)) throw new ServiceError("Generate the routine first.");
  exam.routinePublishedAt = stampNow();
  if (audience.parents) notify("parents", `${exam.name} routine published`);
  if (audience.students) notify("students", `${exam.name} routine published`);
  notify("teachers", `${exam.name}: exam days added to the timetable`);
  touch();
  getTimetableFacts().examsChanged();
  emitNotification("routine-published", { id: exam.id, to: { teacherIds: [...new Set(db().sheets.filter((x) => x.examId === exam.id).flatMap((x) => (x.teacherId ? [x.teacherId] : [])))] }, data: { exam: exam.name, dates: formatDateRange(exam.startDate, exam.endDate) } });
  return { days: openDays(exam).length };
}

function setExamShift(examId: string, morning: boolean) {
  const exam = requireExam(examId);
  exam.shift = morning ? "morning" : "day";
  exam.startTime = morning ? "07:00" : "10:00";
  exam.endTime = morning ? "10:00" : "13:00";
  for (const r of db().routine.filter((x) => x.examId === examId)) Object.assign(r, { start: exam.startTime, end: exam.endTime });
  afterRoutineChange(examId);
}

/* ── Seating & invigilation ───────────────────────────────────────────── */

const studentOf = (id: string) => getRosterFacts().student(id);

function dutyView(d: InvigilationDuty): DutyView {
  const s = db();
  const room = s.rooms.find((r) => r.id === d.roomId) ?? { id: d.roomId, name: d.roomId, rows: 6, cols: 6, floor: 1 };
  const t = teacherRef(d.teacherId);
  const dept = staffInput().teachers.find((x) => x.id === d.teacherId)?.department ?? "";
  return { id: d.id, date: d.date, room, teacher: t ? { ...t, subject: DEPT_LABEL[dept] ?? dept } : null, source: d.source };
}

const DEPT_LABEL: Record<string, string> = { mathematics: "Mathematics", science: "Science", english: "English", nepali: "Nepali", social: "Social", computer: "Computer", others: "Health & PE" };

function seatingView(examId: string, date?: string, roomId?: string): SeatingView {
  const s = db();
  const exam = requireExam(examId);
  const dates = openDays(exam);
  const day = date && dates.includes(date) ? date : dates[0];
  const seats = s.seats.filter((x) => x.examId === examId && x.date === day);
  const usedIds = [...new Set(seats.map((x) => x.roomId))];
  const rooms = s.rooms.filter((r) => usedIds.includes(r.id)).map((room) => {
    const own = seats.filter((x) => x.roomId === room.id);
    return { room, count: own.length, classes: [...new Set(own.map((x) => sectionShortOf(studentOf(x.studentId)?.sectionId ?? "")))].sort() };
  });
  const room = rooms.find((r) => r.room.id === roomId)?.room ?? rooms[0]?.room ?? null;
  const writing = s.routine.filter((r) => r.examId === examId && r.date === day).reduce((n, r) => n + reference().classes.find((c) => c.id === r.classId)!.sections.reduce((m, x) => m + x.students, 0), 0);
  const duties = s.duties.filter((d) => d.examId === examId);
  const load = new Map<string, number>();
  for (const d of duties) if (d.teacherId) load.set(d.teacherId, (load.get(d.teacherId) ?? 0) + 1);
  const counts = [...load.values()];
  const today = duties.filter((d) => d.date === day);
  return {
    exam,
    dates,
    date: day,
    kpis: {
      seated: seats.length,
      writing,
      roomsUsed: rooms.length,
      roomsTotal: s.rooms.length,
      assigned: today.filter((d) => d.teacherId).length,
      unassigned: today.filter((d) => !d.teacherId).length,
      avgDuties: counts.length ? Math.round((counts.reduce((a, b) => a + b, 0) / counts.length) * 10) / 10 : 0,
      minDuties: counts.length ? Math.min(...counts) : 0,
      maxDuties: counts.length ? Math.max(...counts) : 0,
    },
    rooms,
    room,
    seats: room
      ? seats
          .filter((x) => x.roomId === room.id)
          .map((x) => {
            const st = studentOf(x.studentId);
            return { row: x.row, col: x.col, studentId: x.studentId, name: st?.name ?? "Student", roll: st?.roll ?? 0, classId: x.classId, sectionShort: sectionShortOf(st?.sectionId ?? "") };
          })
      : [],
    duties: today.map(dutyView).sort((a, b) => a.room.name.localeCompare(b.room.name, undefined, { numeric: true })),
    balance: spreadOf(
      [...load.entries()]
        .map(([teacherId, n]) => ({ teacherId, name: teacherRef(teacherId)?.name.replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "") ?? teacherId, duties: n }))
        .sort((a, b) => b.duties - a.duties || a.name.localeCompare(b.name)),
      6,
    ),
    rules: { ...s.seatingRules },
    confirmed: Boolean(exam.seatingConfirmedAt),
  };
}

/** `count` items spread evenly over a sorted list (first and last included). */
function spreadOf<T>(sorted: T[], count: number): T[] {
  if (sorted.length <= count) return sorted;
  return Array.from({ length: count }, (_, i) => sorted[Math.round((i * (sorted.length - 1)) / (count - 1))]);
}

const sectionShortOf = (sectionId: string) => staffInput().sections.find((x) => x.id === sectionId)?.short ?? sectionId;

function checkSeatSwap(examId: string, date: string, a: string, b: string) {
  const seats = db().seats.filter((x) => x.examId === examId && x.date === date).map((x) => ({ roomId: x.roomId, row: x.row, col: x.col, studentId: x.studentId, classId: x.classId }));
  return validateSeatSwap(seats, a, b);
}

function swapSeats(examId: string, date: string, a: string, b: string) {
  const check = checkSeatSwap(examId, date, a, b);
  if (!check.ok) throw new ServiceError(check.reason ?? "Can't swap these students.");
  const s = db();
  const sa = s.seats.find((x) => x.examId === examId && x.date === date && x.studentId === a);
  const sb = s.seats.find((x) => x.examId === examId && x.date === date && x.studentId === b);
  if (!sa || !sb) throw new ServiceError("Student not seated.");
  [sa.studentId, sb.studentId] = [sb.studentId, sa.studentId];
  [sa.classId, sb.classId] = [sb.classId, sa.classId];
  touch();
}

function invigilatorCandidates() {
  const staff = staffInput();
  const subjectsOf = new Map<string, string[]>();
  for (const a of staff.assignments) if (a.teacherId) subjectsOf.set(a.teacherId, [...new Set([...(subjectsOf.get(a.teacherId) ?? []), a.subjectId])]);
  return staff.teachers.filter((t) => t.active).map((t) => ({ id: t.id, name: t.name, subjectIds: subjectsOf.get(t.id) ?? [], unavailable: (d: string) => staff.approvedLeaves.some((l) => l.teacherId === t.id && l.from <= d && d <= l.to) }));
}

function slotOf(d: InvigilationDuty) {
  const s = db();
  const classes = new Set(s.seats.filter((x) => x.examId === d.examId && x.date === d.date && x.roomId === d.roomId).map((x) => x.classId));
  return { date: d.date, roomId: d.roomId, subjectIds: s.routine.filter((r) => r.examId === d.examId && r.date === d.date && classes.has(r.classId)).map((r) => r.subjectId) };
}

function suggestDuty(dutyId: string) {
  const s = db();
  const d = s.duties.find((x) => x.id === dutyId);
  if (!d) throw new ServiceError("Duty not found.");
  const all = s.duties.filter((x) => x.examId === d.examId).map((x) => ({ ...slotOf(x), teacherId: x.teacherId }));
  return suggestInvigilators(slotOf(d), invigilatorCandidates(), all, 3).map((x) => ({ ...x, photoUrl: teacherRef(x.teacherId)?.photoUrl ?? null }));
}

function assignDuty(dutyId: string, teacherId: string | null) {
  const s = db();
  const d = s.duties.find((x) => x.id === dutyId);
  if (!d) throw new ServiceError("Duty not found.");
  if (teacherId && s.duties.some((x) => x.id !== d.id && x.date === d.date && x.teacherId === teacherId)) throw new ServiceError(`${teacherRef(teacherId)?.name ?? "That teacher"} already invigilates another room that day.`);
  d.teacherId = teacherId;
  d.source = "manual";
  touch();
  getTimetableFacts().examsChanged();
}

function regenerateSeating(examId: string) {
  const s = db();
  const exam = requireExam(examId);
  const roster = getRosterFacts();
  const byClass = new Map<string, ReturnType<typeof roster.students>>();
  for (const st of roster.students()) {
    const classId = staffInput().sections.find((x) => x.id === st.sectionId)?.classId;
    if (classId) byClass.set(classId, [...(byClass.get(classId) ?? []), st]);
  }
  const seats: SeatAssignment[] = [];
  const slots: { date: string; roomId: string; subjectIds: string[] }[] = [];
  for (const date of openDays(exam)) {
    const writing = s.routine.filter((r) => r.examId === examId && r.date === date);
    const pool = writing.flatMap((r) => (byClass.get(r.classId) ?? []).map((st) => ({ id: st.id, classId: r.classId, siblingKey: siblingKeyOf(st.id), specialNeeds: s.specialNeeds.includes(st.id) })));
    const plan = generateSeating(pool, s.rooms, s.seatingRules, hashSeed(`${examId}-${date}-${s.seq}`));
    for (const x of plan.seats) seats.push({ examId, date, roomId: x.roomId, row: x.row, col: x.col, studentId: x.studentId, classId: x.classId });
    for (const roomId of new Set(plan.seats.map((x) => x.roomId))) {
      const inRoom = new Set(plan.seats.filter((x) => x.roomId === roomId).map((x) => x.classId));
      slots.push({ date, roomId, subjectIds: writing.filter((r) => inRoom.has(r.classId)).map((r) => r.subjectId) });
    }
  }
  const assigned = assignInvigilators(slots, invigilatorCandidates());
  s.seats = [...s.seats.filter((x) => x.examId !== examId), ...seats];
  s.duties = [...s.duties.filter((x) => x.examId !== examId), ...assigned.map((d) => ({ id: nextId("duty"), examId, date: d.date, roomId: d.roomId, teacherId: d.teacherId, source: "auto" as const }))];
  exam.seatingConfirmedAt = null;
  touch();
  getTimetableFacts().examsChanged();
  return { seated: seats.length, duties: assigned.length, open: assigned.filter((d) => !d.teacherId).length };
}

function confirmSeating(examId: string) {
  const exam = requireExam(examId);
  const open = db().duties.filter((d) => d.examId === examId && !d.teacherId).length;
  if (open) throw new ServiceError(`${open} ${open === 1 ? "room needs" : "rooms need"} an invigilator first.`);
  exam.seatingConfirmedAt = stampNow();
  notify("teachers", `${exam.name}: invigilation duties confirmed — they're in your timetable`);
  notify("students", `${exam.name}: seat plans and admit cards are ready`);
  touch();
  getTimetableFacts().examsChanged();
}

function admitCards(examId: string, sectionId: string): AdmitCard[] {
  const s = db();
  const exam = requireExam(examId);
  const sec = staffInput().sections.find((x) => x.id === sectionId);
  if (!sec) return [];
  const routine = s.routine.filter((r) => r.examId === examId && r.classId === sec.classId).sort((a, b) => a.date.localeCompare(b.date));
  const examIds = setupsOf(examId, sec.classId).filter((x) => x.included).map((x) => x.subjectId);
  const first = routine[0]?.date;
  return getRosterFacts()
    .rosterOf(sectionId)
    .map((st) => {
      const seat = s.seats.find((x) => x.examId === examId && x.date === first && x.studentId === st.id);
      const room = seat ? s.rooms.find((r) => r.id === seat.roomId) : undefined;
      return {
        student: { id: st.id, name: st.name, roll: st.roll, photoUrl: st.photoUrl, sectionShort: sec.short, className: sec.className },
        exam,
        room: room?.name ?? null,
        seat: seat ? `${String.fromCharCode(65 + seat.row)}${seat.col + 1}` : null,
        papers: routine.filter((r) => sits(st.id, sec.classId, r.subjectId, examIds)).map((r) => ({ date: r.date, subject: `${subjectLite(r.subjectId).name}${r.isPractical ? " (Practical)" : ""}`, start: r.start, end: r.end })),
      };
    });
}

/* ── Class tests ──────────────────────────────────────────────────────── */

function checkTestPolicy(input: ClassTestInput, exceptId?: string): string | null {
  const s = db();
  const p = s.policy;
  if (!input.sectionId || !input.subjectId || !input.date) return "Choose the class, subject and date.";
  if (parseIsoDay(input.date).getDay() === 6) return "No tests on Saturday.";
  const h = getRosterFacts().holidays.find((x) => x.from <= input.date && input.date <= x.to);
  if (h) return `${h.name} is a holiday.`;
  const max = input.kind === "monthly" ? p.monthlyMax : p.weeklyMax;
  if (input.maxMarks > max) return `${input.kind === "monthly" ? "Monthly" : "Weekly"} tests are out of ${max} marks at most.`;
  const sameDay = s.classTests.filter((t) => t.id !== exceptId && t.sectionId === input.sectionId && t.date === input.date && t.approval !== "rejected");
  if (sameDay.length >= p.maxPerClassPerDay) return `${sectionShortOf(input.sectionId)} already has ${sameDay.length} tests on that day (max ${p.maxPerClassPerDay}).`;
  if (input.kind === "weekly") {
    const start = add(input.date, -parseIsoDay(input.date).getDay());
    const week = s.classTests.filter((t) => t.id !== exceptId && t.sectionId === input.sectionId && t.subjectId === input.subjectId && t.kind === "weekly" && t.date >= start && t.date <= add(start, 6) && t.approval !== "rejected");
    if (week.length >= p.weeklyPerSubject) return `${subjectLite(input.subjectId).name} already has a weekly test for ${sectionShortOf(input.sectionId)} this week.`;
  }
  return null;
}

function classTestsView(weekOfDate?: string): ClassTestsView {
  const s = db();
  const anchor = weekOfDate ?? s.today;
  const start = add(anchor, -parseIsoDay(anchor).getDay());
  const days = Array.from({ length: 6 }, (_, i) => add(start, i));
  const month = s.today.slice(0, 7);
  const tests = s.classTests.filter((t) => canSeeSheet(t.sectionId, t.subjectId));
  const thisMonth = tests.filter((t) => t.date.startsWith(month) && t.approval !== "rejected");
  const inWeek = tests.filter((t) => t.date >= days[0] && t.date <= days[5] && t.approval !== "rejected");
  // Classes with a test this week, the busiest first; topped up to five rows.
  const load = new Map<string, number>();
  for (const t of inWeek) load.set(t.sectionId, (load.get(t.sectionId) ?? 0) + 1);
  const upper = myExamSections(staffInput().sections.filter((x) => x.grade >= 5)).sort((a, b) => b.grade - a.grade || a.section.localeCompare(b.section));
  const waiting = new Set(tests.filter((t) => t.approval === "pending").map((t) => t.sectionId));
  const rank = (id: string) => (load.get(id) ?? 0) * 2 + (waiting.has(id) ? 1 : 0);
  const rows = [...new Set([...load.keys(), ...waiting, ...upper.map((x) => x.id)])]
    .sort((a, b) => rank(b) - rank(a) || sectionShortOf(b).localeCompare(sectionShortOf(a), undefined, { numeric: true }))
    .slice(0, 5)
    .map((id) => ({ sectionId: id, short: sectionShortOf(id) }))
    .sort((a, b) => b.short.localeCompare(a.short, undefined, { numeric: true }));
  // Compliance: tests that were due this month (approved, before today) vs held (marked).
  const byTeacher = new Map<string, { subject: string; planned: number; done: number; last: string | null }>();
  for (const t of thisMonth) {
    if (!t.teacherId || t.approval !== "approved" || t.date >= s.today) continue;
    const cur = byTeacher.get(t.teacherId) ?? { subject: subjectLite(t.subjectId).fullName ?? t.subjectId, planned: 0, done: 0, last: null };
    cur.planned++;
    if (t.avgScore !== null) {
      cur.done++;
      cur.last = !cur.last || t.date > cur.last ? t.date : cur.last;
    }
    byTeacher.set(t.teacherId, cur);
  }
  const all = [...byTeacher.entries()].map(([id, v]) => ({ teacher: teacherRef(id) ?? { id, name: id, photoUrl: null }, subject: v.subject, planned: v.planned, done: v.done, lastDate: v.last }));
  const behind = all.filter((c) => c.done < c.planned).sort((a, b) => b.done / b.planned - a.done / a.planned);
  // Behind first (the closest to catching up on top), then others up to three rows.
  const compliance = [...behind, ...all.filter((c) => c.done >= c.planned).sort((a, b) => b.planned - a.planned)].slice(0, Math.max(3, Math.min(6, behind.length)));
  const scored = thisMonth.filter((t) => t.avgScore !== null);
  return {
    kpis: {
      thisMonth: thisMonth.length,
      trend: [28, 31, 35, 33, 38, 41, 44, thisMonth.length],
      pending: tests.filter((t) => t.approval === "pending").length,
      avgScore: scored.length ? Math.round(scored.reduce((n, t) => n + (t.avgScore ?? 0), 0) / scored.length) : 0,
      behind: behind.length,
      behindPeople: behind.map((c) => c.teacher),
    },
    week: { start, days, rows, tests: inWeek.filter((t) => rows.some((r) => r.sectionId === t.sectionId)).map(testView) },
    queue: tests.filter((t) => t.approval === "pending").sort((a, b) => a.date.localeCompare(b.date)).map(testView),
    month: [...thisMonth].sort((a, b) => a.date.localeCompare(b.date) || a.sectionId.localeCompare(b.sectionId, undefined, { numeric: true })).map(testView),
    policy: { ...s.policy },
    compliance,
  };
}

function scheduleTest(input: ClassTestInput): ClassTestView {
  const problem = checkTestPolicy(input);
  if (problem) throw new ServiceError(problem);
  const s = db();
  const t = {
    id: nextId("ct"),
    sessionId: currentSession().id,
    kind: input.kind,
    teacherId: staffInput().assignments.find((a) => a.sectionId === input.sectionId && a.subjectId === input.subjectId)?.teacherId ?? null,
    sectionId: input.sectionId,
    subjectId: input.subjectId,
    date: input.date,
    maxMarks: input.maxMarks,
    topic: input.topic.trim() || "Class test",
    approval: s.policy.needsApproval ? ("pending" as const) : ("approved" as const),
    aiNote: null,
    avgScore: null,
  };
  s.classTests.push(t);
  touch();
  return testView(t);
}

function decideTest(id: string, approval: "approved" | "rejected") {
  const t = db().classTests.find((x) => x.id === id);
  if (!t) throw new ServiceError("Test not found.");
  t.approval = approval;
  notify("teachers", `${sectionShortOf(t.sectionId)} ${subjectLite(t.subjectId).name} test ${approval}`);
  touch();
}

function editTest(id: string, input: ClassTestInput) {
  const t = db().classTests.find((x) => x.id === id);
  if (!t) throw new ServiceError("Test not found.");
  const problem = checkTestPolicy(input, id);
  if (problem) throw new ServiceError(problem);
  Object.assign(t, { sectionId: input.sectionId, subjectId: input.subjectId, date: input.date, kind: input.kind, maxMarks: input.maxMarks, topic: input.topic, aiNote: null });
  touch();
}

/* ── Marks ────────────────────────────────────────────────────────────── */

const sheetKey = (sectionId: string, subjectId: string) => `${sectionId}|${subjectId}`;
const lockDate = (exam: Exam) => (exam.rules.lockAfterDays ? add(exam.endDate, exam.rules.lockAfterDays) : null);
const marksLocked = (exam: Exam) => Boolean(exam.marksLockedAt) || Boolean(exam.resultsPublishedAt);

/* ── Data scope: what the acting user may see (lib/access) ────────────── */

/** Classes this user may see in exams (a teacher: the ones they teach). */
function myExamSections<T extends { id: string }>(rows: T[]): T[] {
  const limit = sectionLimit("exams");
  return limit ? rows.filter((x) => limit.has(x.id)) : rows;
}
/** One class × subject: a class teacher sees every subject of the class, a subject teacher their own. */
const canSeeSheet = (sectionId: string, subjectId: string) => !scopedSubject() || sessionCan("exams.view", { sectionId, subjectId });
function assertExamSection(sectionId: string) {
  const limit = sectionLimit("exams");
  if (limit && !limit.has(sectionId)) throw new ServiceError("You don't have access to this class.");
}
function assertSheet(sectionId: string, subjectId: string) {
  if (!canSeeSheet(sectionId, subjectId)) throw new ServiceError("You don't have access to this class and subject.");
}
/** Question papers belong to a class and subject: own subjects, or the class teacher's class. */
function canSeePaper(classId: string, subjectId: string) {
  const user = scopedSubject();
  const limit = sectionLimit("exams");
  if (!user || !limit) return true;
  return user.links.classTeacherOf.some((id) => id.startsWith(`${classId}-`)) || (user.links.subjectIds.includes(subjectId) && [...limit].some((id) => id.startsWith(`${classId}-`)));
}

function marksOverview(examId: string): MarksOverview {
  const s = db();
  const exam = requireExam(examId);
  const staff = staffInput();
  const sections = myExamSections(staff.sections.filter((x) => exam.classIds.includes(x.classId))).sort((a, b) => b.grade - a.grade || a.section.localeCompare(b.section));
  const taught = (classId: string, subjectId: string) => setupsOf(examId, classId).some((x) => x.subjectId === subjectId && x.included);
  const subjects = examSubjects(examId).filter((sub) => sections.some((sec) => canSeeSheet(sec.id, sub.id)));
  const sheets = s.sheets.filter((x) => x.examId === examId && canSeeSheet(x.sectionId, x.subjectId));
  const flags = s.flags.filter((f) => s.marks.some((m) => m.examId === examId) && f.sectionId && sheets.some((x) => x.sectionId === f.sectionId && x.subjectId === f.subjectId) && !f.resolved);
  const cells: Record<string, MatrixStatus> = {};
  for (const sec of sections)
    for (const sub of subjects) {
      const sheet = sheets.find((x) => x.sectionId === sec.id && x.subjectId === sub.id);
      cells[sheetKey(sec.id, sub.id)] = flags.some((f) => f.sectionId === sec.id && f.subjectId === sub.id) ? "flagged" : (sheet?.status ?? "not-started");
    }
  const all = sheets.length;
  const done = sheets.filter((x) => x.status !== "not-started" && x.status !== "in-progress").length;
  const marksBy = (studentId: string | null, subjectId: string) => s.marks.find((m) => m.examId === examId && m.studentId === studentId && m.subjectId === subjectId);
  const students = sections.reduce((n, x) => n + getRosterFacts().rosterOf(x.id).length, 0);
  return {
    exam,
    kpis: { progress: all ? Math.round((done / all) * 100) : 0, students, papers: papersOf(examId).length, verified: sheets.filter((x) => x.status === "verified" || x.status === "approved").length, flagged: flags.length, lockDate: lockDate(exam), locked: marksLocked(exam) },
    sections: sections.map((x) => ({ id: x.id, short: x.short })),
    subjects,
    cells,
    notTaught: sections.flatMap((sec) => subjects.filter((sub) => !taught(sec.classId, sub.id)).map((sub) => sheetKey(sec.id, sub.id))),
    flags: flags.map((f) => {
      const st = f.studentId ? studentOf(f.studentId) : null;
      const m = marksBy(f.studentId, f.subjectId);
      const setup = setupsOf(examId, staff.sections.find((x) => x.id === f.sectionId)?.classId).find((x) => x.subjectId === f.subjectId);
      const full = setup ? setup.theoryFM + setup.practicalFM : 100;
      return {
        ...f,
        student: st ? { id: st.id, name: st.name, photoUrl: st.photoUrl } : null,
        sectionShort: sectionShortOf(f.sectionId),
        subjectName: subjectLite(f.subjectId).name,
        marks: m ? `${(m.theory ?? 0) + (m.practical ?? 0)}/${full}` : "—",
        teacher: teacherRef(sheets.find((x) => x.sectionId === f.sectionId && x.subjectId === f.subjectId)?.teacherId ?? null),
      };
    }),
    canSimulate: !sheets.length && exam.status !== "draft",
  };
}

function marksSheetView(examId: string, sectionId: string, subjectId: string): MarksSheetView {
  const s = db();
  const exam = requireExam(examId);
  const sec = staffInput().sections.find((x) => x.id === sectionId);
  if (!sec) throw new ServiceError("Class not found.");
  assertSheet(sectionId, subjectId);
  const classSetups = setupsOf(examId, sec.classId);
  const setup = classSetups.find((x) => x.subjectId === subjectId) ?? defaultSetups(examId, [sec.classId]).find((x) => x.subjectId === subjectId) ?? defaultSetup(examId, sec.classId, sec.grade, subjectId);
  const examIds = classSetups.filter((x) => x.included).map((x) => x.subjectId);
  const sheet = s.sheets.find((x) => x.examId === examId && x.sectionId === sectionId && x.subjectId === subjectId) ?? { examId, sectionId, subjectId, status: "not-started" as const, teacherId: null, submittedAt: null, note: null };
  const flags = s.flags.filter((f) => f.sectionId === sectionId && f.subjectId === subjectId && !f.resolved);
  const rows: MarksSheetRow[] = getRosterFacts()
    .rosterOf(sectionId)
    .filter((st) => sits(st.id, sec.classId, subjectId, examIds))
    .map((st) => {
      const m = s.marks.find((x) => x.examId === examId && x.studentId === st.id && x.subjectId === subjectId);
      const entry = { theory: m?.theory ?? null, practical: m?.practical ?? null, absent: m?.absent ?? false };
      return { studentId: st.id, name: st.name, roll: st.roll, ...entry, total: (entry.theory ?? 0) + (entry.practical ?? 0), errors: m ? validateEntry(entry, setup) : [], flag: flags.find((f) => f.studentId === st.id)?.message ?? null };
    });
  const full = setup.theoryFM + setup.practicalFM;
  const present = rows.filter((r) => !r.absent && (r.theory !== null || r.practical !== null));
  const pcts = present.map((r) => (r.total / Math.max(1, full)) * 100);
  const bins = [
    { label: "0–40", test: (p: number) => p < 41 },
    { label: "41–60", test: (p: number) => p >= 41 && p < 61 },
    { label: "61–70", test: (p: number) => p >= 61 && p < 71 },
    { label: "71–80", test: (p: number) => p >= 71 && p < 81 },
    { label: "81–100", test: (p: number) => p >= 81 },
  ];
  return {
    sheet: { ...sheet },
    sectionShort: sec.short,
    subject: subjectLite(subjectId),
    setup,
    teacher: teacherRef(sheet.teacherId),
    rows,
    stats: {
      avg: pcts.length ? round1(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0,
      highest: present.length ? Math.max(...present.map((r) => r.total)) : 0,
      passRate: present.length ? Math.round((present.filter((r) => r.theory !== null && r.theory >= setup.passTheory && (!setup.practicalFM || (r.practical ?? 0) >= setup.passPractical)).length / present.length) * 100) : 0,
      histogram: bins.map((b) => ({ label: b.label, value: pcts.length ? Math.round((pcts.filter(b.test).length / pcts.length) * 100) : 0 })),
    },
    locked: marksLocked(exam),
    log: s.marksLog.filter((l) => l.key === `${examId}|${sectionId}|${subjectId}`).slice(0, 8),
  };
}

function requireSheet(examId: string, sectionId: string, subjectId: string): MarksSheet {
  const sheet = db().sheets.find((x) => x.examId === examId && x.sectionId === sectionId && x.subjectId === subjectId);
  if (!sheet) throw new ServiceError("No marks entered for this class and subject yet.");
  return sheet;
}

function updateMark(examId: string, studentId: string, subjectId: string, patch: { theory?: number | null; practical?: number | null; absent?: boolean }) {
  const s = db();
  const exam = requireExam(examId);
  if (marksLocked(exam)) throw new ServiceError("Marks are locked for this exam.");
  const st = studentOf(studentId);
  if (!st) throw new ServiceError("Student not found.");
  assertCan("exams.edit", scopedSubject() ? { sectionId: st.sectionId, subjectId } : undefined);
  const sec = staffInput().sections.find((x) => x.id === st.sectionId);
  const setup = setupsOf(examId, sec?.classId).find((x) => x.subjectId === subjectId);
  if (!setup) throw new ServiceError("This subject isn't in the exam.");
  let m = s.marks.find((x) => x.examId === examId && x.studentId === studentId && x.subjectId === subjectId);
  const before = m ? `${m.absent ? "absent" : `${m.theory ?? "—"}${setup.practicalFM ? ` + ${m.practical ?? "—"}` : ""}`}` : "—";
  const next = { theory: m?.theory ?? null, practical: m?.practical ?? null, absent: m?.absent ?? false, ...patch };
  const errors = validateEntry(next, setup);
  if (errors.length) throw new ServiceError(errors[0]);
  if (!m) {
    m = { examId, studentId, sectionId: st.sectionId, subjectId, theory: null, practical: null, absent: false };
    s.marks.push(m);
  }
  Object.assign(m, next);
  const after = `${m.absent ? "absent" : `${m.theory ?? "—"}${setup.practicalFM ? ` + ${m.practical ?? "—"}` : ""}`}`;
  if (before !== after) {
    const label = `${st.name} · ${subjectLite(subjectId).name}`;
    auditService.record({ module: "exams", area: "marks", action: "updated", item: `Marks of ${label}`, record: { module: "exams", type: "marks of", id: `${examId}:${st.sectionId}:${subjectId}`, label, route: `/exams/${examId}/marks` }, changes: [{ field: "marks", label: "Marks", before: before === "—" ? null : before, after }], targets: [studentId] });
  }
  s.marksLog.unshift({ id: nextId("ml"), key: `${examId}|${st.sectionId}|${subjectId}`, at: stampNow(), by: seedProfile().principal.name, text: `${st.name}: ${before} → ${after}` });
  // A corrected entry clears its flag.
  for (const f of s.flags) if (f.studentId === studentId && f.subjectId === subjectId && !f.resolved) f.resolved = true;
  touch();
}

function acceptFlag(flagId: string) {
  const f = db().flags.find((x) => x.id === flagId);
  if (!f) throw new ServiceError("Flag not found.");
  f.resolved = true;
  touch();
}

function askTeacher(flagIds: string[]) {
  const s = db();
  const flags = s.flags.filter((f) => flagIds.includes(f.id));
  for (const f of flags) {
    const sheet = s.sheets.find((x) => x.sectionId === f.sectionId && x.subjectId === f.subjectId && s.marks.some((m) => m.examId === x.examId));
    notify("teachers", `Please check ${sectionShortOf(f.sectionId)} ${subjectLite(f.subjectId).name}: ${f.message} (${teacherRef(sheet?.teacherId ?? null)?.name ?? "teacher"})`);
  }
  touch();
  return flags.length;
}

function returnSheet(examId: string, sectionId: string, subjectId: string, note: string) {
  const sheet = requireSheet(examId, sectionId, subjectId);
  if (marksLocked(requireExam(examId))) throw new ServiceError("Marks are locked for this exam.");
  if (!note.trim()) throw new ServiceError("Say what needs correcting.");
  sheet.status = "returned";
  sheet.note = note.trim();
  notify("teachers", `${sectionShortOf(sectionId)} ${subjectLite(subjectId).name} marks returned: ${note.trim()}`);
  touch();
  const key = `${examId}:${sectionId}:${subjectId}`;
  auditSheet(sheet, "returned", "Returned for correction", note.trim());
  resolveNotification({ module: "exams", recordId: key, types: ["marks-flagged"], outcome: "Returned" });
  emitNotification("marks-returned", { id: key, to: { teacherIds: sheet.teacherId ? [sheet.teacherId] : [] }, data: { ...sheetData(sheet), note: note.trim() } });
}

function approveSheet(examId: string, sectionId: string, subjectId: string) {
  const sheet = requireSheet(examId, sectionId, subjectId);
  if (db().flags.some((f) => f.sectionId === sectionId && f.subjectId === subjectId && !f.resolved)) throw new ServiceError("Clear the flags on this sheet first.");
  sheet.status = "approved";
  touch();
  const key = `${examId}:${sectionId}:${subjectId}`;
  auditSheet(sheet, "approved", "Approved");
  resolveNotification({ module: "exams", recordId: key, types: ["marks-flagged", "marks-returned", "marks-deadline", "marks-overdue"], outcome: "Approved" });
  emitNotification("marks-approved", { id: key, to: { teacherIds: sheet.teacherId ? [sheet.teacherId] : [] }, data: { ...sheetData(sheet), by: currentSubject().name } });
}

function approveAllVerified(examId: string) {
  const s = db();
  const flagged = new Set(s.flags.filter((f) => !f.resolved).map((f) => sheetKey(f.sectionId, f.subjectId)));
  const ready = s.sheets.filter((x) => x.examId === examId && x.status === "verified" && !flagged.has(sheetKey(x.sectionId, x.subjectId)));
  for (const x of ready) x.status = "approved";
  touch();
  return ready.length;
}

function lockMarks(examId: string) {
  const exam = requireExam(examId);
  const result = lockMarksAfter({ endDate: exam.endDate, lockAfterDays: exam.rules.lockAfterDays }, db().today, true);
  exam.marksLockedAt = result.lockAt;
  notify("teachers", `${exam.name} marks entry locked`);
  touch();
}

/** Dev / demo: teachers enter this exam's marks (mixed statuses, a few anomalies). */
function simulateMarksEntry(examId: string) {
  const s = db();
  const exam = requireExam(examId);
  if (s.sheets.some((x) => x.examId === examId)) throw new ServiceError("Marks are already being entered.");
  const staff = staffInput();
  const roster = getRosterFacts();
  const rand = mulberry32(hashSeed(`sim-${examId}`));
  const statuses: MarksSheet["status"][] = ["approved", "approved", "verified", "verified", "entered", "entered", "approved", "in-progress"];
  const previous = new Map<string, number>();
  const prevExam = s.exams.find((e) => e.resultsPublishedAt && e.sessionId === exam.sessionId && e.id !== examId);
  if (prevExam) for (const r of resultsFor(prevExam.id)) for (const sub of r.subjects) previous.set(`${r.studentId}|${sub.subjectId}`, sub.percentage);
  const created: MarksEntry[] = [];
  for (const sec of staff.sections.filter((x) => exam.classIds.includes(x.classId))) {
    for (const setup of setupsOf(examId, sec.classId).filter((x) => x.included)) {
      const status = statuses[Math.floor(rand() * statuses.length)];
      s.sheets.push({ examId, sectionId: sec.id, subjectId: setup.subjectId, status, teacherId: staff.assignments.find((a) => a.sectionId === sec.id && a.subjectId === setup.subjectId)?.teacherId ?? null, submittedAt: status === "in-progress" ? null : stampNow(), note: null });
      const examIds = setupsOf(examId, sec.classId).filter((x) => x.included).map((x) => x.subjectId);
      for (const st of roster.rosterOf(sec.id).filter((x) => sits(x.id, sec.classId, setup.subjectId, examIds))) {
        const prev = previous.get(`${st.id}|${setup.subjectId}`) ?? 65;
        const pct = Math.min(99, Math.max(15, prev + (rand() - 0.45) * 16)) / 100;
        const absent = rand() < 0.004;
        const half = status === "in-progress" && rand() < 0.4;
        const entry: MarksEntry = { examId, studentId: st.id, sectionId: sec.id, subjectId: setup.subjectId, theory: absent || half ? null : Math.round(setup.theoryFM * pct), practical: absent || half || !setup.practicalFM ? null : Math.round(setup.practicalFM * Math.min(1, 0.7 + pct * 0.28)), absent };
        created.push(entry);
      }
    }
  }
  s.marks.push(...created);
  // Three design anomalies: a sudden jump, practical above full marks, a likely typo.
  const pick = (sectionId: string, subjectId: string, k: number) => created.filter((m) => m.sectionId === sectionId && m.subjectId === subjectId)[k];
  const jump = pick(seedSection("c9-B"), "math", 3);
  if (jump) {
    jump.theory = 98;
    previous.set(`${jump.studentId}|math`, 41);
  }
  const over = pick(seedSection("c10-A"), "science", 2);
  if (over) over.practical = 30;
  const typo = pick(seedSection("c8-A"), "english", 4);
  if (typo) {
    typo.theory = 69;
    typo.practical = 20;
    previous.set(`${typo.studentId}|english`, 88);
  }
  const setupMap = new Map(setupsOf(examId).map((x) => [x.subjectId, x]));
  const raw = detectAnomalies({ entries: created.filter((m) => Number(m.sectionId.slice(1, m.sectionId.indexOf("-"))) >= 4), setups: setupMap, previous })
    .filter((f) => f.type !== "missing")
    .sort((a, b) => Number(b.type === "possible-typo") - Number(a.type === "possible-typo"))
    .slice(0, 6);
  for (const f of raw) {
    s.flags.push({ ...f, id: nextId("flag"), resolved: false });
    const sheet = s.sheets.find((x) => x.examId === examId && x.sectionId === f.sectionId && x.subjectId === f.subjectId);
    if (sheet && sheet.status === "approved") sheet.status = "verified";
  }
  if (exam.status === "in-preparation" || exam.status === "planned" || exam.status === "in-progress") exam.status = "marking";
  touch();
  for (const flag of s.flags.filter((f) => !f.resolved)) {
    const sheet = s.sheets.find((x) => x.examId === examId && x.sectionId === flag.sectionId && x.subjectId === flag.subjectId);
    if (sheet) emitNotification("marks-flagged", { id: `${examId}:${sheet.sectionId}:${sheet.subjectId}`, auto: "Unusual marks found", data: { ...sheetData(sheet), note: flag.message } });
  }
  return { sheets: s.sheets.filter((x) => x.examId === examId).length, flags: raw.length };
}

function marksExport(examId: string) {
  const s = db();
  const staff = staffInput();
  return s.marks
    .filter((m) => m.examId === examId)
    .map((m) => {
      const st = studentOf(m.studentId);
      return [sectionShortOf(m.sectionId), st?.roll ?? "", st?.name ?? "", subjectLite(m.subjectId).name, m.absent ? "Absent" : (m.theory ?? ""), m.absent ? "" : (m.practical ?? ""), m.absent ? "" : (m.theory ?? 0) + (m.practical ?? 0)];
    })
    .sort((a, b) => String(a[0]).localeCompare(String(b[0]), undefined, { numeric: true }) || Number(a[1]) - Number(b[1]));
  void staff;
}

/* ── Grading ──────────────────────────────────────────────────────────── */

function gradingProblems(g: GradingSettings): string[] {
  const out: string[] = [];
  for (const sc of g.schemes) for (const i of validateScheme(sc)) out.push(`${sc.name}: ${i.message}`);
  const total = g.weights.reduce((n, w) => n + w.pct, 0);
  if (total !== 100) out.push(`Result weightage adds up to ${total}%, not 100%.`);
  const covered = new Set(g.schemes.flatMap((x) => x.appliesTo));
  const missing = reference().classes.filter((c) => !covered.has(c.id));
  if (missing.length) out.push(`${missing.map((c) => c.name).join(", ")} ${missing.length === 1 ? "has" : "have"} no grading scheme.`);
  return out;
}

function saveGrading(next: GradingSettings): GradingSaveResult {
  const problems = gradingProblems(next);
  if (problems.length) throw new ServiceError(problems[0]);
  const s = db();
  const withMarks = s.exams.filter((e) => s.marks.some((m) => m.examId === e.id));
  const before = new Map(withMarks.map((e) => [e.id, new Map(resultsFor(e.id).map((r) => [r.studentId, `${r.grade}|${r.gpa}|${r.result}`]))]));
  s.grading = structuredClone(next);
  touch();
  let changed = 0;
  let publishedWouldChange = 0;
  const recalculated: string[] = [];
  for (const e of withMarks) {
    if (e.resultsPublishedAt) {
      // Published results stay as published; count who would change on a re-publish.
      const fresh = computeResults(e.id);
      const old = before.get(e.id);
      publishedWouldChange += fresh.filter((r) => old?.get(r.studentId) !== `${r.grade}|${r.gpa}|${r.result}`).length;
      continue;
    }
    recalculated.push(e.name);
    const old = before.get(e.id);
    changed += resultsFor(e.id).filter((r) => old?.get(r.studentId) !== `${r.grade}|${r.gpa}|${r.result}`).length;
  }
  return { recalculated, changedStudents: changed, publishedWouldChange };
}

/* ── Results ──────────────────────────────────────────────────────────── */

function resultRows(examId: string, sectionId?: string): ResultRow[] {
  const roster = getRosterFacts();
  return resultsFor(examId)
    .filter((r) => !sectionId || r.sectionId === sectionId)
    .map((r) => {
      const st = roster.student(r.studentId);
      return { ...r, name: st?.name ?? "Student", roll: st?.roll ?? 0, photoUrl: st?.photoUrl ?? null };
    });
}

/** Pass % of the same students in last session's finals (null without history). */
function lastSessionPassRate(results: StudentResult[]): number | null {
  const previous = db().previous;
  let counted = 0;
  let passed = 0;
  for (const r of results) {
    const finals = r.subjects.map((x) => previous[`${r.studentId}|${x.subjectId}`]).filter((v): v is number => v !== undefined);
    if (!finals.length) continue;
    counted++;
    if (finals.every((v) => v >= 35)) passed++;
  }
  return counted ? round1((passed / counted) * 100) : null;
}

function resultsView(examId: string, sectionId?: string): ResultsView {
  const s = db();
  const exam = requireExam(examId);
  const staff = staffInput();
  const limit = sectionLimit("exams");
  const all = resultRows(examId).filter((r) => !limit || limit.has(r.sectionId));
  const sections = myExamSections(staff.sections.filter((x) => exam.classIds.includes(x.classId) && x.grade >= 4)).sort((a, b) => b.grade - a.grade || a.section.localeCompare(b.section)).map((x) => ({ id: x.id, short: x.short, classId: x.classId }));
  const sec = sections.find((x) => x.id === sectionId) ?? sections[0];
  const graded = all.filter((r) => schemeFor(`c${r.sectionId.slice(1, r.sectionId.indexOf("-"))}`).type === "letter-gpa");
  const passed = all.filter((r) => r.result === "pass").length;
  const prev = s.exams.filter((e) => e.resultsPublishedAt && e.id !== examId && e.startDate < exam.startDate).sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
  const prevStats = prev ? resultStats(prev.id) : null;
  const passRate = all.length ? round1((passed / all.length) * 100) : 0;
  const gpas = graded.map((r) => r.gpa ?? 0);
  // Against the exam before this one, else last session's finals.
  const before = prevStats ? prevStats.passRate : lastSessionPassRate(all);
  const letter = s.grading.schemes.find((x) => x.type === "letter-gpa");
  const subjects = examSubjects(examId);
  const sheets = s.sheets.filter((x) => x.examId === examId);
  return {
    exam,
    published: Boolean(exam.resultsPublishedAt),
    overview: { students: all.length, passRate, passDelta: before !== null && all.length ? round1(passRate - before) : null, avgGpa: gpas.length ? Math.round((gpas.reduce((a, b) => a + b, 0) / gpas.length) * 100) / 100 : 0, aPlus: graded.filter((r) => r.grade === "A+").length, failed: all.length - passed },
    sections,
    sectionId: sec?.id ?? "",
    rows: sec ? all.filter((r) => r.sectionId === sec.id).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || b.percentage - a.percentage) : [],
    subjects,
    distribution: (letter?.bands ?? []).map((b) => ({ grade: b.grade, tone: b.tone, count: graded.filter((r) => r.grade === b.grade).length })),
    top: [...graded]
      .filter((r) => r.result === "pass")
      .sort((a, b) => (b.gpa ?? 0) - (a.gpa ?? 0) || b.percentage - a.percentage)
      .slice(0, 3)
      .map((r) => ({ ...r, sectionShort: sectionShortOf(r.sectionId) })),
    subjectPerformance: subjects.map((sub) => {
      const list = graded.flatMap((r) => r.subjects.filter((x) => x.subjectId === sub.id && !x.absent).map((x) => x.percentage));
      return { subject: sub, avg: list.length ? round1(list.reduce((a, b) => a + b, 0) / list.length) : 0 };
    }),
    schoolAvg: graded.length ? round1(graded.reduce((n, r) => n + r.percentage, 0) / graded.length) : 0,
    checklist: {
      marksApproved: { done: sheets.filter((x) => x.status === "approved").length, total: sheets.length },
      calculated: all.length > 0,
      reportCards: { done: s.reportCards.filter((c) => c.examId === examId && c.status !== "remarks-pending").length, total: all.length },
    },
    scheduledFor: exam.resultsScheduledFor,
    withheld: all.filter((r) => r.result === "withheld").length,
  };
}

function studentResultView(examId: string, studentId: string): StudentResultView {
  const row = resultRows(examId).find((r) => r.studentId === studentId);
  if (!row) throw new ServiceError("No result for this student in this exam.");
  const s = db();
  const history = s.exams
    .filter((e) => (e.resultsPublishedAt || e.id === examId) && e.status !== "draft")
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((e) => ({ e, r: resultsFor(e.id).find((x) => x.studentId === studentId) }))
    .filter((x) => x.r)
    .map((x) => ({ examId: x.e.id, examName: x.e.name.replace(" Exam", ""), percentage: x.r?.percentage ?? 0, gpa: x.r?.gpa ?? null }));
  return { result: { ...row, sectionShort: sectionShortOf(row.sectionId) }, subjects: reference().subjects, history };
}

function searchStudents(q: string) {
  const needle = q.trim().toLowerCase();
  if (needle.length < 2) return [];
  return getRosterFacts()
    .students()
    .filter((st) => st.name.toLowerCase().includes(needle))
    .slice(0, 8)
    .map((st) => ({ id: st.id, name: st.name, sectionShort: sectionShortOf(st.sectionId), photoUrl: st.photoUrl }));
}

function publishResults(examId: string, input: { students: boolean; parents: boolean; holdUnpaid: boolean; scheduleFor: string | null }) {
  const s = db();
  const exam = requireExam(examId);
  if (exam.resultsPublishedAt) throw new ServiceError("Results are already published.");
  const sheets = s.sheets.filter((x) => x.examId === examId);
  const pending = sheets.filter((x) => x.status !== "approved").length;
  if (!sheets.length || pending) throw new ServiceError(pending ? `${pending} marks ${pending === 1 ? "sheet is" : "sheets are"} not approved yet.` : "There are no marks to publish.");
  exam.rules = { ...exam.rules };
  s.holdUnpaid[examId] = input.holdUnpaid;
  if (input.scheduleFor) {
    exam.resultsScheduledFor = input.scheduleFor;
    touch();
    return { scheduled: input.scheduleFor, published: 0, withheld: 0 };
  }
  exam.resultsPublishedAt = stampNow();
  exam.resultsScheduledFor = null;
  exam.status = "results-published";
  exam.marksLockedAt = exam.marksLockedAt ?? stampNow();
  touch();
  // Freeze what was published.
  const results = computeResults(examId);
  s.published[examId] = results;
  resultsCache.delete(examId);
  for (const r of results) if (!s.reportCards.some((c) => c.examId === examId && c.studentId === r.studentId)) s.reportCards.push({ examId, studentId: r.studentId, remark: "", remarkSource: "ai", status: "generated" });
  const msgs = onResultsPublished({ name: exam.name }, input, results.filter((r) => r.result === "withheld").length);
  for (const m of msgs) notify(m.audience, m.message);
  touch();
  auditService.record({ module: "exams", area: "results", action: "published", item: `Results published: ${exam.name}`, record: { module: "exams", type: "results of", id: exam.id, label: exam.name, route: `/exams/${exam.id}/results` }, meta: { students: results.length } });
  emitNotification("results-published", { id: exam.id, to: { studentIds: results.map((r) => r.studentId) }, data: { exam: exam.name, summary: `${results.length} report cards are ready` } });
  return { scheduled: null, published: results.length, withheld: results.filter((r) => r.result === "withheld").length };
}

function resultsExport(examId: string) {
  return resultRows(examId).map((r) => [sectionShortOf(r.sectionId), r.roll, r.name, ...r.subjects.map((x) => x.grade), r.percentage, r.gpa ?? "", r.rank ?? "", r.result]);
}

/* ── Report cards ─────────────────────────────────────────────────────── */

function reportCardOf(examId: string, studentId: string) {
  const s = db();
  let c = s.reportCards.find((x) => x.examId === examId && x.studentId === studentId);
  if (!c) {
    c = { examId, studentId, remark: "", remarkSource: s.reportSettings.remarksMode === "ai" ? "ai" : "none", status: s.reportSettings.remarksMode === "ai" ? "generated" : "remarks-pending" };
    s.reportCards.push(c);
  }
  if (!c.remark && c.remarkSource === "ai") {
    const r = resultsFor(examId).find((x) => x.studentId === studentId);
    if (r) c.remark = draftRemarkText(r, studentOf(studentId)?.name ?? "The student");
  }
  return c;
}

/** A short, personal remark from the result (the mock AI; teachers can edit it). */
export function draftRemarkText(r: StudentResult, name: string): string {
  const first = name.split(" ")[0];
  const sorted = [...r.subjects].sort((a, b) => b.percentage - a.percentage);
  const best = sorted[0] ? subjectLite(sorted[0].subjectId).name : "";
  const weak = sorted[sorted.length - 1];
  if (r.result === "fail") return `${first} needs steady support in ${r.failedSubjects.map((x) => subjectLite(x).name).join(" and ")}. Regular practice at home will help a lot.`;
  if (r.percentage >= 90) return `Excellent performance! ${first} shines in ${best}. Keep it up.`;
  if (r.percentage >= 75) return `Very good work, ${first}. Strong in ${best}; a little more practice in ${weak ? subjectLite(weak.subjectId).name : "weaker subjects"} will lift the result further.`;
  return `${first} is making progress, especially in ${best}. Focus on ${weak ? subjectLite(weak.subjectId).name : "daily revision"} next term.`;
}

function reportCardList(examId: string, sectionId: string): ReportCardListItem[] {
  assertExamSection(sectionId);
  const results = resultsFor(examId).filter((r) => r.sectionId === sectionId);
  return results
    .map((r) => {
      const st = studentOf(r.studentId);
      const c = db().reportCards.find((x) => x.examId === examId && x.studentId === r.studentId);
      return { studentId: r.studentId, name: st?.name ?? "Student", photoUrl: st?.photoUrl ?? null, gpa: r.gpa, status: c?.status ?? "generated" };
    })
    .sort((a, b) => (studentOf(a.studentId)?.roll ?? 0) - (studentOf(b.studentId)?.roll ?? 0));
}

function reportCardData(examId: string, studentId: string): ReportCardData {
  const exam = requireExam(examId);
  const result = resultsFor(examId).find((r) => r.studentId === studentId);
  if (result) assertExamSection(result.sectionId);
  const st = studentOf(studentId);
  if (!result || !st) throw new ServiceError("No result for this student.");
  const c = reportCardOf(examId, studentId);
  const sec = staffInput().sections.find((x) => x.id === st.sectionId);
  const classTeacher = staffInput().teachers.find((t) => t.classTeacherOf === st.sectionId);
  return {
    school: { name: branding().name, motto: branding().tagline, code: schoolCode(), logoUrl: branding().logo },
    signatures: { principal: principalSignature(), classTeacher: signatureOf(classTeacher?.name) },
    exam,
    student: { id: st.id, name: st.name, roll: st.roll, photoUrl: st.photoUrl, className: sec?.className ?? "", section: sec?.section ?? "", dob: birthDateOf(st.id, sec?.grade ?? 1, exam.startDate) },
    result,
    subjects: reference().subjects,
    classTeacher: classTeacher?.name ?? null,
    principal: schoolSetting("school.principalName"),
    remark: c.remark,
    remarkSource: c.remarkSource,
    verifyCode: `SA-${exam.id.toUpperCase()}-${hashSeed(studentId).toString(36).toUpperCase().slice(0, 6)}`,
  };
}

function updateRemark(examId: string, studentId: string, text: string) {
  const c = reportCardOf(examId, studentId);
  c.remark = text.trim();
  c.remarkSource = "manual";
  c.status = c.remark ? (c.status === "sent" ? "sent" : "generated") : "remarks-pending";
  touch();
}

function redraftRemark(examId: string, studentId: string) {
  const c = reportCardOf(examId, studentId);
  const r = resultsFor(examId).find((x) => x.studentId === studentId);
  if (!r) throw new ServiceError("No result for this student.");
  const variants = [draftRemarkText(r, studentOf(studentId)?.name ?? "The student"), `${(studentOf(studentId)?.name ?? "The student").split(" ")[0]} worked well this term. ${r.percentage >= 80 ? "Keep aiming high!" : "Steady effort will bring better results."}`];
  c.remark = variants[(variants.indexOf(c.remark) + 1) % variants.length];
  c.remarkSource = "ai";
  c.status = c.status === "sent" ? "sent" : "generated";
  touch();
  return c.remark;
}

function sendReportCards(examId: string, studentIds: string[]) {
  let n = 0;
  for (const id of studentIds) {
    const c = reportCardOf(examId, id);
    c.status = "sent";
    n++;
  }
  notify("parents", `${requireExam(examId).name} report cards sent to ${n} ${n === 1 ? "family" : "families"}`);
  touch();
  if (n) emitNotification("report-card-available", { id: examId, to: { studentIds }, data: { exam: requireExam(examId).name } });
  return n;
}

/** The default grading settings (Reset to Default). */
function createExamSeedGrading(): GradingSettings {
  const classIds = reference().classes.map((c) => c.id);
  const terms = db().exams.filter((e) => e.sessionId === currentSession().id && e.type === "terminal" && e.status !== "draft" && e.status !== "archived").sort((a, b) => a.startDate.localeCompare(b.startDate));
  const pct = [20, 30, 40];
  return {
    schemes: [
      { id: "scheme-letter", name: "Letter Grade (GPA)", type: "letter-gpa", bands: NEB_BANDS.map((b) => ({ ...b })), appliesTo: classIds.filter((c) => Number(c.slice(1)) >= 4) },
      { id: "scheme-descriptive", name: "Descriptive (no GPA)", type: "descriptive", bands: DESCRIPTIVE_BANDS.map((b) => ({ ...b })), appliesTo: classIds.filter((c) => Number(c.slice(1)) <= 3) },
    ],
    pass: { separate: true, failIfAnySubjectFails: true, absentIsFail: true, graceMarks: 0 },
    weights: [...terms.slice(0, 3).map((e, i) => ({ id: e.id, label: e.name.replace(" Exam", ""), pct: pct[i] ?? 0 })), { id: "class-tests", label: "Class Tests", pct: 10 }],
    ranking: { by: "gpa", scope: "section", rankFailed: false },
    remarks: { mode: "ai" },
  };
}

/* ── Notifications ────────────────────────────────────────────────────── */

function notify(audience: "teachers" | "students" | "parents", message: string) {
  db().notifications.unshift({ id: nextId("en"), at: stampNow(), audience, message });
  // The same message goes out through the communication outbox.
  toRoles([audience], { source: "exams", trigger: /results/i.test(message) ? "Results published" : /routine/i.test(message) ? "Exam routine published" : "Exam update", automationId: /results/i.test(message) ? "auto-results" : /routine/i.test(message) ? "auto-routine" : null, channels: ["app"], title: message, body: message, kind: "announcement", label: audience === "teachers" ? "All teachers" : audience === "students" ? "All students" : "All parents" });
}

/* ── Facts for other modules (sync) ───────────────────────────────────── */

/**
 * Synchronous reads for the Dashboard, Student, Teacher and Timetable
 * services. (Callers wrap them in their own requests.)
 */
export function getExamFacts() {
  return {
    stamp: () => db().stamp,
    gradingSchemes: () => db().grading.schemes.length,
    currentExamId: () => currentExam()?.id ?? null,
    subjectName: (id: string) => subjectLite(id).name,
    /** The next exam that hasn't started (Dashboard countdown). */
    nextExam: () => {
      const s = db();
      const e = s.exams.filter((x) => x.type === "terminal" && x.status !== "archived" && x.status !== "draft" && x.startDate >= s.today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
      // Counted in days from today (not shifted by weeks), so the countdown agrees with the exam pages.
      return e ? { id: e.id, name: e.name, startDate: isoDay(shift(new Date(), { days: daysBetween(s.today, e.startDate) })), startTime: e.startTime } : null;
    },
    /** The exam marks / results pages open by default: one being marked, else the latest published. */
    markedExamId: () => {
      const s = db();
      const live = s.exams.filter((e) => e.status !== "archived");
      const marking = live.find((e) => !e.resultsPublishedAt && s.sheets.some((x) => x.examId === e.id));
      const published = live.filter((e) => e.resultsPublishedAt).sort((a, b) => (b.resultsPublishedAt ?? "").localeCompare(a.resultsPublishedAt ?? ""))[0];
      return marking?.id ?? published?.id ?? currentExam()?.id ?? null;
    },
    /** Exam days with the classes writing (published routines). */
    examDays: () => {
      const s = db();
      const out: { examId: string; name: string; date: string; grades: number[]; start: string; end: string }[] = [];
      for (const e of s.exams.filter((x) => x.routinePublishedAt && x.status !== "archived")) {
        const byDate = new Map<string, Set<number>>();
        for (const r of s.routine.filter((x) => x.examId === e.id)) byDate.set(r.date, (byDate.get(r.date) ?? new Set()).add(Number(r.classId.slice(1))));
        for (const [date, grades] of byDate) out.push({ examId: e.id, name: e.name, date: toSchoolDate(date), grades: [...grades].sort((a, b) => a - b), start: e.startTime, end: e.endTime });
      }
      return out.sort((a, b) => a.date.localeCompare(b.date));
    },
    /** Invigilation duties with a teacher (confirmed or auto-assigned). */
    duties: () => db().duties.filter((d) => d.teacherId).map((d) => ({ ...d, date: toSchoolDate(d.date), roomName: db().rooms.find((r) => r.id === d.roomId)?.name ?? d.roomId })),
    /** A student's published results, oldest first (Student Profile). */
    studentResults: (studentId: string) =>
      db()
        .exams.filter((e) => e.resultsPublishedAt)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .map((e) => ({ exam: e, result: resultsFor(e.id).find((r) => r.studentId === studentId) ?? null }))
        .filter((x): x is { exam: Exam; result: StudentResult } => Boolean(x.result)),
    /** Routine papers and class tests between two dates (Dashboard "Upcoming Exams"). */
    upcoming: (schoolFrom: string, schoolTo: string) => {
      const s = db();
      const from = toExamDate(schoolFrom);
      const to = toExamDate(schoolTo);
      const staff = staffInput();
      const subjectName = (id: string) => staff.subjects.find((x) => x.id === id)?.name ?? id;
      return [
        ...s.routine.filter((r) => r.date >= from && r.date <= to && s.exams.find((e) => e.id === r.examId)?.routinePublishedAt).map((r) => ({ id: r.id, title: `Class ${r.classId.slice(1)} ${subjectName(r.subjectId)}`, subjectId: r.subjectId, classId: r.classId, examId: r.examId as string | null, topic: null as string | null, date: r.date, start: r.start, end: r.end })),
        ...s.classTests.filter((t) => t.date >= from && t.date <= to && t.approval === "approved").map((t) => ({ id: t.id, title: `${staff.sections.find((x) => x.id === t.sectionId)?.short ?? ""} ${subjectName(t.subjectId)} test`, subjectId: t.subjectId, classId: t.sectionId.split("-")[0], examId: null as string | null, topic: t.topic as string | null, sectionId: t.sectionId, date: t.date, start: "11:00", end: "11:45" })),
      ]
        .map((x) => ({ ...x, date: toSchoolDate(x.date) }))
        .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
    },
    /** Pass % of a teacher's classes in their subjects (latest published exam). */
    teacherPassRate: (teacherId: string) => {
      const s = db();
      const last = s.exams.filter((e) => e.resultsPublishedAt && e.status !== "archived").sort((a, b) => (b.resultsPublishedAt ?? "").localeCompare(a.resultsPublishedAt ?? ""))[0];
      if (!last) return null;
      const mine = staffInput().assignments.filter((a) => a.teacherId === teacherId && reference().subjects.some((x) => x.id === a.subjectId));
      const subs = resultsFor(last.id).flatMap((r) => r.subjects.filter((x) => mine.some((a) => a.sectionId === r.sectionId && a.subjectId === x.subjectId)));
      return subs.length ? round1((subs.filter((x) => x.passed).length / subs.length) * 100) : null;
    },
  };
}

export type ExamFacts = ReturnType<typeof getExamFacts>;

/* ── Student app ──────────────────────────────────────────────────────── */

export interface StudentExamDay {
  date: string;
  subjectId: string;
  subject: string;
  start: string;
  end: string;
  /** Minutes. */
  duration: number;
  practical: boolean;
  /** Seat for the day, once the school has confirmed seating. */
  seat: { room: string; roomId: string; seat: string; row: number; col: number; rows: number; cols: number } | null;
}

export interface StudentExamPlan {
  exam: Exam;
  /** Report this many minutes before the first paper ("Report by 9:30"). */
  reportBy: string;
  days: StudentExamDay[];
  /** Seats and admit cards are published (seating confirmed). */
  admitReady: boolean;
  admitCard: AdmitCard | null;
  /** Chapters in this exam per subject (the syllabus up to this term) and whether the class has covered each. */
  syllabus: { subjectId: string; subject: string; chapters: { id: string; number: number; title: string; covered: boolean }[] }[];
}

/**
 * One student's exams, as the student app shows them: published routines,
 * confirmed seats and admit cards, published results and released class tests
 * only. Callers check that the student is the signed-in one.
 */
export function getStudentExamFacts(studentId: string) {
  const s = db();
  const st = studentOf(studentId);
  const sectionId = st?.sectionId ?? null;
  const classId = sectionId ? sectionId.split("-")[0] : null;
  const allowed = sectionLimit("exams");
  const own = studentLimit("exams");
  if ((own && !own.has(studentId)) || (!own && allowed && sectionId && !allowed.has(sectionId))) throw new ServiceError("You can only see your own exams.");
  const session = currentSession();
  const terminal = s.exams.filter((e) => e.type === "terminal" && e.sessionId === session.id && e.status !== "draft").sort((a, b) => a.startDate.localeCompare(b.startDate));

  const plan = (exam: Exam): StudentExamPlan | null => {
    if (!classId || !sectionId || !exam.classIds.includes(classId) || !exam.routinePublishedAt) return null;
    const included = setupsOf(exam.id, classId).filter((x) => x.included);
    const ids = included.map((x) => x.subjectId);
    const days = s.routine
      .filter((r) => r.examId === exam.id && r.classId === classId && sits(studentId, classId, r.subjectId, ids))
      .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
      .map((r) => {
        const seat = exam.seatingConfirmedAt ? s.seats.find((x) => x.examId === exam.id && x.date === r.date && x.studentId === studentId) : undefined;
        const room = seat ? s.rooms.find((x) => x.id === seat.roomId) : undefined;
        return {
          date: toSchoolDate(r.date),
          subjectId: r.subjectId,
          subject: subjectLite(r.subjectId).name,
          start: r.start,
          end: r.end,
          duration: toMinutes(r.end) - toMinutes(r.start),
          practical: r.isPractical,
          seat: seat && room ? { room: room.name, roomId: room.id, seat: `${String.fromCharCode(65 + seat.row)}${seat.col + 1}`, row: seat.row, col: seat.col, rows: room.rows, cols: room.cols } : null,
        };
      });
    const card = exam.seatingConfirmedAt ? (admitCards(exam.id, sectionId).find((c) => c.student.id === studentId) ?? null) : null;
    // The syllabus up to this exam's term (Final: the whole year).
    const term = exam.name.toLowerCase().includes("final") ? Infinity : Math.max(0, terminal.findIndex((e) => e.id === exam.id));
    const syllabus = included.map((x) => {
      const sy = sectionSyllabus(sectionId, x.subjectId);
      const chapters = chaptersOf(classId, x.subjectId).filter((c) => c.term <= term);
      return { subjectId: x.subjectId, subject: subjectLite(x.subjectId).name, chapters: chapters.map((c) => ({ id: c.id, number: c.number, title: c.title, covered: sy?.rows.get(c.id)?.status === "completed" })) };
    });
    return { exam: { ...exam, startDate: toSchoolDate(exam.startDate), endDate: toSchoolDate(exam.endDate) }, reportBy: fromMinutes(toMinutes(exam.startTime) - 30), days, admitReady: Boolean(exam.seatingConfirmedAt), admitCard: card ? { ...card, papers: card.papers.map((p) => ({ ...p, date: toSchoolDate(p.date) })) } : null, syllabus: syllabus.filter((x) => x.chapters.length) };
  };

  const published = () =>
    s.exams
      .filter((e) => e.resultsPublishedAt && e.status !== "draft")
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map((e) => ({ exam: e, result: resultsFor(e.id).find((r) => r.studentId === studentId) ?? null }))
      .filter((x): x is { exam: Exam; result: StudentResult } => Boolean(x.result));

  return {
    sectionId,
    /** Today in the exam calendar. */
    today: () => s.today,
    /** Exams with a published routine that haven't finished, soonest first. */
    upcoming: () =>
      s.exams
        .filter((e) => e.status !== "archived" && e.endDate >= s.today)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .map(plan)
        .filter((x): x is StudentExamPlan => Boolean(x)),
    plan: (examId: string) => {
      const e = s.exams.find((x) => x.id === examId);
      return e ? plan(e) : null;
    },
    /** Published results, oldest first; a withheld result carries no marks. */
    results: () => published().map((x) => ({ exam: { ...x.exam, startDate: toSchoolDate(x.exam.startDate), endDate: toSchoolDate(x.exam.endDate) }, result: x.result })),
    reportCard: (examId: string) => {
      const e = s.exams.find((x) => x.id === examId);
      if (!e?.resultsPublishedAt) return null;
      const r = resultsFor(examId).find((x) => x.studentId === studentId);
      if (!r || r.result === "withheld") return null;
      return reportCardData(examId, studentId);
    },
    reportSettings: () => ({ ...s.reportSettings }),
    subjects: () => reference().subjects,
    /** Last session's final % per subject (to compare with when there is no earlier exam this year). */
    lastYear: (subjectIds: string[]) => subjectIds.map((id) => ({ subjectId: id, percentage: s.previous[`${studentId}|${id}`] ?? null })),
    /** Last session's Final as a GPA, from its subject % and this class's grading scheme (null without GPA grading). */
    lastYearGpa: (subjectIds: string[]) => {
      if (!classId) return null;
      const scheme = schemeFor(classId);
      const pcts = subjectIds.map((id) => s.previous[`${studentId}|${id}`]).filter((x): x is number => typeof x === "number");
      if (scheme.type !== "letter-gpa" || !pcts.length) return null;
      return Math.round((pcts.reduce((n, p) => n + gradeFor(p, scheme).gradePoint, 0) / pcts.length) * 100) / 100;
    },
    /** Class tests that have been marked (released): the class average, never other students' marks. */
    classTests: () =>
      sectionId
        ? s.classTests
            .filter((t) => t.sectionId === sectionId && t.approval === "approved" && t.date <= s.today && t.avgScore !== null)
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((t) => ({ id: t.id, date: toSchoolDate(t.date), subjectId: t.subjectId, subject: subjectLite(t.subjectId).name, topic: t.topic, maxMarks: t.maxMarks, kind: t.kind, classAvg: t.avgScore, marks: t.scores?.[studentId] ?? null }))
        : [],
    /** Approved class tests still to come for my section, soonest first. */
    upcomingTests: () =>
      sectionId
        ? s.classTests
            .filter((t) => t.sectionId === sectionId && t.approval === "approved" && t.date > s.today)
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((t) => ({ id: t.id, date: toSchoolDate(t.date), subjectId: t.subjectId, topic: t.topic, kind: t.kind }))
        : [],
    /** Terminal exams of every session (status only: never results that aren't published). */
    terminalExams: () =>
      s.exams
        .filter((e) => e.type === "terminal" && e.status !== "draft" && (!classId || e.classIds.includes(classId)))
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .map((e) => ({ id: e.id, name: e.name, sessionId: e.sessionId, startDate: toSchoolDate(e.startDate), endDate: toSchoolDate(e.endDate), published: !!e.resultsPublishedAt, routinePublished: !!e.routinePublishedAt })),
    sessions: () => s.sessions.map((x) => ({ id: x.id, name: x.name, start: x.start, current: x.current })),
    /** My section's size and averages for a published exam: aggregates only, never another student's marks. */
    sectionStats: (examId: string) => {
      const e = s.exams.find((x) => x.id === examId);
      if (!e?.resultsPublishedAt || !sectionId) return null;
      const rows = resultsFor(examId).filter((r) => r.sectionId === sectionId && r.result !== "withheld");
      if (!rows.length) return null;
      const bySubject: Record<string, number> = {};
      const ids = new Set(rows.flatMap((r) => r.subjects.map((x) => x.subjectId)));
      for (const id of ids) {
        const pcts = rows.flatMap((r) => r.subjects.filter((x) => x.subjectId === id && !x.absent).map((x) => x.percentage));
        if (pcts.length) bySubject[id] = round1(pcts.reduce((n, p) => n + p, 0) / pcts.length);
      }
      return { size: resultsFor(examId).filter((r) => r.sectionId === sectionId).length, percentage: round1(rows.reduce((n, r) => n + r.percentage, 0) / rows.length), bySubject };
    },
    /** Who teaches each subject in my section. */
    teachers: (): Record<string, string> =>
      sectionId ? Object.fromEntries(staffInput().assignments.filter((a) => a.sectionId === sectionId && a.teacherId).map((a) => [a.subjectId, teacherRef(a.teacherId)?.name ?? ""]).filter(([, n]) => n)) : {},
    /** Full marks per subject in an exam (theory, practical). */
    fullMarks: (examId: string): Record<string, { theory: number; practical: number }> =>
      classId ? Object.fromEntries(setupsOf(examId, classId).filter((x) => x.included).map((x) => [x.subjectId, { theory: x.theoryFM, practical: x.practicalFM || 0 }])) : {},
    classTeacher: () => (sectionId ? (staffInput().teachers.find((t) => t.classTeacherOf === sectionId)?.name ?? null) : null),
    /** My class's syllabus chapters in a subject. */
    chapters: (subjectId: string) => (classId ? chaptersOf(classId, subjectId).map((c) => ({ number: c.number, title: c.title })) : []),
  };
}

/** Read-only results and setup for Reports. Not for UI use. */
export function getExamReportFacts() {
  const s = db();
  const staff = staffInput();
  const subjects = reference().subjects.filter((x) => db().setups.some((y) => y.subjectId === x.id));
  /** Terminal exams of this session, oldest first. */
  const exams = () =>
    s.exams
      .filter((e) => e.type === "terminal" && e.sessionId === currentSession().id && e.status !== "draft")
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  return {
    today: s.today,
    session: currentSession().name,
    subjects,
    sections: staff.sections,
    teachers: staff.teachers,
    assignments: staff.assignments,
    exams,
    exam: (id: string) => s.exams.find((e) => e.id === id) ?? null,
    /** The latest exam with published results. */
    latestPublished: () => [...exams()].reverse().find((e) => e.resultsPublishedAt) ?? null,
    results: (examId: string, sectionId?: string) => resultRows(examId, sectionId),
    stats: (examId: string) => resultStats(examId),
    setups: (examId: string, classId: string) => setupsOf(examId, classId),
    /** Letter grades (with GPA) or marks only. */
    graded: (classId: string) => schemeFor(classId).type === "letter-gpa",
    bands: () => s.grading.schemes.find((x) => x.type === "letter-gpa")?.bands ?? [],
    /** Last session's final % in a subject. */
    previousPercent: (studentId: string, subjectId: string): number | null => s.previous[`${studentId}|${subjectId}`] ?? null,
    /** Pass % of these students in last session's finals. */
    previousPassRate: lastSessionPassRate,
  };
}

export type ExamReportFacts = ReturnType<typeof getExamReportFacts>;

/** The exams that include a class and subject, and whether their setup is fixed (Academics impact preview). */
export function examUsesOf(classId: string, subjectId: string): { name: string; locked: boolean }[] {
  const s = db();
  return s.exams
    .filter((e) => e.status !== "archived" && e.classIds.includes(classId) && s.setups.some((x) => x.examId === e.id && x.classId === classId && x.subjectId === subjectId && x.included))
    .map((e) => ({ name: e.name, locked: !!e.resultsPublishedAt || !!e.marksLockedAt || s.sheets.some((x) => x.examId === e.id && x.sectionId.startsWith(`${classId}-`) && x.subjectId === subjectId) }));
}

/** Read-only exam facts the mock AI turns into insights. Not for UI use. */
export function getExamAiFacts() {
  const s = db();
  const cur = currentExam();
  const staff = staffInput();
  const papers = cur ? papersOf(cur.id) : [];
  const soon = papers.filter((p) => !isReady(p) && daysBetween(s.today, p.deadline) <= 3);
  const notStarted = new Set(soon.filter((p) => p.status === "not-started").map((p) => p.setterId).filter(Boolean));
  // Biggest class-subject drop: latest published exam vs last session's final.
  const last = s.exams.filter((e) => e.resultsPublishedAt && e.status !== "archived").sort((a, b) => (b.resultsPublishedAt ?? "").localeCompare(a.resultsPublishedAt ?? ""))[0];
  let drop: { grade: number; subjectId: string; subjectName: string; drop: number } | null = null;
  if (last) {
    const acc = new Map<string, { now: number; before: number; n: number }>();
    for (const r of resultsFor(last.id)) {
      const grade = Number(r.sectionId.slice(1, r.sectionId.indexOf("-")));
      // Letter-graded classes only (the early grades are descriptive).
      if (schemeFor(`c${grade}`).type !== "letter-gpa") continue;
      for (const sub of r.subjects) {
        const before = s.previous[`${r.studentId}|${sub.subjectId}`];
        if (before === undefined) continue;
        const k = `${grade}|${sub.subjectId}`;
        const a = acc.get(k) ?? { now: 0, before: 0, n: 0 };
        acc.set(k, { now: a.now + sub.percentage, before: a.before + before, n: a.n + 1 });
      }
    }
    for (const [k, a] of acc) {
      const d = Math.round(a.before / a.n - a.now / a.n);
      if (!drop || d > drop.drop) {
        const [g, subjectId] = k.split("|");
        drop = { grade: Number(g), subjectId, subjectName: staff.subjects.find((x) => x.id === subjectId)?.name ?? subjectId, drop: d };
      }
    }
  }
  return {
    /** A paper's check (Paper Review AI card). */
    paper: (id: string) => {
      const p = requirePaper(id);
      return { check: checkOf(p), grade: Number(p.classId.slice(1)), subject: subjectLite(p.subjectId).name };
    },
    /** Unresolved marks flags of an exam. */
    flags: (examId: string) => s.flags.filter((f) => !f.resolved && s.sheets.some((x) => x.examId === examId && x.sectionId === f.sectionId && x.subjectId === f.subjectId)),
    currentExam: cur ? { id: cur.id, name: cur.name } : null,
    dueSoon: soon.length,
    dueSoonNotStarted: notStarted.size,
    lastExam: last ? { id: last.id, name: last.name } : null,
    drop: drop && drop.drop >= 3 ? drop : null,
    unassignedDuties: cur ? s.duties.filter((d) => d.examId === cur.id && !d.teacherId).length : 0,
  };
}

/* ── Public API ───────────────────────────────────────────────────────── */

const request = <T,>(build: () => T, empty: T) => mockRequest(build, empty, QUICK_DELAY);

const EMPTY_REFERENCE: ExamReference = { classes: [], subjects: [], teachers: [], sessions: [] };

export const examService = scopedService({
  today: () => db().today,
  getReference: () => request(reference, EMPTY_REFERENCE),
  getHub: (sessionId?: string) => request(() => hub(sessionId), null),
  getExams: (query: ExamListQuery) => request(() => listExams(query), []),
  getExam: (id: string) => request(() => summaryOf(requireExam(id), currentExam()), null),
  getLifecycle: (id: string) => request(() => lifecycle(requireExam(id)), []),
  getSetupRows: (id: string) => request(() => setupRows(id), []),
  getWeights: () => request(() => db().grading.weights.map((w) => ({ ...w })), []),
  /** Exam calendar: terminal exam days and class tests in a month. */
  getCalendar: (month: string) =>
    request(() => {
      const s = db();
      const staff = staffInput();
      return {
        exams: s.routine.filter((r) => r.date.startsWith(month)).map((r) => ({ date: r.date, examId: r.examId, name: s.exams.find((e) => e.id === r.examId)?.name ?? "" })),
        tests: s.classTests.filter((t) => t.date.startsWith(month)).map((t) => ({ date: t.date, label: `${staff.sections.find((x) => x.id === t.sectionId)?.short ?? ""} · ${t.subjectId}` })),
      };
    }, { exams: [], tests: [] }),
  getArchived: () => request(() => db().exams.filter((e) => e.status === "archived").map((e) => ({ ...e })), []),

  /* Wizard */
  getDraft: (examId: string | null) => request(() => draftOf(examId), emptyDraft()),
  /** Sync: default setup rows for classes (auto-filled from the class setup). */
  defaultSetups: (examId: string, classIds: string[]) => defaultSetups(examId, classIds),
  /** Sync: paper setters from Teacher Assignments. */
  defaultSetters: (classIds: string[], setups: ExamSubjectSetup[], deadline: string, keep?: ExamDraft["setters"]) => settersFor(classIds, setups, deadline, keep),
  /** Sync: problems that block "Create". */
  draftProblems: (draft: ExamDraft) => problemsOf(draft),
  /** Sync: holidays and Saturdays between two dates (Basics step warnings). */
  closedDays: (from: string, to: string) => {
    const roster = getRosterFacts();
    const out: { date: string; reason: string }[] = [];
    for (let d = from; d <= to && out.length < 40; d = add(d, 1)) {
      const h = roster.holidays.find((x) => x.from <= d && d <= x.to);
      if (h) out.push({ date: d, reason: h.name });
      else if (parseIsoDay(d).getDay() === 6) out.push({ date: d, reason: "Saturday" });
    }
    return out;
  },
  saveDraft: (draft: ExamDraft) => request(() => saveDraft(draft), draft),
  createExam: (draft: ExamDraft) => request(() => createExam(draft), null),
  copyFromLastYear: (sourceId: string) => request(() => copyFromLastYear(sourceId), null),
  duplicateExam: (id: string) => request(() => duplicateExam(id), null),
  archiveExam: (id: string) => request(() => archiveExam(id), undefined),
  deleteExam: (id: string) => request(() => deleteExam(id), undefined),
  /** Hub AI action: reminders to setters who haven't started (or are drafting). */
  remindSetters: (examId: string) =>
    request(() => {
      const s = db();
      const staff = staffInput();
      const open = papersOf(examId).filter((p) => p.status === "not-started" || p.status === "drafting" || p.status === "redo");
      const teachers = new Set(open.map((p) => p.setterId).filter(Boolean));
      for (const p of open) p.remindedAt = stampNow();
      s.notifications.unshift(...[...teachers].map((id) => ({ id: nextId("en"), at: stampNow(), audience: "teachers" as const, message: `Reminder sent to ${staff.teachers.find((t) => t.id === id)?.name ?? "a setter"}` })));
      touch();
      return { papers: open.length, teachers: teachers.size };
    }, { papers: 0, teachers: 0 }),

  /* Question papers */
  getPaperBoard: (examId: string) => request(() => paperBoard(examId), null),
  getPaper: (examId: string, paperId: string) => request(() => paperDetail(examId, paperId), null),
  /** Sync: may a card move between columns? (null = yes, else why not) */
  paperMoveRule: (from: PaperStatus, to: PaperStatus) => paperMoveRule(from, to),
  approvePaper: (id: string) => request(() => approvePaper(id), null),
  requestRedo: (id: string, text: string, questionId: string | null = null) => request(() => requestRedo(id, text, questionId), null),
  reopenPaper: (id: string, reason: string) => request(() => reopenPaper(id, reason), null),
  updatePaperContent: (id: string, content: PaperContent, note: string) => request(() => updatePaperContent(id, content, note), null),
  addComment: (id: string, text: string, questionId: string | null) => request(() => addComment(id, text, questionId), undefined),
  replyComment: (id: string, commentId: string, text: string) => request(() => replyComment(id, commentId, text), undefined),
  resolveComment: (id: string, commentId: string, resolved: boolean) => request(() => resolveComment(id, commentId, resolved), undefined),
  remindPapers: (examId: string, ids?: string[]) => request(() => remindPapers(examId, ids), { papers: 0, teachers: 0 }),
  simulateSubmission: (id: string) => request(() => simulateSubmission(id), null),
  savePaperSettings: (examId: string, input: { deadline: string; security: PaperSecurity }) =>
    request(() => {
      const exam = requireExam(examId);
      if (input.deadline >= exam.startDate) throw new ServiceError("Papers must be due before the first exam day.");
      const s = db();
      for (const p of papersOf(examId)) if (p.deadline === exam.papersDeadline) p.deadline = input.deadline;
      exam.papersDeadline = input.deadline;
      s.paperSecurity = { ...input.security };
      touch();
    }, undefined),

  /* Routine */
  getRoutine: (examId: string) => request(() => routineView(examId), null),
  /** Sync: live check while dragging a paper to another day. */
  checkRoutineMove: (examId: string, entryId: string, date: string) => checkRoutineMove(examId, entryId, date),
  moveRoutineEntry: (examId: string, entryId: string, date: string) => request(() => moveRoutineEntry(examId, entryId, date), null),
  regenerateRoutine: (examId: string) => request(() => regenerateRoutine(examId), 0),
  publishRoutine: (examId: string, audience: { parents: boolean; students: boolean }) => request(() => publishRoutine(examId, audience), null),
  setExamShift: (examId: string, morning: boolean) => request(() => setExamShift(examId, morning), undefined),

  /* Seating & invigilation */
  getSeating: (examId: string, date?: string, roomId?: string) => request(() => seatingView(examId, date, roomId), null),
  /** Sync: may two students trade seats? */
  checkSeatSwap: (examId: string, date: string, a: string, b: string) => checkSeatSwap(examId, date, a, b),
  swapSeats: (examId: string, date: string, a: string, b: string) => request(() => swapSeats(examId, date, a, b), undefined),
  suggestDuty: (dutyId: string) => request(() => suggestDuty(dutyId), []),
  assignDuty: (dutyId: string, teacherId: string | null) => request(() => assignDuty(dutyId, teacherId), undefined),
  regenerateSeating: (examId: string) => request(() => regenerateSeating(examId), null),
  confirmSeating: (examId: string) => request(() => confirmSeating(examId), undefined),
  saveSeatingRules: (rules: SeatingRules) =>
    request(() => {
      db().seatingRules = { ...rules };
      touch();
    }, undefined),
  getAdmitCards: (examId: string, sectionId: string) => request(() => admitCards(examId, sectionId), []),
  /** Every room's seat plan for a day (print). */
  getSeatPlans: (examId: string, date: string) => request(() => seatingView(examId, date).rooms.map((r) => ({ room: r.room, seats: seatingView(examId, date, r.room.id).seats })), []),

  /* Class tests */
  getClassTests: (weekOf?: string) => request(() => classTestsView(weekOf), null),
  /** Sync: the test policy check for the schedule dialog. */
  checkTestPolicy: (input: ClassTestInput, exceptId?: string) => checkTestPolicy(input, exceptId),
  scheduleTest: (input: ClassTestInput) => request(() => scheduleTest(input), null),
  editTest: (id: string, input: ClassTestInput) => request(() => editTest(id, input), undefined),
  decideTest: (id: string, approval: "approved" | "rejected") => request(() => decideTest(id, approval), undefined),
  savePolicy: (policy: TestPolicy) =>
    request(() => {
      if (policy.maxPerClassPerDay < 1) throw new ServiceError("Allow at least one test per day.");
      db().policy = { ...policy };
      touch();
    }, undefined),
  remindTeacher: (teacherId: string) =>
    request(() => {
      notify("teachers", `Class test reminder sent to ${teacherRef(teacherId)?.name ?? "a teacher"}`);
      touch();
      emitNotification("marks-deadline", { id: `class-tests:${teacherId}`, to: { teacherIds: [teacherId] }, data: { due: "soon", exam: "Class tests" } });
    }, undefined),

  /* Marks */
  getMarks: (examId: string) => request(() => marksOverview(examId), null),
  getMarksSheet: (examId: string, sectionId: string, subjectId: string) => request(() => marksSheetView(examId, sectionId, subjectId), null),
  updateMark: (examId: string, studentId: string, subjectId: string, patch: { theory?: number | null; practical?: number | null; absent?: boolean }) => request(() => updateMark(examId, studentId, subjectId, patch), undefined),
  acceptFlag: (flagId: string) => request(() => acceptFlag(flagId), undefined),
  askTeacher: (flagIds: string[]) => request(() => askTeacher(flagIds), 0),
  returnSheet: (examId: string, sectionId: string, subjectId: string, note: string) => request(() => returnSheet(examId, sectionId, subjectId, note), undefined),
  approveSheet: (examId: string, sectionId: string, subjectId: string) => request(() => approveSheet(examId, sectionId, subjectId), undefined),
  approveAllVerified: (examId: string) => request(() => approveAllVerified(examId), 0),
  lockMarks: (examId: string) => request(() => lockMarks(examId), undefined),
  simulateMarksEntry: (examId: string) => request(() => simulateMarksEntry(examId), null),
  exportMarks: (examId: string) => request(() => marksExport(examId), []),

  /* Grading */
  getGrading: () => request(() => structuredClone(db().grading), null),
  /** Sync: what's wrong with these settings (empty = can save). */
  gradingProblems: (g: GradingSettings) => gradingProblems(g),
  saveGrading: (g: GradingSettings) => request(() => saveGrading(g), null),
  resetGrading: () =>
    request(() => {
      const fresh = createExamSeedGrading();
      db().grading = fresh;
      touch();
      return structuredClone(fresh);
    }, null),

  /* Results */
  getResults: (examId: string, sectionId?: string) => request(() => resultsView(examId, sectionId), null),
  getStudentResult: (examId: string, studentId: string) => request(() => studentResultView(examId, studentId), null),
  searchStudents: (q: string) => request(() => searchStudents(q), []),
  publishResults: (examId: string, input: { students: boolean; parents: boolean; holdUnpaid: boolean; scheduleFor: string | null }) => request(() => publishResults(examId, input), null),
  exportResults: (examId: string) => request(() => resultsExport(examId), []),

  /* Report cards */
  getReportCards: (examId: string, sectionId: string) => request(() => reportCardList(examId, sectionId), []),
  getReportCard: (examId: string, studentId: string) => request(() => reportCardData(examId, studentId), null),
  /** One real report card of the latest published exam (the School Profile preview). */
  getSampleReportCard: () =>
    request(() => {
      const exam = [...db().exams].filter((e) => e.type === "terminal" && resultsFor(e.id).length > 0).sort((a, b) => b.startDate.localeCompare(a.startDate)).find((e) => e.status === "results-published") ?? db().exams.find((e) => resultsFor(e.id).length > 0);
      const result = exam ? resultsFor(exam.id)[0] : undefined;
      return exam && result ? reportCardData(exam.id, result.studentId) : null;
    }, null),
  getReportCardsData: (examId: string, studentIds: string[]) => request(() => studentIds.map((id) => reportCardData(examId, id)), []),
  getReportSettings: () => request(() => ({ ...db().reportSettings }), null),
  saveReportSettings: (settings: ReportCardSettings) =>
    request(() => {
      db().reportSettings = { ...settings };
      touch();
    }, undefined),
  updateRemark: (examId: string, studentId: string, text: string) => request(() => updateRemark(examId, studentId, text), undefined),
  redraftRemark: (examId: string, studentId: string) => request(() => redraftRemark(examId, studentId), ""),
  sendReportCards: (examId: string, studentIds: string[]) => request(() => sendReportCards(examId, studentIds), 0),
  getNotifications: () => request(() => db().notifications.slice(0, 30), []),
});

export type ExamService = typeof examService;

/** Backup and restore (Settings › Data & Backup). */
export const examSnapshot = {
  read: () => db(),
  write(data: unknown) {
    store = data as Store;
    resultsCache.clear();
    touch();
  },
};
