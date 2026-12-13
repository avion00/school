/**
 * Attendance module types (students, devices, follow-ups, leave, reports,
 * rules). Produced by services/attendanceService.ts; the UI depends only on
 * these, so a real backend adapter can replace the mock store later.
 */
import type { AIInsight } from "@/types/ai";

export type { AIInsight };

/* ── Statuses & check-ins ─────────────────────────────────────────────── */

export type AttendanceStatus = "present" | "late" | "absent" | "excused" | "holiday";
/** What a register can set (P / L / A / E). */
export type MarkStatus = Exclude<AttendanceStatus, "holiday">;
export type CheckInMethod = "face" | "rfid" | "qr" | "manual";
export type CheckInResult = "on-time" | "late" | "unknown";
export type Shift = "morning" | "day";
/** Register state of a class for a day. */
export type RegisterState = "completed" | "in-progress" | "not-marked";

export interface PersonRef {
  id: string;
  name: string;
  photoUrl: string | null;
}

export interface SectionRef {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  classId: string;
  sectionId: string;
  /** "Class 8" */
  className: string;
  /** "A" */
  section: string;
  /** "8A" */
  label: string;
  /** Class number (1–10) for sorting. */
  grade: number;
  shift: Shift;
}

export interface RosterStudent {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  roll: number;
  photoUrl: string | null;
  sectionId: string;
  /** False for roster-only students without a full profile (mock data). */
  hasProfile: boolean;
  guardianName: string;
  guardianRelation: "Father" | "Mother";
  guardianPhone: string;
  gender: "Male" | "Female" | "Other";
}

export interface AttendanceRecord {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  studentId: string;
  sectionId: string;
  date: string;
  /** null = not marked yet (no check-in, nobody marked it). */
  status: MarkStatus | null;
  /** "08:52" (24h), when the student checked in. */
  checkInAt: string | null;
  method: CheckInMethod | null;
  /** Device that recorded the check-in ("manual" for teacher marks). */
  deviceId: string | null;
  /** Face-match confidence 0–1 (face only). */
  confidence: number | null;
  /** Auto-marked with low confidence: a person should confirm it. */
  needsReview: boolean;
  /** "Low-confidence face match — confirm" */
  note: string | null;
  /** "09:20" when parents were told about an absence. */
  parentNotifiedAt: string | null;
  /** Approved leave that excused this day. */
  leaveId: string | null;
  markedBy: "auto" | "manual";
}

export interface CheckInEvent {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  /** ISO timestamp. */
  at: string;
  /** "08:54:12" */
  time: string;
  studentId: string | null;
  studentName: string;
  photoUrl: string | null;
  classLabel: string;
  method: CheckInMethod;
  location: string;
  deviceId: string;
  confidence: number | null;
  result: CheckInResult;
  /** Unknown face that someone already resolved. */
  resolved?: boolean;
}

/* ── Summaries ────────────────────────────────────────────────────────── */

export interface StatusCounts {
  enrolled: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  unmarked: number;
}

export interface ClassAttendanceSummary extends SectionRef, StatusCounts {
  teacher: PersonRef | null;
  /** (present + late) / enrolled, 0–100, one decimal. */
  pct: number;
  state: RegisterState;
  needsReview: number;
}

export interface KpiValue {
  value: number;
  /** Change vs the comparison period (percentage points or count). */
  delta: number;
  trend: number[];
}

export interface AttendanceOverview {
  date: string;
  holiday: Holiday | null;
  students: StatusCounts & { pct: number; deltaPct: number; checkIns: number };
  teachers: { present: number; total: number; pct: number; deltaPct: number };
  late: KpiValue;
  absent: KpiValue & { parentsNotified: number; excused: number };
  devices: { online: number; total: number };
}

export interface HourlyPoint {
  /** "07:30" */
  time: string;
  /** "7:30 AM" */
  label: string;
  /** Check-ins in this slot. */
  count: number;
  /** Cumulative check-ins so far. */
  cumulative: number;
  /** Slot is still in the future (live day). */
  future: boolean;
}

export interface MethodShare {
  method: CheckInMethod;
  count: number;
  pct: number;
}

export interface NeedsAttention {
  unmarkedClasses: number;
  pendingLeave: number;
  atRisk: number;
  offlineDevices: number;
  /** First offline device, for the link. */
  offlineDeviceId: string | null;
}

export interface StudentAttendanceQuery {
  date: string;
  classId?: string;
  sectionId?: string;
  shift?: Shift | "all";
  method?: CheckInMethod | "all";
  state?: RegisterState | "all";
  q?: string;
}

export interface StudentAttendanceSummary {
  date: string;
  holiday: Holiday | null;
  overall: { pct: number; deltaPct: number; trend: number[] };
  present: KpiValue;
  late: KpiValue;
  absent: KpiValue & { excused: number };
  classes: ClassAttendanceSummary[];
  /** Counts per register state, before the state filter. */
  stateCounts: Record<RegisterState, number>;
}

export type TrendRange = "7d" | "30d" | "term";

export interface TrendPoint {
  date: string;
  /** "Nov 24" */
  label: string;
  overall: number | null;
  selected: number | null;
  /** Weekend / holiday: drawn as a hatched band. */
  off: boolean;
}

export interface CalendarDay {
  date: string;
  pct: number | null;
  holiday: string | null;
}

/* ── Register ─────────────────────────────────────────────────────────── */

export interface RegisterEntry {
  student: RosterStudent;
  record: AttendanceRecord;
}

export interface ClassRegister {
  section: SectionRef;
  teacher: PersonRef | null;
  date: string;
  holiday: Holiday | null;
  state: RegisterState;
  /** "09:15" when auto-marking ran. */
  autoMarkedAt: string | null;
  entries: RegisterEntry[];
}

export interface AttendanceUpdate {
  studentId: string;
  sectionId: string;
  date: string;
  status: MarkStatus | null;
}

export interface PeriodAttendance {
  period: number;
  label: string;
  /** null = not taken yet (future period). */
  pct: number | null;
}

export interface StudentSpotlight {
  student: RosterStudent;
  pct: number;
  deltaPct: number;
  /** Last 3 weeks Mon–Sun (rows = weeks). */
  weeks: { date: string; status: AttendanceStatus | null }[][];
  last5: { date: string; status: AttendanceStatus | null }[];
}

/* ── Live & devices ───────────────────────────────────────────────────── */

export type DeviceKind = "camera" | "rfid" | "qr-kiosk";
export type DeviceStatus = "online" | "offline" | "restarting";

export interface Device {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  kind: DeviceKind;
  location: string;
  status: DeviceStatus;
  /** 0–100. */
  battery: number;
  /** "08:54" */
  lastSync: string;
  countToday: number;
  /** Shown as a camera tile on the Live Monitor. */
  featured: boolean;
}

export interface DeviceInput {
  name: string;
  kind: DeviceKind;
  location: string;
}

export interface LiveOverview {
  checkIns: KpiValue;
  devices: { online: number; total: number; delta: number };
  avgCheckInSec: { value: number; delta: number; trend: number[] };
  accuracy: { value: number; delta: number };
  autoMarkingPaused: boolean;
}

export interface ArrivalSlot {
  time: string;
  label: string;
  count: number | null;
  future: boolean;
}

/* ── Follow-ups & at-risk ─────────────────────────────────────────────── */

export type FollowUpReason = "absent-streak" | "below-threshold" | "frequent-late" | "absent-today";
export type Channel = "sms" | "call" | "app" | "email";
export type DeliveryStatus = "sent" | "delivered" | "read" | "failed";
export type FollowUpStatus = "waiting" | "resolved" | "escalated";

export interface FollowUp {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  student: PersonRef;
  classLabel: string;
  reason: FollowUpReason;
  /** "Absent 3+ days" */
  reasonLabel: string;
  parentPhone: string;
  channels: { channel: Channel; status: DeliveryStatus }[];
  parentReply: string | null;
  status: FollowUpStatus;
  createdAt: string;
  /** Who it was sent to (teacher follow-ups use the teacher). */
  audience: "parent" | "teacher";
}

export interface FollowUpQuery {
  status?: FollowUpStatus | "all";
}

export interface AlertsOverview {
  parentsNotified: KpiValue & { faces: PersonRef[] };
  replies: KpiValue;
  atRisk: KpiValue;
  chronic: KpiValue;
}

export interface AtRiskStudent {
  student: PersonRef;
  classLabel: string;
  sectionId: string;
  pct: number;
  trend: number[];
  /** Absent days in the last 30 school days. */
  absentDays: number;
  hasPlan: boolean;
}

/* ── Leave ────────────────────────────────────────────────────────────── */

export type StudentLeaveType = "sick" | "family" | "event" | "other";
export type StudentLeaveStatus = "pending" | "approved" | "rejected";

export interface StudentLeaveRequest {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  student: PersonRef;
  classLabel: string;
  sectionId: string;
  type: StudentLeaveType;
  from: string;
  to: string;
  days: number;
  reason: string;
  submittedBy: "Father" | "Mother" | "Guardian" | "Office" | "Student";
  channel: "parent-app" | "office" | "student-app";
  attachment: { name: string; kind: "image" | "pdf" } | null;
  status: StudentLeaveStatus;
  submittedAt: string;
  decidedAt: string | null;
  rejectReason: string | null;
}

export interface StudentLeaveInput {
  studentId: string;
  type: StudentLeaveType;
  from: string;
  to: string;
  reason: string;
  attachmentName: string | null;
}

export interface LeaveStats {
  pending: { value: number; trend: number[] };
  approvedThisWeek: KpiValue;
  onLeaveToday: { value: number; delta: number; people: PersonRef[] };
  avgResponseHrs: { value: number; delta: number };
  counts: Record<StudentLeaveStatus | "all", number>;
}

export interface LeaveCalendarEntry {
  date: string;
  people: PersonRef[];
  holiday: string | null;
}

export interface LeaveTypeShare {
  type: StudentLeaveType;
  count: number;
  pct: number;
}

export interface LeaveCheck {
  ok: boolean;
  /** "Auto-check: medical note looks valid · no exam on these dates" */
  text: string;
}

/* ── Reports ──────────────────────────────────────────────────────────── */

export type ReportType = "daily" | "monthly" | "class-wise" | "student-wise" | "teacher" | "defaulters" | "late-comers";
export type ReportFormat = "pdf" | "excel" | "csv";

export interface ReportConfig {
  type: ReportType;
  from: string;
  to: string;
  classId: string | "all";
  sectionId: string | "all";
  format: ReportFormat;
  /** Defaulters: only students below this %. */
  threshold?: number;
}

export interface ReportRow {
  label: string;
  students: number;
  presentDays: number;
  absentDays: number;
  pct: number;
  trend: number[];
}

export interface ReportPreviewData {
  title: string;
  config: ReportConfig;
  workingDays: number;
  avgPct: number;
  best: { label: string; pct: number } | null;
  lowest: { label: string; pct: number } | null;
  /** Bars (class-wise or day-wise). */
  bars: { label: string; pct: number }[];
  rowHeader: string;
  rows: ReportRow[];
}

export type ReportSchedule = "daily" | "weekly" | "monthly";

export interface ScheduledReport {
  id: string;
  name: string;
  /** "Principal" */
  recipient: string;
  /** "Every day 10 AM" */
  scheduleLabel: string;
  schedule: ReportSchedule;
  icon: "chart" | "file" | "users" | "mail";
  enabled: boolean;
  config: ReportConfig;
  lastRunAt: string | null;
}

/* ── Rules & settings ─────────────────────────────────────────────────── */

export type WeekdayKey = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";

export interface AttendanceRules {
  hours: {
    /** "HH:MM" 24h */
    gateOpens: string;
    schoolStart: string;
    lateAfter: string;
    absentAfter: string;
    schoolEnds: string;
  };
  workingDays: WeekdayKey[];
  methods: { face: boolean; rfid: boolean; qr: boolean; manual: boolean; periodWise: boolean };
  actions: {
    autoMarkAbsent: boolean;
    notifyParents: boolean;
    excuseApprovedLeave: boolean;
    flagAtRisk: boolean;
    alertClassTeacher: boolean;
    weeklySummary: boolean;
    escalateToPrincipal: boolean;
  };
  atRiskThreshold: number;
  /** Absences before the class teacher is alerted. */
  teacherAlertAfter: number;
  escalateBelow: number;
  general: { academicYear: string; registerLockDays: number; allowTeacherEdits: boolean };
  late: { graceMinutes: number; lateCountsAsHalfDay: boolean; chronicAfterDays: number };
  notifications: { channels: Channel[]; quietHoursFrom: string; quietHoursTo: string; language: "en" | "ne" };
  permissions: { teachersCanMarkPast: boolean; teachersCanExcuse: boolean; parentsSeeDaily: boolean };
  /** Rules added from Alerts › "+ New Rule". */
  custom: CustomRule[];
}

export interface CustomRule {
  id: string;
  name: string;
  trigger: "absent-days" | "below-pct" | "late-count";
  /** Days, percent or count, depending on the trigger. */
  threshold: number;
  action: "notify-parent" | "notify-teacher" | "notify-principal";
  enabled: boolean;
}

export interface Holiday {
  id: string;
  name: string;
  from: string;
  to: string;
  days: number;
}

export interface RulesRecommendation {
  text: string;
  /** What Apply changes. */
  patch: Partial<AttendanceRules["hours"]>;
}

export interface NotificationTemplate {
  id: string;
  name: string;
  channel: Channel;
  body: string;
}
