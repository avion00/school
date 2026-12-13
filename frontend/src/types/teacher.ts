export type { AIAction, AIActionKind, AIChatMessage, AIInsight, AIInsightIcon } from "@/types/ai";

/**
 * Teacher module types. The UI depends only on these; the data comes from
 * services/teacherService.ts (an in-memory mock store today, the backend later).
 */

/* ── Reference data ──────────────────────────────────────────────────── */

export type DepartmentId = "science" | "mathematics" | "english" | "nepali" | "social" | "computer" | "others";

export interface Department {
  id: DepartmentId;
  name: string;
  /** Short label for charts ("Social"). */
  short: string;
}

/** A subject column of the assignment matrix (one per department). */
export interface SubjectRef {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  department: DepartmentId;
  /** Periods per week each section needs. */
  periodsPerWeek: number;
}

export interface SectionRef {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  /** "Class 8" */
  className: string;
  /** "A" */
  section: string;
  /** "8A" */
  short: string;
  /** "Class 8A" */
  label: string;
  classOrder: number;
  students: number;
}

/** Sun = 0 … Fri = 5 (Saturday is the weekly holiday); same as the timetable's SchoolDay. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5;

/** One slot in the weekly timetable. */
export interface Slot {
  day: Weekday;
  /** 1-based period number (P1 … P8); class slot `p{n}` of the bell schedule. */
  period: number;
}

export interface Period {
  number: number;
  /** "08:00" */
  start: string;
  end: string;
}

/* ── Teacher ─────────────────────────────────────────────────────────── */

export type Gender = "male" | "female" | "other";
export type EmploymentType = "full-time" | "part-time" | "contract";
/** Account status (who works here). Presence (who is where today) is separate. */
export type TeacherStatus = "active" | "inactive";
/** Where a teacher is right now. */
export type Presence = "in-class" | "free" | "on-leave" | "late" | "absent" | "inactive";

export interface Qualification {
  degree: string;
  institution: string;
  year: number;
  grade?: string;
}

export interface Experience {
  school: string;
  role: string;
  from: number;
  to: number | null;
}

export interface Contract {
  type: EmploymentType;
  startDate: string;
  /** null = permanent. */
  endDate: string | null;
  probationMonths?: number;
}

export interface SalaryInfo {
  basic: number;
  allowances: number;
  bankName?: string;
  accountNo?: string;
  panNo?: string;
}

export interface TeacherLogin {
  email: string;
  role: "Teacher";
  hasLogin: boolean;
  /** ISO timestamp, null if never signed in. */
  lastLogin: string | null;
}

export interface TeacherDocument {
  id: string;
  title: string;
  fileName: string;
  size: number;
  uploadedAt: string;
  verified: boolean;
  /** ISO date the document expires (contracts, licences). */
  expiresOn?: string | null;
}

export interface Teacher {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  employeeId: string;
  title: "Mr." | "Ms." | "Mrs." | "Dr.";
  firstName: string;
  lastName: string;
  fullName: string;
  gender: Gender;
  dateOfBirth: string;
  phone: string;
  email: string;
  address: string;
  citizenshipNo: string;
  bloodGroup: string;
  photoUrl: string | null;
  department: DepartmentId;
  designation: string;
  /** Display subjects ("Physics", "Chemistry"); the matrix uses SubjectRef ids. */
  subjects: string[];
  employmentType: EmploymentType;
  status: TeacherStatus;
  joinedOn: string;
  experienceYears: number;
  qualifications: Qualification[];
  experience: Experience[];
  contract: Contract;
  salary: SalaryInfo;
  /** Maximum periods per week before the teacher counts as overloaded. */
  maxPeriods: number;
  /** Non-class duties per week (labs, remedial, clubs, exam duty). */
  dutyPeriods: number;
  /** Section id this teacher is class teacher of. */
  classTeacherOf: string | null;
  login: TeacherLogin;
  documents: TeacherDocument[];
}

/* ── Assignments, timetable, substitutions ───────────────────────────── */

/** One cell of the class × subject matrix. */
export interface ClassAssignment {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  sectionId: string;
  subjectId: string;
  teacherId: string | null;
  periodsPerWeek: number;
  /** The weekly timetable slots this class/subject occupies. */
  slots: Slot[];
}

/** A teacher's subjects grouped by section (profile "Classes & Subjects"). */
export interface SubjectAssignment {
  sectionId: string;
  sectionShort: string;
  subjectId: string;
  subjectName: string;
  periodsPerWeek: number;
  students: number;
  isClassTeacher: boolean;
}

export type TimetableSlotKind = "class" | "free" | "substitution" | "leave";

export interface TimetableSlot {
  period: Period;
  kind: TimetableSlotKind;
  /** "8A Science" */
  label: string;
  sectionId?: string;
  subjectId?: string;
  /** For "leave": who covers the class. */
  coveredBy?: string | null;
}

export interface Workload {
  used: number;
  limit: number;
}

/* ── Attendance ──────────────────────────────────────────────────────── */

export type CheckInMethod = "qr" | "biometric" | "app-geo" | "wifi" | "manual";
export type AttendanceStatus = "present" | "late" | "absent" | "leave" | "holiday";

export interface TeacherAttendance {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  teacherId: string;
  date: string;
  status: AttendanceStatus;
  /** "08:12" */
  checkIn: string | null;
  checkOut: string | null;
  method: CheckInMethod | null;
  /** Minutes late (only when status = late). */
  lateMinutes?: number;
}

export interface LiveCheckin {
  id: string;
  teacherId: string;
  name: string;
  photoUrl: string | null;
  checkIn: string;
  checkOut: string | null;
  method: CheckInMethod;
  status: "on-time" | "late";
  lateMinutes: number;
  hours: number | null;
  /** ISO timestamp the check-in arrived (for "new" highlighting). */
  at: string;
}

export interface AttendanceDaySummary {
  date: string;
  present: number;
  late: number;
  onLeave: number;
  notCheckedIn: number;
  total: number;
  methods: { method: CheckInMethod; count: number }[];
  pending: { id: string; name: string; photoUrl: string | null; reminded: boolean }[];
}

export interface AttendanceHeatRow {
  teacherId: string;
  name: string;
  photoUrl: string | null;
  days: { date: string; status: AttendanceStatus | null }[];
}

export interface TeacherAttendanceResult {
  summary: AttendanceDaySummary;
  heatmap: AttendanceHeatRow[];
  /** One teacher's records for the month (when `teacherId` is given). */
  records: TeacherAttendance[];
}

export interface TeacherAttendanceQuery {
  date?: string;
  /** "2025-11" */
  month?: string;
  teacherId?: string;
}

/* ── Leave ───────────────────────────────────────────────────────────── */

export type LeaveType = "sick" | "casual" | "personal" | "annual";
export type LeaveStatus = "pending" | "approved" | "rejected";

/** The leave application a teacher attaches to a request (PDF or a photo of the letter). */
export interface LeaveAttachment {
  name: string;
  kind: "pdf" | "image";
  /** Bytes. */
  size: number;
  /** The uploaded file (object URL); mock attachments have none and are generated on view. */
  url?: string;
}

export interface LeaveRequest {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  teacherId: string;
  teacherName: string;
  photoUrl: string | null;
  type: LeaveType;
  from: string;
  to: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  appliedAt: string;
  rejectReason?: string;
  /** The leave application, when one was attached. */
  attachment?: LeaveAttachment;
  /** Remaining balance for this leave type. */
  balance: number;
}

export interface LeaveBalance {
  teacherId: string;
  name: string;
  photoUrl: string | null;
  sick: { total: number; used: number };
  casual: { total: number; used: number };
  annual: { total: number; used: number };
}

export type SubstitutionStatus = "notified" | "pending";

export interface Substitution {
  id: string;
  date: string;
  period: Period;
  sectionId: string;
  sectionShort: string;
  subjectId: string;
  subjectName: string;
  absentTeacherId: string;
  absentTeacherName: string;
  absentPhotoUrl: string | null;
  substituteId: string | null;
  substituteName: string | null;
  substitutePhotoUrl: string | null;
  status: SubstitutionStatus;
  leaveId: string | null;
}

/** One affected period in an auto-substitute plan. */
export interface SubstitutePlanItem {
  date: string;
  period: Period;
  sectionId: string;
  sectionShort: string;
  subjectId: string;
  subjectName: string;
  substituteId: string | null;
  substituteName: string | null;
  substitutePhotoUrl: string | null;
  /** Why this teacher: "Same subject", "Same department", "Free this period". */
  reason: string;
}

export interface LeaveCalendarDay {
  date: string;
  people: { id: string; name: string; photoUrl: string | null }[];
}

export interface LeaveOverview {
  pending: number;
  onLeaveToday: { count: number; deltaVsLastWeek: number; people: { id: string; name: string; photoUrl: string | null }[] };
  substitutionsToday: { count: number; deltaVsYesterday: number; trend: number[] };
  balanceAvg: { days: number; deltaVsLastMonth: number; usedPct: number };
  trend: { label: string; regular: number; vacation: boolean }[];
}

export interface LeaveInput {
  teacherId: string;
  type: LeaveType;
  from: string;
  to: string;
  reason: string;
  attachment?: LeaveAttachment;
}

/* ── Performance ─────────────────────────────────────────────────────── */

export type Term = "term1" | "term2" | "year";

/** Inputs to the weighted score, each 0–100 except feedback (0–5). */
export interface PerformanceScore {
  results: number;
  attendance: number;
  syllabus: number;
  feedback: number;
  punctuality: number;
  activities: number;
}

export type Grade = "A+" | "A" | "B+" | "B" | "C";

export interface Evaluation {
  teacherId: string;
  name: string;
  photoUrl: string | null;
  department: DepartmentId;
  subject: string;
  term: Term;
  scores: PerformanceScore;
  /** Weighted overall, 0–5. */
  overall: number;
  grade: Grade;
  /** Last six terms/months of the overall score (sparkline). */
  trend: number[];
  /** Auto-generated evaluation note. */
  note: string;
}

export interface Feedback {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  teacherId: string;
  teacherName: string;
  author: string;
  /** "Student, Class 8A" */
  authorRole: string;
  photoSeed: string;
  rating: number;
  text: string;
  date: string;
}

export interface PerformanceOverview {
  term: Term;
  stats: { key: "score" | "syllabus" | "pass" | "satisfaction"; label: string; value: string; delta: string; trend: number[] }[];
  top: Evaluation[];
  /** School-wide average per radar axis (0–100). */
  breakdown: { axis: string; value: number }[];
  scorecards: Evaluation[];
  departments: { department: string; thisTerm: number; lastTerm: number }[];
  feedback: Feedback[];
}

export interface SyllabusProgress {
  sectionId: string;
  subjectId: string;
  sectionShort: string;
  subjectName: string;
  percent: number;
  /** Where the plan says it should be by now. */
  expected: number;
}

/* ── History, activity, AI ───────────────────────────────────────────── */

export interface ChangeLog {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  teacherId: string;
  summary: string;
  by: string;
  at: string;
}

export interface TeacherActivity {
  id: string;
  message: string;
  at: string;
}

export type AIContext =
  | { kind: "hub" }
  | { kind: "attendance" }
  | { kind: "assignments" }
  | { kind: "teacher"; teacherId: string };

/** Fields extracted from a CV (all optional; the form shows what was found). */
export interface CvExtraction {
  fileName: string;
  fields: Partial<TeacherInput>;
  /** Number of fields found. */
  count: number;
}

/* ── Views returned by the service ───────────────────────────────────── */

export interface PersonRef {
  id: string;
  name: string;
  photoUrl: string | null;
}

export interface TeacherRow {
  id: string;
  employeeId: string;
  name: string;
  photoUrl: string | null;
  department: DepartmentId;
  departmentName: string;
  subjects: string[];
  /** Section shorts ("8A") this teacher teaches. */
  classes: string[];
  workload: Workload;
  attendancePct: number;
  presence: Presence;
  status: TeacherStatus;
  employmentType: EmploymentType;
  phone: string;
  email: string;
  joinedOn: string;
}

export type TeacherTab = "all" | "present" | "on-leave" | "overloaded" | "inactive";

export interface TeacherListQuery {
  q: string;
  tab: TeacherTab;
  department: DepartmentId | "";
  subject: string;
  employment: EmploymentType | "";
  status: TeacherStatus | "";
  /** Only teachers free in this period today (smart filter). */
  freePeriod: number | null;
  sort: string;
  dir: "asc" | "desc";
  page: number;
  pageSize: number;
}

export interface TeacherPage {
  rows: TeacherRow[];
  total: number;
  counts: Record<TeacherTab, number>;
}

export interface TeacherStats {
  total: number;
  departments: number;
  fullTime: { value: number; trend: number[] };
  partTime: { value: number; trend: number[] };
  newThisYear: { value: number; trend: number[] };
  contractsExpiring: { value: number; trend: number[] };
}

export interface LiveStaffRow extends PersonRef {
  presence: Presence;
  /** "Teaching 8A · Math" */
  activity: string;
}

export interface TeacherOverview {
  total: number;
  newThisTerm: number;
  present: { count: number; total: number; pct: number; trend: number[] };
  onLeave: { count: number; people: PersonRef[] };
  avgWorkload: { value: number; trend: number[] };
  /** Mon–Sat attendance % this week; null = not yet / holiday. */
  week: { label: string; value: number | null; today: boolean }[];
  departments: { id: DepartmentId; name: string; count: number; people: PersonRef[] }[];
  pending: { leaveRequests: number; marksApprovals: number; documentsExpiring: number; timetableConflicts: number };
}

export interface TeacherSchedule {
  date: string;
  onLeave: boolean;
  slots: TimetableSlot[];
}

/** The teacher's regular week (Mon–Sat × periods). */
export interface TeacherTimetable {
  days: { day: string; slots: TimetableSlot[] }[];
}

export interface TeacherPerformanceDetail {
  terms: Record<Term, Evaluation>;
  feedback: Feedback[];
}

export interface TeacherFormOptions {
  sections: SectionRef[];
  subjects: SubjectRef[];
  nextEmployeeId: string;
}

export interface TeacherProfile {
  teacher: Teacher;
  presence: Presence;
  /** "In Class · 8A Science" */
  presenceLabel: string;
  workload: Workload;
  workloadByDay: { day: string; used: number; limit: number }[];
  attendancePct: number;
  rating: number;
  assignments: SubjectAssignment[];
  syllabus: SyllabusProgress[];
  activity: TeacherActivity[];
  attendanceMonth: { pct: number; delta: number; days: { date: string; status: AttendanceStatus | null }[] };
  performance: { score: number; delta: number; metrics: { label: string; value: number }[] };
}

export interface AssignmentBoard {
  sections: SectionRef[];
  subjects: SubjectRef[];
  cells: ClassAssignment[];
  teachers: {
    id: string;
    name: string;
    photoUrl: string | null;
    department: DepartmentId;
    subjectLabel: string;
    maxPeriods: number;
    dutyPeriods: number;
  }[];
}

export interface Conflict {
  teacherId: string;
  slot: Slot;
  cellIds: string[];
}

export interface BalanceSuggestion {
  id: string;
  cellId: string;
  fromTeacherId: string;
  toTeacherId: string;
  periods: number;
  text: string;
}

/* ── Inputs ──────────────────────────────────────────────────────────── */

export interface TeacherInput {
  title: Teacher["title"];
  firstName: string;
  lastName: string;
  gender: Gender;
  dateOfBirth: string;
  phone: string;
  email: string;
  address: string;
  citizenshipNo: string;
  bloodGroup: string;
  photoUrl: string | null;
  department: DepartmentId;
  designation: string;
  subjects: string[];
  qualifications: Qualification[];
  experience: Experience[];
  experienceYears: number;
  /** Section ids to teach, with the department's subject. */
  sectionIds: string[];
  classTeacherOf: string | null;
  employmentType: EmploymentType;
  joinedOn: string;
  contractEnd: string | null;
  basicSalary: number;
  allowances: number;
  bankName: string;
  accountNo: string;
  panNo: string;
  loginEmail: string;
  sendLoginDetails: boolean;
}

export interface MarkAttendanceInput {
  teacherId: string;
  date: string;
  status: Exclude<AttendanceStatus, "holiday">;
  checkIn: string | null;
  note?: string;
}
