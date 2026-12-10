import { MonitorPlay, Phone, Users, Video, type LucideIcon } from "lucide-react";

import type { StatusChipTone } from "@/components/ui/StatusChip";
import type { MeetingMode, MeetingPurpose, MeetingStatus, MeetingType } from "@/types/meetings";

export const MODE: Record<MeetingMode, { label: string; join: string; icon: LucideIcon; online: boolean }> = {
  "in-person": { label: "In person", join: "", icon: Users, online: false },
  "google-meet": { label: "Google Meet", join: "Join Google Meet", icon: Video, online: true },
  zoom: { label: "Zoom", join: "Join Zoom", icon: Video, online: true },
  teams: { label: "Teams", join: "Join Teams", icon: MonitorPlay, online: true },
  phone: { label: "Phone", join: "", icon: Phone, online: false },
};
export const MODES = Object.keys(MODE) as MeetingMode[];

export const STATUS: Record<MeetingStatus, { label: string; tone: StatusChipTone }> = {
  requested: { label: "Requested", tone: "warning" },
  upcoming: { label: "Upcoming", tone: "info" },
  live: { label: "Live", tone: "success" },
  done: { label: "Done", tone: "neutral" },
  "no-show": { label: "No-show", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const PURPOSE: Record<MeetingPurpose, string> = { academic: "Academic progress", attendance: "Attendance", behaviour: "Behaviour", fees: "Fees", other: "Other" };
export const PURPOSES = Object.keys(PURPOSE) as MeetingPurpose[];

export const TYPE: Record<MeetingType, string> = { "one-to-one": "One-to-one", group: "Group", ptm: "PTM Day" };
export const DURATIONS = [15, 20, 30, 45];
