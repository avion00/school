import type { AppointmentStatus } from "@/types/parents";

/** How each appointment status looks: chip tone and the week-grid block. */
export const STATUS_STYLE: Record<AppointmentStatus, { label: string; block: string; tone: "info" | "success" | "danger" | "neutral" | "warning" | "brand" }> = {
  requested: { label: "Requested", block: "border-warning/40 bg-warning-soft text-fg", tone: "warning" },
  confirmed: { label: "Confirmed", block: "border-primary/30 bg-primary-soft text-fg", tone: "brand" },
  "checked-in": { label: "Checked in", block: "border-info/40 bg-info-soft text-fg", tone: "info" },
  completed: { label: "Completed", block: "border-success/30 bg-success-soft/70 text-fg-muted", tone: "success" },
  "no-show": { label: "No-show", block: "border-danger/30 bg-danger-soft text-fg", tone: "danger" },
  cancelled: { label: "Cancelled", block: "border-border bg-surface-muted text-fg-muted line-through", tone: "neutral" },
};
