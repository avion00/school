/**
 * Student module view models. Services return these shapes for both the mock
 * store and the real API, so pages never depend on where the data came from.
 * Shared primitives come from the existing API types instead of being redefined.
 */
import type { ClassOption, SectionOption, YearOption } from "@/api/students";
import type { StudentGender, StudentStatus } from "@/api/types/students";
import type { PaymentMethodId } from "@/types/finance";

export type { ClassOption, SectionOption, StudentGender, StudentStatus, YearOption };

export interface AcademicOptions {
  years: YearOption[];
  classes: ClassOption[];
  sections: (SectionOption & { capacity?: number })[];
}

/* ── Students ─────────────────────────────────────────────────────────── */

export type FeeState = "paid" | "due" | "overdue";
export type GuardianRelation = "father" | "mother" | "guardian" | "other";

export interface Guardian {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  relation: GuardianRelation;
  name: string;
  phone: string;
  email: string;
  occupation: string;
  isPrimary: boolean;
}

/** One row of the student list (also the basis of every other student view). */
export interface StudentRow {
  id: string;
  admissionNo: string;
  firstName: string;
  lastName: string;
  name: string;
  gender: StudentGender;
  dateOfBirth: string;
  academicYearId: string;
  academicYear: string;
  classId: string;
  className: string;
  sectionId: string | null;
  section: string | null;
  roll: number | null;
  guardianName: string;
  guardianPhone: string;
  phone: string;
  email: string;
  /** null when the source can't provide it (real list API). */
  attendancePct: number | null;
  feeStatus: FeeState | null;
  status: StudentStatus;
  photoUrl: string | null;
  admissionDate: string;
}

export interface StudentProfile extends StudentRow {
  /** From Academics, filled in when one profile is read. */
  house?: { id: string; name: string } | null;
  optionalSubjects?: { id: string; name: string }[];
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  bloodGroup: string;
  religion: string;
  nationality: string;
  currentAddress: string;
  permanentAddress: string;
  previousSchool: string;
  guardians: Guardian[];
  emergencyContactName: string;
  emergencyContactPhone: string;
  updatedAt: string;
  updatedBy: string;
}

/** What the add / edit form submits. */
export interface StudentInput {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: Exclude<StudentGender, "">;
  bloodGroup: string;
  religion: string;
  nationality: string;
  phone: string;
  email: string;
  currentAddress: string;
  permanentAddress: string;
  /** Preview URL plus the picked file (uploaded by the real API source). */
  photo: { url: string; file?: File } | null;
  academicYearId: string;
  classId: string;
  sectionId: string;
  roll: number | null;
  admissionDate: string;
  previousSchool: string;
  guardians: Guardian[];
  emergencyContactName: string;
  emergencyContactPhone: string;
  documents: { kind: string; fileName: string; size: number; file?: File }[];
}

/* ── Profile tabs ─────────────────────────────────────────────────────── */

export type AttendanceStatus = "present" | "absent" | "late" | "leave";

export interface AttendanceRecord {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  date: string;
  status: AttendanceStatus;
}

export interface AttendanceMonthSummary {
  /** "2026-06" */
  month: string;
  label: string;
  present: number;
  absent: number;
  leave: number;
  /** null for months with no school days (holidays). */
  percent: number | null;
}

export interface StudentAttendance {
  percent: number;
  months: AttendanceMonthSummary[];
  records: AttendanceRecord[];
}

export interface SubjectMark {
  subject: string;
  fullMarks: number;
  marks: number;
  grade: string;
}

export interface ResultRecord {
  examId: string;
  term: string;
  percentage: number;
  gpa: number;
  rank: number | null;
  result: "pass" | "fail";
  subjects: SubjectMark[];
}

export interface StudentResults {
  terms: ResultRecord[];
  /** Latest term percentage and change vs the previous term. */
  latest: number | null;
  change: number | null;
  rank: number | null;
}

export interface FeeRecord {
  id: string;
  date: string;
  description: string;
  type: "invoice" | "payment";
  amount: number;
  method?: PaymentMethodId;
  receiptNo?: string;
}

/** Amounts are integer paisa. */
export interface StudentFees {
  billed: number;
  paid: number;
  due: number;
  nextDueDate: string | null;
  ledger: FeeRecord[];
  /** The user may see only whether fees are paid, not amounts. */
  statusOnly?: "paid" | "due" | "overdue";
}

export interface StudentDocument {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  kind: string;
  fileName: string;
  size: number;
  uploadedAt: string;
  verified: boolean;
  url: string | null;
}

export type StudentActivityKind = "attendance" | "fee" | "result" | "library" | "status" | "promotion" | "admission" | "profile";

export interface StudentActivity {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  kind: StudentActivityKind;
  title: string;
  detail: string;
  at: string;
}

/* ── Lists, stats, overview ───────────────────────────────────────────── */

export type StudentTab = "all" | "active" | "inactive" | "new";
export type SortDir = "asc" | "desc";
export type StudentSortKey = "name" | "className" | "roll" | "attendancePct" | "admissionDate";

export interface StudentFilters {
  classId?: string;
  sectionId?: string;
  gender?: Exclude<StudentGender, "">;
  status?: StudentStatus;
  /** From Academics: stream of the section, house, optional subject chosen. */
  streamId?: string;
  houseId?: string;
  subjectId?: string;
}

export interface StudentListQuery extends StudentFilters {
  search?: string;
  tab?: StudentTab;
  page: number;
  pageSize: number;
  sort?: { key: StudentSortKey; dir: SortDir } | null;
  /** Restrict to these ids (pre-selected students). */
  ids?: string[];
}

export interface StudentPage {
  rows: StudentRow[];
  total: number;
  /** Per-tab counts for the current filters; null when the source can't tell. */
  counts: Record<StudentTab, number | null>;
}

export interface StudentStats {
  total: number;
  totalChangePct: number | null;
  boys: number | null;
  girls: number | null;
  newThisMonth: number | null;
  newChangePct: number | null;
  inactive: number;
  inactiveChangePct: number | null;
}

export type OverviewScope = "all" | "active" | "inactive";

export interface StudentOverview {
  total: number;
  totalChangePct: number | null;
  totalTrend: number[];
  newAdmissions: number;
  newAdmissionsChangePct: number | null;
  newAdmissionsTrend: number[];
  /** The newest admissions, newest first: their faces on the New Admissions card. */
  newStudents: { id: string; name: string; photoUrl: string | null }[];
  attendanceRate: number | null;
  attendanceChangePct: number | null;
  topStudent: { id: string; name: string; className: string; scorePct: number; photoUrl: string | null } | null;
  /** Average attendance ("present strength") per class, in class order. */
  classStrength: { classId: string; className: string; pct: number }[];
  activity: StudentActivity[];
  admissions: { id: string; name: string; className: string; date: string; status: "admitted" | "pending" }[];
  /** Integer paisa. */
  fees: { collected: number; pending: number; overdue: number };
}

/* ── Promotion ────────────────────────────────────────────────────────── */

export interface PromotionScope {
  yearId: string;
  classId: string;
  sectionId: string;
}

export type PromotionAction = "promote" | "retain" | "leave";

export interface PromotionCandidate {
  id: string;
  name: string;
  roll: number | null;
  photoUrl: string | null;
  finalPct: number | null;
  result: "pass" | "fail" | null;
  attendancePct: number | null;
}

export interface PromotionPayload {
  from: PromotionScope;
  to: PromotionScope;
  actions: Record<string, PromotionAction>;
}

export interface PromotionResult {
  promoted: number;
  retained: number;
  left: number;
}

/* ── Import ───────────────────────────────────────────────────────────── */

export type ImportField =
  | "name"
  | "gender"
  | "dateOfBirth"
  | "className"
  | "section"
  | "guardianName"
  | "phone"
  | "email"
  | "address"
  | "bloodGroup";

export interface ImportRow {
  /** 1-based row number in the file. */
  rowNo: number;
  values: Record<ImportField, string>;
}

export interface ImportError {
  field: ImportField;
  message: string;
}

export interface ValidatedImportRow extends ImportRow {
  errors: ImportError[];
}

export interface ImportResult {
  imported: number;
  skipped: number;
  failed: { rowNo: number; message: string }[];
}

/* ── ID cards ─────────────────────────────────────────────────────────── */

export interface IdCardData {
  id: string;
  name: string;
  className: string;
  section: string | null;
  roll: number | null;
  admissionNo: string;
  dateOfBirth: string;
  bloodGroup: string;
  phone: string;
  emergencyPhone: string;
  address: string;
  photoUrl: string | null;
}
