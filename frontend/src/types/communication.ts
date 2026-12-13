/**
 * Communication module types: one messaging core for every outgoing message
 * (outbox), two-way conversations, templates, automations, notices, calendar
 * events, holidays and surveys. The UI depends only on these.
 */

export type Channel = "app" | "sms" | "email" | "voice";
export type Language = "en" | "ne";
export type LanguageMode = Language | "per-parent";

/** Which module a message, rule or template belongs to. */
export type SourceModule =
  | "users"
  | "communication"
  | "attendance"
  | "finance"
  | "exams"
  | "timetable"
  | "teachers"
  | "calendar"
  | "students"
  | "admissions"
  | "settings";

/* ── Audience ─────────────────────────────────────────────────────────── */

export type AudienceRole = "parents" | "teachers" | "students" | "staff";

/** One building block of an audience ("Parents · Class 8", "Teachers · Science"). */
export type AudienceRule =
  | { kind: "role"; role: AudienceRole }
  | { kind: "class"; role: AudienceRole; grade: number }
  | { kind: "section"; role: AudienceRole; sectionId: string }
  | { kind: "department"; department: string }
  | { kind: "has-dues" }
  | { kind: "absent-today" }
  | { kind: "transport"; route: string }
  | { kind: "house"; role: AudienceRole; houseId: string; name: string }
  | { kind: "stream"; role: AudienceRole; streamId: string; name: string }
  /** Students who chose an optional subject, in one class or any. */
  | { kind: "optional"; role: AudienceRole; subjectId: string; grade: number | null; name: string }
  | { kind: "people"; ids: string[] }
  /** Parents › Volunteers (optionally one skill), aid recipients (internal only), appointments tomorrow. */
  | { kind: "parent-group"; group: ParentGroup; skill?: string };

export type ParentGroup = "volunteers" | "aid-recipients" | "appointments-tomorrow";

export interface Audience {
  /** Static list of recipient ids, or a query resolved at send time. */
  type: "static" | "dynamic";
  rules: AudienceRule[];
  /** "Parents · Class 8, Teachers · Science" */
  label: string;
}

/** Someone a message can reach (parents are de-duplicated across children). */
export interface Contact {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  role: AudienceRole;
  phone: string | null;
  email: string | null;
  hasApp: boolean;
  language: Language;
  optedOut: Channel[];
  /** Children (parents) or the student themself. */
  studentIds: string[];
  /** "8A", "Science", … */
  detail: string;
  /**
   * A parent who isn't their family's main contact (the other parent, a
   * grandparent…): reachable by name, left out of role / class broadcasts.
   */
  secondary?: boolean;
}

export interface ParentLanguagePreference {
  contactId: string;
  language: Language;
}

/* ── Messages & delivery ──────────────────────────────────────────────── */

export type MessageStatus = "draft" | "scheduled" | "sending" | "sent" | "failed" | "cancelled";
export type DeliveryState = "queued" | "sent" | "delivered" | "read" | "acted" | "failed";
export type FailureReason = "invalid-number" | "phone-off" | "dnd" | "no-contact" | "bounced";
export type MessageKind = "notice" | "message" | "sms" | "email" | "reminder" | "announcement" | "alert";

export interface MessageContent {
  title: string;
  /** App / email body (plain text with line breaks). */
  body: string;
  /** SMS text (shorter; generated from the body when empty). */
  sms?: string;
  /** Nepali versions, when translated. */
  bodyNe?: string;
  smsNe?: string;
}

export interface Attachment {
  id: string;
  name: string;
  /** Bytes */
  size: number;
}

export interface Message {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  kind: MessageKind;
  source: SourceModule;
  /** The automation or action that created it ("Student absent", "Manual"). */
  trigger: string;
  automationId: string | null;
  audience: Audience;
  channels: Channel[];
  language: LanguageMode;
  content: MessageContent;
  attachments: Attachment[];
  /** ISO datetime it went (or will go) out. */
  scheduledAt: string | null;
  sentAt: string | null;
  createdAt: string;
  createdBy: string;
  respectQuietHours: boolean;
  /** SMS fallback when the app message is unread after N hours (null = off). */
  fallbackAfterHours: number | null;
  status: MessageStatus;
  emergency: boolean;
  noticeId: string | null;
  recipientCount: number;
  /** SMS credits charged. */
  credits: number;
  /** What those credits cost, in paisa, at the platform's rate on the day (older sends: none). */
  costPaisa?: number;
  /** 0–1 while sending. */
  progress?: number;
}

export interface DeliveryStatus {
  state: DeliveryState;
  at: string;
  reason?: FailureReason;
}

export interface Recipient {
  messageId: string;
  contactId: string;
  name: string;
  phone: string | null;
  channel: Channel;
  /** Fallback SMS sent after the app message stayed unread. */
  fallback?: boolean;
  history: DeliveryStatus[];
  state: DeliveryState;
  reason?: FailureReason;
  studentIds: string[];
}

export interface SendInput {
  kind?: MessageKind;
  source: SourceModule;
  trigger?: string;
  automationId?: string | null;
  audience: Audience;
  channels: Channel[];
  language?: LanguageMode;
  content: MessageContent;
  attachments?: Attachment[];
  scheduledAt?: string | null;
  respectQuietHours?: boolean;
  fallbackAfterHours?: number | null;
  emergency?: boolean;
  noticeId?: string | null;
  draft?: boolean;
}

export interface SmsCredits {
  balance: number;
  usedThisMonth: number;
  /** Average per school day over the last 30 days. */
  dailyAverage: number;
  /** Days left at the current rate. */
  runwayDays: number;
  /** The platform's price per SMS credit now, in paisa. */
  pricePaisa: number;
  /** This month's SMS cost, in paisa. */
  spentThisMonthPaisa: number;
}

export interface FunnelStep {
  key: "sent" | "delivered" | "read" | "acted" | "opened";
  label: string;
  value: number;
}

export interface CampaignReport {
  messageId: string;
  title: string;
  funnel: FunnelStep[];
  channelSplit: { channel: Channel; value: number; pct: number }[];
  failed: { contactId: string; name: string; phone: string | null; reason: FailureReason; studentIds: string[] }[];
  failedByReason: { reason: FailureReason; count: number }[];
}

/** Read rate (0–100) by weekday (0 = Mon) × time band. */
export interface BestTimeHeatmap {
  bands: string[];
  days: string[];
  cells: number[][];
  best: { day: number; band: number; label: string };
}

/* ── Notices ──────────────────────────────────────────────────────────── */

export type NoticeCategory = "academic" | "event" | "holiday" | "fees" | "general" | "urgent" | "emergency";
export type NoticeStatus = "published" | "scheduled" | "draft" | "expired" | "archived";

export interface Notice {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  title: string;
  body: string;
  bodyNe?: string;
  category: NoticeCategory;
  audience: Audience;
  channels: Channel[];
  status: NoticeStatus;
  pinned: boolean;
  publishAt: string;
  expiresAt: string | null;
  author: string;
  attachments: Attachment[];
  requireAck: boolean;
  rsvp: boolean;
  rsvpCount: number;
  recipientCount: number;
  readCount: number;
  ackCount: number;
  messageId: string | null;
  eventId: string | null;
}

/* ── Conversations ────────────────────────────────────────────────────── */

export type ConversationTag = "fees" | "attendance" | "complaint" | "exam" | "sports" | "parent-query" | "transport" | "general";

export interface ConversationMessage {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  conversationId: string;
  from: "parent" | "staff";
  authorName: string;
  body: string;
  at: string;
  read: boolean;
  channel: Channel;
}

export interface Conversation {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  contactId: string;
  parentName: string;
  studentId: string;
  studentName: string;
  classLabel: string;
  tags: ConversationTag[];
  assigneeId: string | null;
  assigneeName: string | null;
  urgent: boolean;
  /** Upset or urgent tone flagged by AI. */
  toneFlag: "upset" | null;
  unread: number;
  status: "open" | "resolved";
  lastMessageAt: string;
  lastMessage: string;
  /** Reply due by (response-time target). */
  slaDueAt: string | null;
  channel: Channel;
}

/* ── Templates & automations ──────────────────────────────────────────── */

export interface Template {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  source: SourceModule;
  channel: Channel | "any";
  /** Body per language. */
  body: Partial<Record<Language, string>>;
  /** Variables the body uses, e.g. ["student_name", "date"]. */
  variables: string[];
  icon?: "absence" | "fee" | "event" | "emergency" | "result" | "general" | "birthday";
  updatedAt: string;
}

export type AutomationTrigger =
  | "student-absent"
  | "absent-days"
  | "below-pct"
  | "late-count"
  | "fee-due"
  | "fee-overdue"
  | "results-published"
  | "routine-published"
  | "timetable-changed"
  | "event-upcoming"
  | "student-birthday"
  | "app-unread"
  | "new-admission"
  | "holiday-added";

export type AutomationAction = "notify-parent" | "notify-teacher" | "notify-principal" | "notify-audience" | "sms-fallback" | "weekly-summary";

export interface Automation {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  source: SourceModule;
  trigger: AutomationTrigger;
  /** "Time: 9:20 AM", "3 days before due date" */
  triggerDetail: string;
  /** Threshold for count / percent triggers. */
  threshold: number | null;
  /** "HH:MM" when the rule runs (time-based rules). */
  time: string | null;
  schoolDaysOnly: boolean;
  action: AutomationAction;
  /** "Message parents at 9:20 AM" */
  actionLabel: string;
  audienceLabel: string;
  channels: Channel[];
  templateId: string | null;
  language: LanguageMode;
  quietHours: boolean;
  enabled: boolean;
  sentThisMonth: number | null;
  lastRun: string | null;
  /** Built-in rules can be switched off but not deleted. */
  builtIn: boolean;
  /** Key of the module setting this rule mirrors (attendance actions). */
  moduleKey?: string;
}

export interface QuietHours {
  from: string;
  to: string;
}

/* ── Calendar ─────────────────────────────────────────────────────────── */

export type EventCategory = "academic" | "exams" | "sports" | "cultural" | "meeting" | "holiday";

export interface ScheduleItem {
  time: string;
  title: string;
  /** Not a programme item (lunch). */
  muted?: boolean;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
  assigneeId: string | null;
  assigneeName: string | null;
}

export interface EventReminder {
  id: string;
  label: string;
  at: string;
  status: "sent" | "scheduled";
  messageId: string | null;
}

export interface ModuleEffects {
  /** Bell schedule id the timetable runs that day (e.g. "bell-event"). */
  timetable?: { scheduleId: string; slotIds: string[]; grades: number[] };
  attendance?: "event-day";
  transport?: string;
}

export interface CalendarEvent {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  title: string;
  category: EventCategory;
  start: string;
  /** Inclusive end date (same day for one-day events). */
  end: string;
  startTime: string | null;
  endTime: string | null;
  location: string;
  description: string;
  audience: Audience;
  organiserId: string | null;
  organiserName: string;
  rsvp: { enabled: boolean; going: number; notGoing: number; noReply: number } | null;
  consent: { required: boolean; signed: number; total: number; byGroup: { label: string; pct: number }[] } | null;
  reminders: EventReminder[];
  checklist: ChecklistItem[];
  volunteers: { count: number; names: string[] };
  schedule: ScheduleItem[];
  effects: ModuleEffects;
  /** Holiday events come from the holiday store. */
  holidayId: string | null;
  expected?: number;
}

/* ── Holidays ─────────────────────────────────────────────────────────── */

export type HolidayType = "public" | "festival" | "school-break" | "closure";
export type ClosureReason = "weather" | "strike" | "emergency" | "other";

export interface Holiday {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  type: HolidayType;
  /** AD, inclusive */
  from: string;
  to: string;
  /** "Mangsir 9" / "Mangsir 4 – 19" */
  bsLabel: string;
  appliesTo: "all" | "students" | "staff";
  notified: boolean;
  closureReason?: ClosureReason;
}

export interface Closure {
  date: string;
  reason: ClosureReason;
  sendAlert: boolean;
  note?: string;
}

export interface HolidayImpact {
  schoolDays: number;
  timetableDays: number;
  feeDueDates: number;
  feeMovesTo: string | null;
  exams: number;
  events: number;
}

/* ── Surveys ──────────────────────────────────────────────────────────── */

export type QuestionType = "rating" | "choice" | "text";

export interface SurveyQuestion {
  id: string;
  type: QuestionType;
  text: string;
  options?: string[];
}

export interface Survey {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  title: string;
  audience: Audience;
  audienceKind: "parents" | "students" | "teachers" | "transport";
  anonymous: boolean;
  status: "active" | "scheduled" | "draft" | "closed";
  opensAt: string;
  closesAt: string;
  questions: SurveyQuestion[];
  invited: number;
  responses: number;
  icon: "parents" | "bus" | "food" | "teacher" | "general";
}

export interface SurveyResponse {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  surveyId: string;
  respondentId: string | null;
  sectionLabel: string | null;
  at: string;
  answers: Record<string, number | string>;
  comment?: string;
  sentiment?: "positive" | "suggestion" | "concern";
}

export interface SurveyResults {
  surveyId: string;
  questions: { id: string; text: string; type: QuestionType; average?: number; options?: { label: string; count: number }[] }[];
  byClass: { label: string; pct: number }[];
  comments: { id: string; text: string; rating: number | null; sentiment: "positive" | "suggestion" | "concern" }[];
}
