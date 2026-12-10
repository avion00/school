/** Modules and kinds of action, in plain words. */
import type { AuditEntry, AuditKind, AuditModule } from "@/types/access";

export const AUDIT_MODULE_LABEL: Record<AuditModule, string> = {
  users: "Users",
  roles: "Roles",
  security: "Security",
  fees: "Fees & Finance",
  settings: "Settings",
  students: "Students",
  teachers: "Teachers",
  parents: "Parents",
  academics: "Academics",
  attendance: "Attendance",
  timetable: "Timetable",
  exams: "Exams",
  communication: "Communication",
  reports: "Reports",
  system: "System",
};

export const AUDIT_KIND_LABEL: Record<AuditKind, string> = {
  create: "Created",
  update: "Changed",
  delete: "Removed",
  approve: "Approved",
  reject: "Rejected",
  "view-sensitive": "Viewed sensitive data",
  export: "Exported",
  print: "Printed",
  "sign-in": "Signed in",
  "sign-out": "Signed out",
  "sign-in-failed": "Sign-in failed",
  "permission-change": "Access changed",
  "settings-change": "Setting changed",
  revert: "Reverted",
  "access-request": "Asked for access",
  "access-grant": "Access granted",
  other: "Activity",
};

/** Kinds worth watching (counted as "sensitive actions"). */
export const SENSITIVE_KINDS: ReadonlySet<AuditKind> = new Set<AuditKind>(["delete", "view-sensitive", "export", "permission-change", "revert", "access-grant"]);

/** The words modules already use, mapped to a kind. */
const BY_ACTION: Record<string, AuditKind> = {
  created: "create",
  generated: "create",
  "login-sent": "create",
  updated: "update",
  changed: "update",
  matched: "update",
  closed: "update",
  reminded: "other",
  deactivated: "update",
  reactivated: "update",
  unlocked: "update",
  locked: "update",
  flagged: "other",
  "alert-cleared": "update",
  deleted: "delete",
  voided: "delete",
  waived: "update",
  refunded: "update",
  requested: "other",
  approved: "approve",
  rejected: "reject",
  exported: "export",
  printed: "print",
  viewed: "view-sensitive",
  "viewed-as": "view-sensitive",
  "signed-in": "sign-in",
  "signed-out": "sign-out",
  "sign-in-failed": "sign-in-failed",
  "password-reset": "update",
  "role-added": "permission-change",
  "role-removed": "permission-change",
  "role-changed": "permission-change",
  "permissions-changed": "permission-change",
  "rules-changed": "settings-change",
  "rule-changed": "settings-change",
  "key-changed": "settings-change",
  reverted: "revert",
  "access-requested": "access-request",
  "access-approved": "access-grant",
  "access-denied": "reject",
};

export function kindOf(entry: Pick<AuditEntry, "action" | "kind" | "module">): AuditKind {
  if (entry.kind) return entry.kind;
  const kind = BY_ACTION[entry.action] ?? "other";
  return entry.module === "settings" && (kind === "update" || kind === "other") ? "settings-change" : kind;
}
