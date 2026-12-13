/**
 * Every kind of notification: who hears about it, what it says, what can be
 * done from it, and whether it can be grouped, held for a digest or escalated.
 */
import type { Permission } from "@/lib/access/permissions";

import type { NotificationAction, NotificationCategory, NotificationData, NotificationModule, NotificationPriority, Portal } from "./types";

export type RecipientSpec =
  | { to: "users" }
  | { to: "teachers" }
  | { to: "class-teacher" }
  | { to: "parents" }
  | { to: "students" }
  | { to: "roles"; roles: string[] }
  /** Everyone holding the permission (and able to see the sections concerned). */
  | { to: "can"; permission: Permission };

export type Escalation = "urgent-sms" | "approval-reminder";

export interface NotificationRule {
  /** Shown where people mute a kind of notification. */
  label: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  module: NotificationModule;
  /** The My Notifications event whose channel choices apply. */
  eventId?: string;
  recipients: RecipientSpec[];
  title: (d: NotificationData) => string;
  detail: (d: NotificationData) => string;
  route: (d: NotificationData, id: string, portal: Portal) => string;
  actions?: NotificationAction[];
  /** Notifications with the same key merge into one. */
  group?: (d: NotificationData) => string;
  groupedTitle?: (d: NotificationData, count: number) => string;
  digestible?: boolean;
  /** False: important enough that it can't be muted. */
  mutable?: boolean;
  /** Counts under Mentions. */
  mention?: boolean;
  escalation?: Escalation;
  /** Also sent outside the app by Communication (only where no module already sends it). */
  external?: ("sms" | "email")[];
  /** The person who did it still hears about it (security notices). */
  includeActor?: boolean;
}

const s = (d: NotificationData, key: string) => String(d[key] ?? "");
const join = (...parts: (string | false)[]) => parts.filter(Boolean).join(" · ");

const OPEN = (label: string): NotificationAction => ({ id: "open", label, kind: "open" });
const decide = (permission: Permission, sensitive = false): NotificationAction[] => [
  { id: "approve", label: "Approve", kind: "approve", requiresPermission: permission, sensitive },
  { id: "reject", label: "Reject", kind: "reject", requiresPermission: permission, sensitive },
];

/** A page that differs between the staff app and the parent / student / teacher portals. */
const by = (staff: string, others: Partial<Record<Exclude<Portal, "staff">, string>>) => (_: NotificationData, __: string, portal: Portal) => (portal === "staff" ? staff : (others[portal] ?? staff));

const rule = (r: NotificationRule) => r;

export const RULES = {
  /* ── Leave and substitution ─────────────────────────────────────── */
  "teacher-leave-requested": rule({
    label: "Teacher leave requests", category: "approvals", priority: "action", module: "teachers", eventId: "leave.request",
    recipients: [{ to: "can", permission: "teachers.approve" }],
    title: (d) => `${s(d, "person")} asked for leave`,
    detail: (d) => join(s(d, "dates"), s(d, "reason")),
    route: () => "/teachers/leave",
    actions: decide("teachers.approve"),
    escalation: "approval-reminder",
  }),
  "student-leave-requested": rule({
    label: "Student leave requests", category: "approvals", priority: "action", module: "attendance", eventId: "leave.request",
    recipients: [{ to: "class-teacher" }, { to: "can", permission: "attendance.approve" }],
    title: (d) => `Leave request for ${s(d, "person")}`,
    detail: (d) => join(s(d, "className"), s(d, "dates"), s(d, "reason")),
    route: () => "/attendance/leave",
    actions: decide("attendance.approve"),
    escalation: "approval-reminder",
  }),
  "leave-approved": rule({
    label: "Leave approved", category: "approvals", priority: "info", module: "teachers", eventId: "leave.decision",
    recipients: [{ to: "teachers" }, { to: "users" }, { to: "parents" }],
    title: (d) => (d.person ? `Leave approved for ${s(d, "person")}` : "Leave approved"),
    detail: (d) => join(s(d, "dates"), d.by ? `by ${s(d, "by")}` : false),
    route: by("/teachers/leave", { teacher: "/teacher/today", parent: "/parent", student: "/student/attendance" }),
  }),
  "leave-rejected": rule({
    label: "Leave refused", category: "approvals", priority: "info", module: "teachers", eventId: "leave.decision",
    recipients: [{ to: "teachers" }, { to: "users" }, { to: "parents" }],
    title: (d) => (d.person ? `Leave not approved for ${s(d, "person")}` : "Leave not approved"),
    detail: (d) => join(s(d, "dates"), s(d, "reason")),
    route: by("/teachers/leave", { teacher: "/teacher/today", parent: "/parent", student: "/student/attendance" }),
  }),
  "substitution-assigned": rule({
    label: "Substitution assigned to you", category: "timetable", priority: "action", module: "timetable", eventId: "timetable.change",
    recipients: [{ to: "teachers" }],
    title: (d) => `You are covering ${s(d, "className")}`,
    detail: (d) => join(s(d, "when"), s(d, "subject"), d.for ? `for ${s(d, "for")}` : false),
    route: by("/timetable/adjustments", { teacher: "/teacher/timetable" }),
    actions: [OPEN("View timetable")],
  }),
  "timetable-changed": rule({
    label: "Timetable changes", category: "timetable", priority: "info", module: "timetable", eventId: "timetable.change",
    recipients: [{ to: "teachers" }],
    title: () => "Your timetable changed",
    detail: (d) => join(s(d, "when"), s(d, "change")),
    route: by("/timetable", { teacher: "/teacher/timetable", student: "/student/timetable" }),
    digestible: true,
  }),
  "timetable-published": rule({
    label: "New timetable published", category: "timetable", priority: "info", module: "timetable", eventId: "timetable.change",
    recipients: [{ to: "teachers" }, { to: "roles", roles: ["principal"] }],
    title: (d) => `Timetable version ${s(d, "version")} published`,
    detail: (d) => join(s(d, "from") ? `From ${s(d, "from")}` : false, s(d, "note")),
    route: by("/timetable", { teacher: "/teacher/timetable", student: "/student/timetable" }),
  }),

  /* ── Academics ──────────────────────────────────────────────────── */
  "class-teacher-missing": rule({
    label: "Sections without a class teacher", category: "academics", priority: "action", module: "academics",
    recipients: [{ to: "can", permission: "academics.classes.edit" }],
    title: (d) => `Section ${s(d, "section")} has no class teacher`,
    detail: () => "Choose one so attendance and parent messages have an owner.",
    route: (d) => `/academics/classes/${s(d, "classId")}?tab=teachers`,
  }),
  "class-teacher-changed": rule({
    label: "Class teacher changes", category: "academics", priority: "info", module: "academics",
    recipients: [{ to: "class-teacher" }],
    title: (d) => `Section ${s(d, "section")} has changed`,
    detail: (d) => s(d, "what"),
    route: by("/academics/classes", { teacher: "/teacher/classes" }),
  }),
  "syllabus-behind": rule({
    label: "Syllabus falling behind", category: "academics", priority: "action", module: "academics",
    recipients: [{ to: "teachers" }, { to: "roles", roles: ["principal"] }],
    title: (d) => `${s(d, "subject")} in ${s(d, "section")} is behind syllabus`,
    detail: (d) => `${s(d, "actual")}% covered, ${s(d, "expected")}% expected by now.`,
    route: (d) => `/academics/syllabus?class=${s(d, "classId")}&subject=${s(d, "subjectId")}&tab=progress`,
  }),

  /* ── Exams ──────────────────────────────────────────────────────── */
  "marks-deadline": rule({
    label: "Marks deadline approaching", category: "exams", priority: "action", module: "exams",
    recipients: [{ to: "teachers" }],
    title: (d) => `Marks due ${s(d, "due")}`,
    detail: (d) => join(s(d, "exam"), s(d, "className"), s(d, "subject")),
    route: (_, id) => (id.startsWith("class-tests") ? "/exams/class-tests" : `/exams/${id.split(":")[0]}/marks`),
    actions: [OPEN("Enter marks")],
  }),
  "marks-overdue": rule({
    label: "Marks overdue", category: "exams", priority: "urgent", module: "exams",
    recipients: [{ to: "teachers" }, { to: "roles", roles: ["exam-coordinator"] }],
    title: (d) => `Marks overdue: ${s(d, "className")} ${s(d, "subject")}`,
    detail: (d) => join(s(d, "exam"), `Was due ${s(d, "due")}`),
    route: (_, id) => `/exams/${id.split(":")[0]}/marks`,
    actions: [OPEN("Enter marks")],
    escalation: "urgent-sms",
  }),
  "marks-flagged": rule({
    label: "Marks flagged for checking", category: "exams", priority: "action", module: "exams",
    recipients: [{ to: "can", permission: "exams.approve" }],
    title: (d) => `Marks need checking: ${s(d, "className")} ${s(d, "subject")}`,
    detail: (d) => join(s(d, "exam"), s(d, "note")),
    route: (_, id) => `/exams/${id.split(":")[0]}/marks`,
    actions: [OPEN("Check marks")],
  }),
  "marks-approved": rule({
    label: "Marks approved", category: "exams", priority: "info", module: "exams",
    recipients: [{ to: "teachers" }],
    title: (d) => `Marks approved: ${s(d, "className")} ${s(d, "subject")}`,
    detail: (d) => join(s(d, "exam"), d.by ? `by ${s(d, "by")}` : false),
    route: (_, id) => `/exams/${id.split(":")[0]}/marks`,
    digestible: true,
  }),
  "marks-returned": rule({
    label: "Marks returned to you", category: "exams", priority: "action", module: "exams",
    recipients: [{ to: "teachers" }],
    title: (d) => `Marks returned: ${s(d, "className")} ${s(d, "subject")}`,
    detail: (d) => join(s(d, "exam"), s(d, "note")),
    route: (_, id) => `/exams/${id.split(":")[0]}/marks`,
    actions: [OPEN("Correct marks")],
  }),
  "paper-submitted": rule({
    label: "Question papers to review", category: "approvals", priority: "action", module: "exams",
    recipients: [{ to: "can", permission: "exams.approve" }],
    title: (d) => `Question paper to review: ${s(d, "subject")} ${s(d, "className")}`,
    detail: (d) => join(s(d, "exam"), d.person ? `from ${s(d, "person")}` : false),
    route: (d, id) => `/exams/${s(d, "examId")}/papers/${id}`,
    actions: [{ id: "approve", label: "Approve", kind: "approve", requiresPermission: "exams.approve", sensitive: true }, OPEN("Review")],
    escalation: "approval-reminder",
  }),
  "paper-overdue": rule({
    label: "Question paper overdue", category: "exams", priority: "urgent", module: "exams",
    recipients: [{ to: "teachers" }],
    title: (d) => `Question paper overdue: ${s(d, "subject")} ${s(d, "className")}`,
    detail: (d) => join(s(d, "exam"), `Was due ${s(d, "due")}`),
    route: (d, id) => `/exams/${s(d, "examId")}/papers/${id}`,
    actions: [OPEN("Open paper")],
    escalation: "urgent-sms",
  }),
  "paper-redo": rule({
    label: "Question paper sent back", category: "exams", priority: "action", module: "exams",
    recipients: [{ to: "teachers" }],
    title: (d) => `Please redo: ${s(d, "subject")} ${s(d, "className")} paper`,
    detail: (d) => join(s(d, "exam"), s(d, "note")),
    route: (d, id) => `/exams/${s(d, "examId")}/papers/${id}`,
    actions: [OPEN("Open paper")],
  }),
  "paper-approved": rule({
    label: "Question paper approved", category: "exams", priority: "info", module: "exams",
    recipients: [{ to: "teachers" }],
    title: (d) => `Question paper approved: ${s(d, "subject")} ${s(d, "className")}`,
    detail: (d) => join(s(d, "exam"), d.by ? `by ${s(d, "by")}` : false),
    route: (d, id) => `/exams/${s(d, "examId")}/papers/${id}`,
  }),
  "routine-published": rule({
    label: "Exam routine published", category: "exams", priority: "info", module: "exams", eventId: "exams.routine",
    recipients: [{ to: "teachers" }, { to: "roles", roles: ["principal", "exam-coordinator"] }],
    title: (d) => `Routine published: ${s(d, "exam")}`,
    detail: (d) => s(d, "dates"),
    route: (_, id) => `/exams/${id}/routine`,
  }),
  "results-published": rule({
    label: "Results published", category: "exams", priority: "info", module: "exams", eventId: "exams.results",
    recipients: [{ to: "roles", roles: ["principal", "exam-coordinator"] }, { to: "parents" }, { to: "students" }],
    title: (d) => `Results published: ${s(d, "exam")}`,
    detail: (d) => s(d, "summary"),
    route: (_, id, portal) => (portal === "parent" ? "/parent" : portal === "student" ? `/student/results/${id}` : `/exams/${id}/results`),
  }),
  "report-card-available": rule({
    label: "Report card available", category: "exams", priority: "info", module: "exams", eventId: "exams.results",
    recipients: [{ to: "students" }],
    title: (d) => `Report card ready: ${s(d, "exam")}`,
    detail: () => "Open it to view, print or save as PDF",
    route: (_, id, portal) => (portal === "student" ? `/student/results/${id}/report-card` : `/exams/${id}/results`),
  }),

  /* ── Attendance ─────────────────────────────────────────────────── */
  "student-absent": rule({
    label: "Student absences", category: "attendance", priority: "info", module: "attendance", eventId: "attendance.absence",
    // Parents hear from Communication (SMS / app message), not here as well.
    recipients: [{ to: "class-teacher" }],
    title: (d) => `${s(d, "person")} is absent`,
    detail: (d) => join(s(d, "className"), s(d, "date")),
    route: (d) => `/attendance/students/${s(d, "classId")}/${s(d, "section")}`,
    group: (d) => `absent:${s(d, "sectionId")}:${s(d, "date")}`,
    groupedTitle: (d, count) => `${count} students absent in Class ${s(d, "className").replace(/^Class /, "")}`,
    digestible: true,
  }),
  "student-at-risk": rule({
    label: "At-risk students", category: "attendance", priority: "action", module: "attendance", eventId: "attendance.followup",
    recipients: [{ to: "class-teacher" }, { to: "roles", roles: ["principal"] }],
    title: (d) => `${s(d, "person")} is at risk`,
    detail: (d) => join(s(d, "className"), s(d, "reason")),
    route: () => "/attendance/alerts",
    actions: [OPEN("See alerts")],
    group: (d) => `at-risk:${s(d, "date")}`,
    groupedTitle: (_, count) => `${count} students flagged as at risk`,
    digestible: true,
  }),

  /* ── Fees and finance ───────────────────────────────────────────── */
  "payment-received": rule({
    label: "Payments received", category: "fees", priority: "info", module: "finance", eventId: "fees.receipt",
    recipients: [{ to: "roles", roles: ["accountant"] }, { to: "parents" }],
    title: (d) => `Payment received: ${s(d, "amount")}`,
    detail: (d) => join(s(d, "person"), s(d, "number"), s(d, "method")),
    route: (_, id, portal) => (portal === "parent" ? "/parent" : `/finance/payments?id=${id}`),
    group: (d) => `payments:${s(d, "date")}`,
    groupedTitle: (_, count) => `${count} payments received today`,
    digestible: true,
  }),
  "payment-failed": rule({
    label: "Failed payments", category: "fees", priority: "urgent", module: "finance", eventId: "fees.receipt",
    recipients: [{ to: "roles", roles: ["accountant"] }, { to: "parents" }],
    title: (d) => `Payment failed: ${s(d, "amount")}`,
    detail: (d) => join(s(d, "person"), s(d, "method"), s(d, "reason")),
    route: by("/finance/reconciliation", { parent: "/parent" }),
    actions: [OPEN("Check")],
    escalation: "urgent-sms",
  }),
  "refund-requested": rule({
    label: "Refunds to approve", category: "approvals", priority: "action", module: "finance",
    recipients: [{ to: "can", permission: "fees.approve" }],
    title: (d) => `Refund to approve: ${s(d, "amount")}`,
    detail: (d) => join(s(d, "person"), s(d, "number"), s(d, "reason")),
    route: () => "/finance/payments?tab=refunds",
    actions: decide("fees.approve", true),
    escalation: "approval-reminder",
  }),
  "void-requested": rule({
    label: "Void requests to approve", category: "approvals", priority: "action", module: "finance",
    recipients: [{ to: "can", permission: "fees.approve" }],
    title: (d) => `Void to approve: receipt ${s(d, "number")}`,
    detail: (d) => join(s(d, "person"), s(d, "amount"), s(d, "reason")),
    route: () => "/finance/payments?tab=voided",
    actions: decide("fees.approve", true),
    escalation: "approval-reminder",
  }),
  "discount-requested": rule({
    label: "Discounts to approve", category: "approvals", priority: "action", module: "finance",
    recipients: [{ to: "can", permission: "fees.approve" }],
    title: (d) => `Discount to approve: ${s(d, "person")}`,
    detail: (d) => join(s(d, "amount"), s(d, "reason")),
    route: () => "/finance/assign",
    actions: decide("fees.approve", true),
    escalation: "approval-reminder",
  }),
  "expense-requested": rule({
    label: "Expenses to approve", category: "approvals", priority: "action", module: "finance",
    recipients: [{ to: "can", permission: "fees.approve" }],
    title: (d) => `Expense to approve: ${s(d, "amount")}`,
    detail: (d) => join(s(d, "what"), d.person ? `from ${s(d, "person")}` : false),
    route: () => "/finance/expenses",
    actions: decide("fees.approve", true),
    escalation: "approval-reminder",
  }),
  "request-decided": rule({
    label: "Decisions on your requests", category: "approvals", priority: "info", module: "finance",
    recipients: [{ to: "users" }],
    title: (d) => `${s(d, "what")} ${s(d, "outcome")}`,
    detail: (d) => join(d.by ? `by ${s(d, "by")}` : false, s(d, "note")),
    route: (d) => s(d, "route") || "/finance/payments",
  }),
  "cash-closing": rule({
    label: "Cash closing reminder", category: "fees", priority: "action", module: "finance",
    recipients: [{ to: "roles", roles: ["accountant", "cashier"] }],
    title: () => "Close today's cash",
    detail: (d) => join(s(d, "amount") ? `${s(d, "amount")} collected in cash` : false, "Count the drawer before leaving"),
    route: () => "/finance",
    actions: [OPEN("Close day")],
  }),
  "reconciliation-review": rule({
    label: "Bank matches to review", category: "fees", priority: "action", module: "finance",
    recipients: [{ to: "roles", roles: ["accountant"] }],
    title: (d) => `${s(d, "count")} payments need reconciliation`,
    detail: (d) => s(d, "detail"),
    route: () => "/finance/reconciliation",
    actions: [OPEN("Review")],
    digestible: true,
  }),
  "fee-due": rule({
    label: "Fees due", category: "fees", priority: "info", module: "finance", eventId: "fees.reminder",
    recipients: [{ to: "parents" }],
    title: (d) => `Fee due ${s(d, "due")}: ${s(d, "amount")}`,
    detail: (d) => s(d, "person"),
    route: by("/finance/dues", { parent: "/parent" }),
    actions: [{ id: "pay", label: "Pay", kind: "pay" }],
  }),
  "fee-overdue": rule({
    label: "Overdue fees", category: "fees", priority: "action", module: "finance", eventId: "fees.reminder",
    recipients: [{ to: "parents" }],
    title: (d) => `Fee overdue: ${s(d, "amount")}`,
    detail: (d) => join(s(d, "person"), d.due ? `Was due ${s(d, "due")}` : false),
    route: by("/finance/dues", { parent: "/parent" }),
    actions: [{ id: "pay", label: "Pay", kind: "pay" }],
  }),

  /* ── Communication ──────────────────────────────────────────────── */
  "notice-published": rule({
    label: "Notices", category: "messages", priority: "info", module: "communication", eventId: "messages.notice",
    recipients: [{ to: "users" }, { to: "roles", roles: ["principal"] }],
    title: (d) => `Notice: ${s(d, "title")}`,
    detail: (d) => s(d, "audience"),
    route: by("/communication/notices", { teacher: "/teacher/notices", parent: "/parent/notices", student: "/student/notices" }),
    digestible: true,
  }),
  "event-reminder": rule({
    label: "Event reminders", category: "events", priority: "info", module: "communication", eventId: "events.reminder",
    recipients: [{ to: "users" }, { to: "roles", roles: ["principal"] }],
    title: (d) => `Coming up: ${s(d, "title")}`,
    detail: (d) => join(s(d, "when"), s(d, "place")),
    route: (_, id) => `/communication/events/${id}`,
    digestible: true,
  }),
  "message-received": rule({
    label: "New messages", category: "messages", priority: "info", module: "communication", eventId: "messages.direct", mention: true,
    recipients: [{ to: "users" }, { to: "teachers" }],
    title: (d) => `Message from ${s(d, "person")}`,
    detail: (d) => s(d, "preview"),
    route: by("/communication/inbox", { teacher: "/teacher/messages", parent: "/parent/messages", student: "/student/messages" }),
    actions: [OPEN("Reply")],
  }),
  "message-urgent": rule({
    label: "Urgent messages", category: "messages", priority: "urgent", module: "communication", eventId: "messages.direct", mention: true,
    recipients: [{ to: "users" }, { to: "teachers" }],
    title: (d) => `Urgent message from ${s(d, "person")}`,
    detail: (d) => s(d, "preview"),
    route: by("/communication/inbox", { teacher: "/teacher/messages", parent: "/parent/messages" }),
    actions: [OPEN("Reply")],
    escalation: "urgent-sms",
    mutable: false,
  }),

  /* ── Reports and system ─────────────────────────────────────────── */
  "report-ready": rule({
    label: "Reports ready", category: "reports", priority: "info", module: "reports",
    recipients: [{ to: "users" }],
    title: (d) => `Report ready: ${s(d, "title")}`,
    detail: (d) => s(d, "detail"),
    route: () => "/reports/mine",
    actions: [{ id: "download", label: "Open", kind: "download" }],
    digestible: true,
  }),
  "report-failed": rule({
    label: "Scheduled report failed", category: "reports", priority: "urgent", module: "reports",
    recipients: [{ to: "users" }],
    title: (d) => `Report not sent: ${s(d, "title")}`,
    detail: (d) => s(d, "reason"),
    route: () => "/reports/mine",
    actions: [OPEN("Check schedule")],
    escalation: "urgent-sms",
  }),
  "backup-completed": rule({
    label: "Backups completed", category: "system", priority: "info", module: "settings",
    recipients: [{ to: "can", permission: "settings.data.edit" }],
    title: () => "Backup completed",
    detail: (d) => s(d, "detail"),
    route: () => "/settings/data",
    digestible: true,
    includeActor: true,
  }),
  "backup-failed": rule({
    label: "Backup failures", category: "system", priority: "urgent", module: "settings",
    recipients: [{ to: "can", permission: "settings.data.edit" }],
    title: () => "Backup failed",
    detail: (d) => s(d, "reason"),
    route: () => "/settings/data",
    actions: [OPEN("Open Data & Backup")],
    escalation: "urgent-sms",
    external: ["email"],
    mutable: false,
    includeActor: true,
  }),
  "integration-failing": rule({
    label: "Integration problems", category: "system", priority: "urgent", module: "settings",
    recipients: [{ to: "can", permission: "settings.integrations.edit" }],
    title: (d) => `${s(d, "name")} is not responding`,
    detail: (d) => s(d, "reason"),
    route: () => "/settings/integrations",
    actions: [OPEN("Check")],
    escalation: "urgent-sms",
    includeActor: true,
  }),
  "sms-low": rule({
    label: "Low SMS credits", category: "system", priority: "action", module: "communication",
    recipients: [{ to: "can", permission: "settings.messaging.edit" }],
    title: (d) => `SMS credits low: ${s(d, "credits")} left`,
    detail: () => "Buy more so parents keep receiving messages",
    route: () => "/communication",
    actions: [OPEN("See credits")],
    includeActor: true,
  }),
  "maintenance-scheduled": rule({
    label: "Maintenance notices", category: "system", priority: "info", module: "settings",
    recipients: [{ to: "users" }, { to: "roles", roles: ["school-admin", "principal"] }],
    title: (d) => s(d, "title") || "Maintenance mode is on",
    detail: (d) => s(d, "message"),
    route: () => "/settings/system",
    mutable: false,
    includeActor: true,
  }),

  /* ── Platform support (see services/platform/supportService) ────── */
  "support-access-requested": rule({
    label: "Support access requests", category: "approvals", priority: "action", module: "settings",
    recipients: [{ to: "users" }],
    title: (d) => `${s(d, "person")} (support) asks for full access`,
    detail: (d) => join("They could change your school's records for one hour", s(d, "reason")),
    route: () => "/settings/system",
    actions: decide("settings.system.edit", true),
    mutable: false,
  }),
  "support-session-started": rule({
    label: "Support session started", category: "security", priority: "info", module: "settings",
    recipients: [{ to: "users" }],
    title: (d) => `Support access started: ${s(d, "person")}`,
    detail: (d) => join(s(d, "detail"), s(d, "when")),
    route: () => "/settings/system",
    mutable: false,
    includeActor: true,
  }),
  "support-session-ended": rule({
    label: "Support session ended", category: "security", priority: "info", module: "settings",
    recipients: [{ to: "users" }],
    title: (d) => `Support access ended: ${s(d, "person")}`,
    detail: (d) => s(d, "detail"),
    route: () => "/settings/system",
    mutable: false,
    includeActor: true,
  }),

  "subscription-billing": rule({
    label: "Subscription & billing", category: "system", priority: "info", module: "settings",
    recipients: [{ to: "users" }],
    title: (d) => s(d, "title"),
    detail: (d) => s(d, "message"),
    route: () => "/settings/billing",
    mutable: false,
    external: ["email"],
  }),

  "platform-setting-changed": rule({
    label: "Changes by the platform", category: "security", priority: "info", module: "settings",
    recipients: [{ to: "users" }],
    title: (d) => `${s(d, "product")} changed a rule for your school: ${s(d, "setting")}`,
    detail: (d) => join(s(d, "detail"), s(d, "when")),
    route: () => "/users/security",
    mutable: false,
    external: ["email"],
  }),

  /* ── Security and access ────────────────────────────────────────── */
  "account-locked": rule({
    label: "Locked accounts", category: "security", priority: "urgent", module: "users",
    recipients: [{ to: "can", permission: "users.edit" }],
    title: (d) => `Account locked: ${s(d, "person")}`,
    detail: (d) => s(d, "reason"),
    route: (_, id) => `/users/${id}`,
    actions: [OPEN("Open account")],
    escalation: "urgent-sms",
    mutable: false,
  }),
  "new-device": rule({
    label: "New device sign-ins", category: "security", priority: "urgent", module: "users",
    recipients: [{ to: "users" }],
    title: () => "New sign-in to your account",
    detail: (d) => join(s(d, "device"), s(d, "place")),
    route: () => "/settings/security",
    actions: [OPEN("Check")],
    external: ["sms", "email"],
    mutable: false,
    includeActor: true,
  }),
  "credentials-changed": rule({
    label: "Changes to your sign-in details", category: "security", priority: "urgent", module: "users",
    recipients: [{ to: "users" }],
    title: (d) => s(d, "change") || "Your sign-in details changed",
    detail: (d) => join(s(d, "by") && `By ${s(d, "by")}`, "Not expected? Contact your school office."),
    route: () => "/settings/security",
    actions: [OPEN("Check")],
    mutable: false,
    includeActor: true,
  }),
  "permission-changed": rule({
    label: "Changes to your access", category: "security", priority: "info", module: "users",
    recipients: [{ to: "users" }],
    title: () => "Your access changed",
    detail: (d) => join(s(d, "change"), d.by ? `by ${s(d, "by")}` : false),
    route: () => "/settings/security",
  }),
  "access-requested": rule({
    label: "Access requests", category: "approvals", priority: "action", module: "users",
    recipients: [{ to: "users" }],
    title: (d) => `${s(d, "person")} asked for access`,
    detail: (d) => join(s(d, "what"), s(d, "duration"), s(d, "reason")),
    route: (d) => `/users/${s(d, "userId")}`,
    actions: [
      { id: "approve", label: "Approve", kind: "approve", requiresPermission: "access.approve", sensitive: true },
      { id: "reject", label: "Deny", kind: "reject", requiresPermission: "access.approve" },
    ],
    escalation: "approval-reminder",
  }),
  "access-decided": rule({
    label: "Answers to access requests", category: "security", priority: "info", module: "users",
    recipients: [{ to: "users" }],
    title: (d) => `Access ${s(d, "outcome")}: ${s(d, "what")}`,
    detail: (d) => join(d.by ? `by ${s(d, "by")}` : false, s(d, "note")),
    route: (d) => s(d, "route") || "/settings/profile",
    mutable: false,
  }),
  digest: rule({
    label: "Daily digest", category: "system", priority: "info", module: "system",
    recipients: [{ to: "users" }],
    title: (d) => `Daily digest: ${s(d, "count")} updates`,
    detail: (d) => s(d, "summary"),
    route: () => "/notifications",
    actions: [OPEN("See all")],
    includeActor: true,
  }),

  /* ── Parents: visits, volunteers, financial aid ──────────────────── */
  "parent-appointment-requested": rule({
    label: "Parents asking for an appointment", category: "approvals", priority: "action", module: "parents",
    recipients: [{ to: "can", permission: "parents.visits.manage" }],
    title: (d) => `${s(d, "person")} asked to meet ${s(d, "with")}`,
    detail: (d) => join(s(d, "when"), s(d, "purpose")),
    route: (_, id) => `/parents/visits?a=${id}`,
    actions: [OPEN("Open request")],
    escalation: "approval-reminder",
  }),
  "parent-appointment-reminder": rule({
    label: "Parent appointment reminders", category: "events", priority: "info", module: "parents", eventId: "events.reminder",
    recipients: [{ to: "users" }],
    title: (d) => `${d.day ? s(d, "day") : "Coming up"}: meeting ${s(d, "person")}`,
    detail: (d) => join(s(d, "when"), s(d, "purpose")),
    route: (_, id) => `/parents/visits?a=${id}`,
    digestible: true,
  }),
  "visitor-arrived": rule({
    label: "A visitor is here to see you", category: "events", priority: "action", module: "parents",
    recipients: [{ to: "users" }],
    title: (d) => `${s(d, "person")} is at reception`,
    detail: (d) => join(s(d, "purpose"), d.pass ? `Pass ${s(d, "pass")}` : false),
    route: () => "/parents/visits?tab=visitors",
  }),
  "volunteer-shift-reminder": rule({
    label: "Volunteer shifts", category: "events", priority: "info", module: "parents", eventId: "events.reminder",
    recipients: [{ to: "parents" }],
    title: (d) => `Volunteering: ${s(d, "role")}`,
    detail: (d) => join(s(d, "event"), s(d, "date")),
    route: by("/parents/volunteers?tab=shifts", { parent: "/parent" }),
  }),
  "aid-awaiting-approval": rule({
    label: "Financial aid waiting for final approval", category: "approvals", priority: "action", module: "parents",
    recipients: [{ to: "can", permission: "parents.aid.approve" }],
    title: (d) => `Financial aid to approve: ${s(d, "family")}`,
    detail: (d) => join(s(d, "number"), s(d, "amount"), d.by ? `recommended by ${s(d, "by")}` : false),
    route: (_, id) => `/parents/aid/${id}`,
    actions: [OPEN("Review")],
    escalation: "approval-reminder",
    mutable: false,
  }),

  /* ── Student app (sent to the student; parents hear through Communication) ── */
  "homework-assigned": rule({
    label: "New homework", category: "academics", priority: "info", module: "academics", eventId: "messages.notice",
    recipients: [{ to: "students" }],
    title: (d) => `New homework: ${s(d, "subject")}`,
    detail: (d) => join(s(d, "title"), d.due ? `Due ${s(d, "due")}` : false),
    route: (_, id, portal) => (portal === "student" ? (id.startsWith("hw-") ? `/student/homework/${id}` : "/student/homework") : "/academics"),
  }),
  "homework-submitted": rule({
    label: "Homework sent (confirmation)", category: "academics", priority: "info", module: "academics", eventId: "messages.notice",
    recipients: [{ to: "students" }],
    title: (d) => `Submitted: ${s(d, "title")}`,
    detail: (d) => join(s(d, "subject"), d.when ? s(d, "when") : false),
    route: (_, id, portal) => (portal === "student" ? (id.startsWith("hw-") ? `/student/homework/${id}` : "/student/homework") : "/academics"),
  }),
  "homework-due-today": rule({
    label: "Homework due today", category: "academics", priority: "action", module: "academics", eventId: "messages.notice",
    recipients: [{ to: "students" }],
    title: (d) => (Number(d.count) > 1 ? `${s(d, "count")} homework due today` : `Due today: ${s(d, "title")}`),
    detail: (d) => s(d, "detail"),
    route: by("/academics", { student: "/student/homework" }),
  }),
  "homework-overdue": rule({
    label: "Overdue homework", category: "academics", priority: "action", module: "academics", eventId: "messages.notice",
    recipients: [{ to: "students" }],
    title: (d) => `Overdue: ${s(d, "title")}`,
    detail: (d) => join(s(d, "subject"), d.until ? `You can still send it until ${s(d, "until")}` : false),
    route: (_, id, portal) => (portal === "student" ? (id.startsWith("hw-") ? `/student/homework/${id}` : "/student/homework") : "/academics"),
  }),
  "homework-checked": rule({
    label: "Homework checked", category: "academics", priority: "info", module: "academics", eventId: "messages.notice",
    recipients: [{ to: "students" }],
    title: (d) => `Homework checked: ${s(d, "subject")}`,
    detail: (d) => join(s(d, "title"), d.marks ? s(d, "marks") : false, d.feedback ? s(d, "feedback") : false),
    route: (_, id, portal) => (portal === "student" ? (id.startsWith("hw-") ? `/student/homework/${id}` : "/student/homework") : "/academics"),
  }),
  "homework-returned": rule({
    label: "Homework returned for correction", category: "academics", priority: "action", module: "academics", eventId: "messages.notice",
    recipients: [{ to: "students" }],
    title: (d) => `Please redo: ${s(d, "subject")}`,
    detail: (d) => join(s(d, "title"), d.feedback ? s(d, "feedback") : false),
    route: (_, id, portal) => (portal === "student" ? (id.startsWith("hw-") ? `/student/homework/${id}` : "/student/homework") : "/academics"),
  }),
  "admit-card-ready": rule({
    label: "Admit card ready", category: "exams", priority: "info", module: "exams", eventId: "exams.routine",
    recipients: [{ to: "students" }],
    title: (d) => `Admit card ready: ${s(d, "exam")}`,
    detail: (d) => s(d, "detail"),
    route: by("/exams", { student: "/student/exams" }),
  }),
  "student-timetable-change": rule({
    label: "Timetable changes", category: "timetable", priority: "info", module: "timetable", eventId: "timetable.change",
    recipients: [{ to: "students" }],
    title: (d) => s(d, "title"),
    detail: (d) => join(s(d, "when"), s(d, "detail")),
    route: by("/timetable", { student: "/student/timetable" }),
  }),
  "student-notice": rule({
    label: "New notices", category: "messages", priority: "info", module: "communication", eventId: "messages.notice",
    recipients: [{ to: "students" }],
    title: (d) => `Notice: ${s(d, "title")}`,
    detail: (d) => s(d, "from"),
    route: by("/communication/notices", { student: "/student/notices" }),
  }),
  "student-event-reminder": rule({
    label: "Event reminders", category: "events", priority: "info", module: "communication", eventId: "events.reminder",
    recipients: [{ to: "students" }],
    title: (d) => `Coming up: ${s(d, "title")}`,
    detail: (d) => join(s(d, "when"), s(d, "place")),
    route: (_, id, portal) => (portal === "student" ? `/student/notices?tab=events&event=${encodeURIComponent(id)}` : "/communication/calendar"),
  }),
  "student-exam-reminder": rule({
    label: "Exam reminders", category: "exams", priority: "info", module: "exams", eventId: "exams.routine",
    recipients: [{ to: "students" }],
    title: (d) => `${s(d, "exam")} starts ${s(d, "when")}`,
    detail: (d) => s(d, "detail"),
    route: by("/exams", { student: "/student/exams" }),
  }),
  "student-marked-absent": rule({
    label: "Marked absent", category: "attendance", priority: "info", module: "attendance", eventId: "attendance.absence",
    recipients: [{ to: "students" }],
    title: () => "You were marked absent",
    detail: (d) => join(s(d, "date"), "Talk to your class teacher if this is wrong"),
    route: by("/attendance", { student: "/student/attendance" }),
    mutable: false,
  }),
  "student-profile-correction": rule({
    label: "Profile corrections from students", category: "approvals", priority: "action", module: "students",
    recipients: [{ to: "roles", roles: ["school-admin", "principal", "office-admin"] }],
    title: (d) => `Profile correction: ${s(d, "person")}`,
    detail: (d) => join(s(d, "className"), s(d, "detail")),
    route: () => "/students/list",
    actions: [OPEN("Open students")],
  }),
} satisfies Record<string, NotificationRule>;

export type NotificationType = keyof typeof RULES;

export const NOTIFICATION_TYPES = Object.keys(RULES) as NotificationType[];

export const ruleOf = (type: string): NotificationRule | null => (RULES as Record<string, NotificationRule>)[type] ?? null;

export const isMutable = (type: string) => ruleOf(type)?.mutable !== false;
