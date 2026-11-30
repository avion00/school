/**
 * Timetable module types: bell schedules, rooms, versions, lessons,
 * availability, rules, adjustments (substitutions, swaps, room changes) and
 * the scheduler's inputs / outputs. Produced by services/timetableService.ts.
 */
import type { PersonRef } from "@/types/teacher";

export type { PersonRef };

/** Sun = 0 … Fri = 5 (Saturday is the weekly holiday). */
export type SchoolDay = 0 | 1 | 2 | 3 | 4 | 5;

/* ── Bell schedule ────────────────────────────────────────────────────── */

export type SlotType = "class" | "break" | "lunch" | "assembly";

export interface Slot {
  /** Class slots use stable ids p1…p8 so lessons survive time edits; others are free-form. */
  id: string;
  name: string;
  /** "HH:MM" 24h */
  start: string;
  end: string;
  type: SlotType;
  order: number;
}

export type ScheduleType = "regular" | "short" | "exam" | "event" | "custom";

export interface BellSchedule {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  type: ScheduleType;
  slots: Slot[];
  appliesToDays: SchoolDay[];
}

export interface SpecialDay {
  date: string;
  scheduleId: string;
  reason: string;
  /** Event days: class slots replaced by the event for these grades (empty = everyone). */
  eventGrades?: number[];
  /** Event days: which class slots the event replaces (e.g. p6–p8). */
  eventSlotIds?: string[];
  /** Event days: where it happens ("Hall"). */
  eventPlace?: string;
  /** Event days from the communication calendar: the event they come from. */
  eventId?: string;
}

/* ── Rooms & lessons ──────────────────────────────────────────────────── */

export type RoomType = "classroom" | "lab" | "computer-lab" | "hall" | "ground" | "library";

export interface Room {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  type: RoomType;
  capacity: number;
  features: string[];
  /** Subjects that must use a room of this type ("Science" → lab). */
  requiredFor: string[];
  /** Home room of a section. */
  homeSectionId?: string;
}

export type VersionStatus = "draft" | "published" | "archived";

export interface TimetableVersion {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  number: number;
  status: VersionStatus;
  createdAt: string;
  createdBy: string;
  publishedAt: string | null;
  note: string;
}

export interface Lesson {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  versionId: string;
  classId: string;
  sectionId: string;
  day: SchoolDay;
  slotId: string;
  subjectId: string;
  teacherId: string | null;
  roomId: string | null;
  /** Second half of a double period (labs). */
  isDouble?: boolean;
  /** Generation keeps it where it is. */
  locked?: boolean;
}

/** Where a lesson can go. */
export interface CellRef {
  day: SchoolDay;
  slotId: string;
}

/* ── Availability & rules ─────────────────────────────────────────────── */

export type AvailabilityState = "available" | "preferred" | "unavailable";

export interface TeacherAvailability {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  teacherId: string;
  day: SchoolDay;
  slotId: string;
  state: AvailabilityState;
}

export interface TimetableRules {
  teacher: {
    maxPerDay: number;
    maxPerWeek: number;
    maxConsecutive: number;
    minFreePerDay: number;
    allowOvertime: boolean;
  };
  subject: {
    coreInMorning: boolean;
    /** Core subjects in the first N class slots. */
    morningSlots: number;
    noSameSubjectTwiceADay: boolean;
    /** Subjects allowed twice a day (practical labs). */
    twiceADayExceptions: string[];
    sportsNotAfterLunch: boolean;
    doublePeriodForLabs: boolean;
    coreSubjects: string[];
  };
  rooms: {
    labSubjects: string[];
    computerSubjects: string[];
  };
  classes: {
    maxPerDay: number;
    lastPeriodCoreAvoid: boolean;
  };
  publishing: {
    notifyTeachers: boolean;
    notifyStudents: boolean;
    notifyParents: boolean;
    channels: ("app" | "sms" | "email")[];
  };
}

/* ── Adjustments ──────────────────────────────────────────────────────── */

/** "duty" = exam invigilation (from the Exams module): the teacher is busy in `roomId`. */
export type AdjustmentType = "substitution" | "swap" | "room-change" | "cancelled" | "event" | "duty";
export type AdjustmentStatus = "auto" | "pending" | "approved" | "unassigned" | "rejected";

export interface Adjustment {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  date: string;
  slotId: string;
  sectionId: string;
  subjectId: string;
  type: AdjustmentType;
  originalTeacherId: string | null;
  newTeacherId: string | null;
  roomId: string | null;
  source: "auto" | "manual";
  status: AdjustmentStatus;
  reason: string;
  /** Teacher leave that caused it. */
  leaveId: string | null;
  createdAt: string;
}

export interface AdjustmentInput {
  date: string;
  slotId: string;
  sectionId: string;
  type: AdjustmentType;
  newTeacherId?: string | null;
  roomId?: string | null;
  /** Swap: the other slot of the same class/day. */
  swapWithSlotId?: string;
  reason?: string;
}

/* ── Conflicts & scheduler ────────────────────────────────────────────── */

export type ConflictType = "teacher-clash" | "room-clash" | "class-clash" | "over-limit" | "unavailable" | "rule-violation" | "missing-periods";

export interface Conflict {
  id: string;
  type: ConflictType;
  severity: "error" | "warning";
  lessonIds: string[];
  message: string;
  suggestion?: string;
  sectionId?: string;
  teacherId?: string;
}

export type MoveVerdict = "ok" | "warning" | "blocked";

export interface MoveCheck {
  verdict: MoveVerdict;
  reason: string | null;
}

export interface GenerationPreferences {
  coreInMorning: boolean;
  noSameSubjectInARow: boolean;
  maxPerTeacherPerDay: number;
  labsBackToBack: boolean;
  spreadAcrossWeek: boolean;
  teacherFreePeriodDaily: boolean;
  /** 0 = balance the school, 100 = follow teacher preferences. */
  priority: number;
}

export interface GenerationConfig {
  /** Sections to (re)build; empty = all. */
  sectionIds: string[];
  keepLocked: boolean;
  scheduleId: string;
  days: SchoolDay[];
  preferences: GenerationPreferences;
  /** Local-search budget. */
  timeBudgetMs: number;
  seed: number;
}

export interface TimetableMetrics {
  conflicts: number;
  /** Max − min weekly periods across active teachers, halved (±). */
  loadSpread: number;
  labsGroupedPct: number;
  coreMorningPct: number;
  teacherGaps: number;
  lastPeriodCore: number;
  placed: number;
  required: number;
}

export interface GenerationProgress {
  pct: number;
  message: string;
}

export interface GenerationResult {
  lessons: Lesson[];
  metrics: TimetableMetrics;
  conflicts: Conflict[];
  durationMs: number;
  log: string[];
}

/* ── View models ──────────────────────────────────────────────────────── */

export interface SubjectInfo {
  id: string;
  name: string;
  short: string;
  colorIndex: number;
  department: string;
  periodsPerWeek: number;
}

export interface SectionInfo {
  id: string;
  classId: string;
  className: string;
  section: string;
  short: string;
  grade: number;
}

export interface TeacherInfo extends PersonRef {
  department: string;
  /** "SG" */
  initials: string;
  maxPerWeek: number;
  partTime: boolean;
  classTeacherOf: string | null;
}

/** A lesson with names resolved, for grids and lists. */
export interface LessonView extends Lesson {
  subject: SubjectInfo;
  teacher: TeacherInfo | null;
  room: Room | null;
  section: SectionInfo;
  /** Today only: a substitution / room change on top of the timetable. */
  adjustment?: Adjustment | null;
  conflict?: string | null;
}

export interface TimetableReference {
  subjects: SubjectInfo[];
  sections: SectionInfo[];
  teachers: TeacherInfo[];
  rooms: Room[];
}

export interface DraftChange {
  id: string;
  label: string;
  kind: "move" | "swap" | "add" | "remove" | "edit" | "lock";
  at: string;
}

export interface ClassTimetable {
  section: SectionInfo;
  classTeacher: PersonRef | null;
  version: TimetableVersion;
  /** The published version (the draft is based on it). */
  published: TimetableVersion;
  isDraft: boolean;
  schedule: BellSchedule;
  /** Friday's slots (short day) etc., by day. */
  slotsByDay: Record<SchoolDay, Slot[]>;
  lessons: LessonView[];
  conflicts: Conflict[];
  changes: DraftChange[];
  subjectCounts: { subject: SubjectInfo; placed: number; required: number }[];
  autoFilled: number;
}

export interface TeacherWeek {
  teacher: TeacherInfo;
  version: TimetableVersion;
  slotsByDay: Record<SchoolDay, Slot[]>;
  schedule: BellSchedule;
  lessons: LessonView[];
  /** This week's dated substitutions this teacher covers. */
  covering: { date: string; day: SchoolDay; lesson: LessonView }[];
  periodsPerWeek: number;
  freePeriods: number;
  classes: number;
  substitutionsThisWeek: number;
  workloadByDay: { day: SchoolDay; periods: number }[];
}

export interface FreeBusyRow {
  teacher: TeacherInfo;
  cells: { slotId: string; state: "busy" | "free" | "leave" | "covering" | "duty"; label: string | null }[];
}

export interface HappeningNow {
  date: string;
  slot: Slot | null;
  next: Slot | null;
  /** 0–1 through the current slot. */
  progress: number;
  minutesLeft: number;
  lessons: LessonView[];
  schedule: BellSchedule;
  isSchoolDay: boolean;
}

export interface TimetableOverview {
  date: string;
  term: string;
  published: TimetableVersion | null;
  sections: number;
  teachers: number;
  periodsThisWeek: number;
  periodsTrend: number[];
  periodsDelta: number;
  conflicts: number;
  todaysChanges: { total: number; substitutions: number; roomChanges: number; people: PersonRef[] };
  subjectLoad: { subject: SubjectInfo; perWeek: number }[];
  schedule: BellSchedule;
  freeNow: { teacher: TeacherInfo; freeUntil: string | null }[];
  hasDraft: boolean;
}

export interface MasterTimetable {
  by: "class" | "teacher" | "room";
  day: SchoolDay;
  slots: Slot[];
  rows: { id: string; label: string; sub?: string; cells: Record<string, LessonView | null> }[];
}

export interface RoomUsage {
  room: Room;
  pct: number;
  used: number;
  total: number;
}

export interface AdjustmentView extends Adjustment {
  slot: Slot | null;
  section: SectionInfo | null;
  subject: SubjectInfo | null;
  originalTeacher: TeacherInfo | null;
  newTeacher: TeacherInfo | null;
  room: Room | null;
}

export interface AdjustmentsDay {
  date: string;
  schedule: BellSchedule;
  adjustments: AdjustmentView[];
  onLeave: { teacher: TeacherInfo; leaveType: string; covered: number; total: number }[];
  events: SpecialDay[];
  notificationsSent: number;
  /** One class's lessons for the day timeline (the first adjusted class, else 8A). */
  timeline: { sectionId: string; lessons: LessonView[] };
}

export interface SubstituteChoice {
  teacher: TeacherInfo;
  score: number;
  reason: string;
}

export interface TimetableNotification {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  at: string;
  audience: "teachers" | "students" | "parents";
  channel: "app" | "sms" | "email";
  message: string;
}

/* ── AI (mock) ────────────────────────────────────────────────────────── */

/** Where suggestions are asked for: the hub (date only), one class, or one teacher. */
export interface TimetableSuggestionScope {
  date: string;
  sectionId?: string;
  teacherId?: string;
}

export interface ConflictExplanation {
  text: string;
  /** A move that clears it, when there is one. */
  fix: { lessonId: string; cell: CellRef; label: string } | null;
}

export interface BellAdjustProposal {
  /** "Make every period 40 min — the day ends at 3:20 PM (25 min earlier)" */
  text: string;
  /** "P8 30 → 40 min" */
  changes: string[];
  /** The schedule with the proposal applied (preview; nothing is saved). */
  schedule: BellSchedule;
}

export interface RulesCheckItem {
  id: string;
  tone: "success" | "warning" | "danger";
  text: string;
}

export interface RulesFeasibility {
  /** No rule makes a valid timetable impossible. */
  feasible: boolean;
  /** 0–100 */
  score: number;
  items: RulesCheckItem[];
  /** One change to the rules that helps most (Apply). */
  tip: { text: string; rules: TimetableRules } | null;
}
