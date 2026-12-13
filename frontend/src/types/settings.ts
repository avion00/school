/**
 * Settings module types. The registry in lib/settings/schema.ts says which
 * settings exist; these are the shapes of the structured values.
 */

export type SettingsSectionId =
  | "profile"
  | "security"
  | "notifications"
  | "preferences"
  | "setup"
  | "school-profile"
  | "academic"
  | "regional"
  | "appearance"
  | "role-preferences"
  | "messaging"
  | "integrations"
  | "modules"
  | "attendance"
  | "timetable"
  | "data"
  | "history"
  | "system"
  | "billing";

export type SettingsGroupId = "account" | "school" | "communication" | "modules" | "system";

export type SettingLevel = "school" | "role" | "user";
export type SettingSource = "default" | "platform" | "school" | "role" | "user" | "enforced";
export type SettingType = "string" | "enum" | "boolean" | "number" | "color" | "font" | "time" | "date" | "image" | "json" | "action";

/** Stored overrides. A key that is absent at every level falls back to the schema default. */
export interface SettingsState {
  school: Record<string, unknown>;
  /** roleId → overrides. */
  role: Record<string, Record<string, unknown>>;
  /** userId → preferences. */
  user: Record<string, Record<string, unknown>>;
  /** The platform's defaults, under every school's own settings (not stored per school). */
  platform?: Record<string, unknown>;
  /** Values the platform enforces: a school may be stricter ("min"/"max"/"on"), never weaker; "lock" can't change. */
  enforced?: Record<string, EnforcedSetting>;
}

export interface EnforcedSetting {
  kind: "min" | "max" | "on" | "lock";
  value: unknown;
  /** "Set by platform (min 10)" */
  note: string;
}

export interface SettingsContext {
  userId?: string | null;
  /** The user's roles, the primary one first. */
  roleIds?: string[];
}

export interface SettingChange {
  key: string;
  level: SettingLevel;
  /** roleId or userId for role / user level. */
  target: string | null;
  /** undefined = nothing stored at this level. */
  before: unknown;
  after: unknown;
}

/** One saved change as Change History shows it. */
export interface SettingHistoryEntry {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  at: string;
  section: SettingsSectionId;
  actor: { id: string | null; name: string; role: string };
  /** The stored change (null for actions such as "Backup created"). */
  change: SettingChange | null;
  /** What happened, for entries that aren't a value change. */
  action: string;
  /** Plain words, secrets masked. */
  label: string;
  before: string;
  after: string;
  /** The entry this one undid. */
  reverts?: string;
  /** Secrets, actions and rollovers can't be undone from the history. */
  revertable: boolean;
}

/* ── Regional ─────────────────────────────────────────────────────────── */

export type CalendarMode = "ad" | "bs" | "both";
export type DateFormatId = "d-mmm-yyyy" | "mmm-d-yyyy" | "dd-mm-yyyy" | "yyyy-mm-dd" | "d-mmmm-yyyy";
export type TimeFormatId = "12h" | "24h";
export type CurrencySymbol = "Rs" | "NPR";
export type NumberGrouping = "lakh" | "international";
export type DecimalsMode = "auto" | "none" | "two";
export type LanguageId = "en" | "ne";

/* ── Appearance ───────────────────────────────────────────────────────── */

export type TextSize = "s" | "m" | "l" | "xl";
export type Density = "comfortable" | "compact";
export type CornerStyle = "rounded" | "soft" | "sharp";
export type ModeSetting = "light" | "dark" | "system";

export interface StatusColors {
  success: string | null;
  warning: string | null;
  danger: string | null;
  info: string | null;
}

/* ── School ───────────────────────────────────────────────────────────── */

export type SchoolType = "private" | "community" | "institutional";
export type SchoolLevel = "pre-primary" | "basic" | "secondary" | "higher-secondary";
export type LetterheadLayout = "logo-left" | "logo-centre";

export interface LetterheadFields {
  nameNe: boolean;
  motto: boolean;
  address: boolean;
  phone: boolean;
  email: boolean;
  website: boolean;
  registrationNo: boolean;
  panNo: boolean;
}

export interface SignatureSlot {
  role: string;
  name: string;
}

/* ── Academic ─────────────────────────────────────────────────────────── */

export type AcademicYearStatus = "current" | "next" | "archived";

export interface AcademicTerm {
  id: string;
  name: string;
  start: string;
  end: string;
}

export interface AcademicYearSetting {
  id: string;
  /** "2025–26" */
  name: string;
  start: string;
  end: string;
  status: AcademicYearStatus;
  terms: AcademicTerm[];
}

export interface SchoolShift {
  id: string;
  name: string;
  from: string;
  to: string;
  classes: string;
}

export type RolloverStepId = "year" | "structure" | "promotions" | "fees" | "timetable" | "archive";

export interface RolloverProgress {
  /** Academic year id being prepared → steps already carried out. */
  [yearId: string]: { done: RolloverStepId[]; finishedAt: string | null };
}

/* ── Roles ────────────────────────────────────────────────────────────── */

export type PersonalKey = "language" | "calendar" | "mode" | "fontSize" | "density" | "homePage" | "quietHours";

export interface WidgetPref {
  id: string;
  visible: boolean;
}

export type FeatureFlag =
  | "parent.fees"
  | "parent.payOnline"
  | "parent.results"
  | "parent.messageTeachers"
  | "parent.applyLeave"
  | "parent.attendance"
  | "parent.timetable"
  | "student.timetable"
  | "student.results"
  | "student.homework"
  | "student.notices"
  | "student.attendance"
  | "student.messages"
  | "student.requests"
  | "student.fees"
  | "student.aiHelper"
  | "student.quizzes"
  | "student.onlineClasses"
  | "student.leave";

/* ── Notifications and messaging ──────────────────────────────────────── */

export type NotifyChannel = "app" | "sms" | "email";

/** eventId → channels the person wants. A missing event means "as the school sends it". */
export type NotificationMatrix = Record<string, NotifyChannel[]>;

export type MessageType = "alert" | "notice" | "message" | "reminder";

/* ── Integrations ─────────────────────────────────────────────────────── */

export type IntegrationId = "esewa" | "khalti" | "fonepay" | "connectips" | "sms" | "email" | "calendar" | "backup";
export type ConnectionState = "connected" | "failed" | "untested" | "off";

/** What the frontend knows about a stored secret: never the value. */
export interface SecretRef {
  set: boolean;
  updatedAt: string | null;
}

export interface IntegrationSetting {
  enabled: boolean;
  /** Non-secret fields: merchant id, host, port… */
  fields: Record<string, string>;
  secrets: Record<string, SecretRef>;
  mode: "test" | "live";
  status: ConnectionState;
  /** Why the last test failed. */
  message: string | null;
  lastTestedAt: string | null;
  lastUsedAt: string | null;
}

/* ── Data and system ──────────────────────────────────────────────────── */

export interface RetentionRules {
  deletedRecordsDays: number;
  loginHistoryDays: number;
  messagesDays: number;
  auditMinDays: number;
}

export interface BackupRecord {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  at: string;
  sizeBytes: number;
  type: "auto" | "manual";
  fileName: string;
  /** False after a reload: the file is only kept in this browser session. */
  available: boolean;
}

export interface ConsentRecord {
  id: string;
  parent: string;
  student: string;
  consent: "photos" | "messages" | "data-sharing";
  given: boolean;
  at: string;
}

export interface DeletionRequest {
  id: string;
  requester: string;
  about: string;
  requestedAt: string;
  status: "pending" | "in-review" | "completed" | "rejected";
}
