/**
 * The events people can choose channels for, and what the school and their role
 * allow. The communication core reads the same list.
 */
import type { NotificationMatrix, NotifyChannel, SettingsState } from "@/types/settings";

import { resolveValue } from "./resolve";

export interface NotifyEvent {
  id: string;
  module: "Attendance" | "Exams" | "Fees" | "Leave" | "Messages" | "Timetable" | "Events";
  label: string;
  help: string;
}

export const NOTIFY_EVENTS: NotifyEvent[] = [
  { id: "attendance.absence", module: "Attendance", label: "Absence alerts", help: "A student is marked absent." },
  { id: "attendance.followup", module: "Attendance", label: "Attendance follow-ups", help: "Reminders about low attendance." },
  { id: "exams.routine", module: "Exams", label: "Exam routine", help: "A routine is published or changes." },
  { id: "exams.results", module: "Exams", label: "Results", help: "Results are published." },
  { id: "fees.reminder", module: "Fees", label: "Fee reminders", help: "Fees are due or overdue." },
  { id: "fees.receipt", module: "Fees", label: "Payment receipts", help: "A payment is received." },
  { id: "leave.request", module: "Leave", label: "Leave requests", help: "A request is waiting for you." },
  { id: "leave.decision", module: "Leave", label: "Leave decisions", help: "Your request is approved or refused." },
  { id: "messages.direct", module: "Messages", label: "Direct messages", help: "Someone writes to you." },
  { id: "messages.notice", module: "Messages", label: "Notices", help: "A notice is published." },
  { id: "timetable.change", module: "Timetable", label: "Timetable changes", help: "A new version or a substitution." },
  { id: "events.reminder", module: "Events", label: "Events and holidays", help: "Reminders before events and holidays." },
];

export const NOTIFY_CHANNELS: { id: NotifyChannel; label: string }[] = [
  { id: "app", label: "App" },
  { id: "sms", label: "SMS" },
  { id: "email", label: "Email" },
];

export interface ChannelLimits {
  /** Channels this person's roles use. */
  role: NotifyChannel[];
  smsOn: boolean;
  emailOn: boolean;
}

/** Why a channel can't be chosen, or null when it can. */
export function channelBlocked(channel: NotifyChannel, limits: ChannelLimits): string | null {
  if (channel === "sms" && !limits.smsOn) return "The school's SMS gateway is switched off.";
  if (channel === "email" && !limits.emailOn) return "The school's email is switched off.";
  if (!limits.role.includes(channel)) return "Not used for your role.";
  return null;
}

/** The channels in force for an event: the person's choice, else the role's defaults — never a blocked one. */
export function channelsFor(eventId: string, matrix: NotificationMatrix, limits: ChannelLimits): NotifyChannel[] {
  return (matrix[eventId] ?? limits.role).filter((c) => !channelBlocked(c, limits));
}

const ROLE_OF_AUDIENCE: Record<string, string> = { parents: "parent", teachers: "teacher", students: "student", staff: "staff" };

export interface RecipientPreference {
  /** The only channels to use (voice calls are never limited); null = as sent. */
  channels: NotifyChannel[] | null;
  /** The person's own quiet hours. */
  quiet: { from: string; to: string } | null;
}

/**
 * How one recipient wants a message: their own choice for this kind of event,
 * else their role's default channels; and their personal quiet hours.
 */
export function preferenceFor(state: SettingsState, contact: { id: string; role: string }, eventId: string | null): RecipientPreference {
  const own = Object.values(state.user).find((bag) => bag["notifications.contactId"] === contact.id);
  const roleId = ROLE_OF_AUDIENCE[contact.role] ?? contact.role;
  const fallback = resolveValue(state, "roles.notificationChannels", { roleIds: [roleId] });
  const matrix = (own?.["notifications.matrix"] ?? {}) as NotificationMatrix;
  const chosen = (eventId ? matrix[eventId] : undefined) ?? fallback;
  const quiet = own?.["notifications.quietEnabled"]
    ? { from: (own["notifications.quietFrom"] as string | undefined) ?? "21:00", to: (own["notifications.quietTo"] as string | undefined) ?? "07:00" }
    : null;
  return { channels: NOTIFY_CHANNELS.every((c) => chosen.includes(c.id)) ? null : chosen, quiet };
}

/** Which event a message belongs to, from its module and trigger. */
export function eventOf(source: string, trigger: string, kind: string): string | null {
  const t = trigger.toLowerCase();
  if (source === "attendance") return t.includes("leave") ? "leave.decision" : t.includes("follow") ? "attendance.followup" : "attendance.absence";
  if (source === "exams") return t.includes("result") ? "exams.results" : "exams.routine";
  if (source === "finance") return t.includes("receipt") ? "fees.receipt" : "fees.reminder";
  if (source === "teachers") return t.includes("leave") ? "leave.decision" : "messages.direct";
  if (source === "timetable") return "timetable.change";
  if (source === "calendar" || source === "holidays") return "events.reminder";
  if (source === "communication") return kind === "notice" ? "messages.notice" : "messages.direct";
  return null;
}
