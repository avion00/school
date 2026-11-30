import type { ChipTone } from "@/components/ui/StatusChip";

export type PresenceKind = "in-class" | "free" | "on-leave" | "late" | "absent" | "inactive";

/** Label and tone per presence. Shared so every page names states the same way. */
export const PRESENCE: Record<PresenceKind, { label: string; tone: ChipTone }> = {
  "in-class": { label: "In Class", tone: "success" },
  free: { label: "Free", tone: "neutral" },
  "on-leave": { label: "On Leave", tone: "orange" },
  late: { label: "Late", tone: "danger" },
  absent: { label: "Not checked in", tone: "neutral" },
  inactive: { label: "Inactive", tone: "neutral" },
};
