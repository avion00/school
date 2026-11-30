/**
 * "May this person do this, to this record?" Effective permissions are the
 * union of the user's live roles; the data scope is the widest of the roles
 * that let them view the module. Locked and deactivated accounts get nothing,
 * and temporary roles stop counting after their end date.
 */
import { MODULES, moduleOf, type ModuleId, type Permission } from "./permissions";
import { BUILT_IN_ROLES, type Role } from "./roles";
import { mergeScopes, NO_FIELDS, NO_SCOPE, scopeAllows, widestFields, type AccessLinks, type AccessResource, type FieldRules, type Scope, type ScopeKind } from "./scope";

export type AccountStatus = "active" | "invited" | "locked" | "inactive" | "deactivated";

export interface RoleAssignment {
  roleId: string;
  source: "manual" | "auto";
  /** Temporary role: the last day it counts (YYYY-MM-DD). */
  validUntil?: string | null;
}

/** What the evaluator needs to know about a person. */
export interface AccessSubject {
  id: string;
  name: string;
  status: AccountStatus;
  roles: RoleAssignment[];
  twoStepEnabled: boolean;
  links: AccessLinks;
}

export interface EvaluateOptions {
  /** Role definitions (built-in plus custom). */
  roles?: Role[];
  /** ISO date or date-time; defaults to today. */
  now?: string;
}

export interface EffectiveAccess {
  permissions: ReadonlySet<Permission>;
  scopes: Record<ModuleId, Scope>;
  fields: FieldRules;
  /** The roles that count right now. */
  roleIds: string[];
}

const today = () => new Date().toISOString().slice(0, 10);

export const isAssignmentLive = (a: RoleAssignment, now: string) => !a.validUntil || a.validUntil.slice(0, 10) >= now.slice(0, 10);

export const isBlocked = (status: AccountStatus) => status === "locked" || status === "deactivated";

const NOTHING: EffectiveAccess = {
  permissions: new Set(),
  scopes: Object.fromEntries(MODULES.map((m) => [m, NO_SCOPE])) as Record<ModuleId, Scope>,
  fields: NO_FIELDS,
  roleIds: [],
};

const memo = new WeakMap<AccessSubject, { roles: Role[]; day: string; result: EffectiveAccess }>();

/** Memoised per user object, role book and day. Treat subjects as immutable. */
export function effectiveAccess(user: AccessSubject, { roles = BUILT_IN_ROLES, now = today() }: EvaluateOptions = {}): EffectiveAccess {
  const day = now.slice(0, 10);
  const hit = memo.get(user);
  if (hit && hit.roles === roles && hit.day === day) return hit.result;

  let result = NOTHING;
  if (!isBlocked(user.status)) {
    const live = user.roles
      .filter((a) => isAssignmentLive(a, day))
      .map((a) => roles.find((r) => r.id === a.roleId))
      .filter((r): r is Role => !!r);
    const permissions = new Set<Permission>(live.flatMap((r) => r.permissions));
    const scopes = Object.fromEntries(
      MODULES.map((m) => {
        const kinds: ScopeKind[] = live.filter((r) => r.permissions.includes(`${m}.view` as Permission)).map((r) => r.scopes[m] ?? "all");
        return [m, mergeScopes(kinds)];
      }),
    ) as Record<ModuleId, Scope>;
    result = { permissions, scopes, fields: widestFields(live.map((r) => r.fields)), roleIds: live.map((r) => r.id) };
  }
  memo.set(user, { roles, day, result });
  return result;
}

/** With a resource, the record must also be inside the user's scope. */
export function can(user: AccessSubject | null | undefined, permission: Permission, resource?: AccessResource, options?: EvaluateOptions): boolean {
  if (!user) return false;
  const access = effectiveAccess(user, options);
  if (!access.permissions.has(permission)) return false;
  return resource ? scopeAllows(access.scopes[moduleOf(permission)], user.links, resource) : true;
}

export const scopeFor = (user: AccessSubject, module: ModuleId, options?: EvaluateOptions) => effectiveAccess(user, options).scopes[module];

/** The records of a module this user may see. */
export function filterByScope<T>(
  user: AccessSubject,
  module: ModuleId,
  records: readonly T[],
  toResource: (record: T) => AccessResource = (r) => r as AccessResource,
  options?: EvaluateOptions,
): T[] {
  const access = effectiveAccess(user, options);
  if (!access.permissions.has(`${module}.view` as Permission)) return [];
  const scope = access.scopes[module];
  return scope.all ? [...records] : records.filter((r) => scopeAllows(scope, user.links, toResource(r)));
}

/** Hides the middle of a phone number: "98••••••21". */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return "—";
  const digits = phone.replace(/\D/g, "").slice(-10);
  return digits.length < 5 ? "••••" : `${digits.slice(0, 2)}••••••${digits.slice(-2)}`;
}

/** The phone number as this user may see it (their own and their children's are always shown). */
export function visiblePhone(user: AccessSubject, phone: string | null | undefined, options?: EvaluateOptions): string {
  if (!phone) return "—";
  return effectiveAccess(user, options).fields.studentPhones ? phone : maskPhone(phone);
}
