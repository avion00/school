/** Icons, colours and words for notifications. Priorities use their own tokens. */
import { Banknote, BarChart3, Bell, BookOpen, CalendarCheck, CalendarDays, ClipboardCheck, ClipboardList, MessageSquare, Repeat2, ShieldAlert, type LucideIcon } from "lucide-react";

import type { NotificationCategory, NotificationPriority } from "@/lib/notifications/types";

export const CATEGORY_ICON: Record<NotificationCategory, LucideIcon> = {
  approvals: ClipboardCheck,
  attendance: CalendarCheck,
  academics: BookOpen,
  exams: ClipboardList,
  fees: Banknote,
  timetable: Repeat2,
  messages: MessageSquare,
  events: CalendarDays,
  reports: BarChart3,
  system: Bell,
  security: ShieldAlert,
};

/** The tile behind the icon. Priority is also written out, never colour alone. */
export const PRIORITY_TILE: Record<NotificationPriority, string> = {
  urgent: "bg-priority-urgent-soft text-priority-urgent",
  action: "bg-priority-action-soft text-priority-action",
  info: "bg-priority-info-soft text-priority-info",
  done: "bg-priority-done-soft text-priority-done",
};

export const PRIORITY_CHIP = { urgent: "danger", action: "warning", info: "info", done: "success" } as const;
