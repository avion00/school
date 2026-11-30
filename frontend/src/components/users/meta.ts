/** Labels and tones shared by the Users & Access pages. */
import type { RoleChipTone, ChipTone } from "@/components/ui/StatusChip";
import { daysBetween, formatDate, formatShortDateTime } from "@/lib/finance/calendar";
import { accessNow } from "@/services/accessSession";
import type { AccessAction, AccountStatus, AccountType, AlertKind, Role } from "@/types/access";

export const USER_STATUS: Record<AccountStatus, { label: string; tone: ChipTone; hint: string }> = {
  active: { label: "Active", tone: "success", hint: "Can sign in." },
  invited: { label: "Not activated", tone: "info", hint: "Hasn't set a password yet." },
  locked: { label: "Locked", tone: "danger", hint: "Too many wrong passwords." },
  inactive: { label: "Inactive", tone: "warning", hint: "Hasn't signed in for a long time." },
  deactivated: { label: "Deactivated", tone: "neutral", hint: "Can't sign in." },
};

export const ACCOUNT_TYPE: Record<AccountType, { label: string; plural: string }> = {
  admin: { label: "Admin", plural: "Admins" },
  teacher: { label: "Teacher", plural: "Teachers" },
  staff: { label: "Staff", plural: "Staff" },
  student: { label: "Student", plural: "Students" },
  parent: { label: "Parent", plural: "Parents" },
};

export const roleTone = (role: Pick<Role, "color"> | undefined): RoleChipTone => `role-${role?.color ?? "staff"}`;

export const ACCESS_ACTION: Record<AccessAction, { label: string; tone: ChipTone }> = {
  created: { label: "Created", tone: "success" },
  updated: { label: "Updated", tone: "neutral" },
  deactivated: { label: "Deactivated", tone: "danger" },
  reactivated: { label: "Reactivated", tone: "success" },
  deleted: { label: "Deleted", tone: "danger" },
  unlocked: { label: "Unlocked", tone: "success" },
  locked: { label: "Locked", tone: "danger" },
  "password-reset": { label: "Password reset", tone: "warning" },
  "login-sent": { label: "Login sent", tone: "info" },
  "signed-out": { label: "Signed out", tone: "warning" },
  "role-added": { label: "Role added", tone: "brand" },
  "role-removed": { label: "Role removed", tone: "orange" },
  "role-changed": { label: "Role changed", tone: "orange" },
  "permissions-changed": { label: "Permissions", tone: "brand" },
  "rules-changed": { label: "Rules changed", tone: "orange" },
  exported: { label: "Exported", tone: "info" },
  reminded: { label: "Reminder", tone: "info" },
  flagged: { label: "Flagged", tone: "warning" },
  "alert-cleared": { label: "Alert checked", tone: "success" },
  "viewed-as": { label: "Viewed as", tone: "neutral" },
};

export const accessAction = (action: string) => ACCESS_ACTION[action as AccessAction] ?? { label: action, tone: "neutral" as ChipTone };

export const ALERT_ACTION: Record<AlertKind, string> = { "failed-attempts": "Unlock", "new-device": "Check", "outside-hours": "Check", inactive: "Review" };

/** "Just now" · "25 min ago" · "Yesterday" · "12 days ago" · "4 Jun 2025" · "Never" */
export function lastSeen(at: string | null, now = accessNow()): string {
  if (!at) return "Never";
  const days = daysBetween(at.slice(0, 10), now.slice(0, 10));
  if (days <= 0) {
    const minutes = Math.max(0, Math.round((new Date(now).getTime() - new Date(at).getTime()) / 60_000));
    if (minutes < 1) return "Just now";
    return minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`;
  }
  if (days === 1) return "Yesterday";
  return days < 60 ? `${days} days ago` : formatDate(at);
}

export const when = (at: string) => formatShortDateTime(at);
