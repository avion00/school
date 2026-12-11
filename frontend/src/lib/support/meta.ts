/** Words, tones and time limits for help requests, shared by every help page. */
import type { ChipTone } from "@/components/ui/StatusChip";
import type { SupportCategory, SupportChannel, SupportPriority, SupportRole, SupportStatus, SupportTicket } from "@/types/support";

export const STATUS: Record<SupportStatus, { label: string; tone: ChipTone; requesterLabel: string }> = {
  open: { label: "Open", tone: "info", requesterLabel: "Received" },
  "in-progress": { label: "In progress", tone: "brand", requesterLabel: "Being worked on" },
  waiting: { label: "Waiting on requester", tone: "warning", requesterLabel: "Needs your reply" },
  resolved: { label: "Resolved", tone: "success", requesterLabel: "Resolved" },
  closed: { label: "Closed", tone: "neutral", requesterLabel: "Closed" },
};

export const PRIORITY: Record<SupportPriority, { label: string; tone: ChipTone; hours: number; rank: number }> = {
  urgent: { label: "Urgent", tone: "danger", hours: 4, rank: 0 },
  high: { label: "High", tone: "orange", hours: 24, rank: 1 },
  normal: { label: "Normal", tone: "neutral", hours: 48, rank: 2 },
  low: { label: "Low", tone: "neutral", hours: 72, rank: 3 },
};

export const CATEGORY: Record<SupportCategory, { label: string; hint: string }> = {
  academic: { label: "Classes & learning", hint: "Homework, syllabus, certificates" },
  fees: { label: "Fees & payments", hint: "Receipts, dues, discounts" },
  attendance: { label: "Attendance & leave", hint: "Wrong marks, leave requests" },
  exams: { label: "Exams & results", hint: "Marks, report cards, routines" },
  timetable: { label: "Timetable", hint: "Clashes, substitutions, rooms" },
  transport: { label: "Transport", hint: "Bus routes, stops, timings" },
  admission: { label: "Admission & inquiry", hint: "New admissions, visits, transfers" },
  account: { label: "Login & account", hint: "Passwords, app access" },
  technical: { label: "Technical problem", hint: "Something isn't working" },
  "leave-payroll": { label: "Leave & payroll", hint: "Salary slips, leave balance" },
  billing: { label: "Plan & billing", hint: "Subscription, SMS credits, seats" },
  complaint: { label: "Complaint or concern", hint: "Behaviour, safety, wellbeing" },
  other: { label: "Something else", hint: "Anything not listed" },
};

export const ROLE: Record<SupportRole, { label: string; plural: string; tone: ChipTone }> = {
  student: { label: "Student", plural: "Students", tone: "brand" },
  parent: { label: "Parent", plural: "Parents", tone: "violet" },
  teacher: { label: "Teacher", plural: "Teachers", tone: "info" },
  staff: { label: "Staff", plural: "Staff", tone: "neutral" },
  admin: { label: "School admin", plural: "School admins", tone: "orange" },
  visitor: { label: "Visitor", plural: "Visitors", tone: "warning" },
};

export const CHANNEL: Record<SupportChannel, string> = {
  portal: "App",
  phone: "Phone",
  email: "Email",
  "walk-in": "Walk-in",
  website: "Website form",
};

/** Categories each kind of requester can pick, most likely first. */
export const CATEGORIES_FOR: Record<SupportRole, SupportCategory[]> = {
  student: ["exams", "attendance", "academic", "account", "fees", "transport", "technical", "complaint", "other"],
  parent: ["fees", "attendance", "exams", "academic", "transport", "account", "complaint", "admission", "other"],
  teacher: ["technical", "timetable", "leave-payroll", "exams", "attendance", "account", "academic", "complaint", "other"],
  staff: ["technical", "leave-payroll", "account", "other"],
  admin: ["technical", "billing", "account", "other"],
  visitor: ["admission", "fees", "transport", "other"],
};

export const isOpen = (s: SupportStatus) => s === "open" || s === "in-progress" || s === "waiting";

export const dueFrom = (createdAt: string, priority: SupportPriority) => new Date(new Date(createdAt).getTime() + PRIORITY[priority].hours * 3_600_000).toISOString();

/** The first reply is late (the reply time counts until someone answers). */
export const isOverdue = (t: Pick<SupportTicket, "status" | "dueAt" | "firstResponseAt">, now = Date.now()) =>
  isOpen(t.status) && !t.firstResponseAt && new Date(t.dueAt).getTime() < now;

/** "12m" · "3h" · "2d" */
export function shortDuration(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
}

/** "Due in 3h" · "2h overdue" */
export function dueLabel(dueAt: string, now = Date.now()): string {
  const diff = (new Date(dueAt).getTime() - now) / 60_000;
  return diff >= 0 ? `Due in ${shortDuration(diff)}` : `${shortDuration(-diff)} overdue`;
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
