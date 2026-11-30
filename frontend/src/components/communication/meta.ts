/** Display maps for the Communication module: channels, statuses, categories, sources, paths and dates. */
import { formatDate, formatNumber, formatTime } from "@/lib/format";
import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  Mail,
  MessageSquareText,
  Phone,
  PartyPopper,
  Smartphone,
  Trophy,
  Umbrella,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { StatusChipTone } from "@/components/ui/StatusChip";
import { FAILURE_LABEL } from "@/lib/communication/delivery";
import { daysBetween, parseStamp } from "@/lib/communication/time";
import type { Channel, ConversationTag, EventCategory, HolidayType, MessageKind, MessageStatus, NoticeCategory, NoticeStatus, SourceModule } from "@/types/communication";

export { FAILURE_LABEL };

export const CHANNEL: Record<Channel, { label: string; icon: LucideIcon; tone: StatusChipTone; dot: string; text: string; soft: string }> = {
  app: { label: "App", icon: Smartphone, tone: "ch-app", dot: "bg-ch-app", text: "text-ch-app", soft: "bg-ch-app-soft" },
  sms: { label: "SMS", icon: MessageSquareText, tone: "ch-sms", dot: "bg-ch-sms", text: "text-ch-sms", soft: "bg-ch-sms-soft" },
  email: { label: "Email", icon: Mail, tone: "ch-email", dot: "bg-ch-email", text: "text-ch-email", soft: "bg-ch-email-soft" },
  voice: { label: "Voice call", icon: Phone, tone: "ch-voice", dot: "bg-ch-voice", text: "text-ch-voice", soft: "bg-ch-voice-soft" },
};

export const MESSAGE_STATUS: Record<MessageStatus, { label: string; tone: StatusChipTone }> = {
  draft: { label: "Draft", tone: "msg-draft" },
  scheduled: { label: "Scheduled", tone: "msg-scheduled" },
  sending: { label: "Sending", tone: "msg-sending" },
  sent: { label: "Sent", tone: "msg-sent" },
  failed: { label: "Failed", tone: "msg-failed" },
  cancelled: { label: "Cancelled", tone: "msg-draft" },
};

export const KIND_LABEL: Record<MessageKind, string> = {
  notice: "Notice",
  message: "Message",
  sms: "SMS",
  email: "Email",
  reminder: "Reminder",
  announcement: "Announcement",
  alert: "Alert",
};

export const SOURCE: Record<SourceModule, { label: string; tone: StatusChipTone }> = {
  users: { label: "Users & Access", tone: "brand" },
  communication: { label: "Communication", tone: "brand" },
  attendance: { label: "Attendance", tone: "present" },
  finance: { label: "Finance", tone: "fin-due" },
  exams: { label: "Exams", tone: "violet" },
  timetable: { label: "Timetable", tone: "info" },
  teachers: { label: "Teachers", tone: "info" },
  calendar: { label: "Calendar", tone: "warning" },
  students: { label: "Students", tone: "brand" },
  admissions: { label: "Admissions", tone: "orange" },
  settings: { label: "Settings", tone: "neutral" },
};

export const NOTICE_CATEGORY: Record<NoticeCategory, { label: string; tone: StatusChipTone }> = {
  academic: { label: "Academic", tone: "evt-academic" },
  event: { label: "Event", tone: "evt-meeting" },
  holiday: { label: "Holiday", tone: "evt-cultural" },
  fees: { label: "Fees", tone: "orange" },
  general: { label: "General", tone: "evt-sports" },
  urgent: { label: "Urgent", tone: "urgent" },
  emergency: { label: "Emergency", tone: "emergency" },
};

export const NOTICE_STATUS: Record<NoticeStatus, string> = {
  published: "Published",
  scheduled: "Scheduled",
  draft: "Drafts",
  expired: "Expired",
  archived: "Archived",
};

export const EVENT_CATEGORY: Record<EventCategory, { label: string; tone: StatusChipTone; dot: string; soft: string; text: string; icon: LucideIcon }> = {
  academic: { label: "Academic", tone: "evt-academic", dot: "bg-evt-academic", soft: "bg-evt-academic-soft", text: "text-evt-academic", icon: BookOpen },
  exams: { label: "Exams", tone: "evt-exams", dot: "bg-evt-exams", soft: "bg-evt-exams-soft", text: "text-evt-exams", icon: ClipboardList },
  sports: { label: "Sports", tone: "evt-sports", dot: "bg-evt-sports", soft: "bg-evt-sports-soft", text: "text-evt-sports", icon: Trophy },
  cultural: { label: "Cultural", tone: "evt-cultural", dot: "bg-evt-cultural", soft: "bg-evt-cultural-soft", text: "text-evt-cultural", icon: PartyPopper },
  meeting: { label: "Meetings", tone: "evt-meeting", dot: "bg-evt-meeting", soft: "bg-evt-meeting-soft", text: "text-evt-meeting", icon: Users },
  holiday: { label: "Holidays", tone: "evt-holiday", dot: "bg-evt-holiday", soft: "bg-evt-holiday-soft", text: "text-evt-holiday", icon: Umbrella },
};

export const HOLIDAY_TYPE: Record<HolidayType, { label: string; tone: StatusChipTone }> = {
  public: { label: "Public", tone: "evt-sports" },
  festival: { label: "Festival", tone: "evt-cultural" },
  "school-break": { label: "School Break", tone: "evt-academic" },
  closure: { label: "Closure", tone: "warning" },
};

export const TAG: Record<ConversationTag, { label: string; tone: StatusChipTone }> = {
  fees: { label: "Fees", tone: "orange" },
  attendance: { label: "Attendance", tone: "present" },
  complaint: { label: "Complaint", tone: "warning" },
  exam: { label: "Exam", tone: "evt-academic" },
  sports: { label: "Sports", tone: "evt-sports" },
  "parent-query": { label: "Parent Query", tone: "info" },
  transport: { label: "Transport", tone: "violet" },
  general: { label: "General", tone: "neutral" },
};

export { CalendarDays };

/** Every communication URL in one place (pages link with filters). */
export const commPaths = {
  hub: "/communication",
  notices: (tab?: NoticeStatus) => `/communication/notices${tab && tab !== "published" ? `?tab=${tab}` : ""}`,
  notice: (id: string, tab?: NoticeStatus) => `/communication/notices?${tab && tab !== "published" ? `tab=${tab}&` : ""}n=${id}`,
  compose: (q: { type?: string; draft?: string; to?: string; title?: string; body?: string } = {}) => {
    const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]);
    return `/communication/compose${p.size ? `?${p}` : ""}`;
  },
  calendar: (q: { view?: string; date?: string; event?: string; create?: string } = {}) => {
    const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]);
    return `/communication/calendar${p.size ? `?${p}` : ""}`;
  },
  event: (id: string) => `/communication/events/${id}`,
  holidays: (q: { year?: string; add?: string } = {}) => {
    const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]);
    return `/communication/holidays${p.size ? `?${p}` : ""}`;
  },
  inbox: (q: { tab?: string; c?: string } = {}) => {
    const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]);
    return `/communication/inbox${p.size ? `?${p}` : ""}`;
  },
  campaigns: (id?: string) => `/communication/campaigns${id ? `?id=${id}` : ""}`,
  automations: (tab?: "automations" | "templates" | "logs", id?: string) => {
    const p = new URLSearchParams();
    if (tab && tab !== "automations") p.set("tab", tab);
    if (id) p.set("id", id);
    return `/communication/automations${p.size ? `?${p}` : ""}`;
  },
  surveys: (q: { id?: string; create?: string } = {}) => {
    const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]);
    return `/communication/surveys${p.size ? `?${p}` : ""}`;
  },
};

/* ── Dates (relative to the communication clock) ─────────────────────── */

/** "10:24 AM" */
export const clock = (stamp: string) => formatTime(stamp);

/** "20 Nov" (with the year when it isn't this one). */
export const shortDate = (iso: string, thisYear = "2025") => formatDate(iso.slice(0, 10), { style: iso.slice(0, 4) !== thisYear ? "date" : "dayMonth" });

/** "20 Dec 2025" */
export const longDate = (iso: string) => formatDate(iso.slice(0, 10));

/** "Fri, 12 Dec 2025" */
export const dayDate = (iso: string) => formatDate(iso.slice(0, 10), { style: "weekdayDate" });

export const monthShort = (iso: string) => formatDate(iso.slice(0, 10), { style: "month", compact: true });
export const weekdayShort = (iso: string) => formatDate(iso.slice(0, 10), { style: "weekday" });

/** "10:24 AM" today, "Yesterday", "Tue, 9:15 PM" this week, else "Nov 12". */
export function inboxTime(stamp: string, now: string): string {
  const diff = daysBetween(stamp.slice(0, 10), now.slice(0, 10));
  if (diff <= 0) return clock(stamp);
  if (diff === 1) return "Yesterday";
  if (diff < 7) return `${weekdayShort(stamp)}, ${clock(stamp)}`;
  return shortDate(stamp);
}

/** "2 days ago", "3 hours ago", "just now" */
export function ago(stamp: string, now: string): string {
  const mins = Math.round((parseStamp(now).getTime() - parseStamp(stamp).getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** "in 29 days", "tomorrow", "today" */
export function inDays(n: number): string {
  if (n <= 0) return "today";
  if (n === 1) return "tomorrow";
  return `in ${n} days`;
}

export const fmtCount = (n: number) => formatNumber(n);
