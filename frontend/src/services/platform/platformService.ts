/**
 * The platform console's service (mock). Every call checks the signed-in
 * platform person's permission. School figures shown here are head-counts only.
 */
import { platformCan, type PlatformPermission } from "@/lib/access/platform";
import { isAvailable } from "@/lib/auth/accounts";
import type { IssuedCredential } from "@/lib/auth/slips";
import { patchAccount } from "@/services/auth/accountStore";
import { newPasswords } from "@/services/auth/credentials";
import { credentialIndex } from "@/services/auth/directory";
import { withTenant } from "@/lib/tenancy/context";
import { SLUG_PATTERN, CODE_PATTERN, schoolAddress } from "@/lib/tenancy/resolve";
import { daysBetween } from "@/lib/finance/calendar";
import { ACCESS_TODAY } from "@/services/accessSession";
import { getRosterFacts } from "@/services/attendanceService";
import { db as accessDb } from "@/services/accessStore";
import { platformRequest, QUICK_DELAY, ServiceError } from "@/services/source";
import { getStaffFacts } from "@/services/teacherService";
import { asSystem } from "@/services/platform/accessPolicy";
import { getMockSession, identityById, membershipFor, platformUserOf } from "@/services/platform/authSession";
import { platformAudit } from "@/services/platform/platformAudit";
import { addSchool, findSchool, nextPlatformId, notifyPlatform, platformState, requireSchool, saveSchool, schools } from "@/services/platform/platformStore";
import { openSupport, requestSupport, supportSessions } from "@/services/platform/supportService";
import type { ModuleKey, Plan, School, SupportMode } from "@/types/tenancy";

export interface SchoolRow extends School {
  planName: string;
  students: number;
  staff: number;
  /** The latest sign-in to the school. */
  lastActivity: string | null;
}

export interface PlatformOverview {
  schools: number;
  activeUsers: number;
  students: number;
  trialsEndingSoon: number;
  attention: { schoolId: string; name: string; reason: string; tone: "warning" | "danger" }[];
}

export interface NewSchoolInput {
  name: string;
  slug: string;
  code: string;
  planId: string;
  modules: ModuleKey[];
  adminName: string;
  adminPhone: string;
  adminEmail: string;
}

export interface CreatedSchoolResult {
  school: School;
  address: string;
  adminEmail: string;
  /** The School Admin's first sign-in, shown once. */
  credential: IssuedCredential;
}

const TRIAL_SOON_DAYS = 14;

function actor(permission: PlatformPermission) {
  const session = getMockSession();
  const user = platformUserOf(session?.identityId);
  const identity = identityById(session?.identityId);
  if (session?.scope !== "platform" || !user || !identity) throw new ServiceError("Only platform staff can do that.");
  if (!platformCan(user.platformRoles, permission)) throw new ServiceError("You don't have access to do that.");
  return { id: identity.id, name: identity.name, role: user.platformRoles[0] };
}

/** Head-counts of one school: nothing else leaves its partition. */
export function headCounts(schoolId: string) {
  return asSystem(() =>
    withTenant(schoolId, () => {
      const users = accessDb().users;
      const signIns = users.map((u) => u.lastLoginAt).filter((x): x is string => !!x).sort();
      return {
        students: getRosterFacts().students().length,
        // Teachers and non-teaching staff on the rolls.
        staff: getStaffFacts().timetableInput().teachers.filter((t) => t.active).length + accessDb().staff.filter((s) => s.active).length,
        activeUsers: users.filter((u) => u.status === "active").length,
        lastActivity: signIns[signIns.length - 1] ?? null,
      };
    }),
  );
}

const planName = (id: string) => platformState().plans.find((p) => p.id === id)?.name ?? id;

const row = (s: School): SchoolRow => {
  const { students, staff, lastActivity } = headCounts(s.id);
  return { ...s, planName: planName(s.planId), students, staff, lastActivity };
};

export const trialDaysLeft = (school: Pick<School, "status" | "trialEndsAt">, today: string = ACCESS_TODAY) =>
  school.status === "trial" && school.trialEndsAt ? daysBetween(today, school.trialEndsAt) : null;

function overview(): PlatformOverview {
  actor("platform.dashboard.view");
  const rows = schools().map((s) => ({ school: s, counts: headCounts(s.id) }));
  const attention: PlatformOverview["attention"] = [];
  for (const { school, counts } of rows) {
    const left = trialDaysLeft(school);
    const add = (reason: string, tone: "warning" | "danger") => attention.push({ schoolId: school.id, name: school.name, reason, tone });
    if (school.status === "suspended") add("Suspended: nobody can sign in", "danger");
    if (left !== null && left <= TRIAL_SOON_DAYS) add(left < 0 ? "The trial has ended" : `Trial ends in ${left} days`, "warning");
    if (counts.students >= school.limits.students * 0.9) add(`${counts.students} of ${school.limits.students} students on the plan`, "warning");
    if (!counts.students && school.status !== "archived") add("Not set up yet: no students", "warning");
  }
  for (const s of supportSessions().filter((x) => x.status === "pending")) {
    const school = findSchool(s.schoolId);
    if (school) attention.push({ schoolId: school.id, name: school.name, reason: "Full support access is waiting for approval", tone: "warning" });
  }
  return {
    schools: rows.filter((r) => r.school.status !== "archived").length,
    activeUsers: rows.reduce((n, r) => n + r.counts.activeUsers, 0),
    students: rows.reduce((n, r) => n + r.counts.students, 0),
    trialsEndingSoon: rows.filter((r) => (trialDaysLeft(r.school) ?? Infinity) <= TRIAL_SOON_DAYS).length,
    attention,
  };
}

export function validateNewSchool(input: NewSchoolInput, existing: readonly School[] = schools()): Partial<Record<keyof NewSchoolInput, string>> {
  const errors: Partial<Record<keyof NewSchoolInput, string>> = {};
  if (input.name.trim().length < 3) errors.name = "Enter the school's name.";
  if (!SLUG_PATTERN.test(input.slug)) errors.slug = "Use 2–30 small letters, digits or hyphens, starting with a letter.";
  else if (input.slug === platformState().settings.platformSubdomain || input.slug === "www" || existing.some((s) => s.slug === input.slug)) errors.slug = "That web address is taken.";
  if (!CODE_PATTERN.test(input.code)) errors.code = "Use 3–8 capital letters or digits.";
  else if (existing.some((s) => s.code === input.code)) errors.code = "Another school has that code.";
  const emailTaken = /@/.test(input.adminEmail) && !isAvailable(credentialIndex(), "email", input.adminEmail);
  if (!platformState().plans.some((p) => p.id === input.planId)) errors.planId = "Choose a plan.";
  if (!input.modules.length) errors.modules = "Switch on at least one module.";
  if (input.adminName.trim().length < 3) errors.adminName = "Enter the School Admin's name.";
  if (!/^(\+977[- ]?)?9\d{9}$/.test(input.adminPhone.trim())) errors.adminPhone = "Enter a 10-digit mobile number starting with 9.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.adminEmail.trim())) errors.adminEmail = "Enter a valid email address.";
  else if (emailTaken) errors.adminEmail = "Another account uses this email address.";
  return errors;
}

/**
 * A new school from the platform's templates (copied), with its School Admin
 * invited. Its sequences and records start empty.
 */
export function createSchool(input: NewSchoolInput): CreatedSchoolResult {
  const by = actor("platform.schools.create");
  const problem = Object.values(validateNewSchool(input))[0];
  if (problem) throw new ServiceError(problem);
  const plan = platformState().plans.find((p) => p.id === input.planId)!;
  const id = `sch_${input.slug.replace(/-/g, "")}${nextPlatformId("x").slice(-4)}`;
  const modules = [...new Set<ModuleKey>(["dashboard", "users", "settings", ...input.modules])];
  const school: School = {
    id, slug: input.slug, code: input.code, name: input.name.trim(), shortName: input.name.trim().split(/\s+/)[0],
    status: plan.priceNpr === 0 ? "trial" : "active", planId: plan.id, enabledModules: modules.filter((m) => plan.modules.includes(m) || m === "users" || m === "settings" || m === "dashboard"),
    excludedFeatures: [...plan.excludedFeatures], limits: { ...plan.limits }, timezone: "Asia/Kathmandu", createdAt: new Date().toISOString(), createdBy: by.name,
    ...(plan.priceNpr === 0 && { trialEndsAt: new Date(Date.parse(ACCESS_TODAY) + 30 * 86_400_000).toISOString().slice(0, 10) }),
  };
  addSchool(school, { schoolId: id, adminName: input.adminName.trim(), adminEmail: input.adminEmail.trim().toLowerCase(), adminPhone: input.adminPhone.trim(), templates: structuredClone(platformState().settings.templates) });
  // The School Admin's account, its membership and its first sign-in.
  const credential = asSystem(() =>
    withTenant(id, () => {
      const users = accessDb().users;
      const phone = input.adminPhone.trim();
      users[0] = { ...users[0], phone };
      patchAccount(users[0].id, { phone });
      membershipFor(id, users[0]);
      return newPasswords([users[0].id], { reason: "issue", mustChange: true, actor: { ...by, name: `Platform: ${by.name}` } })[0];
    }),
  );
  platformAudit.record({ actor: by, action: "school-created", item: `School created: ${school.name} (${school.code})`, targets: [id] });
  platformAudit.record({ actor: by, action: "school-admin-account", item: `Login details issued; shown once · ${school.name}`, targets: [id, credential.accountId] });
  notifyPlatform({ at: new Date().toISOString(), type: "school-created", title: `${school.name} was created`, detail: `${plan.name} plan · School Admin ${credential.username}`, schoolId: id });
  return { school, address: schoolAddress(school, platformState().settings.baseDomain), adminEmail: input.adminEmail.trim(), credential };
}

export function setSchoolStatus(schoolId: string, status: "active" | "suspended"): School {
  const by = actor("platform.schools.suspend");
  const school = requireSchool(schoolId);
  const next: School = { ...school, status: status === "active" && school.trialEndsAt && school.trialEndsAt >= ACCESS_TODAY ? "trial" : status };
  saveSchool(next);
  const word = status === "suspended" ? "suspended" : "reactivated";
  platformAudit.record({ actor: by, action: `school-${word}`, item: `${school.name} ${word}`, targets: [schoolId] });
  notifyPlatform({ at: new Date().toISOString(), type: "school-status", title: `${school.name} ${word}`, detail: `By ${by.name}`, schoolId });
  return next;
}

export interface SchoolDetail extends SchoolRow {
  plan: Plan | null;
  address: string;
}

function detail(schoolId: string): SchoolDetail | null {
  actor("platform.schools.view");
  const school = findSchool(schoolId);
  if (!school) return null;
  return { ...row(school), plan: platformState().plans.find((p) => p.id === school.planId) ?? null, address: schoolAddress(school, platformState().settings.baseDomain) };
}

/** Platform requests don't depend on whichever school was open last. */
const request = <T>(build: () => T, empty: T) => platformRequest(build, empty, QUICK_DELAY);

export const platformService = {
  getOverview: () => request<PlatformOverview | null>(overview, null),
  getSchools: () => request(() => (actor("platform.schools.view"), schools().map(row)), [] as SchoolRow[]),
  getSchool: (id: string) => request(() => detail(id), null),
  createSchool: async (input: NewSchoolInput) => createSchool(input),
  suspend: async (id: string) => setSchoolStatus(id, "suspended"),
  reactivate: async (id: string) => setSchoolStatus(id, "active"),
  /** Starts a session; goes in at once when it doesn't need approval. */
  openAsSupport: async (schoolId: string, mode: SupportMode, reason: string) => {
    const session = requestSupport(schoolId, mode, reason);
    if (session.status === "active") openSupport(session.id);
    return session;
  },
};
