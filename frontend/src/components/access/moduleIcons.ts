import { BarChart3, BookOpen, CalendarCheck, CalendarDays, ClipboardList, GraduationCap, LayoutDashboard, MessageSquare, Settings, UserCog, UserRound, Users, Wallet, type LucideIcon } from "lucide-react";

import type { ModuleId } from "@/lib/access/permissions";

export const MODULE_ICON: Record<ModuleId, LucideIcon> = {
  dashboard: LayoutDashboard,
  students: GraduationCap,
  teachers: Users,
  parents: UserRound,
  academics: BookOpen,
  attendance: CalendarCheck,
  timetable: CalendarDays,
  exams: ClipboardList,
  fees: Wallet,
  communication: MessageSquare,
  reports: BarChart3,
  users: UserCog,
  settings: Settings,
};
