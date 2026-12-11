import { AlertTriangle, Bell, Clock, MonitorSmartphone, Settings2, ShieldCheck, TreePalm, type LucideIcon } from "lucide-react";

import { TIMETABLE_GROUP, TIMETABLE_SUBS } from "@/lib/settings/timetableSubs";
import type { SettingsSectionId } from "@/types/settings";

export interface SubPage {
  id: string;
  label: string;
  icon: LucideIcon;
}

/** Attendance Settings: the Rules & Settings pages, one per item in the settings side navigation. */
export const ATTENDANCE_SUBS = [
  { id: "general", label: "General", icon: Settings2 },
  { id: "school-hours", label: "School Hours", icon: Clock },
  { id: "methods", label: "Methods & Devices", icon: MonitorSmartphone },
  { id: "late-absent", label: "Late & Absent Rules", icon: AlertTriangle },
  { id: "holidays", label: "Holidays", icon: TreePalm },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "permissions", label: "Permissions", icon: ShieldCheck },
] as const satisfies readonly SubPage[];

export type AttendanceSub = (typeof ATTENDANCE_SUBS)[number]["id"];
export const isAttendanceSub = (v: string | undefined): v is AttendanceSub => ATTENDANCE_SUBS.some((s) => s.id === v);

/**
 * Sections shown as their own group of pages in the settings side navigation
 * (`/settings/<section>/<page>`). `first` is where the section itself opens.
 */
export const SUB_PAGES: Partial<Record<SettingsSectionId, { group: string; pages: readonly SubPage[]; first: string }>> = {
  attendance: { group: "Attendance Settings", pages: ATTENDANCE_SUBS, first: "school-hours" },
  timetable: { group: TIMETABLE_GROUP, pages: TIMETABLE_SUBS, first: TIMETABLE_SUBS[0].id },
};
