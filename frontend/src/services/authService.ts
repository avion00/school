/**
 * Sign-in and credentials (mock). One login for everyone: the account found by
 * the email, phone or username decides the school and the landing page. The
 * server must do all of this itself; nothing here is a security boundary.
 */

import { platformCan, type PlatformPermission } from "@/lib/access/platform";
import type { PasswordRule } from "@/lib/access/security";
import { AMBIGUOUS_MESSAGE, isAvailable, resolveLogin, type Account } from "@/lib/auth/accounts";
import { maskEmail, maskPhone, mobileDigits } from "@/lib/auth/identifier";
import { clockText, registerFailure, secondsLeft } from "@/lib/auth/lockout";
import { nextStep, NEW_FLOW, type FlowState, type SignInStep } from "@/lib/auth/flow";
import { checkOtp, createOtp, otpMessage, resendInMs, type Otp } from "@/lib/auth/otp";
import type { IdentifierRules, UserTypeId } from "@/lib/settings/platform/schema";
import { enforcedValues } from "@/services/platform/enforcedRules";
import { checkPassword } from "@/lib/auth/password";
import type { IssuedCredential } from "@/lib/auth/slips";
import { usernameProblem } from "@/lib/auth/username";
import { assertTenantAccess, currentSchoolId, withTenant } from "@/lib/tenancy/context";
import { ACCESS_TODAY, accessNow, assertCan, currentSubject, getSession, setVerified } from "@/services/accessSession";
import { addAccount, applySignIn, db as accessDb, releaseExpiredLocks, requireUser, saveUser } from "@/services/accessStore";
import { auditService } from "@/services/auditService";
import { passwordMatches, patchAccount, resetAccountRecords, setPassword } from "@/services/auth/accountStore";
import {
  changeContact,
  contactProblem,
  newPasswords,
  recordSlips,
  renameAccount,
  sendDetails,
  setDisabled,
  signOutEverywhere,
  tellAccountHolder,
  unlockAccount,
  type CredentialActor,
} from "@/services/auth/credentials";
import { credentialIndex, findAccount, globalUsernames, platformAccounts, schoolAccount } from "@/services/auth/directory";
import { offerCredentials } from "@/services/auth/issued";
import { branding } from "@/services/branding";
import { isOnline, OfflineError } from "@/services/connectivity";
import { actAsPlatformUser, actAsSchoolUser, getMockSession, identityById, platformUserOf, signOutSession } from "@/services/platform/authSession";
import { platformAudit } from "@/services/platform/platformAudit";
import { findSchool, platformState, requireSchool } from "@/services/platform/platformStore";
import { currentSupport, endSupport } from "@/services/platform/supportService";
import { ServiceError } from "@/services/source";
import type { SchoolId } from "@/types/tenancy";

export type AuthErrorCode = "invalid" | "ambiguous" | "disabled" | "locked" | "code" | "password" | "expired";

export class AuthError extends ServiceError {
  constructor(
    message: string,
    readonly code: AuthErrorCode,
    readonly lockedSeconds = 0,
  ) {
    super(message);
  }
}

export interface SignInSchool {
  id: SchoolId;
  name: string;
  shortName: string;
  logo: string | null;
}

export interface SignInState {
  ticket: string;
  step: SignInStep;
  name: string;
  firstName: string;
  /** Null for platform staff. */
  school: SignInSchool | null;
  /** 2-step: where the code went (masked), and when another may be sent. */
  sentTo: string | null;
  resendAt: number;
  passwordRule: PasswordRule;
  /** Words a new password must not contain. */
  personal: string[];
}

export type ForgotResult =
  | { status: "contact-office" }
  /** `sentTo` is null when we won't say whether the account exists. */
  | { status: "sent"; request: string; sentTo: string | null; resendAt: number; passwordRule: PasswordRule; personal: string[] };

export interface DevCode {
  code: string;
  sentTo: string;
  purpose: "Sign-in code" | "Password reset code";
}

const DEVICE = { device: "Web browser", location: "Kathmandu" };
const LIFETIME_MS = 15 * 60_000;
const DELAY_MS = 350;

interface Ticket {
  accountId: string;
  schoolId: SchoolId | null;
  remember: boolean;
  flow: FlowState;
  otp: Otp | null;
  startedAt: number;
}

interface Reset {
  account: { id: string; schoolId: SchoolId | null } | null;
  otp: Otp;
  sentTo: string;
  verified: boolean;
}

const tickets = new Map<string, Ticket>();
const resets = new Map<string, Reset>();
const codeListeners = new Set<(code: DevCode) => void>();
let counter = 0;
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${++counter}`;

/** Development only: the codes that a server would send by SMS or email. */
export function subscribeDevCodes(listener: (code: DevCode) => void): () => void {
  codeListeners.add(listener);
  return () => void codeListeners.delete(listener);
}

function deliver(otp: Otp, sentTo: string, purpose: DevCode["purpose"]) {
  if (import.meta.env.DEV) codeListeners.forEach((l) => l({ code: otp.code, sentTo, purpose }));
}

async function request<T>(build: () => T): Promise<T> {
  if (!isOnline()) throw new OfflineError();
  await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
  return build();
}

/* ── The account behind a request ─────────────────────────────────────── */

function rulesFor(schoolId: SchoolId | null) {
  if (!schoolId) return platformState().settings.templates.securityRules;
  return withTenant(schoolId, () => {
    accessDb();
    return getSession().rules;
  });
}

/** The account as it is now (a lock whose time has passed has ended). */
function current(accountId: string, schoolId: SchoolId | null): Account {
  if (!schoolId) {
    const found = platformAccounts().find((a) => a.id === accountId);
    if (!found) throw new AuthError("That account no longer exists.", "invalid");
    if (found.lockedUntil && !secondsLeft(found, accessNow())) {
      patchAccount(accountId, { failedAttempts: 0, lockedUntil: null });
      return { ...found, status: "active", failedAttempts: 0, lockedUntil: null };
    }
    return found;
  }
  return withTenant(schoolId, () => {
    releaseExpiredLocks(accessNow());
    const user = accessDb().users.find((u) => u.id === accountId);
    if (!user) throw new AuthError("That account no longer exists.", "invalid");
    return schoolAccount(user, schoolId);
  });
}

function rolesOf(account: Account): string[] {
  if (!account.schoolId) return platformUserOf(account.id)?.platformRoles ?? [];
  return withTenant(account.schoolId, () => requireUser(account.id).roles.filter((r) => !r.validUntil || r.validUntil >= ACCESS_TODAY).map((r) => r.roleId));
}

function schoolCard(schoolId: SchoolId | null): SignInSchool | null {
  const school = findSchool(schoolId);
  if (!school) return null;
  const brand = withTenant(school.id, () => branding());
  return { id: school.id, name: brand.name, shortName: brand.shortName, logo: brand.logo };
}

const firstName = (name: string) => name.replace(/^(Dr|Mr|Mrs|Ms|Prof)\.?\s+/i, "").split(/\s+/)[0] || name;
const personal = (account: Account) => [firstName(account.name), account.username];

/** Where a code goes: the login phone or email, else the number on the record. */
function destination(account: Account, preferEmail = false): string | null {
  const phone = account.phone ? maskPhone(account.phone) : null;
  const email = account.email ? maskEmail(account.email) : null;
  return (preferEmail ? (email ?? phone) : (phone ?? email)) ?? null;
}

const codeTarget = (account: Account) =>
  destination(account) ?? (account.schoolId ? withTenant(account.schoolId, () => maskPhone(requireUser(account.id).phone ?? "")) || "your school office" : "your phone");

const disabledMessage = (schoolId: SchoolId | null) => `This account has been disabled. Contact your ${schoolId ? "school office" : "platform administrator"}.`;

const lockedError = (seconds: number) =>
  new AuthError(seconds ? `Too many wrong passwords. This account is locked for ${clockText(seconds)}.` : "This account is locked. Contact your school office.", "locked", seconds);

/** A sign-in or reset code, lasting as long as Platform Settings allow. */
function newOtp(): Otp {
  const v = enforcedValues();
  const minutes = (v?.["security.otpExpiryMinutes"] as number | undefined) ?? undefined;
  return createOtp(Date.now(), undefined, { ttlMs: minutes ? minutes * 60_000 : undefined, attempts: (v?.["security.otpAttempts"] as number | undefined) ?? undefined });
}

/** Which kind of person an account is, for the sign-in methods allowed to them. */
function userTypeOf(account: Account): UserTypeId {
  if (!account.schoolId) return "platform";
  const roles = rolesOf(account);
  if (roles.includes("student")) return "students";
  if (roles.includes("parent")) return "parents";
  return "staff";
}

const KIND_WORD = { username: "username", email: "email address", phone: "phone number" } as const;

/** Finds the one account an identifier belongs to; ambiguity is an error. */
function lookUp(identifier: string): Account | null {
  const found = resolveLogin(credentialIndex(), identifier);
  if (found.status === "ambiguous") throw new AuthError(AMBIGUOUS_MESSAGE[found.kind], "ambiguous");
  const account = found.status === "found" ? findAccount(found.accountId) : null;
  // Platform Settings → Sign-in Methods: what each kind of person may type.
  const allowed = (enforcedValues()?.["signin.identifiers"] as IdentifierRules | undefined)?.[account ? userTypeOf(account) : "staff"];
  if (account && allowed && !allowed.includes(found.kind)) {
    throw new AuthError(`You can't sign in with your ${KIND_WORD[found.kind]}. Use your ${allowed.map((k) => KIND_WORD[k]).join(" or ")}.`, "invalid");
  }
  return account;
}

const asActor = (account: Account) => ({ id: account.id, name: account.name, role: account.schoolId ? (rolesOf(account)[0] ?? "staff") : "platform" });

/** Written in the school's log, or the platform's for platform staff. */
function logOwn(account: Account, action: string, item: string) {
  if (!account.schoolId) return void platformAudit.record({ actor: asActor(account), action, item: `${item}: ${account.name}`, targets: [account.id] });
  const actor = asActor(account);
  withTenant(account.schoolId, () => auditService.record({ module: "security", area: "sessions", action, kind: "update", item: `${item}: ${account.name}`, actor, targets: [account.id] }));
}

function recordFailure(account: Account) {
  if (account.schoolId) return void withTenant(account.schoolId, () => applySignIn(account.id, { success: false, ...DEVICE }));
  const next = registerFailure(account, rulesFor(null), accessNow());
  patchAccount(account.id, { failedAttempts: next.failedAttempts, lockedUntil: next.lockedUntil });
  if (next.justLocked) logOwn(account, "locked", "Locked after wrong passwords");
}

/** What a new password may not be. */
function assertNewPassword(account: Account, password: string) {
  const problem = checkPassword(password, rulesFor(account.schoolId).password, personal(account))[0];
  if (problem) throw new AuthError(problem, "password");
  if (passwordMatches(account.id, password)) throw new AuthError("Choose a password you aren't using now.", "password");
}

/** Stores a password the person chose: no longer temporary, and a lock is lifted. */
function ownPassword(account: Account, password: string, options: { unlock?: boolean } = {}) {
  setPassword(account.id, password, { temporary: false, mustChange: false, at: accessNow() });
  patchAccount(account.id, { mustChangePassword: false, ...(options.unlock && { failedAttempts: 0, lockedUntil: null }) });
  if (!account.schoolId) return;
  withTenant(account.schoolId, () => {
    const user = requireUser(account.id);
    const wake = options.unlock && (user.status === "locked" || user.status === "invited" || user.status === "inactive");
    saveUser(account.id, { mustChangePassword: false, ...(options.unlock && { failedAttempts: 0, lockedUntil: null }), ...(wake && { status: "active" }) });
  });
}

function told(account: Account, change: string) {
  if (account.schoolId) withTenant(account.schoolId, () => tellAccountHolder(requireUser(account.id), change, asActor(account)));
}

/* ── Sign-in steps ────────────────────────────────────────────────────── */

function ticketOf(id: string): Ticket {
  const ticket = tickets.get(id);
  if (!ticket || Date.now() - ticket.startedAt > LIFETIME_MS) {
    tickets.delete(id);
    throw new AuthError("This sign-in took too long. Start again.", "expired");
  }
  return ticket;
}

function stateOf(id: string): SignInState {
  const ticket = ticketOf(id);
  const account = current(ticket.accountId, ticket.schoolId);
  const rules = rulesFor(ticket.schoolId);
  const step = nextStep(account, rolesOf(account), rules, ticket.flow);
  let sentTo: string | null = null;
  if (step === "two-step") {
    sentTo = codeTarget(account);
    if (!ticket.otp) {
      ticket.otp = newOtp();
      deliver(ticket.otp, sentTo, "Sign-in code");
    }
  }
  return {
    ticket: id, step, name: account.name, firstName: firstName(account.name), school: schoolCard(account.schoolId),
    sentTo, resendAt: ticket.otp ? ticket.otp.sentAt + resendInMs(ticket.otp, ticket.otp.sentAt) : 0, passwordRule: rules.password, personal: personal(account),
  };
}

function signIn(identifier: string, password: string, remember: boolean): SignInState {
  const wrong = () => new AuthError("Invalid username or password.", "invalid");
  const found = lookUp(identifier);
  if (!found) throw wrong();
  let account = current(found.id, found.schoolId);
  const now = accessNow();
  if (account.status === "locked") throw lockedError(secondsLeft(account, now));
  if (!passwordMatches(account.id, password)) {
    recordFailure(account);
    account = current(found.id, found.schoolId);
    if (account.status === "locked") throw lockedError(secondsLeft(account, now));
    throw wrong();
  }
  if (account.status === "disabled") throw new AuthError(disabledMessage(account.schoolId), "disabled");
  const id = newId("signin");
  tickets.set(id, { accountId: account.id, schoolId: account.schoolId, remember, flow: { ...NEW_FLOW }, otp: null, startedAt: Date.now() });
  return stateOf(id);
}

/** The last step: the session starts. Returns where to go. */
function completeSignIn(id: string): string {
  const ticket = ticketOf(id);
  if (stateOf(id).step !== "done") throw new AuthError("Finish signing in first.", "expired");
  tickets.delete(id);
  const { accountId, schoolId, remember } = ticket;
  if (!schoolId) {
    patchAccount(accountId, { lastLoginAt: accessNow(), failedAttempts: 0, lockedUntil: null });
    const account = current(accountId, null);
    logOwn(account, "signed-in", "Signed in");
    actAsPlatformUser(accountId, { remember });
    return "/platform";
  }
  withTenant(schoolId, () => applySignIn(accountId, { success: true, ...DEVICE }));
  actAsSchoolUser(schoolId, accountId, { remember });
  const account = current(accountId, schoolId);
  auditService.record({ module: "security", area: "sessions", action: "signed-in", kind: "sign-in", item: `${account.name} signed in`, actor: asActor(account), targets: [accountId] });
  setVerified(ticket.flow.verified);
  return "/";
}

/* ── Whoever is signed in ─────────────────────────────────────────────── */

function me(): Account {
  const session = getMockSession();
  const id = session?.accountId ?? session?.identityId;
  const account = session && id ? current(id, session.scope === "platform" ? null : session.schoolId) : null;
  if (!account) throw new AuthError("Sign in first.", "expired");
  return account;
}

/* ── Administrators ───────────────────────────────────────────────────── */

/** Present when platform staff manage a school's administrators. */
export interface AdminTarget {
  schoolId: SchoolId;
}

export const ADMIN_ROLE_IDS = ["school-admin", "principal"];

function platformActor(permission: PlatformPermission): CredentialActor {
  const session = getMockSession();
  const user = platformUserOf(session?.identityId);
  const identity = identityById(session?.identityId);
  if (session?.scope !== "platform" || !user || !identity) throw new ServiceError("Only platform staff can do that.");
  if (!platformCan(user.platformRoles, permission)) throw new ServiceError("Your platform role doesn't allow that.");
  return { id: identity.id, name: identity.name, role: user.platformRoles[0] };
}

/**
 * Runs an administrator's change. In a school: needs "change accounts". From the
 * platform: only that school's administrators, audited in both logs.
 */
function manage<T>(userIds: string[], target: AdminTarget | undefined, what: string, work: (actor?: CredentialActor) => T): T {
  if (!target) {
    assertTenantAccess("write", currentSchoolId());
    assertCan("users.edit");
    return work(undefined);
  }
  const actor = platformActor("platform.schools.edit");
  const school = requireSchool(target.schoolId);
  const result = withTenant(school.id, () => {
    for (const id of userIds) {
      if (!requireUser(id).roles.some((r) => ADMIN_ROLE_IDS.includes(r.roleId))) throw new ServiceError("The platform can manage a school's administrators only.");
    }
    return work({ ...actor, name: `Platform: ${actor.name}` });
  });
  platformAudit.record({ actor, action: "school-admin-account", item: `${what} · ${school.name}`, targets: [school.id, ...userIds] });
  return result;
}

/** Shown once: on the school's screen through the queue, on the platform's by the caller. */
function show(credentials: IssuedCredential[], target?: AdminTarget): IssuedCredential[] {
  if (!target) offerCredentials(credentials);
  return credentials;
}

export interface AdminAccount {
  id: string;
  name: string;
  username: string;
  email: string | null;
  phone: string | null;
  roleName: string;
  status: Account["status"];
  lastLoginAt: string | null;
  credentialsIssuedAt: string | null;
}

function adminAccounts(schoolId: SchoolId): AdminAccount[] {
  platformActor("platform.schools.view");
  return withTenant(schoolId, () => {
    releaseExpiredLocks(accessNow());
    return accessDb()
      .users.filter((u) => u.roles.some((r) => ADMIN_ROLE_IDS.includes(r.roleId)))
      .map((u) => {
        const account = schoolAccount(u, schoolId);
        const roleName = u.roles.filter((r) => ADMIN_ROLE_IDS.includes(r.roleId)).map((r) => getSession().roles.find((x) => x.id === r.roleId)?.name ?? r.roleId).join(", ");
        return { id: u.id, name: u.name, username: u.username, email: u.email, phone: u.phone, roleName, status: account.status, lastLoginAt: u.lastLoginAt, credentialsIssuedAt: account.credentialsIssuedAt };
      });
  });
}

/** How one account signs in, for the office (never the password). */
export interface LoginDetails {
  username: string;
  email: string | null;
  phone: string | null;
  /** Why the email or phone can't be used to sign in. */
  emailNote: string | null;
  phoneNote: string | null;
  passwordTemporary: boolean;
  passwordChangedAt: string | null;
  mustChangePassword: boolean;
  credentialsIssuedAt: string | null;
}

function loginDetails(userId: string): LoginDetails {
  assertCan("users.view");
  const user = requireUser(userId);
  const account = schoolAccount(user, currentSchoolId());
  const index = credentialIndex();
  const shared = (list: string[] | undefined) => (list?.length ?? 0) > 1;
  const phone = user.phone ? mobileDigits(user.phone) : null;
  return {
    username: account.username,
    email: user.email,
    phone: user.phone,
    emailNote: user.email && shared(index.email.get(user.email.trim().toLowerCase())) ? "Shared: can't be used to sign in" : null,
    phoneNote: !phone ? null : user.type === "student" ? "A guardian's number: not a student login" : shared(index.phone.get(phone)) ? "Shared: can't be used to sign in" : null,
    // A temporary password is one the office issued and the person hasn't replaced.
    passwordTemporary: account.passwordMeta.temporary,
    passwordChangedAt: account.passwordMeta.changedAt,
    mustChangePassword: user.mustChangePassword,
    credentialsIssuedAt: account.credentialsIssuedAt,
  };
}

export interface NewAdmin {
  name: string;
  phone: string;
  email: string;
}

/** Another School Admin for a school, made from the platform. */
function addSchoolAdmin(schoolId: SchoolId, input: NewAdmin): IssuedCredential {
  const actor = platformActor("platform.schools.edit");
  const school = requireSchool(schoolId);
  if (input.name.trim().length < 3) throw new ServiceError("Enter the full name.");
  const issued = withTenant(school.id, () => {
    const problem = !mobileDigits(input.phone) ? "Enter a 10-digit mobile number starting 97 or 98." : contactProblem("", { email: input.email });
    if (problem) throw new ServiceError(problem);
    const { user, credential } = addAccount({ type: "admin", name: input.name.trim(), phone: mobileDigits(input.phone), email: input.email.trim().toLowerCase() || null, recordId: null, roleIds: ["school-admin"], source: "manual", requirePasswordChange: true });
    auditService.record({ module: "users", action: "created", kind: "permission-change", item: `School Admin account added for ${user.name}; temporary password shown once`, actor: { ...actor, name: `Platform: ${actor.name}` }, targets: [user.id] });
    sendDetails([user.id], { ...actor, name: `Platform: ${actor.name}` });
    return { accountId: user.id, name: user.name, roleName: credential.roleName, detail: school.name, username: credential.username, password: credential.password, mustChangePassword: credential.mustChangePassword };
  });
  platformAudit.record({ actor, action: "school-admin-added", item: `School Admin added: ${issued.name} · ${school.name}`, targets: [school.id, issued.accountId] });
  return issued;
}

/* ── The service ──────────────────────────────────────────────────────── */

export const authService = {
  signIn: (identifier: string, password: string, options: { remember?: boolean } = {}) => request(() => signIn(identifier, password, options.remember ?? false)),

  /** A 2-step code (returns the next step) or a password-reset code (returns null). */
  verifyCode: (id: string, code: string) =>
    request((): SignInState | null => {
      const holder = tickets.has(id) ? ticketOf(id) : resets.get(id);
      if (!holder?.otp) throw new AuthError("Ask for a new code.", "expired");
      const result = checkOtp(holder.otp, code, Date.now());
      holder.otp = result.otp;
      if (!result.ok) throw new AuthError(otpMessage(result), "code");
      if ("flow" in holder) {
        holder.flow = { ...holder.flow, verified: true };
        return stateOf(id);
      }
      if (!holder.account) throw new AuthError("That code isn't right.", "code");
      holder.verified = true;
      return null;
    }),

  /** Sends another code for either kind of request. Returns when the next may be asked for. */
  resendCode: (id: string) =>
    request(() => {
      const ticket = tickets.get(id);
      const reset = resets.get(id);
      const holder = ticket ?? reset;
      if (!holder) throw new AuthError("This request has expired. Start again.", "expired");
      const wait = holder.otp ? resendInMs(holder.otp, Date.now()) : 0;
      if (wait) throw new AuthError(`Wait ${Math.ceil(wait / 1000)} seconds before asking again.`, "code");
      holder.otp = newOtp();
      if (ticket) deliver(holder.otp, codeTarget(current(ticket.accountId, ticket.schoolId)), "Sign-in code");
      else if (reset!.account) deliver(holder.otp, reset!.sentTo, "Password reset code");
      return holder.otp.sentAt + resendInMs(holder.otp, holder.otp.sentAt);
    }),

  /** The new password of a first sign-in. */
  firstLoginSetPassword: (id: string, password: string) =>
    request(() => {
      const ticket = ticketOf(id);
      if (stateOf(id).step !== "new-password") throw new AuthError("This step isn't due.", "expired");
      const account = current(ticket.accountId, ticket.schoolId);
      assertNewPassword(account, password);
      ownPassword(account, password);
      logOwn(account, "password-changed", "Chose a new password at first sign-in");
      ticket.flow = { ...ticket.flow, passwordSet: true };
      return stateOf(id);
    }),

  /** The answer to "Turn on 2-step?". */
  chooseTwoStep: (id: string, enable: boolean) =>
    request(() => {
      const ticket = ticketOf(id);
      ticket.flow = { ...ticket.flow, offered: true, verified: ticket.flow.verified || enable };
      if (enable) {
        patchAccount(ticket.accountId, { twoStep: true });
        if (ticket.schoolId) withTenant(ticket.schoolId, () => saveUser(ticket.accountId, { twoStepEnabled: true }));
        logOwn(current(ticket.accountId, ticket.schoolId), "two-step-on", "Turned on 2-step sign-in");
      }
      return stateOf(id);
    }),

  completeSignIn: async (id: string) => completeSignIn(id),

  signOut: async () => {
    const support = currentSupport();
    if (support) endSupport(support.id);
    signOutSession();
  },

  forgotPassword: (identifier: string) =>
    request((): ForgotResult => {
      const found = lookUp(identifier);
      const account = found && current(found.id, found.schoolId);
      const usable = account && account.status !== "disabled" ? account : null;
      const sentTo = usable ? destination(usable, identifier.includes("@")) : null;
      if (usable && !sentTo) return { status: "contact-office" };
      const id = newId("reset");
      const otp = newOtp();
      resets.set(id, { account: usable && { id: usable.id, schoolId: usable.schoolId }, otp, sentTo: sentTo ?? "", verified: false });
      if (usable) deliver(otp, sentTo!, "Password reset code");
      return {
        status: "sent", request: id, sentTo, resendAt: otp.sentAt + resendInMs(otp, otp.sentAt),
        passwordRule: rulesFor(usable?.schoolId ?? null).password, personal: usable ? personal(usable) : [],
      };
    }),

  resetPassword: (id: string, password: string) =>
    request(() => {
      const reset = resets.get(id);
      if (!reset?.verified || !reset.account) throw new AuthError("Verify the code first.", "expired");
      const account = current(reset.account.id, reset.account.schoolId);
      assertNewPassword(account, password);
      ownPassword(account, password, { unlock: true });
      logOwn(account, "password-reset", "Reset their password with a code");
      told(account, "Your password was reset");
      resets.delete(id);
    }),

  /** Is this the signed-in person's password? (Signing in again after a timeout.) */
  verifyPassword: (password: string) => request(() => passwordMatches(getMockSession()?.accountId ?? currentSubject().id, password)),

  changePassword: (currentPassword: string, next: string) =>
    request(() => {
      const account = me();
      if (getSession().override === "view-as") throw new AuthError("You can't change a password while viewing as someone else.", "password");
      if (!passwordMatches(account.id, currentPassword)) throw new AuthError("Your current password isn't right.", "password");
      assertNewPassword(account, next);
      ownPassword(account, next);
      logOwn(account, "password-changed", "Changed their password");
      told(account, "Your password was changed");
    }),

  /** The signed-in account's sign-in details (null when signed out). */
  myAccount: (): Account | null => {
    try {
      return me();
    } catch {
      return null;
    }
  },

  /** Live availability check for a username, across every school. */
  usernameProblem: (username: string, accountId?: string) => usernameProblem(username.trim().toLowerCase(), globalUsernames(accountId)),
  emailAvailable: (email: string, accountId?: string) => isAvailable(credentialIndex(), "email", email, accountId),

  /** First credentials for accounts that never had any: temporary passwords, shown once. */
  issueCredentials: (userIds: string[], target?: AdminTarget) =>
    request(() => show(manage(userIds, target, "Login details issued", (actor) => newPasswords(userIds, { actor, reason: "issue" })), target)),
  resetCredentials: (userIds: string[], target?: AdminTarget) =>
    request(() => show(manage(userIds, target, "Password reset", (actor) => newPasswords(userIds, { actor })), target)),
  /** Sends the username and sign-in link again (passwords can't be read back). */
  resendCredentials: (userIds: string[], target?: AdminTarget, channel: "sms" | "email" = "sms") =>
    request(() => manage(userIds, target, "Login details sent again", (actor) => sendDetails(userIds, actor, channel))),
  recordPrinted: async (userIds: string[], target?: AdminTarget) => manage(userIds, target, "Credential slips printed", (actor) => recordSlips(userIds, actor)),
  changeUsername: (userId: string, username: string, target?: AdminTarget) =>
    request(() => void manage([userId], target, "Username changed", (actor) => renameAccount(userId, username, actor))),
  changeContact: (userId: string, contact: { email?: string | null; phone?: string | null }, target?: AdminTarget) =>
    request(() => void manage([userId], target, "Login phone or email changed", (actor) => changeContact(userId, contact, actor))),
  unlock: (userId: string, target?: AdminTarget) => request(() => void manage([userId], target, "Account unlocked", (actor) => unlockAccount(userId, actor))),
  setDisabled: (userId: string, disabled: boolean, target?: AdminTarget) =>
    request(() =>
      void manage([userId], target, disabled ? "Account disabled" : "Account enabled", (actor) => {
        if (disabled && accessDb().users.filter((u) => u.status !== "deactivated" && u.roles.some((r) => r.roleId === "school-admin")).every((u) => u.id === userId)) {
          throw new ServiceError("Keep at least one School Admin account active.");
        }
        if (disabled && getMockSession()?.accountId === userId) throw new ServiceError("You can't do this to your own account.");
        setDisabled(userId, disabled, actor);
      }),
    ),
  forceSignOut: (userId: string, target?: AdminTarget) => request(() => manage([userId], target, "Signed out of all devices", (actor) => signOutEverywhere(userId, actor))),

  getLogin: (userId: string) => request(() => loginDetails(userId)),
  getSchoolAdmins: (schoolId: SchoolId) => request(() => adminAccounts(schoolId)),
  addSchoolAdmin: (schoolId: SchoolId, input: NewAdmin) => request(() => addSchoolAdmin(schoolId, input)),

  /**
   * Development panel: every changed sign-in detail is forgotten. The page is
   * reloaded afterwards, which rebuilds the demo accounts.
   */
  resetToDevDefaults: () => resetAccountRecords(),
};
