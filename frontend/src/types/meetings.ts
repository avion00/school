/**
 * Parents › Meetings: parent-teacher meetings, appointments and online calls.
 * Every record carries its school (`schoolId`); times are school-local
 * "YYYY-MM-DDTHH:mm".
 */
import type { ChildChip } from "@/types/parents";

export type MeetingType = "one-to-one" | "group" | "ptm";
export type MeetingMode = "in-person" | "google-meet" | "zoom" | "teams" | "phone";
export type MeetingStatus = "requested" | "upcoming" | "live" | "done" | "no-show" | "cancelled";
export type MeetingPurpose = "academic" | "attendance" | "behaviour" | "fees" | "other";

export interface AgendaItem {
  id: string;
  text: string;
  minutes: number;
  done: boolean;
}

export interface ActionItem {
  id: string;
  text: string;
  /** Who does it: the school (becomes a follow-up) or the parent. */
  owner: "school" | "parent";
  done: boolean;
}

export interface MeetingSummary {
  en: string;
  ne: string;
}

export interface Meeting {
  id: string;
  schoolId: string;
  type: MeetingType;
  parentIds: string[];
  studentIds: string[];
  staffIds: string[];
  purpose: MeetingPurpose;
  /** Free text when the purpose is "other", or the parent's own words on a request. */
  topic: string;
  mode: MeetingMode;
  link?: string;
  start: string;
  durationMin: number;
  status: MeetingStatus;
  /** The parent said yes to the invite. */
  confirmed: boolean;
  agenda: AgendaItem[];
  notes: string;
  summary: MeetingSummary | null;
  actionItems: ActionItem[];
  outcome: string | null;
  reminders: boolean;
  nepali: boolean;
  createdAt: string;
  /** Set when the parent asked for the meeting (Requests from Parents). */
  requestedAt?: string;
}

export interface MeetingFollowUp {
  id: string;
  schoolId: string;
  meetingId: string | null;
  text: string;
  due: string;
  done: boolean;
}

/* ── View models ── */

export interface PersonRef {
  id: string;
  name: string;
  photo: string | null;
}

export interface MeetingRow extends Meeting {
  end: string;
  parents: PersonRef[];
  children: ChildChip[];
  staff: PersonRef[];
}

export interface MeetingKpis {
  today: number;
  todayOnline: number;
  todayInPerson: number;
  week: number;
  /** Meetings per day this week, Sun → Sat. */
  weekSeries: number[];
  requests: number;
  /** Parents who came, last 30 days. */
  attendanceRate: number;
  attendanceDelta: number;
}

export interface PtmDaySummary {
  eventId: string;
  date: string;
  title: string;
  classes: string;
  teachers: number;
  booked: number;
  total: number;
}

export interface AssistantSuggestion {
  id: string;
  kind: "schedule" | "remind" | "best-time";
  text: string;
  /** schedule: who to meet · remind: whose invites · best-time: the start to use. */
  parentId?: string;
  studentId?: string;
  meetingIds?: string[];
  start?: string;
}

export interface MeetingsOverview {
  today: string;
  now: string;
  kpis: MeetingKpis;
  ptm: PtmDaySummary | null;
  requests: MeetingRow[];
  followUps: MeetingFollowUp[];
  assistant: AssistantSuggestion[];
}

export interface StaffOption extends PersonRef {
  role: string;
}

export interface SuggestedTime {
  start: string;
  reason: string;
}

export interface MeetingChildFacts {
  studentName: string;
  firstName: string;
  label: string;
  parentName: string;
  attendancePct: number | null;
  gpa: number | null;
  lastPct: number | null;
  math: { exam: string; pct: number }[];
  duePaisa: number;
  purpose: MeetingPurpose;
}

export interface MeetingDetail {
  row: MeetingRow;
  facts: MeetingChildFacts | null;
  past: MeetingRow[];
}

export interface MeetingBrief {
  text: string;
  talkingPoints: string[];
  askParent: string[];
}

export interface NewMeetingInput {
  type: MeetingType;
  parentIds: string[];
  studentIds: string[];
  staffIds: string[];
  purpose: MeetingPurpose;
  topic: string;
  mode: MeetingMode;
  start: string;
  durationMin: number;
  agenda: string[];
  reminders: boolean;
  askConfirm: boolean;
  nepali: boolean;
}

/** School defaults for new meetings (Settings). */
export interface MeetingSettings {
  durationMin: number;
  mode: MeetingMode;
  reminders: boolean;
  askConfirm: boolean;
}
