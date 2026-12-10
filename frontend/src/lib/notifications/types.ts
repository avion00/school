/**
 * In-app notifications. Pure data: the backend can share these shapes. Outbound
 * SMS, email and app messages are not stored here; they live in Communication.
 */
import type { AccessLinks, Scope } from "@/lib/access/scope";
import type { ModuleId, Permission } from "@/lib/access/permissions";
import type { NotifyChannel } from "@/types/settings";

export const CATEGORIES = ["approvals", "attendance", "academics", "exams", "fees", "timetable", "messages", "events", "reports", "system", "security"] as const;
export type NotificationCategory = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<NotificationCategory, string> = {
  approvals: "Approvals",
  attendance: "Attendance",
  academics: "Academics",
  exams: "Exams",
  fees: "Fees",
  timetable: "Timetable",
  messages: "Messages",
  events: "Events",
  reports: "Reports",
  system: "System",
  security: "Security",
};

export type NotificationPriority = "urgent" | "action" | "info" | "done";

export const PRIORITY_LABEL: Record<NotificationPriority, string> = { urgent: "Urgent", action: "Action needed", info: "For your information", done: "Done" };

export type NotificationModule = "attendance" | "teachers" | "students" | "parents" | "academics" | "timetable" | "exams" | "finance" | "communication" | "reports" | "users" | "settings" | "system";

export type Portal = "staff" | "teacher" | "student" | "parent";

export interface RecordLink {
  module: NotificationModule;
  id: string;
  route: string;
}

export type ActionKind = "approve" | "reject" | "open" | "pay" | "download" | "custom";

export interface NotificationAction {
  id: string;
  label: string;
  kind: ActionKind;
  requiresPermission?: Permission;
  sensitive?: boolean;
}

export type NotificationSource = { kind: "person" } | { kind: "auto"; rule: string };

export interface Notification {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  recipientId: string;
  type: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  title: string;
  detail: string;
  actor: { id: string | null; name: string } | null;
  source: NotificationSource;
  record: RecordLink | null;
  actions: NotificationAction[];
  /** Values the title was built from (used again when notifications are grouped). */
  data: NotificationData;
  groupKey: string | null;
  dedupeKey: string | null;
  /** The subjects folded into a grouped notification (student ids, record ids…). */
  members: string[];
  mention: boolean;
  createdAt: string;
  readAt: string | null;
  archivedAt: string | null;
  snoozedUntil: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  /** "Approved", "Rejected"… shown once the record was decided. */
  outcome: string | null;
  /** Waiting for the person's daily digest. */
  heldUntil: string | null;
  /** Arrived in quiet hours: listed, but no toast. */
  silent: boolean;
  escalation: { level: number; lastAt: string | null };
}

export type NotificationData = Record<string, string | number>;

/** Who an event concerns; each rule says which of these hear about it. */
export interface Targets {
  userIds?: string[];
  /** People as Communication knows them (a notice's audience). */
  contactIds?: string[];
  teacherIds?: string[];
  studentIds?: string[];
  sectionIds?: string[];
}

export interface EmitInput {
  /** The record the event is about (a leave request, a receipt…). */
  id: string;
  data?: NotificationData;
  to?: Targets;
  actor?: { id: string | null; name: string } | null;
  /** An automatic event: the rule that caused it. */
  auto?: string;
  /** What makes this one member of a group (defaults to the record id). */
  member?: string;
  at?: string;
}

/** A person who can receive notifications, with what they may see. */
export interface Person {
  id: string;
  name: string;
  roleIds: string[];
  permissions: ReadonlySet<Permission>;
  scopes: Partial<Record<ModuleId, Scope>>;
  links: AccessLinks;
  phone?: string | null;
  /** The id Communication knows them by. */
  contactId?: string;
}

export interface Quiet {
  from: string;
  to: string;
}

export interface Preferences {
  muted: string[];
  /** Channels chosen for an event of My Notifications; null = no choice made. */
  channels: (eventId: string) => NotifyChannel[] | null;
  quiet: Quiet | null;
  digest: { on: boolean; time: string };
}

export interface ExternalSend {
  notificationId: string;
  recipientId: string;
  channels: NotifyChannel[];
  title: string;
  body: string;
  /** Not before this time (quiet hours). */
  sendAfter: string | null;
}
