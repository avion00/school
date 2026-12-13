/**
 * Users & Access: the API the screens use. Reads and writes go to the one
 * accounts store (services/accessStore); every change is written to the shared
 * audit log. The backend will replace these bodies and enforce the same rules.
 */
import { scopedService } from "@/services/tenantClient";
import { seedProfile, seedSection } from "@/mocks/schools";
import { effectiveAccess, isAssignmentLive } from "@/lib/access/evaluate";
import { MODULE_LABEL, MODULES, permissionLabel, type Permission } from "@/lib/access/permissions";
import { applyPermissionChange, canDeleteRole, canRenameRole, copyRole, validateRoleName, type Role } from "@/lib/access/roles";
import { SCOPE_LABEL, type FieldRules, type ScopeKind } from "@/lib/access/scope";
import { passwordRuleText, securityScore, type SecurityRules } from "@/lib/access/security";
import { enforceValue, readRule, type RuleLock } from "@/lib/settings/platform/enforce";
import { platformDef } from "@/lib/settings/platform/schema";
import { addDays, daysBetween, formatDate } from "@/lib/finance/calendar";
import { normalizePhone } from "@/lib/studentImport";
import { departmentName } from "@/lib/teachers";
import { demoFamily } from "@/mocks/access";
import { rngFor } from "@/mocks/students";
import { ACCESS_TODAY, accessNow, assertCan, currentSubject, getSession, setSessionRoles, setSessionRules } from "@/services/accessSession";
import { emitNotification } from "@/services/notify";
import {
  addAccount,
  allStudentRecords,
  applySignIn,
  db,
  findUser,
  guardianRecords,
  issuedFrom,
  recordShownOnce,
  linkGuardian,
  lookups,
  nextId,
  record,
  releaseExpiredLocks,
  requireUser,
  roleName,
  roles,
  rowOf,
  rules,
  saveUser,
  sendLogins,
  sms,
  staffRecord,
  studentPath,
  studentRecord,
  subjectOf,
  teacherFacts,
  type Directory,
} from "@/services/accessStore";
import { auditService } from "@/services/auditService";
import { ACCOUNT_RULES } from "@/services/automationService";
import { generateUsername, usernameProblem } from "@/lib/auth/username";
import { patchAccount } from "@/services/auth/accountStore";
import { contactProblem, newPasswords, renameAccount, sendDetails, setDisabled, signOutEverywhere, tellAccountHolder, unlockAccount } from "@/services/auth/credentials";
import { credentialIndex, globalUsernames, schoolLoginName } from "@/services/auth/directory";
import { isAvailable } from "@/lib/auth/accounts";
import { offerCredentials } from "@/services/auth/issued";
import { currentSchoolId } from "@/lib/tenancy/context";
import { mockRequest, ServiceError } from "@/services/source";
import type {
  AccessAction,
  AccountType,
  ActivityQuery,
  AlertView,
  AuditEntry,
  ImportUserField,
  ImportUserRow,
  LinkedPerson,
  NewUserInput,
  ProvisioningBatch,
  ProvisionOverview,
  ProvisionRow,
  ProvisionType,
  RecordOption,
  RoleMember,
  RoleSummary,
  SecurityOverview,
  SessionRow,
  SignInDay,
  User,
  UserDetail,
  UserList,
  UserListQuery,
  UserRoleView,
  UserRow,
  UserStats,
  UserTab,
  UserUpdate,
  ValidatedUserRow,
} from "@/types/access";
import { schoolName } from "@/services/branding";
import { classOptions } from "@/services/academicsStore";

const DELAY = [0, 0] as const;
const read = <T>(build: () => T, empty: T) =>
  mockRequest(
    () => {
      releaseExpiredLocks();
      return build();
    },
    empty,
    DELAY,
  );

/** A write: the change happens now, the answer arrives like a request's. Errors keep their message. */
async function write<T>(change: () => T): Promise<T> {
  try {
    const value = change();
    return await mockRequest(() => value, value, DELAY);
  } catch (e) {
    throw e instanceof ServiceError ? e : new ServiceError(e instanceof Error ? e.message : "That didn't work.");
  }
}

const TAB_TYPE: Record<UserTab, AccountType | null> = { all: null, teachers: "teacher", staff: "staff", students: "student", parents: "parent", admins: "admin" };
const NO_COUNTS: Record<UserTab, number> = { all: 0, teachers: 0, staff: 0, students: 0, parents: 0, admins: 0 };
const digits = (s: string) => s.replace(/\D/g, "");
const list = (names: string[]) => (names.length < 2 ? names[0] ?? "" : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const plural = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;

/* ── Users ────────────────────────────────────────────────────────────── */


/** Every row that passes the filters, tab aside. */
function filtered(q: Omit<UserListQuery, "tab">): UserRow[] {
  const lookup = lookups();
  const term = q.search?.trim().toLowerCase() ?? "";
  const phoneTerm = digits(term);
  const out: UserRow[] = [];
  for (const u of db().users) {
    if (q.status && u.status !== q.status) continue;
    if (q.role && !u.roles.some((r) => r.roleId === q.role)) continue;
    if (q.roleMember && !u.roles.some((r) => r.roleId === q.roleMember)) continue;
    if (term) {
      const hit =
        u.name.toLowerCase().includes(term) ||
        u.username.includes(term) ||
        !!u.email?.toLowerCase().includes(term) ||
        (phoneTerm.length >= 3 && digits(u.phone ?? "").includes(phoneTerm));
      if (!hit) continue;
    }
    const row = rowOf(u, lookup);
    if (q.classId && !row.sectionIds.some((s) => s.startsWith(`${q.classId}-`))) continue;
    out.push(row);
  }
  return out;
}

function listUsers(q: UserListQuery): UserList {
  assertCan("users.view");
  const rows = filtered(q);
  const counts = { ...NO_COUNTS, all: rows.length };
  const tabOf: Record<AccountType, UserTab> = { teacher: "teachers", staff: "staff", student: "students", parent: "parents", admin: "admins" };
  for (const r of rows) counts[tabOf[r.type]]++;
  // "Staff" also lists the office's admin accounts (Admins stays a tab of its own for links).
  counts.staff += counts.admins;
  const type = TAB_TYPE[q.tab];
  const order: AccountType[] = ["admin", "teacher", "staff", "student", "parent"];
  const shown = (type ? rows.filter((r) => r.type === type || (q.tab === "staff" && r.type === "admin")) : rows).sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  return { rows: shown, counts, classes: classOptions() };
}

function stats(): UserStats {
  const users = db().users;
  return {
    total: users.length,
    newThisMonth: users.filter((u) => u.createdAt.startsWith(ACCESS_TODAY.slice(0, 7))).length,
    activeToday: users.filter((u) => u.lastLoginAt?.startsWith(ACCESS_TODAY)).length,
    notActivated: users.filter((u) => u.status === "invited").length,
    inactive: users.filter((u) => u.status === "inactive").length,
    locked: users.filter((u) => u.status === "locked").length,
  };
}

/* ── User details ─────────────────────────────────────────────────────── */

const sectionShort = (id: string) => id.replace(/^c(\d+)-/, "$1");
const classesText = (ids: string[]) => (ids.length ? `Class ${list(ids.map(sectionShort))}` : "no class yet");

/** "Can see: Class 8A — students, attendance, exams & results; fees status only" */
function roleSummary(role: Role, user: User, lookup: Directory): string {
  const links = subjectOf(user, lookup).links;
  const viewable = MODULES.filter((m) => m !== "dashboard" && role.permissions.includes(`${m}.view` as Permission));
  if (!viewable.length) return "Can sign in; no modules yet.";
  const who = (kind: ScopeKind) => {
    switch (kind) {
      case "all":
        return "the whole school";
      case "own-class":
        return classesText(links.classTeacherOf);
      case "own-classes":
        return classesText(links.teachesSectionIds);
      case "own-subjects":
        return "their own subjects";
      case "own-record":
        return "their own record";
      case "own-children":
        return links.childIds.length ? list(links.childIds.map((id) => studentRecord(id)?.name.split(" ")[0] ?? "a child")) : "their children";
    }
  };
  const groups = new Map<string, string[]>();
  for (const m of viewable) {
    const key = who(role.scopes[m] ?? "all");
    groups.set(key, [...(groups.get(key) ?? []), MODULE_LABEL[m].toLowerCase()]);
  }
  const parts = [...groups].map(([scope, modules]) => `${scope} — ${modules.length > 5 ? `${modules.length} areas` : modules.join(", ")}`);
  const fees = role.fields.fees === "status" ? "; fees status only (no amounts)" : "";
  return `Can see: ${parts.join("; ")}${fees}`;
}

function roleViews(user: User, lookup: Directory): UserRoleView[] {
  return user.roles.flatMap((assignment) => {
    const role = roles().find((r) => r.id === assignment.roleId);
    if (!role) return [];
    return [{ assignment, role, summary: roleSummary(role, user, lookup), daysLeft: assignment.validUntil ? daysBetween(ACCESS_TODAY, assignment.validUntil) : null }];
  });
}

/** Sign-ins per day for one account: today's real events plus its recent habit. */
function loginDays(user: User, days: number): SignInDay[] {
  const events = db().events.filter((e) => e.userId === user.id);
  const last = user.lastLoginAt?.slice(0, 10) ?? "";
  const habit = user.type === "admin" || user.type === "teacher" ? 0.85 : user.type === "staff" ? 0.7 : 0.4;
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(ACCESS_TODAY, i - days + 1);
    const label = String(Number(date.slice(8, 10)));
    if (date === ACCESS_TODAY) return { date, label, success: events.filter((e) => e.success).length, failed: events.filter((e) => !e.success).length };
    const r = rngFor(`habit-${user.id}-${date}`);
    const used = !!last && date <= last && user.createdAt.slice(0, 10) <= date && user.status !== "invited";
    const success = used && (date === last || r() < habit) ? 1 + (r() < 0.25 ? 1 : 0) : 0;
    return { date, label, success, failed: used && r() < 0.05 ? 1 : 0 };
  });
}

function sessionsOf(userId: string) {
  return db()
    .sessions.filter((s) => s.userId === userId)
    .sort((a, b) => b.lastActive.localeCompare(a.lastActive));
}

function familyOf(user: User): LinkedPerson[] {
  if (user.type === "parent") {
    return user.childIds.flatMap((id) => {
      const s = studentRecord(id);
      return s ? [{ id, name: s.name, detail: `Class ${s.label} · Roll ${s.roll}`, to: studentPath(s) }] : [];
    });
  }
  if (user.type !== "student" || !user.linkedRecord.id) return [];
  const child = user.linkedRecord.id;
  return db()
    .users.filter((u) => u.type === "parent" && u.childIds.includes(child))
    .map((u) => ({ id: u.id, name: u.name, detail: u.phone ?? "No phone", to: `/users/${u.id}` }));
}

function recordLink(user: User): UserDetail["record"] {
  const id = user.linkedRecord.id;
  if (!id) return null;
  if (user.linkedRecord.type === "teacher") return teacherFacts().some((t) => t.id === id) ? { label: "Teacher record", to: `/teachers/${id}` } : null;
  if (user.linkedRecord.type === "student") {
    const s = studentRecord(id);
    return s ? { label: s.hasProfile ? "Student record" : `Class ${s.label} register`, to: studentPath(s) } : null;
  }
  if (user.linkedRecord.type === "staff") return staffRecord(id) ? { label: `Staff record · ${staffRecord(id)!.department}`, to: null } : null;
  return { label: "Guardian record", to: familyOf(user)[0]?.to ?? null };
}

const CREATED_AS: Record<AccountType, string> = { teacher: "added as teacher", staff: "added as staff", student: "admitted as a student", parent: "added as a guardian", admin: "set up" };

function createdLine(user: User): string {
  const on = formatDate(user.createdAt);
  const joined = user.linkedRecord.type === "teacher" ? teacherFacts().find((t) => t.id === user.linkedRecord.id)?.joinedOn : undefined;
  if (user.createdBy.source === "auto") return `Account created automatically when ${CREATED_AS[user.type]} · ${formatDate(joined ?? user.createdAt)}`;
  return `Account ${user.createdBy.source === "import" ? "imported" : "created"} by ${user.createdBy.by} · ${on}`;
}

function detail(id: string): UserDetail | null {
  assertCan("users.view");
  const user = findUser(id);
  if (!user) return null;
  const lookup = lookups();
  const row = rowOf(user, lookup);
  const access = effectiveAccess(subjectOf(user, lookup), { roles: roles(), now: ACCESS_TODAY });
  const views = roleViews(user, lookup);
  const main = views.find((v) => v.role.id === "class-teacher") ?? views[0];
  return {
    user: row,
    subtitle: [main?.role.name ?? "No role", row.linkedLabel].join(" · "),
    createdLine: createdLine(user),
    record: recordLink(user),
    roles: views,
    permissions: [...access.permissions],
    sessions: sessionsOf(id),
    logins: loginDays(user, 14),
    activity: [...new Map([...auditService.newest({ target: id }), ...auditService.newest({ actorId: id })].map((e) => [e.id, e])).values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8),
    family: familyOf(user),
    canDelete: !user.lastLoginAt,
  };
}

/* ── Account writes ───────────────────────────────────────────────────── */

const PHONE = /^(97|98)\d{8}$/;
const cleanPhone = (p: string) => digits(p).slice(-10);

function checkPhone(phone: string): string | null {
  return !phone || PHONE.test(cleanPhone(phone)) ? null : "Enter a 10-digit mobile number starting 97 or 98.";
}


/** Nobody may remove the last School Admin, or shut themselves out. */
function guardLastAdmin(ids: string[]) {
  const supers = db().users.filter((u) => u.status !== "deactivated" && u.roles.some((r) => r.roleId === "school-admin"));
  if (supers.length && supers.every((u) => ids.includes(u.id))) throw new ServiceError("Keep at least one School Admin account active.");
  if (ids.includes(getSession().user.id)) throw new ServiceError("You can't do this to your own account.");
}

/** Giving or taking School Admin needs a School Admin. */
function guardSuperRole(roleId: string) {
  if (roleId === "school-admin" && !getSession().user.roles.some((r) => r.roleId === "school-admin")) throw new ServiceError("Only a School Admin can change who is a School Admin.");
}

function update(id: string, patch: UserUpdate): UserRow {
  assertCan("users.edit");
  const user = requireUser(id);
  if (patch.name !== undefined && patch.name.trim().length < 3) throw new ServiceError("Enter the full name.");
  const { username, ...rest } = patch;
  if (username !== undefined && username !== user.username) {
    const problem = usernameProblem(username, globalUsernames(id));
    if (problem) throw new ServiceError(problem);
  }
  if (rest.phone) {
    const problem = checkPhone(rest.phone);
    if (problem) throw new ServiceError(problem);
  }
  const labels: Record<keyof typeof rest, string> = { name: "Name", phone: "Phone", email: "Email", twoStepEnabled: "2-step sign-in" };
  const show = (v: unknown) => (typeof v === "boolean" ? (v ? "On" : "Off") : (v as string) || "—");
  const changed = (Object.keys(rest) as (keyof typeof rest)[]).filter((k) => rest[k] !== undefined && rest[k] !== user[k]);
  if (changed.includes("email")) {
    const problem = contactProblem(id, { email: rest.email });
    if (problem) throw new ServiceError(problem);
  }
  const saved = saveUser(id, rest);
  patchAccount(id, {
    ...(changed.includes("email") && { email: saved.email }),
    ...(changed.includes("phone") && { phone: saved.phone }),
    ...(changed.includes("twoStepEnabled") && { twoStep: saved.twoStepEnabled }),
  });
  for (const k of changed) record({ module: "users", action: "updated", item: `${labels[k]} changed for ${saved.name}`, before: show(user[k]), after: show(saved[k]), targets: [id] });
  if (changed.includes("email") || changed.includes("phone")) tellAccountHolder(saved, "Your login phone or email was changed");
  return rowOf(username !== undefined ? renameAccount(id, username) : saved, lookups());
}

function deactivate(ids: string[]): number {
  assertCan("users.edit");
  guardLastAdmin(ids);
  const users = ids.map(requireUser).filter((u) => u.status !== "deactivated");
  for (const u of users) setDisabled(u.id, true);
  return users.length;
}

function reactivate(id: string) {
  assertCan("users.edit");
  return rowOf(setDisabled(id, false), lookups());
}

function remove(id: string) {
  assertCan("users.delete");
  guardLastAdmin([id]);
  const user = requireUser(id);
  if (user.lastLoginAt) throw new ServiceError("This account has been used, so it can only be deactivated.");
  const s = db();
  s.users = s.users.filter((u) => u.id !== id);
  record({ module: "users", action: "deleted", item: `Unused account deleted: ${user.name}`, targets: [id] });
}

/** New temporary passwords, queued to be shown once; the sign-in link goes by SMS. */
function resetPassword(ids: string[]): { reset: number; sent: number; skipped: number } {
  assertCan("users.edit");
  const credentials = newPasswords(ids, { send: false });
  const sent = credentials.length && rules().sendLoginBySms ? sendDetails(credentials.map((c) => c.accountId)).sent : 0;
  offerCredentials(credentials);
  return { reset: credentials.length, sent, skipped: ids.length - credentials.length };
}

function sendLoginDetails(ids: string[]): { sent: number; skipped: number } {
  assertCan("users.edit");
  return sendDetails(ids);
}

function sendActivationReminders(): number {
  assertCan("users.edit");
  const waiting = db().users.filter((u) => u.status === "invited");
  const sent = sms(waiting, "Activation reminder", "Activate your school account", `Your ${schoolName()} account isn't activated yet. Open the link in this message to set your password.`);
  record({ module: "users", action: "reminded", item: `Activation reminder sent to ${plural(sent, "account")}`, targets: waiting.map((u) => u.id) });
  return sent;
}

function signOutAll(id: string): number {
  assertCan("users.edit");
  return signOutEverywhere(id);
}

function signOutSession(sessionId: string) {
  assertCan("users.edit");
  const s = db();
  const session = s.sessions.find((x) => x.id === sessionId);
  if (!session) throw new ServiceError("That session has already ended.");
  const user = requireUser(session.userId);
  s.sessions = s.sessions.filter((x) => x.id !== sessionId);
  record({ module: "security", action: "signed-out", item: `${user.name} signed out on ${session.device}`, targets: [user.id] });
}

function unlock(id: string) {
  assertCan("users.edit");
  unlockAccount(id);
}

function addRole(userId: string, roleId: string, validUntil?: string | null) {
  assertCan("users.edit");
  guardSuperRole(roleId);
  const user = requireUser(userId);
  const role = roles().find((r) => r.id === roleId);
  if (!role) throw new ServiceError("That role no longer exists.");
  if (validUntil && validUntil < ACCESS_TODAY) throw new ServiceError("Choose a date from today onwards.");
  if (user.roles.some((r) => r.roleId === roleId && isAssignmentLive(r, ACCESS_TODAY))) throw new ServiceError(`${user.name} already has the ${role.name} role.`);
  saveUser(userId, { roles: [...user.roles.filter((r) => r.roleId !== roleId), { roleId, source: "manual", validUntil: validUntil || null }] });
  record({ module: "users", action: "role-added", item: `${role.name} role given to ${user.name}${validUntil ? ` until ${formatDate(validUntil)}` : ""}`, after: role.name, targets: [userId, roleId] });
  tellOfAccessChange([userId], `${role.name} role added${validUntil ? ` until ${formatDate(validUntil)}` : ""}`);
}

function tellOfAccessChange(userIds: string[], change: string) {
  emitNotification("permission-changed", { id: `access:${userIds.join()}:${change}`, to: { userIds }, data: { change, by: currentSubject().name } });
}

function removeRole(userId: string, roleId: string) {
  assertCan("users.edit");
  guardSuperRole(roleId);
  if (roleId === "school-admin") guardLastAdmin([userId]);
  const user = requireUser(userId);
  if (!user.roles.some((r) => r.roleId === roleId)) return;
  if (user.roles.length === 1) throw new ServiceError("An account needs at least one role. Add another first.");
  saveUser(userId, { roles: user.roles.filter((r) => r.roleId !== roleId) });
  record({ module: "users", action: "role-removed", item: `${roleName(roleId)} role removed from ${user.name}`, before: roleName(roleId), targets: [userId, roleId] });
  tellOfAccessChange([userId], `${roleName(roleId)} role removed`);
}

/** Bulk "Change role": the chosen role replaces the others. */
function changeRole(ids: string[], roleId: string): number {
  assertCan("users.edit");
  guardSuperRole(roleId);
  guardLastAdmin(ids);
  if (!roles().some((r) => r.id === roleId)) throw new ServiceError("That role no longer exists.");
  const users = ids.map(requireUser);
  for (const u of users) {
    const before = u.roles.map((r) => roleName(r.roleId)).join(", ");
    saveUser(u.id, { roles: [{ roleId, source: "manual" }] });
    record({ module: "users", action: "role-changed", item: `Role changed for ${u.name}`, before, after: roleName(roleId), targets: [u.id, roleId] });
  }
  return users.length;
}

function linkChild(parentId: string, studentId: string) {
  assertCan("users.edit");
  const parent = requireUser(parentId);
  const student = studentRecord(studentId);
  if (!student) throw new ServiceError("That student wasn't found.");
  if (parent.childIds.includes(studentId)) throw new ServiceError(`${student.name} is already linked.`);
  saveUser(parentId, { childIds: [...parent.childIds, studentId], readOnlyUntil: null });
  record({ module: "users", action: "updated", item: `${student.name} (${student.label}) linked to ${parent.name}`, after: student.name, targets: [parentId] });
}

function searchStudents(term: string): LinkedPerson[] {
  const t = term.trim().toLowerCase();
  if (t.length < 2) return [];
  const phone = digits(t);
  return allStudentRecords()
    .filter((s) => s.name.toLowerCase().includes(t) || (phone.length >= 4 && digits(s.guardianPhone).includes(phone)))
    .slice(0, 8)
    .map((s) => ({ id: s.id, name: s.name, detail: `Class ${s.label} · Roll ${s.roll} · ${s.guardianName}`, to: studentPath(s) }));
}

/* ── Roles ────────────────────────────────────────────────────────────── */

const countOf = (roleId: string) => db().users.filter((u) => u.status !== "deactivated" && u.roles.some((r) => r.roleId === roleId)).length;
const roleSummaries = (): RoleSummary[] => roles().map((role) => ({ role, users: countOf(role.id) }));

function requireRole(id: string): Role {
  const role = roles().find((r) => r.id === id);
  if (!role) throw new ServiceError("That role no longer exists.");
  return role;
}

/** Role definitions are replaced as a whole list, so every permission check notices. */
function saveRole(next: Role) {
  setSessionRoles(roles().map((r) => (r.id === next.id ? next : r)));
}

function createRole(input: { name: string; copyFrom: string; description: string }): Role {
  assertCan("users.create");
  db();
  const problem = validateRoleName(input.name, roles());
  if (problem) throw new ServiceError(problem);
  const source = requireRole(input.copyFrom);
  if (source.id === "school-admin") guardSuperRole(source.id);
  const role = copyRole(source, { id: nextId("role"), name: input.name, description: input.description });
  setSessionRoles([...roles(), role]);
  record({ module: "roles", action: "created", item: `Role “${role.name}” created from ${source.name}`, targets: [role.id] });
  return role;
}

function renameRole(id: string, name: string, description: string) {
  assertCan("users.edit");
  const role = requireRole(id);
  const check = canRenameRole(role);
  if (!check.ok) throw new ServiceError(check.reason);
  const problem = validateRoleName(name, roles(), id);
  if (problem) throw new ServiceError(problem);
  saveRole({ ...role, name: name.trim(), plural: name.trim(), description: description.trim() || role.description });
  record({ module: "roles", action: "updated", item: `Role renamed to “${name.trim()}”`, before: role.name, after: name.trim(), targets: [id] });
}

function deleteRole(id: string, reassignTo: string) {
  assertCan("users.delete");
  const role = requireRole(id);
  const check = canDeleteRole(role);
  if (!check.ok) throw new ServiceError(check.reason);
  const target = requireRole(reassignTo);
  if (target.id === id) throw new ServiceError("Choose a different role for its users.");
  guardSuperRole(target.id);
  const members = db().users.filter((u) => u.roles.some((r) => r.roleId === id));
  for (const u of members) {
    const rest = u.roles.filter((r) => r.roleId !== id);
    saveUser(u.id, { roles: rest.some((r) => r.roleId === target.id) ? rest : [...rest, { roleId: target.id, source: "manual" }] });
  }
  setSessionRoles(roles().filter((r) => r.id !== id));
  record({ module: "roles", action: "deleted", item: `Role “${role.name}” deleted; ${plural(members.length, "user")} moved to ${target.name}`, before: role.name, after: target.name, targets: [id, target.id] });
}

/** "Teachers will now be able to: Export reports" */
export function describeRoleChange(role: Role, next: Permission[]): string[] {
  const added = next.filter((p) => !role.permissions.includes(p)).map(permissionLabel);
  const removed = role.permissions.filter((p) => !next.includes(p)).map(permissionLabel);
  return [
    ...(added.length ? [`${role.plural} will now be able to: ${list(added)}`] : []),
    ...(removed.length ? [`${role.plural} will no longer be able to: ${list(removed)}`] : []),
  ];
}

function updatePermissions(id: string, permissions: Permission[]) {
  assertCan("users.edit");
  guardSuperRole(id);
  const role = requireRole(id);
  const next = applyPermissionChange(role, permissions);
  const changes = describeRoleChange(role, next);
  if (!changes.length) return 0;
  saveRole({ ...role, permissions: next });
  for (const item of changes) record({ module: "roles", action: "permissions-changed", item, before: plural(role.permissions.length, "permission"), after: plural(next.length, "permission"), targets: [id] });
  tellOfAccessChange(db().users.filter((u) => u.roles.some((r) => r.roleId === id)).map((u) => u.id), changes[0]);
  return countOf(id);
}

function updateScope(id: string, scopes: Role["scopes"], fields: FieldRules) {
  assertCan("users.edit");
  guardSuperRole(id);
  const role = requireRole(id);
  if (role.id === "school-admin") throw new ServiceError("School Admins always see everything.");
  const changes: [string, string, string][] = [];
  for (const m of MODULES) {
    const before = role.scopes[m] ?? "all";
    const after = scopes[m] ?? "all";
    if (before !== after) changes.push([`${MODULE_LABEL[m]} data`, SCOPE_LABEL[before], SCOPE_LABEL[after]]);
  }
  const show = { studentPhones: (v: boolean) => (v ? "Shown" : "Hidden") };
  if (role.fields.studentPhones !== fields.studentPhones) changes.push(["Students' phone numbers", show.studentPhones(role.fields.studentPhones), show.studentPhones(fields.studentPhones)]);
  const fee = { amounts: "Amounts", status: "Status only", hidden: "Hidden" } as const;
  if (role.fields.fees !== fields.fees) changes.push(["Fees", fee[role.fields.fees], fee[fields.fees]]);
  const marks = { all: "All subjects", "own-subjects": "Own subjects" } as const;
  if (role.fields.marks !== fields.marks) changes.push(["Marks", marks[role.fields.marks], marks[fields.marks]]);
  if (!changes.length) return 0;
  saveRole({ ...role, scopes: { ...scopes }, fields: { ...fields } });
  for (const [what, before, after] of changes) record({ module: "roles", action: "updated", item: `${role.plural}: ${what} changed`, before, after, targets: [id] });
  return countOf(id);
}

function members(roleId: string, search: string): RoleMember[] {
  assertCan("users.view");
  return filtered({ roleMember: roleId, search }).map((user) => ({ user, assignment: user.roles.find((r) => r.roleId === roleId)! }));
}

/** Accounts that could be given a role. */
function candidates(roleId: string, search: string): UserRow[] {
  if (search.trim().length < 2) return [];
  return filtered({ search })
    .filter((u) => u.status !== "deactivated" && !u.roles.some((r) => r.roleId === roleId))
    .slice(0, 12);
}

/* ── Adding accounts ──────────────────────────────────────────────────── */

const ROLE_FOR: Record<AccountType, string> = { admin: "principal", teacher: "teacher", staff: "staff", student: "student", parent: "parent" };

interface Waiting {
  type: ProvisionType;
  recordId: string;
  name: string;
  phone: string | null;
  email: string | null;
  childIds: string[];
  linkedLabel: string;
  fixTo: string | null;
  contactId: string;
  admissionNo?: string;
}

/** Records in the school's modules that have no account yet. */
function waiting(linkSiblings: boolean): Waiting[] {
  const s = db();
  const linked = new Set(s.users.map((u) => `${u.linkedRecord.type}:${u.linkedRecord.id}`));
  const parentPhones = new Set(s.users.filter((u) => u.type === "parent" && u.phone).map((u) => cleanPhone(u.phone!)));
  const childWithParent = new Set(s.users.filter((u) => u.type === "parent").flatMap((u) => u.childIds));
  const phoneOf = (id: string, phone: string | null) => (s.missingPhones.has(id) ? null : phone || null);
  const out: Waiting[] = [];
  for (const st of allStudentRecords()) {
    if (linked.has(`student:${st.id}`)) continue;
    out.push({ type: "student", recordId: st.id, name: st.name, phone: phoneOf(st.id, st.guardianPhone), email: null, childIds: [], linkedLabel: `Class ${st.label} · Roll ${st.roll}`, fixTo: studentPath(st), contactId: st.id, admissionNo: st.admissionNo });
  }
  for (const g of guardianRecords()) {
    if (linked.has(`guardian:${g.id}`) || g.studentIds.every((id) => childWithParent.has(id))) continue;
    if (g.phone && parentPhones.has(cleanPhone(g.phone))) continue;
    const kids = g.studentIds.map(studentRecord).filter((k): k is NonNullable<typeof k> => !!k);
    const groups = linkSiblings ? [kids] : kids.map((k) => [k]);
    for (const [i, group] of groups.entries()) {
      out.push({ type: "parent", recordId: i ? `${g.id}~${group[0].id}` : g.id, name: g.name, phone: phoneOf(g.id, g.phone), email: g.email, childIds: group.map((k) => k.id), linkedLabel: `Parent of ${group.map((k) => `${k.name.split(" ")[0]} (${k.label})`).join(", ")}`, fixTo: group[0] ? studentPath(group[0]) : null, contactId: g.id });
    }
  }
  for (const t of teacherFacts()) {
    if (!t.active || linked.has(`teacher:${t.id}`)) continue;
    out.push({ type: "teacher", recordId: t.id, name: t.name, phone: phoneOf(t.id, t.phone), email: t.email, childIds: [], linkedLabel: `${departmentName(t.department as never)} Dept.`, fixTo: `/teachers/${t.id}/edit`, contactId: t.id });
  }
  for (const m of s.staff) {
    if (!m.active || linked.has(`staff:${m.id}`)) continue;
    out.push({ type: "staff", recordId: m.id, name: m.name, phone: phoneOf(m.id, m.phone), email: m.email, childIds: [], linkedLabel: m.department, fixTo: null, contactId: m.id });
  }
  return out;
}

function previewRows(items: Waiting[]): ProvisionRow[] {
  const taken = globalUsernames();
  const school = schoolLoginName(currentSchoolId());
  return items.map((w) => {
    const username = generateUsername({ name: w.name, type: w.type, school, admissionNo: w.admissionNo, studentStyle: rules().studentUsernameStyle }, taken);
    taken.add(username);
    return { id: `${w.type}:${w.recordId}`, type: w.type, name: w.name, roleId: ROLE_FOR[w.type], username, linkedLabel: w.linkedLabel, phone: w.phone, status: w.phone ? "ready" : "missing-phone", fixTo: w.fixTo };
  });
}

function provisionOverview(linkSiblings: boolean): ProvisionOverview {
  assertCan("users.create");
  const rows = previewRows(waiting(linkSiblings));
  const counts = { student: 0, parent: 0, teacher: 0, staff: 0 };
  for (const r of rows) counts[r.type]++;
  return { counts, rows };
}

const emptyBatch = (): ProvisioningBatch => ({ id: nextId("batch"), createdAt: accessNow(), created: 0, linkedToExisting: 0, byType: {}, skipped: 0, smsSent: 0, credentials: [] });

function finishBatch(batch: ProvisioningBatch, users: User[], send: boolean, how: string): ProvisioningBatch {
  batch.created = users.length;
  recordShownOnce(batch.credentials);
  batch.smsSent = send ? sendLogins(users) : 0;
  if (users.length > 1) record({ module: "users", action: "created", item: `${how}: ${plural(users.length, "account")} created`, targets: users.map((u) => u.id) });
  return batch;
}

function createBatch(input: { types: ProvisionType[]; sendSms: boolean; requirePasswordChange: boolean; linkSiblings: boolean }): ProvisioningBatch {
  assertCan("users.create");
  const items = waiting(input.linkSiblings).filter((w) => input.types.includes(w.type));
  if (!items.length) throw new ServiceError("There is nobody left to create accounts for.");
  const batch = emptyBatch();
  const users: User[] = [];
  for (const w of items) {
    const { user, credential } = addAccount({ admissionNo: w.admissionNo, type: w.type, name: w.name, phone: w.phone, email: w.email, recordId: w.recordId, childIds: w.childIds, roleIds: [ROLE_FOR[w.type]], source: "auto", rule: w.type === "parent" ? ACCOUNT_RULES.guardian : w.type === "student" ? ACCOUNT_RULES.admitted : ACCOUNT_RULES.hired, requirePasswordChange: input.requirePasswordChange, contactId: w.contactId });
    users.push(user);
    batch.credentials.push(credential);
    batch.byType[w.type] = (batch.byType[w.type] ?? 0) + 1;
  }
  return finishBatch(batch, users, input.sendSms, "From school records");
}

function recordOptions(type: AccountType, search: string): RecordOption[] {
  assertCan("users.create");
  if (type === "admin") return [];
  const term = search.trim().toLowerCase();
  const withAccount = new Set(db().users.filter((u) => u.linkedRecord.type !== "none").map((u) => u.linkedRecord.id));
  const open = waiting(true).filter((w) => w.type === type);
  const options: RecordOption[] = open.map((w) => ({ id: w.recordId, name: w.name, detail: w.linkedLabel, phone: w.phone, email: w.email, suggestedRoleIds: [ROLE_FOR[type]], hasAccount: false }));
  // Records that already have an account are listed (greyed) so nobody adds a second one.
  const existing =
    type === "teacher"
      ? teacherFacts().map((t) => ({ id: t.id, name: t.name, detail: `${departmentName(t.department as never)} Dept.`, phone: t.phone, email: t.email }))
      : type === "staff"
        ? db().staff.map((m) => ({ id: m.id, name: m.name, detail: m.department, phone: m.phone, email: m.email }))
        : type === "student"
          ? (term.length >= 2 ? allStudentRecords() : []).map((s) => ({ id: s.id, name: s.name, detail: `Class ${s.label} · Roll ${s.roll}`, phone: s.guardianPhone, email: null }))
          : (term.length >= 2 ? guardianRecords() : []).map((g) => ({ id: g.id, name: g.name, detail: g.phone ?? "No phone", phone: g.phone, email: g.email }));
  const classTeachers = new Set(teacherFacts().filter((t) => t.classTeacherOf).map((t) => t.id));
  for (const option of options) if (classTeachers.has(option.id)) option.suggestedRoleIds = ["teacher", "class-teacher"];
  const all = [...options, ...existing.filter((e) => withAccount.has(e.id)).map((e) => ({ ...e, suggestedRoleIds: [ROLE_FOR[type]], hasAccount: true }))];
  return all.filter((o) => !term || o.name.toLowerCase().includes(term) || o.detail.toLowerCase().includes(term)).slice(0, 40);
}

function suggestUsername(name: string, type: AccountType, recordId?: string | null) {
  if (!name.trim()) return "";
  const admissionNo = type === "student" && recordId ? studentRecord(recordId)?.admissionNo : null;
  return generateUsername({ name, type, school: schoolLoginName(currentSchoolId()), admissionNo, studentStyle: rules().studentUsernameStyle }, globalUsernames());
}

function createUser(input: NewUserInput): ProvisioningBatch {
  assertCan("users.create");
  if (input.name.trim().length < 3) throw new ServiceError("Enter the full name.");
  const bad = usernameProblem(input.username, globalUsernames()) ?? checkPhone(input.phone) ?? contactProblem("", { email: input.email.trim() });
  if (bad) throw new ServiceError(bad);
  if (!input.roleIds.length) throw new ServiceError("Choose at least one role.");
  input.roleIds.forEach(guardSuperRole);
  if (input.type !== "admin" && !input.recordId) throw new ServiceError("Choose the school record to link.");
  const match = input.recordId ? waiting(true).find((w) => w.type === input.type && w.recordId === input.recordId) : undefined;
  if (input.recordId && !match) throw new ServiceError("That record already has an account.");
  const batch = emptyBatch();
  const { user, credential } = addAccount({ admissionNo: match?.admissionNo, type: input.type, name: input.name.trim(), username: input.username, phone: input.phone ? cleanPhone(input.phone) : null, email: input.email.trim() || null, recordId: input.recordId, childIds: match?.childIds, roleIds: input.roleIds, source: "manual", requirePasswordChange: input.requirePasswordChange, contactId: match?.contactId });
  batch.credentials.push(credential);
  batch.byType[input.type] = 1;
  return finishBatch(batch, [user], input.sendLogin, "One user");
}

/* ── Import ───────────────────────────────────────────────────────────── */

const TYPE_WORDS: Record<string, AccountType> = { teacher: "teacher", staff: "staff", student: "student", parent: "parent", guardian: "parent", admin: "admin" };

function validateImport(rows: ImportUserRow[]): ValidatedUserRow[] {
  const users = db().users;
  const taken = globalUsernames();
  const index = credentialIndex();
  const emails = new Set<string>();
  const phones = new Set(users.filter((u) => u.phone && u.type !== "student").map((u) => `${u.type}:${cleanPhone(u.phone!)}`));
  const inFile = new Set<string>();
  return rows.map((row) => {
    const v = row.values;
    const errors: ValidatedUserRow["errors"] = [];
    const add = (field: ImportUserField, message: string) => errors.push({ field, message });
    const type = TYPE_WORDS[v.type.trim().toLowerCase()];
    if (v.name.trim().length < 3) add("name", "Enter the full name.");
    if (!type) add("type", "Use teacher, staff, student, parent or admin.");
    const phone = v.phone.trim() ? normalizePhone(v.phone) : null;
    if (!v.phone.trim()) add("phone", "A phone number is needed to send the login.");
    else if (!phone || !PHONE.test(cleanPhone(phone))) add("phone", "Not a 10-digit mobile number.");
    else if (type && type !== "student") {
      const key = `${type}:${cleanPhone(phone)}`;
      if (phones.has(key) || inFile.has(key)) add("phone", `Another ${type} account already uses this number.`);
      inFile.add(key);
    }
    const email = v.email.trim().toLowerCase();
    if (email && !/^\S+@\S+\.\S+$/.test(email)) add("email", "That email address looks wrong.");
    else if (email) {
      if (emails.has(email) || !isAvailable(index, "email", email)) add("email", "Another account uses this email address.");
      emails.add(email);
    }
    if (v.role.trim() && !roles().some((r) => r.name.toLowerCase() === v.role.trim().toLowerCase())) add("role", "There is no role with this name.");
    else if (v.role.trim().toLowerCase() === "School Admin") add("role", "School Admins can't be imported.");
    const username = v.username.trim().toLowerCase();
    if (username) {
      const problem = usernameProblem(username, taken);
      if (problem) add("username", problem);
      taken.add(username);
    }
    return { ...row, errors };
  });
}

function importUsers(input: { rows: ImportUserRow[]; sendSms: boolean }): ProvisioningBatch {
  assertCan("users.create");
  const checked = validateImport(input.rows);
  const good = checked.filter((r) => !r.errors.length);
  if (!good.length) throw new ServiceError("No row is ready to import.");
  const batch = emptyBatch();
  batch.skipped = checked.length - good.length;
  const users = good.map((row) => {
    const v = row.values;
    const type = TYPE_WORDS[v.type.trim().toLowerCase()];
    const role = roles().find((r) => r.name.toLowerCase() === v.role.trim().toLowerCase());
    const { user, credential } = addAccount({ type, name: v.name.trim(), username: v.username.trim().toLowerCase() || undefined, phone: cleanPhone(v.phone), email: v.email.trim() || null, recordId: null, roleIds: [role?.id ?? ROLE_FOR[type]], source: "import", requirePasswordChange: rules().requirePasswordChange });
    batch.credentials.push(credential);
    batch.byType[type] = (batch.byType[type] ?? 0) + 1;
    return user;
  });
  return finishBatch(batch, users, input.sendSms, "File import");
}

/* ── Security ─────────────────────────────────────────────────────────── */

function overview(days: number): SecurityOverview {
  assertCan("users.view");
  const s = db();
  const today = s.events.filter((e) => e.at.startsWith(ACCESS_TODAY));
  const failed = today.filter((e) => !e.success);
  const success = today.length - failed.length;
  const admins = s.users.filter((u) => u.type === "admin" && u.status !== "deactivated");
  const locked = s.users.filter((u) => u.status === "locked").length;
  const result = securityScore({
    admins: admins.length,
    adminsWithTwoStep: admins.filter((u) => u.twoStepEnabled).length,
    lockedAccounts: locked,
    failedToday: failed.length,
    inactiveAccounts: s.users.filter((u) => u.status === "inactive").length,
    rules: rules(),
  });
  const todayDay: SignInDay = { date: ACCESS_TODAY, label: "Wed", success, failed: failed.length };
  return { ...result, loginsToday: success, failedToday: failed.length, failedAccounts: new Set(failed.map((e) => e.userId)).size, locked, days: [...s.history, todayDay].slice(-days) };
}

function alerts(): AlertView[] {
  assertCan("users.view");
  return db()
    .alerts.filter((a) => !a.resolved)
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((a) => ({ ...a, userName: a.userId ? findUser(a.userId)?.name ?? null : null }));
}

/** Unlock · Check · Review: what each alert's button does. */
function resolveAlert(id: string) {
  assertCan("users.edit");
  const alert = db().alerts.find((a) => a.id === id);
  if (!alert) throw new ServiceError("That alert is no longer there.");
  if (alert.kind === "failed-attempts" && alert.userId && findUser(alert.userId)?.status === "locked") unlock(alert.userId);
  else record({ module: "security", action: "alert-cleared", item: `Alert checked: ${alert.title}`, targets: alert.userId ? [alert.userId] : [] });
  alert.resolved = true;
}

function sessions(): SessionRow[] {
  assertCan("users.view");
  const byId = new Map(db().users.map((u) => [u.id, u]));
  return [...db().sessions]
    .sort((a, b) => b.lastActive.localeCompare(a.lastActive))
    .map((s) => {
      const u = byId.get(s.userId);
      return { ...s, userName: u?.name ?? "Deleted account", username: u?.username ?? "", roleId: u?.roles[0]?.roleId ?? null };
    });
}

const RULE_TEXT: [keyof SecurityRules, string, (r: SecurityRules) => string][] = [
  ["twoStepForSensitive", "2-step for sensitive actions", (r) => (r.twoStepForSensitive ? "On" : "Off")],
  ["twoStepRoles", "Roles that must use 2-step", (r) => r.twoStepRoles.map(roleName).join(", ") || "None"],
  ["lockoutAttempts", "Wrong passwords before lock", (r) => String(r.lockoutAttempts)],
  ["lockoutMinutes", "Lock length", (r) => `${r.lockoutMinutes} minutes`],
  ["password", "Password rule", (r) => passwordRuleText(r.password)],
  ["sessionTimeoutMinutes", "Sign-out after inactivity", (r) => `${r.sessionTimeoutMinutes} minutes`],
  ["staffHours", "Staff sign-in hours", (r) => (r.staffHours.enabled ? `${r.staffHours.from} – ${r.staffHours.to}` : "Any time")],
  ["inactiveDays", "Inactive after", (r) => `${r.inactiveDays} days`],
  ["activationReminderDays", "Activation reminder after", (r) => `${r.activationReminderDays} days`],
  ["expiryReminderDays", "Temporary role reminder", (r) => `${r.expiryReminderDays} days before`],
  ["parentReadOnlyDays", "Parent read-only access", (r) => `${r.parentReadOnlyDays} days`],
  ["sendLoginBySms", "Send login details by SMS", (r) => (r.sendLoginBySms ? "On" : "Off")],
  ["requirePasswordChange", "Ask to change password on first login", (r) => (r.requirePasswordChange ? "On" : "Off")],
  ["studentUsernameStyle", "Student username style", (r) => (r.studentUsernameStyle === "admission" ? "Admission number" : "Name")],
];

export function rulesProblem(r: SecurityRules): string | null {
  const between = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
  if (!between(r.lockoutAttempts, 3, 10)) return "Lock after 3 to 10 wrong passwords.";
  if (!between(r.lockoutMinutes, 1, 1440)) return "The lock can last 1 minute to 24 hours.";
  if (!between(r.password.minLength, 6, 32)) return "Passwords need 6 to 32 characters.";
  if (!between(r.sessionTimeoutMinutes, 5, 480)) return "Sign people out after 5 to 480 minutes.";
  if (!between(r.inactiveDays, 14, 365)) return "The inactive period is 14 to 365 days.";
  if (r.staffHours.enabled && r.staffHours.from === r.staffHours.to) return "The sign-in hours need a start and a different end.";
  return null;
}

const ruleOf = (lock: RuleLock) => platformDef(lock.key).schoolRule!;

function saveRules(next: SecurityRules) {
  assertCan("users.edit");
  db();
  const problem = rulesProblem(next);
  if (problem) throw new ServiceError(problem);
  const weaker = Object.values(getSession().ruleLocks ?? {}).find((lock) => enforceValue(lock.kind, lock.value, readRule(next, ruleOf(lock))).clamped);
  if (weaker) throw new ServiceError(`${weaker.note}: your school can be stricter, not weaker.`);
  const before = rules();
  const changed = RULE_TEXT.filter(([, , show]) => show(before) !== show(next));
  setSessionRules(structuredClone(next));
  for (const [, label, show] of changed) record({ module: "security", action: "rules-changed", item: label, before: show(before), after: show(next) });
  return changed.length;
}

function activity(q: ActivityQuery): { rows: AuditEntry<AccessAction>[]; total: number } {
  assertCan("users.view");
  db();
  const all = auditService.newest({
    modules: q.module === "all" ? ["users", "roles", "security"] : [q.module],
    search: q.search,
    action: q.action || undefined,
    since: q.days ? addDays(ACCESS_TODAY, 1 - q.days) : undefined,
  }) as AuditEntry<AccessAction>[];
  return { rows: all.slice((q.page - 1) * q.pageSize, q.page * q.pageSize), total: all.length };
}

/* ── Demo users (dev panel) ───────────────────────────────────────────── */

export interface DemoUser {
  key: "school-admin" | "principal" | "accountant" | "class-teacher" | "teacher" | "parent";
  label: string;
  userId: string;
}

export function demoUsers(): DemoUser[] {
  const users = db().users;
  const lookup = lookups();
  const school = seedProfile();
  const mainSection = seedSection("c8-A");
  const classTeacher = users.find((u) => u.linkedRecord.type === "teacher" && lookup.teachers.get(u.linkedRecord.id ?? "")?.classTeacherOf === mainSection);
  // Access granted on request doesn't make this a different demo person.
  const teacher = users.find((u) => u.type === "teacher" && u.status === "active" && u.roles.filter((r) => !r.roleId.startsWith("access-")).length === 1);
  const family = demoFamily(guardianRecords(), new Map(allStudentRecords().map((s) => [s.id, s])));
  const parent = users.find((u) => u.linkedRecord.id === family?.id);
  const entries: [DemoUser["key"], string, string | undefined][] = [
    ["school-admin", "School Admin", school.principal.id],
    ["principal", "Principal", school.pinned ? "u-principal-2" : `u-${school.tag}-principal-2`],
    ["accountant", "Accountant", school.pinned ? "u-accountant-anita" : school.accountant.id],
    ["class-teacher", `Class Teacher ${mainSection.slice(1).replace("-", "")}`, classTeacher?.id],
    ["teacher", "Teacher", teacher?.id],
    ["parent", "Parent", parent?.id],
  ];
  return entries.flatMap(([key, label, userId]) => (userId ? [{ key, label, userId }] : []));
}

/* ── Public API ───────────────────────────────────────────────────────── */

export const accessService = scopedService({
  // Users
  getUsers: (q: UserListQuery) => read(() => listUsers(q), { rows: [], counts: NO_COUNTS, classes: [] }),
  getStats: () => read<UserStats | null>(stats, null),
  getUser: (id: string) => read(() => detail(id), null),
  /** Who "view as" and the dev panel act as. */
  getSubject: (id: string) => Promise.resolve(subjectOf(requireUser(id))),
  startViewAs: (id: string) =>
    write(() => {
      assertCan("users.edit");
      const user = requireUser(id);
      record({ module: "security", action: "viewed-as", item: `Viewed the app as ${user.name}`, targets: [id] });
      return subjectOf(user);
    }),
  updateUser: (id: string, patch: UserUpdate) => write(() => update(id, patch)),
  deactivate: (ids: string[]) => write(() => deactivate(ids)),
  reactivate: (id: string) => write(() => reactivate(id)),
  deleteUser: (id: string) => write(() => remove(id)),
  resetPassword: (ids: string[]) => write(() => resetPassword(ids)),
  sendLoginDetails: (ids: string[]) => write(() => sendLoginDetails(ids)),
  sendActivationReminders: () => write(sendActivationReminders),
  signOutAll: (id: string) => write(() => signOutAll(id)),
  signOutSession: (sessionId: string) => write(() => signOutSession(sessionId)),
  unlock: (id: string) => write(() => unlock(id)),
  addRole: (userId: string, roleId: string, validUntil?: string | null) => write(() => addRole(userId, roleId, validUntil)),
  removeRole: (userId: string, roleId: string) => write(() => removeRole(userId, roleId)),
  changeRole: (ids: string[], roleId: string) => write(() => changeRole(ids, roleId)),
  linkChild: (parentId: string, studentId: string) => write(() => linkChild(parentId, studentId)),
  addGuardian: (studentId: string, name: string, phone: string) =>
    write(() => {
      const linked = linkGuardian({ studentId, name, phone, send: rules().sendLoginBySms });
      if (linked.credential) {
        recordShownOnce([linked.credential]);
        offerCredentials([issuedFrom(linked.credential)]);
      }
      return linked;
    }),
  searchStudents: (term: string) => read(() => searchStudents(term), []),
  recordExport: (what: string) => write(() => void record({ module: "users", action: "exported", item: what })),

  // Roles
  getRoles: () => read(roleSummaries, []),
  getRole: (id: string) => read(() => roleSummaries().find((r) => r.role.id === id) ?? null, null),
  createRole: (input: { name: string; copyFrom: string; description: string }) => write(() => createRole(input)),
  renameRole: (id: string, name: string, description: string) => write(() => renameRole(id, name, description)),
  deleteRole: (id: string, reassignTo: string) => write(() => deleteRole(id, reassignTo)),
  updatePermissions: (id: string, permissions: Permission[]) => write(() => updatePermissions(id, permissions)),
  updateScope: (id: string, scopes: Role["scopes"], fields: FieldRules) => write(() => updateScope(id, scopes, fields)),
  getRoleMembers: (id: string, search: string) => read(() => members(id, search), []),
  getRoleCandidates: (id: string, search: string) => read(() => candidates(id, search), []),
  getRoleHistory: (id: string) => read(() => (db(), auditService.newest({ target: id, modules: ["roles", "users"] }).filter((e) => e.targets[e.targets.length - 1] === id || e.module === "roles").slice(0, 6)), []),
  /** What each of two roles can do that the other can't (nothing if either has just been deleted). */
  compareRoles: (a: string, b: string) => {
    const [x, y] = [a, b].map((id) => roles().find((r) => r.id === id));
    if (!x || !y) return { onlyA: [], onlyB: [] };
    return { onlyA: x.permissions.filter((p) => !y.permissions.includes(p)), onlyB: y.permissions.filter((p) => !x.permissions.includes(p)) };
  },

  // Adding accounts
  getProvisionOverview: (linkSiblings: boolean) => read<ProvisionOverview>(() => provisionOverview(linkSiblings), { counts: { student: 0, parent: 0, teacher: 0, staff: 0 }, rows: [] }),
  createBatch: (input: Parameters<typeof createBatch>[0]) => write(() => createBatch(input)),
  getRecordOptions: (type: AccountType, search: string) => read(() => recordOptions(type, search), []),
  suggestUsername: (name: string, type: AccountType, recordId?: string | null) => Promise.resolve(suggestUsername(name, type, recordId)),
  createUser: (input: NewUserInput) => write(() => createUser(input)),
  validateImport: (rows: ImportUserRow[]) => validateImport(rows),
  importUsers: (input: { rows: ImportUserRow[]; sendSms: boolean }) => write(() => importUsers(input)),


  // Security
  getSecurityOverview: (days: number) => read<SecurityOverview | null>(() => overview(days), null),
  getAlerts: () => read(alerts, []),
  resolveAlert: (id: string) => write(() => resolveAlert(id)),
  getSessions: () => read(sessions, []),
  getRules: () => read<SecurityRules>(() => structuredClone(rules()), getSession().rules),
  saveRules: (next: SecurityRules) => write(() => saveRules(next)),
  getActivity: (q: ActivityQuery) => read(() => activity(q), { rows: [], total: 0 }),

  /** The server reports each attempt; lockout and alerts follow the rules. */
  recordSignIn: (userId: string, attempt: Parameters<typeof applySignIn>[1]) => write(() => applySignIn(userId, attempt)),

  // Demo
  getDemoUsers: () => Promise.resolve(demoUsers()),
});

export type AccessService = typeof accessService;
