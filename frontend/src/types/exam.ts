/**
 * Examinations module types: sessions, exams and their lifecycle, subject
 * setup, question papers, routine, seating and invigilation, marks, grading,
 * results, class tests and report cards. Produced by services/examService.ts.
 */
import type { GradeChipTone } from "@/components/ui/StatusChip";
import type { PersonRef } from "@/types/teacher";

export type { PersonRef };

/* ── Sessions & exams ─────────────────────────────────────────────────── */

export interface ExamSession {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  /** "2026–27" */
  name: string;
  start: string;
  end: string;
  current: boolean;
}

export type ExamType = "terminal" | "class-test";
export type ClassTestKind = "weekly" | "monthly";

/** Where an exam is in its life. */
export type ExamStatus = "draft" | "planned" | "in-preparation" | "in-progress" | "marking" | "results-published" | "archived";

export type StageId = "setup" | "papers" | "routine" | "seating" | "conduct" | "marks" | "verification" | "results";
export type StageStatus = "done" | "active" | "attention" | "upcoming";

export interface LifecycleStage {
  id: StageId;
  label: string;
  status: StageStatus;
  done: number;
  total: number;
  /** "52/64", "1" … shown under the label. */
  count: string;
  /** Page that handles the stage. */
  to: string;
}

export interface ExamRules {
  /** Pass marks in theory and practical separately. */
  separatePass: boolean;
  /** Class tests count toward this exam's result. */
  includeClassTests: boolean;
  /** Grace marks for borderline cases (0 = off). */
  graceMarks: number;
  /** Marks entry locks this many days after the last exam. */
  lockAfterDays: number;
}

export interface Exam {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  sessionId: string;
  name: string;
  type: ExamType;
  startDate: string;
  endDate: string;
  /** Class ids ("c8"). */
  classIds: string[];
  status: ExamStatus;
  /** Share of the final result (%). */
  weightage: number;
  rules: ExamRules;
  /** Question papers are due on this date. */
  papersDeadline: string;
  /** Exam hours (Exam Day bell schedule). */
  startTime: string;
  endTime: string;
  shift: "morning" | "day";
  routinePublishedAt: string | null;
  seatingConfirmedAt: string | null;
  marksLockedAt: string | null;
  resultsPublishedAt: string | null;
  /** Results go out at this time (scheduled publish). */
  resultsScheduledFor: string | null;
  createdAt: string;
  /** Draft wizard: the furthest step reached (0–4). */
  setupStep: number;
}

export interface ExamSubjectSetup {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  examId: string;
  classId: string;
  subjectId: string;
  theoryFM: number;
  practicalFM: number;
  passTheory: number;
  passPractical: number;
  /** Minutes. */
  duration: number;
  included: boolean;
}

/* ── Question papers ──────────────────────────────────────────────────── */

export type PaperStatus = "not-started" | "drafting" | "submitted" | "redo" | "approved";
export type Difficulty = "easy" | "medium" | "hard";

export interface PaperQuestion {
  id: string;
  number: number;
  text: string;
  marks: number;
  chapterId: string;
  difficulty: Difficulty;
  type: "short" | "long" | "mcq" | "proof";
}

export interface PaperSection {
  id: string;
  /** "Group A" */
  title: string;
  /** Marks per question in this group (10 × 1 = 10). */
  marksEach: number;
  questions: PaperQuestion[];
}

export interface PaperContent {
  header: { school: string; exam: string; classLabel: string; subject: string; fullMarks: number; passMarks: number; time: string };
  sections: PaperSection[];
}

export interface PaperReply {
  id: string;
  author: PersonRef;
  text: string;
  at: string;
}

export interface PaperComment {
  id: string;
  questionId: string | null;
  author: PersonRef;
  text: string;
  at: string;
  replies: PaperReply[];
  resolved: boolean;
}

export interface PaperVersion {
  version: number;
  content: PaperContent;
  at: string;
  note: string;
}

export interface PaperHistoryItem {
  id: string;
  at: string;
  by: string;
  text: string;
}

export interface QuestionPaper {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  examId: string;
  classId: string;
  subjectId: string;
  /** A separate practical paper (e.g. Computer in classes 7–10). */
  isPractical?: boolean;
  setterId: string | null;
  deadline: string;
  status: PaperStatus;
  version: number;
  pages: number;
  /** Structured content (null before the setter starts). */
  content: PaperContent | null;
  versions: PaperVersion[];
  answerKey: boolean;
  comments: PaperComment[];
  history: PaperHistoryItem[];
  locked: boolean;
  remindedAt: string | null;
}

export interface Chapter {
  id: string;
  subjectId: string;
  /** Class number. */
  grade: number;
  name: string;
  /** Blueprint target share of marks (%). */
  target: number;
}

export interface PaperCheckItem {
  id: string;
  ok: boolean;
  label: string;
  questionId?: string;
}

export interface PaperCheck {
  total: number;
  items: PaperCheckItem[];
  blueprint: { chapterId: string; name: string; actual: number; target: number }[];
  difficulty: Record<Difficulty, number>;
  similar: { questionId: string; number: number; source: string; similarity: number }[];
  outOfSyllabus: { questionId: string; number: number }[];
}

/* ── Routine ──────────────────────────────────────────────────────────── */

export interface RoutineEntry {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  examId: string;
  date: string;
  classId: string;
  subjectId: string;
  start: string;
  end: string;
  isPractical: boolean;
}

export interface RoutineRules {
  /** Hard subjects need at least this many days between them (per class). */
  gapDays: number;
  hardSubjects: string[];
}

/* ── Seating & invigilation ───────────────────────────────────────────── */

export interface ExamRoom {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  rows: number;
  cols: number;
  floor: number;
}

export interface SeatAssignment {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  examId: string;
  date: string;
  roomId: string;
  row: number;
  col: number;
  studentId: string;
  classId: string;
}

export interface InvigilationDuty {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  examId: string;
  date: string;
  roomId: string;
  teacherId: string | null;
  source: "auto" | "manual";
}

export interface SeatingRules {
  mixClasses: boolean;
  gapSeat: boolean;
  separateSiblings: boolean;
  groundFloorSpecialNeeds: boolean;
}

/* ── Marks ────────────────────────────────────────────────────────────── */

export type MarksStatus = "not-started" | "in-progress" | "entered" | "verified" | "approved" | "returned";
export type MarksFlagType = "sudden-jump" | "above-full-marks" | "class-outlier" | "possible-typo" | "missing";

export interface MarksFlag {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  type: MarksFlagType;
  studentId: string | null;
  sectionId: string;
  subjectId: string;
  message: string;
  /** Likely intended value (typos). */
  suggested?: number;
  resolved: boolean;
}

export interface MarksEntry {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  examId: string;
  studentId: string;
  sectionId: string;
  subjectId: string;
  theory: number | null;
  practical: number | null;
  absent: boolean;
}

/** One class-section × subject marks sheet. */
export interface MarksSheet {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  examId: string;
  sectionId: string;
  subjectId: string;
  status: MarksStatus;
  teacherId: string | null;
  submittedAt: string | null;
  note: string | null;
}

/* ── Grading ──────────────────────────────────────────────────────────── */

export type GradingType = "letter-gpa" | "percentage" | "division" | "descriptive";

export interface GradeBand {
  grade: string;
  /** Inclusive lower bound (%). */
  min: number;
  /** Shown upper bound (%); the band runs up to the next band's min. */
  max: number;
  gradePoint: number;
  remark: string;
  tone: GradeChipTone;
}

export interface GradingScheme {
  id: string;
  name: string;
  type: GradingType;
  bands: GradeBand[];
  /** Class ids it applies to. */
  appliesTo: string[];
}

export interface PassRules {
  /** Theory and practical are passed separately. */
  separate: boolean;
  /** One failed subject fails the exam. */
  failIfAnySubjectFails: boolean;
  /** Absent in a subject counts as failed. */
  absentIsFail: boolean;
  /** Grace marks for borderline (0 = off). */
  graceMarks: number;
}

export interface WeightPart {
  /** Exam id or "class-tests". */
  id: string;
  label: string;
  pct: number;
}

export interface RankingRules {
  by: "gpa" | "percentage";
  scope: "section" | "class";
  /** Failed students get no rank. */
  rankFailed: boolean;
}

export interface RemarkSettings {
  mode: "ai" | "manual";
}

export interface GradingSettings {
  schemes: GradingScheme[];
  pass: PassRules;
  weights: WeightPart[];
  ranking: RankingRules;
  remarks: RemarkSettings;
}

/* ── Results ──────────────────────────────────────────────────────────── */

export interface SubjectResult {
  subjectId: string;
  theory: number | null;
  practical: number | null;
  total: number;
  full: number;
  percentage: number;
  grade: string;
  gradePoint: number;
  passed: boolean;
  absent: boolean;
  graced: boolean;
}

export type ResultStatus = "pass" | "fail" | "withheld";

export interface StudentResult {
  studentId: string;
  examId: string;
  sectionId: string;
  subjects: SubjectResult[];
  total: number;
  full: number;
  percentage: number;
  gpa: number | null;
  grade: string;
  rank: number | null;
  result: ResultStatus;
  failedSubjects: string[];
  attendance: number;
}

/* ── Class tests ──────────────────────────────────────────────────────── */

export type ApprovalStatus = "pending" | "approved" | "rejected";

export interface ClassTest {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  sessionId: string;
  kind: ClassTestKind;
  teacherId: string | null;
  sectionId: string;
  subjectId: string;
  date: string;
  maxMarks: number;
  topic: string;
  approval: ApprovalStatus;
  /** AI note shown in the approval queue. */
  aiNote: string | null;
  /** Average score (%) once marked. */
  avgScore: number | null;
  /** Each student's marks (out of `maxMarks`) once marked; students see only their own. */
  scores?: Record<string, number>;
}

export interface TestPolicy {
  weeklyPerSubject: number;
  monthlyWhen: "last-week";
  weeklyMax: number;
  monthlyMax: number;
  countsTowardFinal: boolean;
  finalPct: number;
  needsApproval: boolean;
  maxPerClassPerDay: number;
}

/* ── Report cards ─────────────────────────────────────────────────────── */

export type ReportTemplate = "classic" | "modern" | "minimal";

export interface ReportCardSettings {
  template: ReportTemplate;
  showRank: boolean;
  showAttendance: boolean;
  showChart: boolean;
  showQr: boolean;
  remarksMode: "ai" | "manual";
  paperSize: "A4" | "Letter";
}

export interface ReportCard {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  examId: string;
  studentId: string;
  remark: string;
  remarkSource: "ai" | "manual" | "none";
  status: "generated" | "remarks-pending" | "sent";
}

export interface ExamNotification {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  at: string;
  audience: "teachers" | "students" | "parents";
  message: string;
}

/* ── View models ──────────────────────────────────────────────────────── */

export interface ClassInfo {
  id: string;
  /** "Class 8" */
  name: string;
  grade: number;
  sections: { id: string; short: string; students: number }[];
}

export interface SubjectRefLite {
  id: string;
  name: string;
  short: string;
  /** Formal name where `name` is the everyday one ("Mathematics"). */
  fullName?: string;
  colorIndex: number;
}

export interface ExamReference {
  classes: ClassInfo[];
  subjects: SubjectRefLite[];
  teachers: (PersonRef & { department: string })[];
  sessions: ExamSession[];
}

/** An exam with the numbers its card shows. */
export interface ExamSummary {
  exam: Exam;
  sections: number;
  students: number;
  papers: { ready: number; total: number };
  stage: StageId;
  /** 0–1 through the lifecycle. */
  progress: number;
  startsInDays: number | null;
  results: { passRate: number; avgGpa: number } | null;
  isCurrent: boolean;
}

export interface TimelineItem {
  id: string;
  kind: "terminal" | "final" | "monthly";
  label: string;
  start: string;
  end: string;
  state: "done" | "current" | "upcoming";
}

export interface ClassTestView extends ClassTest {
  teacher: PersonRef | null;
  sectionShort: string;
  subjectName: string;
  colorIndex: number;
}

export interface ExamHub {
  session: ExamSession;
  current: ExamSummary | null;
  counts: { terminal: number; classTests: number; terminalDone: number };
  papers: { ready: number; total: number };
  results: { published: number; total: number; latest: string | null };
  lifecycle: LifecycleStage[];
  timeline: TimelineItem[];
  needs: { papersToReview: number; overduePapers: number; marksToApprove: number; invigilatorsUnassigned: number };
  lastPerformance: { examId: string; examName: string; passRate: number; avgGpa: number; byClass: { grade: number; passRate: number }[] } | null;
  upcomingTests: ClassTestView[];
}

export interface SetupRow {
  classId: string;
  className: string;
  grade: number;
  subjects: number;
  theoryFM: number;
  practicalFM: number;
  passTheory: number;
  setters: PersonRef[];
  papers: { ready: number; total: number };
  routine: boolean;
}

/** Everything the setup wizard edits. */
export interface ExamDraft {
  id: string | null;
  name: string;
  type: ExamType;
  startDate: string;
  endDate: string;
  classIds: string[];
  weightage: number;
  rules: ExamRules;
  papersDeadline: string;
  setups: ExamSubjectSetup[];
  setters: { classId: string; subjectId: string; teacherId: string | null; deadline: string }[];
  /** Separate practical papers the exam already has (kept when it is saved). */
  practicalPapers?: number;
  step: number;
}

/* ── Question papers (views) ──────────────────────────────────────────── */

export interface PaperSecurity {
  lockApproved: boolean;
  printOnlyOffice: boolean;
  watermark: boolean;
}

export interface AccessLogItem {
  id: string;
  at: string;
  by: string;
  text: string;
}

export interface PaperCardView {
  id: string;
  status: PaperStatus;
  classId: string;
  /** "Class 8" */
  classLabel: string;
  subject: SubjectRefLite;
  setter: PersonRef | null;
  deadline: string;
  overdue: boolean;
  /** Days past the deadline (0 when not overdue). */
  overdueDays: number;
  isPractical: boolean;
  /** AI: how closely the paper follows the chapter blueprint (%), once submitted. */
  coverage: number | null;
  pages: number;
  version: number;
  /** Marks total equals full marks (null before content). */
  marksOk: boolean | null;
  fullMarks: number;
  /** Short AI note on the card ("Q5 out of syllabus"). */
  aiNote: string | null;
  locked: boolean;
  remindedAt: string | null;
}

export interface PaperBoard {
  exam: Exam;
  deadline: string;
  daysLeft: number;
  counts: Record<PaperStatus, number>;
  cards: PaperCardView[];
  security: PaperSecurity;
  accessLog: AccessLogItem[];
  ai: { checked: number; totalsMismatch: string[]; repeats: string[] };
}

export interface PaperDetail {
  paper: QuestionPaper;
  exam: Exam;
  classLabel: string;
  grade: number;
  subject: SubjectRefLite;
  setter: PersonRef | null;
  setup: ExamSubjectSetup | null;
  check: PaperCheck | null;
  chapters: Chapter[];
  security: PaperSecurity;
}

/* ── Routine (view) ───────────────────────────────────────────────────── */

export interface RoutineDay {
  date: string;
  open: boolean;
  /** Why there is no exam ("Saturday", holiday name). */
  reason?: string;
}

export interface RoutineEntryView extends RoutineEntry {
  subject: SubjectRefLite;
  fullMarks: number;
}

export interface RoutineView {
  exam: Exam;
  days: RoutineDay[];
  classes: { id: string; name: string; grade: number }[];
  entries: RoutineEntryView[];
  rules: RoutineRules;
  checks: { examDays: number; onePerDay: boolean; clashes: string[]; holidays: { date: string; reason: string }[] };
  gaps: { classId: string; className: string; gaps: { from: string; to: string; days: number; ok: boolean }[] }[];
  bell: { report: string; start: string; end: string };
  published: boolean;
}

/* ── Seating (view) ───────────────────────────────────────────────────── */

export interface SeatView {
  row: number;
  col: number;
  studentId: string;
  name: string;
  roll: number;
  classId: string;
  sectionShort: string;
}

export interface DutyView {
  id: string;
  date: string;
  room: ExamRoom;
  teacher: (PersonRef & { subject: string }) | null;
  source: "auto" | "manual";
}

export interface SeatingView {
  exam: Exam;
  dates: string[];
  date: string;
  kpis: { seated: number; writing: number; roomsUsed: number; roomsTotal: number; assigned: number; unassigned: number; avgDuties: number; minDuties: number; maxDuties: number };
  rooms: { room: ExamRoom; count: number; classes: string[] }[];
  room: ExamRoom | null;
  seats: SeatView[];
  duties: DutyView[];
  balance: { teacherId: string; name: string; duties: number }[];
  rules: SeatingRules;
  confirmed: boolean;
}

export interface AdmitCard {
  student: { id: string; name: string; roll: number; photoUrl: string | null; sectionShort: string; className: string };
  exam: Exam;
  room: string | null;
  seat: string | null;
  papers: { date: string; subject: string; start: string; end: string }[];
}

/* ── Class tests (view) ───────────────────────────────────────────────── */

export interface ClassTestsView {
  kpis: { thisMonth: number; trend: number[]; pending: number; avgScore: number; behind: number; behindPeople: PersonRef[] };
  week: { start: string; days: string[]; rows: { sectionId: string; short: string }[]; tests: ClassTestView[] };
  queue: ClassTestView[];
  /** Every test this month (the "View All" list). */
  month: ClassTestView[];
  policy: TestPolicy;
  compliance: { teacher: PersonRef; subject: string; planned: number; done: number; lastDate: string | null }[];
}

export interface ClassTestInput {
  sectionId: string;
  subjectId: string;
  date: string;
  kind: ClassTestKind;
  maxMarks: number;
  topic: string;
}

/* ── Marks (view) ─────────────────────────────────────────────────────── */

export type MatrixStatus = MarksStatus | "flagged";

export interface MarksOverview {
  exam: Exam;
  kpis: { progress: number; students: number; papers: number; verified: number; flagged: number; lockDate: string | null; locked: boolean };
  sections: { id: string; short: string }[];
  subjects: SubjectRefLite[];
  cells: Record<string, MatrixStatus>;
  /** Cell keys where the class doesn't write the subject. */
  notTaught?: string[];
  flags: (MarksFlag & { student: { id: string; name: string; photoUrl: string | null } | null; sectionShort: string; subjectName: string; marks: string; teacher: PersonRef | null })[];
  canSimulate: boolean;
}

export interface MarksSheetRow {
  studentId: string;
  name: string;
  roll: number;
  theory: number | null;
  practical: number | null;
  absent: boolean;
  total: number;
  errors: string[];
  flag: string | null;
}

export interface MarksSheetView {
  sheet: MarksSheet;
  sectionShort: string;
  subject: SubjectRefLite;
  setup: ExamSubjectSetup;
  teacher: PersonRef | null;
  rows: MarksSheetRow[];
  stats: { avg: number; highest: number; passRate: number; histogram: { label: string; value: number }[] };
  locked: boolean;
  log: { id: string; at: string; by: string; text: string }[];
}

/* ── Grading (view) ───────────────────────────────────────────────────── */

export interface GradingSaveResult {
  recalculated: string[];
  changedStudents: number;
  publishedWouldChange: number;
}

/* ── Results (view) ───────────────────────────────────────────────────── */

export interface ResultRow extends StudentResult {
  name: string;
  roll: number;
  photoUrl: string | null;
}

export interface ResultsView {
  exam: Exam;
  published: boolean;
  overview: { students: number; passRate: number; passDelta: number | null; avgGpa: number; aPlus: number; failed: number };
  sections: { id: string; short: string; classId: string }[];
  sectionId: string;
  rows: ResultRow[];
  subjects: SubjectRefLite[];
  distribution: { grade: string; count: number; tone: GradeChipTone }[];
  top: (ResultRow & { sectionShort: string })[];
  subjectPerformance: { subject: SubjectRefLite; avg: number }[];
  schoolAvg: number;
  checklist: { marksApproved: { done: number; total: number }; calculated: boolean; reportCards: { done: number; total: number } };
  scheduledFor: string | null;
  withheld: number;
}

export interface StudentResultView {
  result: ResultRow & { sectionShort: string };
  subjects: SubjectRefLite[];
  history: { examId: string; examName: string; percentage: number; gpa: number | null }[];
}

/* ── Report cards (view) ──────────────────────────────────────────────── */

export interface ReportCardListItem {
  studentId: string;
  name: string;
  photoUrl: string | null;
  gpa: number | null;
  status: ReportCard["status"];
}

export interface ReportCardData {
  school: { name: string; motto: string; /** Prefix of the verification QR code. */ code: string; logoUrl: string | null };
  /** Uploaded signature pictures (a drawn line otherwise). */
  signatures?: { principal: string | null; classTeacher: string | null };
  exam: Exam;
  student: { id: string; name: string; roll: number; photoUrl: string | null; className: string; section: string; dob: string | null };
  result: StudentResult;
  subjects: SubjectRefLite[];
  classTeacher: string | null;
  principal: string;
  remark: string;
  remarkSource: ReportCard["remarkSource"];
  verifyCode: string;
}
