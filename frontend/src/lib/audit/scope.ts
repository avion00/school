/** Who may read which parts of the audit log. */
import type { Permission } from "@/lib/access/permissions";
import type { AuditEntry, AuditModule } from "@/types/access";

export interface AuditViewer {
  permissions: ReadonlySet<Permission>;
  roleIds: string[];
  /** May this person see parents' and students' phone numbers? */
  phones: boolean;
  /** May this person see fee amounts? */
  fees: boolean;
}

export interface AuditScope {
  modules: "all" | AuditModule[];
  /** May read what changed around keys and passwords (never the values). */
  secretDetails: boolean;
}

const BY_ROLE: Record<string, AuditModule[]> = { accountant: ["fees"], "exam-coordinator": ["exams"] };

/** Custom roles given the audit log see the modules they can open. */
const BY_PERMISSION: [Permission, AuditModule][] = [
  ["fees.view", "fees"],
  ["exams.view", "exams"],
  ["attendance.approve", "attendance"],
  ["students.edit", "students"],
  ["teachers.edit", "teachers"],
  ["academics.classes.edit", "academics"],
  ["timetable.edit", "timetable"],
  ["communication.approve", "communication"],
  ["users.edit", "users"],
];

export function auditScopeOf(viewer: Pick<AuditViewer, "permissions" | "roleIds">): AuditScope | null {
  if (!viewer.permissions.has("audit.view")) return null;
  if (viewer.roleIds.includes("school-admin")) return { modules: "all", secretDetails: true };
  if (viewer.roleIds.includes("principal")) return { modules: "all", secretDetails: false };
  const builtIn = viewer.roleIds.flatMap((r) => BY_ROLE[r] ?? []);
  const modules = builtIn.length ? builtIn : BY_PERMISSION.filter(([p]) => viewer.permissions.has(p)).map(([, m]) => m);
  return { modules: [...new Set(modules)], secretDetails: false };
}

export const inScope = (entry: Pick<AuditEntry, "module">, scope: AuditScope | null) => !!scope && (scope.modules === "all" || scope.modules.includes(entry.module));

export const filterByAuditScope = <T extends Pick<AuditEntry, "module">>(entries: readonly T[], scope: AuditScope | null): T[] => entries.filter((e) => inScope(e, scope));
