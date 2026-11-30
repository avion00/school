/**
 * Shared entity types for the admin dashboard. Services return these shapes
 * whether the data comes from mocks or the real API, so UI components never
 * depend on where the data came from.
 *
 * Dates are ISO-8601 strings; money is a plain number in rupees.
 */

export type TimeRange = "week" | "month" | "year";

/** Academics filter: which classes to show. */
export type ClassLevel = "all" | "primary" | "secondary";

/* ── Overview ─────────────────────────────────────────────────────────── */

export interface DashboardStats {
  totalStudents: number;
  /** % change vs last year; null when unknown. */
  studentsChangePct: number | null;
  totalTeachers: number;
  newTeachersThisTerm: number | null;
  /** null when no register was taken today. */
  attendanceTodayPct: number | null;
  presentToday: number;
  feesCollectedThisMonth: number | null;
  monthlyFeeTarget: number | null;
}

export interface AttendancePoint {
  /** Short axis label ("M", "W1", "Jan"). */
  label: string;
  /** Long label for screen readers ("Monday"). */
  fullLabel: string;
  /** null = no school (weekend / holiday) or not taken yet. */
  percent: number | null;
}

export interface Highlight {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  description?: string;
  /** Optional artwork; the card falls back to a generated illustration. */
  illustrationUrl?: string;
}

export type EventTone = "brand" | "info" | "violet";

export interface SchoolEvent {
  id: string;
  title: string;
  startsAt: string;
  location: string;
  tone: EventTone;
}

export type TeacherStatus = "present" | "on_leave" | "late" | "absent";

export interface TeacherToday {
  id: string;
  name: string;
  className: string;
  subject: string;
  status: TeacherStatus;
  avatarUrl?: string;
}

export interface FeeCollectionProgress {
  collected: number;
  partial: number;
  pending: number;
}

export interface ExamCountdown {
  id: string;
  title: string;
  startsAt: string;
}

/* ── Academics & admissions ───────────────────────────────────────────── */

export interface PerformanceOverview {
  averageScore: number;
  averageScoreChange: number;
  passRate: number;
  passRateChange: number;
  examsConducted: number;
  resultsPublished: number;
  resultsPublishedChange: number;
}

export interface FeeIncomePoint {
  label: string;
  fullLabel: string;
  amount: number;
}

export interface FeeIncome {
  points: FeeIncomePoint[];
  /** % change vs the previous period. */
  changePct: number | null;
}

export type AdmissionStatus = "admitted" | "pending" | "rejected";
export type AdmissionTag = "new" | "scholarship" | "transfer" | "sibling";

export interface Admission {
  id: string;
  name: string;
  className: string;
  section: string;
  status: AdmissionStatus;
  tags: AdmissionTag[];
  note?: string;
  location: string;
  appliedAt: string;
}

export interface ClassPerformance {
  /** "Class 5" */
  className: string;
  averagePct: number;
  /** Some subjects not yet published (drawn hatched). */
  resultsPending?: boolean;
}

export interface AdmissionFunnel {
  applications: number;
  entranceTests: number;
  admitted: number;
}

export type ExamAccent = "yellow" | "pink" | "brand";
export type SubjectIcon = "math" | "science" | "language" | "social" | "computer";

export interface ExamSlot {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  subject: SubjectIcon;
  accent: ExamAccent;
}

/* ── Finance & activity ───────────────────────────────────────────────── */

export type ApprovalKind = "leave" | "marks" | "admission";

export interface Approval {
  id: string;
  kind: ApprovalKind;
  title: string;
  /** Second line: who or what it concerns. */
  subject: string;
  /** Person shown in the avatar. */
  personName: string;
  requestedAt: string;
}

export type ApprovalDecision = "approve" | "reject";

/** Fee amounts on the dashboard are integer paisa. */
export interface FeeDefaulter {
  id: string;
  name: string;
  className: string;
  amountDue: number;
}

export interface Collection {
  collected: number;
  target: number;
}

export type PaymentMethod = "Cash" | "Bank" | "eSewa" | "Khalti" | "Fonepay" | "ConnectIPS" | "Cheque";

/** Finance filter: payment method or all. */
export type MethodFilter = "all" | PaymentMethod;

export interface Payment {
  id: string;
  receiptNo: string;
  studentName: string;
  method: PaymentMethod;
  amount: number;
  paidAt: string;
}

export interface TopPerformer {
  id: string;
  rank: 1 | 2 | 3;
  name: string;
  className: string;
  scorePct: number;
}

export type ActivityKind = "attendance" | "fee" | "notice" | "result";

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  message: string;
  at: string;
}

export type NoticeAudience = "All" | "Parents" | "Teachers" | "Students";

export type NoticeCategory = "holiday" | "meeting" | "event" | "general";

export interface Notice {
  id: string;
  title: string;
  category: NoticeCategory;
  audience: NoticeAudience;
  publishedAt: string;
}

/** Sidebar counters keyed by nav href. */
export type NavBadges = Record<string, string>;
