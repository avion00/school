/**
 * The ONE accounts store (in memory): users, sessions, sign-ins, alerts and
 * invites, plus the automation that keeps accounts in step with the school's
 * records. Role definitions and security rules live in the session store (the
 * whole app reads them); history lives in the shared audit log.
 *
 * services/accessService.ts is the API the UI uses.
 */
import { generateUsername } from "@/lib/auth/username";
import { temporaryPassword } from "@/lib/auth/password";
import { loginMessage, loginUrl, type IssuedCredential, type LinkedAccount } from "@/lib/auth/slips";
import { accountRecord, setPassword } from "@/services/auth/accountStore";
import { globalUsernames, schoolLoginName } from "@/services/auth/directory";
import { offerCredentials } from "@/services/auth/issued";
import { seedProfile } from "@/mocks/schools";
import { createMockStudents } from "@/mocks/students";
import { currentSchoolId } from "@/lib/tenancy/context";
import { idTag } from "@/lib/tenancy/ids";
import { SEED_ROLES } from "@/mocks/accessRoles";
import { createAccessSeed, type AccessSeed, type SeedFacts, type StaffRecord, type StudentFact } from "@/mocks/access";
import type { AccessSubject } from "@/lib/access/evaluate";
import { NO_LINKS, type AccessLinks } from "@/lib/access/scope";
import { departmentName } from "@/lib/teachers";
import { ACCESS_TODAY, accessNow, getSession, setSessionRoles, setSessionRules } from "@/services/accessSession";
import { auditService, type AuditInput } from "@/services/auditService";
import {
  ACCOUNT_RULES,
  classTeacherChanges,
  expiredRoles,
  expiringRoles,
  inactiveAccounts,
  notActivatedAccounts,

  parentReadOnlyUntil,
  signInAlert,

} from "@/services/automationService";
import { emitNotification, resolveNotification } from "@/services/notify";
import { toAccounts } from "@/services/outbox";
import { ServiceError } from "@/services/source";
import { getStudentDirectory } from "@/services/student/directory";
import { getStaffReportFacts } from "@/services/teacherService";
import { DEFAULT_SECURITY_RULES, isLockedOut, registerFailure } from "@/lib/access/security";
import type { AccessAction, AccountType, Credential, Invite, SecurityAlert, User, UserRow } from "@/types/access";
import { schoolName } from "@/services/branding";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { familyContacts, guardiansOfStudent } from "@/services/parentsStore";

export interface AccessState extends Omit<AccessSeed, "audit" | "missingPhones"> {
  invites: Invite[];
  missingPhones: Set<string>;
  /** Students admitted after the roster was built. */
  newStudents: Map<string, StudentFact>;
  /** Temporary roles already reminded about ("userId|roleId|date"). */
  reminded: Set<string>;
  seq: number;
}

let store: AccessState | null = null;

export const nextId = (prefix: string) => `${prefix}-n${idTag(currentSchoolId())}${++db().seq}`;

/* ── Records from the modules that own them ───────────────────────────── */

export function teacherFacts(): SeedFacts["teachers"] {
  const staff = getStaffReportFacts();
  const cells = staff.assignments();
  return staff.teachers().map((t) => {
    const mine = cells.filter((c) => c.teacherId === t.id);
    return {
      id: t.id,
      name: t.fullName,
      phone: t.phone,
      email: t.email,
      department: t.department,
      joinedOn: t.joinedOn,
      active: t.status === "active",
      classTeacherOf: t.classTeacherOf,
      sectionIds: [...new Set(mine.map((c) => c.sectionId))],
      subjectIds: [...new Set(mine.map((c) => c.subjectId))],
    };
  });
}

let studentMemo: Map<string, StudentFact> | null = null;

tenantState("access", {
  init: () => ({ store: null as AccessState | null, studentMemo: null as Map<string, StudentFact> | null }),
  save: () => ({ store, studentMemo }),
  load: (s) => ({ store, studentMemo } = s),
});

function rosterStudents(): Map<string, StudentFact> {
  studentMemo ??= new Map(
    getStudentDirectory(ACCESS_TODAY).map((s) => [
      s.id,
      {
        id: s.id,
        name: s.name,
        sectionId: s.sectionId,
        roll: s.roll,
        label: s.label,
        guardianName: s.guardianName,
        secondParentName: s.guardianRelation === "Father" ? s.motherName : s.fatherName,
        guardianPhone: s.guardianPhone,
        admissionDate: s.admissionDate,
        hasProfile: s.hasProfile,
        admissionNo: s.admissionNo,
      },
    ]),
  );
  return studentMemo;
}

export const studentRecord = (id: string): StudentFact | null => rosterStudents().get(id) ?? db().newStudents.get(id) ?? null;
export const allStudentRecords = () => [...rosterStudents().values(), ...db().newStudents.values()];

/** One record per family (its main contact and all its children), from the parents store. */
export const guardianRecords = () => familyContacts();

export const staffRecord = (id: string): StaffRecord | null => db().staff.find((s) => s.id === id) ?? null;

/** Where a student's record can be opened. */
export function studentPath(s: StudentFact): string {
  const [classId, section] = [s.sectionId.split("-")[0], s.sectionId.split("-")[1]];
  return s.hasProfile ? `/students/${s.id}` : `/attendance/students/${classId}/${section}`;
}

/* ── Build ────────────────────────────────────────────────────────────── */

/** Profiled students in classes without a daily roster (Class 11–12): they still get an account. */
function offRosterStudents(): StudentFact[] {
  const roster = rosterStudents();
  return createMockStudents()
    .filter((p) => p.status === "active" && p.sectionId && !roster.has(p.id))
    .map((p) => ({
      id: p.id,
      name: p.name,
      sectionId: p.sectionId!,
      roll: p.roll ?? 0,
      label: `${p.className.replace(/^Class /, "")}${p.section ?? ""}`,
      guardianName: p.guardianName,
      secondParentName: p.guardians[1]?.name ?? "",
      guardianPhone: p.guardianPhone.replace(" ", "-"),
      admissionDate: p.admissionDate,
      hasProfile: true,
      admissionNo: p.admissionNo,
    }));
}

function build(): AccessState {
  const extra = offRosterStudents();
  const students = [...rosterStudents().values(), ...extra];
  const school = seedProfile();
  const { audit, missingPhones, ...seed } = createAccessSeed({ teachers: teacherFacts(), students, guardians: guardianRecords(), loginName: schoolLoginName(school.schoolId), studentStyle: school.studentUsernameStyle }, ACCESS_TODAY);
  // Sign-in details changed earlier (and kept on this device) apply again.
  seed.users = seed.users.map(applyRecord);
  // Senior (Class 11–12) profile students sign in to the student app demo: keep their accounts usable.
  const seniors = new Set(extra.filter((x) => /^c1[12]-/.test(x.sectionId)).map((x) => x.id));
  for (const u of seed.users) if (u.type === "student" && seniors.has(u.linkedRecord.id ?? "") && u.status !== "deactivated") Object.assign(u, { status: "active", mustChangePassword: false, lastLoginAt: `${ACCESS_TODAY}T07:40:00` });
  // A temporary role about to run out, so the reminder rule has something to do.
  const stand = seed.users.find((u) => u.type === "teacher" && u.status === "active" && u.roles.length === 1 && u.lastLoginAt?.startsWith(ACCESS_TODAY) && !!u.phone);
  const second = seed.users.find((u) => u !== stand && u.type === "teacher" && u.status === "active" && u.roles.length === 1);
  if (second) second.roles = [...second.roles, { roleId: "exam-coordinator", source: "manual", validUntil: "2025-11-28" }];
  auditService.seed("users", []);
  auditService.seed("roles", []);
  auditService.seed("security", []);
  for (const entry of audit) auditService.record(entry);

  return { ...seed, invites: [], missingPhones: new Set(missingPhones), newStudents: new Map(extra.map((x) => [x.id, x])), reminded: new Set(), seq: 0 };
}

export function db(): AccessState {
  if (!store) {
    store = build();
    // What automation does when the day starts.
    runDailyAutomation();
  }
  return store;
}

/** Tests: start again from the seed. */
export function resetAccessStore() {
  store = null;
  studentMemo = null;
  setSessionRoles(SEED_ROLES);
  setSessionRules(DEFAULT_SECURITY_RULES);
}

export const rules = () => getSession().rules;
export const roles = () => getSession().roles;
export const roleName = (id: string) => roles().find((r) => r.id === id)?.name ?? id;

export function findUser(id: string): User | null {
  return db().users.find((u) => u.id === id) ?? null;
}

export function requireUser(id: string): User {
  const user = findUser(id);
  if (!user) throw new ServiceError("That account no longer exists.");
  return user;
}

/** Accounts are replaced, never edited in place (permission results are memoised per object). */
export function saveUser(id: string, patch: Partial<User>): User {
  const s = db();
  const i = s.users.findIndex((u) => u.id === id);
  if (i < 0) throw new ServiceError("That account no longer exists.");
  s.users[i] = { ...s.users[i], ...patch };
  return s.users[i];
}

export const record = (input: AuditInput<AccessAction>) => auditService.record<AccessAction>(input);

/* ── Links and labels ─────────────────────────────────────────────────── */

export interface Directory {
  teachers: Map<string, SeedFacts["teachers"][number]>;
}

export const lookups = (): Directory => ({ teachers: new Map(teacherFacts().map((t) => [t.id, t])) });

export function linksFor(user: User, lookup: Directory = lookups()): AccessLinks {
  const recordId = user.linkedRecord.id;
  if (user.linkedRecord.type === "teacher" && recordId) {
    const t = lookup.teachers.get(recordId);
    if (!t) return { ...NO_LINKS, recordId };
    // A co-class teacher shares the first class they teach.
    const holdsClassRole = user.roles.some((r) => r.roleId === "class-teacher");
    const classTeacherOf = t.classTeacherOf ? [t.classTeacherOf] : holdsClassRole ? t.sectionIds.slice(0, 1) : [];
    return { ...NO_LINKS, recordId, classTeacherOf, teachesSectionIds: [...new Set([...t.sectionIds, ...classTeacherOf])], subjectIds: t.subjectIds };
  }
  if (user.linkedRecord.type === "student" && recordId) {
    const s = studentRecord(recordId);
    return { ...NO_LINKS, recordId, studentId: recordId, childSectionIds: s ? [s.sectionId] : [] };
  }
  if (user.type === "parent") {
    const sections = user.childIds.map((id) => studentRecord(id)?.sectionId).filter((x): x is string => !!x);
    return { ...NO_LINKS, recordId, childIds: user.childIds, childSectionIds: [...new Set(sections)] };
  }
  return { ...NO_LINKS, recordId };
}

export function subjectOf(user: User, lookup?: Directory): AccessSubject {
  return { id: user.id, name: user.name, status: user.status, roles: user.roles, twoStepEnabled: user.twoStepEnabled, links: linksFor(user, lookup) };
}

export function rowOf(user: User, lookup: Directory): UserRow {
  const recordId = user.linkedRecord.id;
  let linkedLabel = "School administration";
  let sectionIds: string[] = [];
  if (user.type === "student") {
    const s = recordId ? studentRecord(recordId) : null;
    // A new admission has no roll number yet.
    linkedLabel = s ? `Class ${s.label}${s.roll ? ` · Roll ${s.roll}` : ""}` : "Left the school";
    sectionIds = s ? [s.sectionId] : [];
  } else if (user.type === "parent") {
    const kids = user.childIds.map(studentRecord).filter((x): x is StudentFact => !!x);
    linkedLabel = kids.length ? `Parent of ${kids.map((k) => `${k.name.split(" ")[0]} (${k.label})`).join(", ")}` : "No child enrolled";
    sectionIds = [...new Set(kids.map((k) => k.sectionId))];
  } else if (user.type === "teacher") {
    const t = recordId ? lookup.teachers.get(recordId) : null;
    linkedLabel = t ? `${departmentName(t.department as never)} Dept.` : "No teacher record";
    sectionIds = t ? t.sectionIds : [];
  } else if (user.type === "staff") {
    linkedLabel = (recordId && staffRecord(recordId)?.department) || "Office staff";
  }
  return { ...user, linkedLabel, sectionIds };
}

export const contactRole = (type: AccountType) => (type === "parent" ? "parents" : type === "student" ? "students" : type === "teacher" ? "teachers" : "staff");

/* ── Messages ─────────────────────────────────────────────────────────── */

/** Sends one SMS per account through the Communication service; returns how many had a phone. */
export function sms(users: User[], trigger: string, title: string, body: string, channel: "sms" | "email" = "sms"): number {
  const reachable = users.filter((u) => (channel === "sms" ? !!u.phone : !!u.email));
  toAccounts(
    reachable.map((u) => ({ contactId: u.contactId ?? u.id, name: u.name, phone: u.phone, email: u.email, role: contactRole(u.type) })),
    { source: "users", trigger, channels: [channel], title, body, label: reachable.length === 1 ? reachable[0].name : `${reachable.length} account holders` },
  );
  return reachable.length;
}

/** Saved changes to one account's sign-in details. */
function applyRecord(user: User): User {
  const r = accountRecord(user.id);
  if (!Object.keys(r).length) return user;
  return {
    ...user,
    ...(r.username && { username: r.username }),
    ...(r.email !== undefined && { email: r.email }),
    ...(r.phone !== undefined && { phone: r.phone }),
    ...(r.mustChangePassword !== undefined && { mustChangePassword: r.mustChangePassword }),
    ...(r.twoStep !== undefined && { twoStepEnabled: r.twoStep }),
    ...(r.disabled && { status: "deactivated" as const }),
  };
}

/** Login details never carry a password: only the username and where to sign in. */
export function sendLogins(users: User[], auto = false, channel: "sms" | "email" = "sms"): number {
  const origin = typeof window === "undefined" ? "https://schoolos.com.np" : window.location.origin;
  let sent = 0;
  // One message each: everyone's username is their own.
  for (const u of users) sent += sms([u], "Login details", "Your school login", loginMessage({ schoolName: schoolName(), username: u.username, loginUrl: loginUrl(origin) }), channel);
  const at = accessNow();
  for (const u of users) if (channel === "sms" ? u.phone : u.email) db().invites.push({ userId: u.id, sentAt: at, channel });
  if (sent && auto) record({ module: "users", action: "login-sent", item: sent === 1 ? `Login details sent to ${users.find((u) => u.phone)!.name}` : `Login details sent to ${sent} new accounts`, auto: true, rule: "Account created → login details sent by SMS", targets: users.filter((u) => u.phone).map((u) => u.id) });
  return sent;
}

/* ── Creating accounts ────────────────────────────────────────────────── */

export interface NewAccount {
  type: AccountType;
  name: string;
  phone: string | null;
  email?: string | null;
  recordId: string | null;
  childIds?: string[];
  roleIds: string[];
  username?: string;
  contactId?: string | null;
  source: User["createdBy"]["source"];
  rule?: string | null;
  requirePasswordChange: boolean;
  /** Students: for admission-number usernames. */
  admissionNo?: string | null;
}

const RECORD_TYPE = { admin: "none", teacher: "teacher", staff: "staff", student: "student", parent: "guardian" } as const;

export function addAccount(input: NewAccount): { user: User; credential: Credential } {
  const s = db();
  const school = currentSchoolId();
  const taken = globalUsernames();
  const username =
    input.username && !taken.has(input.username)
      ? input.username
      : generateUsername({ name: input.name, school: schoolLoginName(school), type: input.type, admissionNo: input.admissionNo, studentStyle: rules().studentUsernameStyle }, taken);
  const id = nextId("usr");
  const auto = input.source === "auto";
  const actor = getSession().user;
  const user: User = {
    id,
    type: input.type,
    name: input.name,
    username,
    phone: input.phone,
    email: input.email ?? null,
    avatar: null,
    status: "invited",
    linkedRecord: { type: input.recordId ? RECORD_TYPE[input.type] : "none", id: input.recordId },
    childIds: input.childIds ?? [],
    roles: input.roleIds.map((roleId) => ({ roleId, source: auto || input.source === "import" ? "auto" : "manual" })),
    twoStepEnabled: false,
    lastLoginAt: null,
    createdAt: accessNow(),
    createdBy: { source: input.source, by: auto ? "Automation" : actor.name, rule: input.rule ?? null },
    mustChangePassword: input.requirePasswordChange,
    failedAttempts: 0,
    lockedUntil: null,
    readOnlyUntil: null,
    contactId: input.contactId ?? input.recordId ?? id,
  };
  user.schoolId = school;
  s.users.push(user);
  record({ module: "users", action: "created", item: `Account created for ${user.name}`, after: "Not activated", auto, rule: input.rule, targets: [id] });
  const password = temporaryPassword(schoolName(), rules().password);
  setPassword(id, password, { temporary: true, mustChange: input.requirePasswordChange, at: accessNow() });
  return { user, credential: { userId: id, name: user.name, roleName: input.roleIds.map(roleName).join(", "), username, password, linkedLabel: rowOf(user, lookups()).linkedLabel, mustChangePassword: input.requirePasswordChange } };
}

/** A new account's credentials in the shape shown once on screen and on slips. */
export const issuedFrom = (c: Credential): IssuedCredential => ({
  accountId: c.userId, name: c.name, roleName: c.roleName, detail: c.linkedLabel, username: c.username, password: c.password, mustChangePassword: c.mustChangePassword,
});

/** New temporary passwords are about to be on someone's screen: a sensitive event. */
export function recordShownOnce(credentials: Credential[]) {
  if (!credentials.length) return;
  record({
    module: "users", action: "created", kind: "view-sensitive", targets: credentials.map((c) => c.userId),
    item: credentials.length === 1 ? `Temporary password for ${credentials[0].name} shown once` : `Temporary passwords for ${credentials.length} new accounts shown once`,
  });
}

export function deactivateAccount(user: User, options: { auto?: boolean; rule?: string; reason?: string } = {}): User {
  const s = db();
  s.sessions = s.sessions.filter((x) => x.userId !== user.id);
  const saved = saveUser(user.id, { status: "deactivated", lockedUntil: null });
  record({ module: "users", action: "deactivated", item: `${user.name}'s account deactivated${options.reason ? ` — ${options.reason}` : ""}`, before: user.status, after: "Deactivated", auto: options.auto, rule: options.rule, targets: [user.id] });
  return saved;
}

/** The parents-store guardian an account belongs to: the child's guardian with this number. */
function guardianIdFor(studentId: string, phone: string): string {
  const digits = phone.replace(/\D/g, "").slice(-10);
  const list = guardiansOfStudent(studentId);
  return (list.find((x) => x.guardian.phones.some((p) => p.number.endsWith(digits))) ?? list[0])?.guardian.id ?? `par-${studentId}`;
}

/** One parent account per phone number: link the child to it, or make one. */
export function linkGuardian(input: { studentId: string; name: string; phone: string; send: boolean }): { user: User; created: boolean; credential?: Credential } {
  const digits = (p: string | null) => (p ?? "").replace(/\D/g, "").slice(-10);
  const s = db();
  const existing = s.users.find((u) => u.type === "parent" && digits(u.phone) === digits(input.phone) && digits(input.phone).length === 10);
  if (existing) {
    if (existing.childIds.includes(input.studentId)) return { user: existing, created: false };
    const user = saveUser(existing.id, { childIds: [...existing.childIds, input.studentId], readOnlyUntil: null, status: existing.status === "deactivated" ? "active" : existing.status });
    const kid = studentRecord(input.studentId);
    record({ module: "users", action: "updated", item: `${kid?.name ?? "A child"} linked to ${user.name}'s parent account`, auto: true, rule: ACCOUNT_RULES.guardian, targets: [user.id] });
    return { user, created: false };
  }
  const { user, credential } = addAccount({ type: "parent", name: input.name, phone: input.phone, recordId: guardianIdFor(input.studentId, input.phone), childIds: [input.studentId], roleIds: ["parent"], source: "auto", rule: ACCOUNT_RULES.guardian, requirePasswordChange: rules().requirePasswordChange });
  if (input.send) sendLogins([user], true);
  return { user, created: true, credential };
}

/* ── Class teachers ───────────────────────────────────────────────────── */

/** Keeps the automatic Class Teacher role in step with the teacher records. */
export function syncClassTeachers() {
  const s = db();
  const holders = s.users.filter((u) => u.linkedRecord.type === "teacher" && u.status !== "deactivated");
  const wanted = new Set(teacherFacts().filter((t) => t.classTeacherOf && t.active).map((t) => t.id));
  const changes = classTeacherChanges(holders.map((u) => ({ userId: u.id, recordId: u.linkedRecord.id, roles: u.roles })), wanted);
  const lookup = lookups();
  for (const id of changes.add) {
    const u = requireUser(id);
    saveUser(id, { roles: [...u.roles, { roleId: "class-teacher", source: "auto" }] });
    const section = lookup.teachers.get(u.linkedRecord.id ?? "")?.classTeacherOf?.replace(/^c(\d+)-/, "$1");
    record({ module: "users", action: "role-added", item: `${u.name} is now Class Teacher${section ? ` of ${section}` : ""}`, after: "Class Teacher", auto: true, rule: ACCOUNT_RULES.classTeacher, targets: [id, "class-teacher"] });
  }
  for (const id of changes.remove) {
    const u = requireUser(id);
    saveUser(id, { roles: u.roles.filter((r) => r.roleId !== "class-teacher") });
    record({ module: "users", action: "role-removed", item: `${u.name} is no longer a Class Teacher`, before: "Class Teacher", auto: true, rule: ACCOUNT_RULES.classTeacher, targets: [id, "class-teacher"] });
  }
  return changes;
}

/* ── Daily rules ──────────────────────────────────────────────────────── */

export function runDailyAutomation(today = ACCESS_TODAY) {
  const s = db();
  const r = rules();
  for (const gone of expiredRoles(s.users, today)) {
    const u = requireUser(gone.userId);
    saveUser(u.id, { roles: u.roles.filter((a) => !(a.roleId === gone.roleId && a.validUntil === gone.validUntil)) });
    record({ module: "users", action: "role-removed", item: `${u.name}'s temporary ${roleName(gone.roleId)} role ended`, before: roleName(gone.roleId), auto: true, rule: ACCOUNT_RULES.roleExpired, targets: [u.id, gone.roleId] });
  }
  for (const soon of expiringRoles(s.users, today, r.expiryReminderDays)) {
    const key = `${soon.userId}|${soon.roleId}|${soon.validUntil}`;
    if (s.reminded.has(key)) continue;
    s.reminded.add(key);
    const u = requireUser(soon.userId);
    sms([u], "Temporary role ending", "Your temporary role ends soon", `Your ${roleName(soon.roleId)} access ends on ${soon.validUntil}.`);
    record({ module: "users", action: "reminded", item: `${u.name} reminded: ${roleName(soon.roleId)} ends on ${soon.validUntil}`, auto: true, rule: ACCOUNT_RULES.roleExpiring, targets: [u.id] });
  }
  const idle = inactiveAccounts(s.users, today, r.inactiveDays);
  for (const u of idle) saveUser(u.id, { status: "inactive" });
  if (idle.length) record({ module: "security", action: "flagged", item: `${idle.length} accounts flagged as inactive`, auto: true, rule: ACCOUNT_RULES.inactive, targets: idle.map((u) => u.id) });
  const waiting = notActivatedAccounts(s.users, today, r.activationReminderDays).filter((u) => !s.reminded.has(`${u.id}|activate`));
  if (waiting.length) {
    for (const u of waiting) s.reminded.add(`${u.id}|activate`);
    const sent = sms(waiting, "Activation reminder", "Activate your school account", `Your ${schoolName()} account isn't activated yet. Open the link in this message to set your password.`);
    if (sent) record({ module: "users", action: "reminded", item: `Activation reminder sent to ${sent} accounts`, auto: true, rule: ACCOUNT_RULES.notActivated, targets: waiting.map((u) => u.id) });
  }
}

/* ── Sign-ins ─────────────────────────────────────────────────────────── */

/** A lock ends by itself after its time. */
export function releaseExpiredLocks(now = accessNow()) {
  for (const u of db().users.filter((x) => x.status === "locked" && !!x.lockedUntil)) {
    if (isLockedOut(u, now)) continue;
    saveUser(u.id, { status: "active", failedAttempts: 0, lockedUntil: null });
    for (const alert of db().alerts) if (alert.userId === u.id && alert.kind === "failed-attempts") alert.resolved = true;
    record({ module: "security", action: "unlocked", item: `${u.name}'s lock ended`, before: "Locked", after: "Active", auto: true, rule: ACCOUNT_RULES.lockout, targets: [u.id] });
    resolveNotification({ module: "users", recordId: u.id, types: ["account-locked"], outcome: "Unlocked", by: "Automation" });
  }
}

/**
 * One sign-in attempt, as the server reports it: counts wrong passwords, locks
 * the account at the limit, and raises an alert for a new device or an
 * unusual hour. Returns whether the person got in.
 */
export function applySignIn(userId: string, attempt: { success: boolean; device: string; location: string; at?: string }): boolean {
  const s = db();
  const at = attempt.at ?? accessNow();
  releaseExpiredLocks(at);
  const user = requireUser(userId);
  const allowed = attempt.success && user.status !== "deactivated" && user.status !== "locked";
  s.events.push({ id: nextId("ev"), userId, at, success: allowed, reason: allowed ? null : attempt.success ? "Account can't sign in" : "Wrong password", device: attempt.device, location: attempt.location });
  const alert = (kind: SecurityAlert["kind"], title: string, detail: string, rule: string) => {
    s.alerts.push({ id: nextId("al"), kind, userId, title, detail, at, resolved: false });
    record({ module: "security", action: kind === "failed-attempts" ? "locked" : "flagged", item: title, auto: true, rule, targets: [userId] });
    if (kind === "failed-attempts") emitNotification("account-locked", { id: userId, auto: rule, at, data: { person: user.name, reason: detail } });
    if (kind === "new-device") emitNotification("new-device", { id: userId, member: attempt.device, auto: rule, at, to: { userIds: [userId] }, data: { device: attempt.device, place: attempt.location } });
  };
  if (!attempt.success) {
    if (user.status === "deactivated" || user.status === "locked") return false;
    const next = registerFailure(user, rules(), at);
    saveUser(userId, { failedAttempts: next.failedAttempts, lockedUntil: next.lockedUntil, ...(next.justLocked && { status: "locked" as const }) });
    if (next.justLocked) alert("failed-attempts", `${user.name}: ${next.failedAttempts} wrong passwords`, `Account locked for ${rules().lockoutMinutes} minutes`, ACCOUNT_RULES.lockout);
    return false;
  }
  if (!allowed) return false;
  const known = new Set(s.events.filter((e) => e.userId === userId && e.success && e.at < at).map((e) => e.device));
  const kind = signInAlert({ at, device: attempt.device }, known, rules(), user.type !== "student" && user.type !== "parent");
  saveUser(userId, { status: "active", failedAttempts: 0, lockedUntil: null, lastLoginAt: at });
  if (kind === "new-device") alert(kind, `${user.name} signed in on a new device`, `${attempt.device} · ${attempt.location}`, ACCOUNT_RULES.newDevice);
  else if (kind) alert(kind, `${user.name} signed in outside allowed hours`, `${at.slice(11, 16)} · ${attempt.location}`, ACCOUNT_RULES.outsideHours);
  return true;
}

/* ── Events from other modules ────────────────────────────────────────── */

export type AccessEvent =
  | { type: "student-admitted"; student: { id: string; name: string; sectionId: string; roll: number; guardianName: string; guardianPhone: string; admissionNo?: string } }
  | { type: "student-withdrawn"; studentId: string }
  | { type: "guardian-added"; studentId: string; name: string; phone: string }
  | { type: "teacher-added"; teacherId: string; send?: boolean }
  | { type: "teacher-exited"; teacherId: string }
  | { type: "class-teachers-changed" };

const hasAccount = (type: User["linkedRecord"]["type"], id: string) => db().users.find((u) => u.linkedRecord.type === type && u.linkedRecord.id === id) ?? null;

export function applyAccessEvent(event: AccessEvent) {
  const s = db();
  const r = rules();
  /** Accounts made now: their passwords are shown once to whoever added the record. */
  const made: Credential[] = [];
  const keep = (c?: Credential) => c && made.push(c);
  /** Parents who already had a login and just gained this child. */
  const joined: LinkedAccount[] = [];
  switch (event.type) {
    case "student-admitted": {
      const st = event.student;
      if (!studentRecord(st.id)) {
        s.newStudents.set(st.id, { id: st.id, name: st.name, sectionId: st.sectionId, roll: st.roll, label: st.sectionId.replace(/^c(\d+)-/, "$1"), guardianName: st.guardianName, secondParentName: "", guardianPhone: st.guardianPhone, admissionDate: ACCESS_TODAY, hasProfile: true });
      }
      if (!hasAccount("student", st.id)) {
        const { user, credential } = addAccount({ type: "student", name: st.name, phone: st.guardianPhone || null, recordId: st.id, admissionNo: st.admissionNo, roleIds: ["student"], source: "auto", rule: ACCOUNT_RULES.admitted, requirePasswordChange: r.requirePasswordChange });
        keep(credential);
        if (r.sendLoginBySms) sendLogins([user], true);
      }
      if (st.guardianPhone) {
        const link = linkGuardian({ studentId: st.id, name: st.guardianName || `Parent of ${st.name}`, phone: st.guardianPhone, send: r.sendLoginBySms });
        keep(link.credential);
        if (!link.created) joined.push({ accountId: link.user.id, name: link.user.name, username: link.user.username, children: [st.name] });
      }
      break;
    }
    case "guardian-added":
      s.missingPhones.delete(event.studentId);
      keep(linkGuardian({ studentId: event.studentId, name: event.name, phone: event.phone, send: r.sendLoginBySms }).credential);
      break;
    case "student-withdrawn": {
      const account = hasAccount("student", event.studentId);
      if (account && account.status !== "deactivated") deactivateAccount(account, { auto: true, rule: ACCOUNT_RULES.withdrawn });
      for (const parent of s.users.filter((u) => u.type === "parent" && u.childIds.includes(event.studentId))) {
        const stillEnrolled = parent.childIds.filter((id) => id !== event.studentId && hasAccount("student", id)?.status !== "deactivated");
        if (stillEnrolled.length) continue;
        const until = parentReadOnlyUntil(ACCESS_TODAY, r.parentReadOnlyDays);
        saveUser(parent.id, { readOnlyUntil: until });
        record({ module: "users", action: "updated", item: `${parent.name} keeps read-only access to past results until ${until}`, auto: true, rule: ACCOUNT_RULES.parentReadOnly, targets: [parent.id] });
      }
      break;
    }
    case "teacher-added": {
      const t = teacherFacts().find((x) => x.id === event.teacherId);
      if (t && !hasAccount("teacher", t.id)) {
        const { user, credential } = addAccount({ type: "teacher", name: t.name, phone: t.phone || null, email: t.email, recordId: t.id, roleIds: ["teacher"], source: "auto", rule: ACCOUNT_RULES.hired, requirePasswordChange: r.requirePasswordChange });
        keep(credential);
        if (r.sendLoginBySms && event.send !== false) sendLogins([user], true);
      }
      syncClassTeachers();
      break;
    }
    case "teacher-exited": {
      const account = hasAccount("teacher", event.teacherId);
      if (account && account.status !== "deactivated") deactivateAccount(account, { auto: true, rule: ACCOUNT_RULES.exited });
      syncClassTeachers();
      break;
    }
    case "class-teachers-changed":
      syncClassTeachers();
      break;
  }
  recordShownOnce(made);
  offerCredentials(made.map((c) => issuedFrom(c)), joined);
}

/** Backup and restore (Settings › Data & Backup). */
export const accessSnapshot = {
  read: () => db(),
  write(data: unknown) {
    store = data as AccessState;
    studentMemo = null;
  },
};
