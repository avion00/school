/** Users & Access: accounts, roles, sign-ins, security and the shared audit log. */
import type { AccountStatus, RoleAssignment } from "@/lib/access/evaluate";
import type { Permission } from "@/lib/access/permissions";
import type { Role } from "@/lib/access/roles";
import type { ScorePart, SecurityRules } from "@/lib/access/security";

export type { AccessSubject, AccountStatus, RoleAssignment } from "@/lib/access/evaluate";
export type { Permission, PermissionDef } from "@/lib/access/permissions";
export type { Role, RoleColor } from "@/lib/access/roles";
export type { AccessLinks, AccessResource, FieldRules, Scope, ScopeKind } from "@/lib/access/scope";
export type { SecurityRules } from "@/lib/access/security";

export type AccountType = "admin" | "teacher" | "staff" | "student" | "parent";
export type RecordType = "teacher" | "staff" | "student" | "guardian" | "none";

export interface LinkedRecord {
  type: RecordType;
  id: string | null;
}

export interface AccountOrigin {
  source: "auto" | "manual" | "import";
  /** Who added it ("Automation" for automatic accounts). */
  by: string;
  /** The automation rule, for automatic accounts. */
  rule: string | null;
}

export interface User {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  type: AccountType;
  name: string;
  username: string;
  phone: string | null;
  email: string | null;
  avatar: string | null;
  status: AccountStatus;
  linkedRecord: LinkedRecord;
  /** Parent accounts: every child linked to this phone number. */
  childIds: string[];
  roles: RoleAssignment[];
  twoStepEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  createdBy: AccountOrigin;
  mustChangePassword: boolean;
  failedAttempts: number;
  lockedUntil: string | null;
  /** Parent access narrows to past results until this date after the last child leaves. */
  readOnlyUntil: string | null;
  /** The communication contact that receives this account's messages. */
  contactId: string | null;
}

export interface UserRow extends User {
  /** "Class 8A · Roll 12" · "Parent of Aarav (8A), Diya (5B)" · "Science Dept." */
  linkedLabel: string;
  /** Classes this account relates to (own, children's or taught). */
  sectionIds: string[];
}

export type UserTab = "all" | "teachers" | "staff" | "students" | "parents" | "admins";

export interface UserListQuery {
  tab: UserTab;
  role?: string;
  status?: AccountStatus | "";
  classId?: string;
  search?: string;
  /** Only these accounts (role "Users" tab). */
  roleMember?: string;
}

export interface UserList {
  rows: UserRow[];
  counts: Record<UserTab, number>;
  /** Classes for the Class filter. */
  classes: { value: string; label: string }[];
}

export interface UserStats {
  total: number;
  newThisMonth: number;
  activeToday: number;
  notActivated: number;
  inactive: number;
  locked: number;
}

export interface Session {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  userId: string;
  device: string;
  browser: string;
  location: string;
  ip: string;
  lastActive: string;
}

export interface SessionRow extends Session {
  userName: string;
  username: string;
  roleId: string | null;
}

export interface LoginEvent {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  userId: string;
  at: string;
  success: boolean;
  /** Why it failed. */
  reason: string | null;
  device: string;
  location: string;
}

export type AlertKind = "failed-attempts" | "new-device" | "outside-hours" | "inactive";

export interface SecurityAlert {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  kind: AlertKind;
  userId: string | null;
  title: string;
  detail: string;
  at: string;
  resolved: boolean;
}

export interface SignInDay {
  date: string;
  /** "Wed" */
  label: string;
  success: number;
  failed: number;
}

/* ── Audit (shared by every module) ───────────────────────────────────── */

export type AuditModule = "users" | "roles" | "security" | "fees" | "settings" | "students" | "teachers" | "parents" | "academics" | "attendance" | "timetable" | "exams" | "communication" | "reports" | "system";

/** What kind of thing happened, whatever words a module uses for it. */
export type AuditKind = "create" | "update" | "delete" | "approve" | "reject" | "view-sensitive" | "export" | "print" | "sign-in" | "sign-out" | "sign-in-failed" | "permission-change" | "settings-change" | "revert" | "access-request" | "access-grant" | "other";

/** The record an entry is about, with where to open it. */
export interface AuditRecordRef {
  readonly module: AuditModule;
  readonly type: string;
  readonly id: string;
  readonly label: string;
  readonly route: string | null;
}

export interface AuditFieldChange {
  readonly field: string;
  readonly label: string;
  readonly before: string | null;
  readonly after: string | null;
}

export interface AuditEntry<A extends string = string> {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  readonly id: string;
  readonly at: string;
  /** Which module the change belongs to. */
  readonly module: AuditModule;
  /** A module's own grouping ("payments", "rules"…). */
  readonly area: string;
  readonly actor: { readonly id: string | null; readonly name: string; readonly role: string };
  readonly action: A;
  /** What changed, in words. */
  readonly item: string;
  readonly before: string | null;
  readonly after: string | null;
  readonly device: { readonly ip: string; readonly os: string };
  readonly source: "user" | "auto";
  /** The automation rule that triggered it. */
  readonly rule: string | null;
  /** The account or role it was about, for per-user and per-role history. */
  readonly targets: readonly string[];
  readonly kind?: AuditKind;
  readonly record?: AuditRecordRef | null;
  readonly changes?: readonly AuditFieldChange[];
  readonly result?: "success" | "failed";
  /** Why it failed, or why it was done. */
  readonly reason?: string | null;
  readonly location?: string;
  readonly meta?: Readonly<Record<string, string | number | boolean>>;
}

export type AccessAction =
  | "created"
  | "updated"
  | "deactivated"
  | "reactivated"
  | "deleted"
  | "unlocked"
  | "locked"
  | "password-reset"
  | "login-sent"
  | "signed-out"
  | "role-added"
  | "role-removed"
  | "role-changed"
  | "permissions-changed"
  | "rules-changed"
  | "exported"
  | "reminded"
  | "flagged"
  | "alert-cleared"
  | "viewed-as";

/* ── Details ──────────────────────────────────────────────────────────── */

export interface UserRoleView {
  assignment: RoleAssignment;
  role: Role;
  /** "Can see: Class 8A — students, attendance, marks; fees status only" */
  summary: string;
  daysLeft: number | null;
}

export interface LinkedPerson {
  id: string;
  name: string;
  detail: string;
  to: string | null;
}

export interface UserDetail {
  user: UserRow;
  /** "Class Teacher · Science Dept." */
  subtitle: string;
  /** "Account created automatically when added as teacher · 12 Apr 2021" */
  createdLine: string;
  record: { label: string; to: string | null } | null;
  roles: UserRoleView[];
  permissions: Permission[];
  sessions: Session[];
  logins: SignInDay[];
  activity: AuditEntry[];
  /** Parents: their children. Students: their parents. */
  family: LinkedPerson[];
  /** Never signed in, so it can be deleted outright. */
  canDelete: boolean;
}

export interface UserUpdate {
  name?: string;
  username?: string;
  phone?: string | null;
  email?: string | null;
  twoStepEnabled?: boolean;
}

/* ── Roles ────────────────────────────────────────────────────────────── */

export interface RoleSummary {
  role: Role;
  users: number;
}

export interface RoleMember {
  user: UserRow;
  assignment: RoleAssignment;
}

/* ── Adding accounts ──────────────────────────────────────────────────── */

export type ProvisionType = "student" | "parent" | "teacher" | "staff";

export interface ProvisionRow {
  id: string;
  type: ProvisionType;
  name: string;
  roleId: string;
  username: string;
  linkedLabel: string;
  phone: string | null;
  status: "ready" | "missing-phone";
  /** The source record, to fix what is missing. */
  fixTo: string | null;
}

export interface ProvisionOverview {
  counts: Record<ProvisionType, number>;
  rows: ProvisionRow[];
}

export interface ProvisionOptions {
  sendSms: boolean;
  requirePasswordChange: boolean;
  linkSiblings: boolean;
}

/** A one-time login, shown only once (the login sheet). */
export interface Credential {
  userId: string;
  name: string;
  roleName: string;
  username: string;
  password: string;
  linkedLabel: string;
  /** The person sets their own password at the first sign-in. */
  mustChangePassword: boolean;
}

export interface ProvisioningBatch {
  id: string;
  createdAt: string;
  created: number;
  linkedToExisting: number;
  byType: Partial<Record<AccountType, number>>;
  skipped: number;
  smsSent: number;
  credentials: Credential[];
}

export interface Invite {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  userId: string;
  sentAt: string;
  channel: "sms" | "email";
}

export interface NewUserInput {
  type: AccountType;
  /** The record to link; null for an admin without a record. */
  recordId: string | null;
  name: string;
  username: string;
  phone: string;
  email: string;
  roleIds: string[];
  sendLogin: boolean;
  requirePasswordChange: boolean;
}

export interface RecordOption {
  id: string;
  name: string;
  detail: string;
  phone: string | null;
  email: string | null;
  suggestedRoleIds: string[];
  hasAccount: boolean;
}

export type ImportUserField = "name" | "type" | "phone" | "email" | "role" | "username";

export interface ImportUserRow {
  rowNo: number;
  values: Record<ImportUserField, string>;
}

export interface ValidatedUserRow extends ImportUserRow {
  errors: { field: ImportUserField; message: string }[];
}

/* ── Security ─────────────────────────────────────────────────────────── */

export interface SecurityOverview {
  score: number;
  parts: ScorePart[];
  loginsToday: number;
  failedToday: number;
  failedAccounts: number;
  locked: number;
  days: SignInDay[];
}

export interface AlertView extends SecurityAlert {
  userName: string | null;
}

export interface ActivityQuery {
  module: AuditModule | "all";
  search: string;
  action: AccessAction | "";
  days: number;
  page: number;
  pageSize: number;
}

export interface RulesSave {
  rules: SecurityRules;
}
