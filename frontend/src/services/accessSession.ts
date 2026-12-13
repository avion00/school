/**
 * Who is using the app right now, and the role definitions that apply. A tiny
 * store that React reads through hooks and the mock services read to filter
 * their data (the backend will do both from the session cookie).
 *
 * An "override" is a demo user chosen in the dev panel, or an admin viewing
 * the app as someone else. Only then do the mock services narrow data: the
 * real signed-in account is scoped by the server.
 */
import { can, effectiveAccess, type AccessSubject } from "@/lib/access/evaluate";
import type { ModuleId, Permission } from "@/lib/access/permissions";
import type { Role } from "@/lib/access/roles";
import { visibleSections, type AccessResource } from "@/lib/access/scope";
import { DEFAULT_SECURITY_RULES, needsVerification, type SecurityRules } from "@/lib/access/security";
import { currentSchoolId } from "@/lib/tenancy/context";
import { tenantKey } from "@/lib/tenancy/storage";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { defaultSubject, SEED_ROLES } from "@/mocks/accessRoles";
import { seedProfile } from "@/mocks/schools";
import { enforceSecurityRules, type RuleLock } from "@/lib/settings/platform/enforce";
import { enforcedValues, enforcedVersion, subscribeEnforced } from "@/services/platform/enforcedRules";

export const ACCESS_TODAY = "2025-11-26";
const START_SECONDS = 10.5 * 3600;
let clockStart: number | null = null;
const two = (n: number) => String(n).padStart(2, "0");

/** "Now" in the demo: today from 10:30, moving with the real clock (as Communication does). */
export function accessNow(): string {
  clockStart ??= Date.now();
  const s = Math.min(START_SECONDS + Math.floor((Date.now() - clockStart) / 1000), 86_399);
  return `${ACCESS_TODAY}T${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
}

export type OverrideMode = "dev" | "view-as";

export interface SessionState {
  /** The person the app is acting as. */
  user: AccessSubject;
  override: OverrideMode | null;
  /** Entered a 2-step code during this session. */
  verified: boolean;
  roles: Role[];
  /** The rules in force: the school's own, with the platform's enforced values applied. */
  rules: SecurityRules;
  /** What the school chose itself (before the platform's rules). */
  ownRules?: SecurityRules;
  /** Rules the platform holds, by rule path ("password.minLength"). */
  ruleLocks?: Record<string, RuleLock>;
}

const devKey = () => tenantKey("dev-user", currentSchoolId());
const browser = typeof window !== "undefined";

function savedDevUser(): AccessSubject | null {
  if (!browser || !import.meta.env.DEV) return null;
  try {
    const raw = window.localStorage.getItem(devKey());
    return raw ? (JSON.parse(raw) as AccessSubject) : null;
  } catch {
    return null;
  }
}

let signedIn: AccessSubject = defaultSubject();
let dev: AccessSubject | null = savedDevUser();
let viewing: AccessSubject | null = null;

const listeners = new Set<() => void>();

const startState = (user: AccessSubject, override: OverrideMode | null): SessionState => ({
  user,
  override,
  verified: false,
  roles: SEED_ROLES,
  rules: startingRules(),
});

/** A school starts with the platform's rules (its own copy) and its username style. */
function startingRules(): SecurityRules {
  const school = seedProfile();
  return { ...structuredClone(school.templates?.securityRules ?? DEFAULT_SECURITY_RULES), studentUsernameStyle: school.studentUsernameStyle };
}

let state: SessionState = startState(dev ?? signedIn, dev ? "dev" : null);

// Who is acting, the school's roles and its security rules are school data.
tenantState("access-session", {
  init: () => {
    const person = defaultSubject();
    const acting = savedDevUser();
    return { signedIn: person, dev: acting, viewing: null as AccessSubject | null, state: startState(acting ?? person, acting ? "dev" : null) };
  },
  save: () => ({ signedIn, dev, viewing, state }),
  load: (s) => ({ signedIn, dev, viewing, state } = s),
});

function publish(patch: Partial<SessionState> = {}) {
  const user = viewing ?? dev ?? signedIn;
  const changedUser = user.id !== state.user.id;
  state = { ...state, ...patch, user, override: viewing ? "view-as" : dev ? "dev" : null, verified: changedUser ? false : patch.verified ?? state.verified };
  listeners.forEach((l) => l());
}

let enforcedCache: { state: SessionState; version: number; value: SessionState } | null = null;

/** The session, with the platform's enforced security rules applied (stable between changes). */
export function getSession(): SessionState {
  const platform = enforcedValues();
  if (!platform) return state;
  if (enforcedCache?.state === state && enforcedCache.version === enforcedVersion()) return enforcedCache.value;
  const { rules, locks } = enforceSecurityRules(state.rules, platform);
  enforcedCache = { state, version: enforcedVersion(), value: { ...state, rules, ownRules: state.rules, ruleLocks: locks } };
  return enforcedCache.value;
}
subscribeEnforced(() => listeners.forEach((l) => l()));
export const currentSubject = () => state.user;
/** The subject mock data must be narrowed to; null = no narrowing. */
export const scopedSubject = () => (state.override ? state.user : null);

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The account that signed in (also while the dev panel acts as someone else). */
export const signedInSubject = () => signedIn;

/** The real account, from sign-in. */
export function setSignedInUser(subject: AccessSubject) {
  if (JSON.stringify(subject) === JSON.stringify(signedIn)) return;
  signedIn = subject;
  publish();
}

/** Dev panel: act as a demo user (null = the signed-in account). */
export function setDevUser(subject: AccessSubject | null) {
  dev = subject;
  viewing = null;
  if (browser) {
    try {
      if (subject) window.localStorage.setItem(devKey(), JSON.stringify(subject));
      else window.localStorage.removeItem(devKey());
    } catch {
      // Storage unavailable: the choice lasts for this page only.
    }
  }
  publish();
}

export function viewAs(subject: AccessSubject | null) {
  viewing = subject;
  publish();
}

export const setVerified = (verified: boolean) => publish({ verified });
export const setSessionRoles = (roles: Role[]) => publish({ roles });
export const setSessionRules = (rules: SecurityRules) => publish({ rules });

/** Tests: back to the default user and rules. */
export function resetSession() {
  signedIn = defaultSubject();
  dev = null;
  viewing = null;
  state = startState(signedIn, null);
  listeners.forEach((l) => l());
}

/* ── Questions about the current user ─────────────────────────────────── */

export const sessionCan = (permission: Permission, resource?: AccessResource) => can(state.user, permission, resource, { roles: state.roles, now: ACCESS_TODAY });

export const sessionAccess = () => effectiveAccess(state.user, { roles: state.roles, now: ACCESS_TODAY });

export const sessionNeedsCode = (permission: Permission) => needsVerification(permission, getSession().rules, state.verified);

/** Mock services: refuse a write the acting user isn't allowed to make. */
export function assertCan(permission: Permission, resource?: AccessResource) {
  if (!sessionCan(permission, resource)) throw new Error("You don't have access to do that.");
}

/**
 * The sections a module's data is limited to for a demo / viewed-as user:
 * null = no limit.
 */
export function sectionLimit(module: ModuleId): Set<string> | null {
  const user = scopedSubject();
  if (!user) return null;
  const access = sessionAccess();
  if (!access.permissions.has(`${module}.view` as Permission)) return new Set();
  return visibleSections(access.scopes[module], user.links);
}

/** Single students a module is limited to (own record / own children); null = by section or no limit. */
export function studentLimit(module: ModuleId): Set<string> | null {
  const user = scopedSubject();
  if (!user) return null;
  const scope = sessionAccess().scopes[module];
  if (scope.all || scope.kinds.some((k) => k === "own-classes" || k === "own-class" || k === "own-subjects")) return null;
  const ids = new Set<string>();
  if (scope.kinds.includes("own-children")) user.links.childIds.forEach((id) => ids.add(id));
  if (scope.kinds.includes("own-record") && user.links.studentId) ids.add(user.links.studentId);
  return ids;
}

/** May the acting user see this student's records in a module? */
export function studentFilter(module: ModuleId): ((row: { studentId: string; sectionId?: string | null }) => boolean) | null {
  const students = studentLimit(module);
  if (students) return (r) => students.has(r.studentId);
  const sections = sectionLimit(module);
  return sections ? (r) => !!r.sectionId && sections.has(r.sectionId) : null;
}
