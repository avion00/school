/**
 * What can be done to someone's sign-in, in the CURRENT school. The caller
 * (accessService for the school, authService for the platform) checks the right
 * to do it first. Every change is audited and the account holder is told.
 */
import { temporaryPassword } from "@/lib/auth/password";
import type { IssuedCredential } from "@/lib/auth/slips";
import { usernameProblem } from "@/lib/auth/username";
import { mobileDigits } from "@/lib/auth/identifier";
import { isAvailable } from "@/lib/auth/accounts";
import { accessNow, currentSubject } from "@/services/accessSession";
import { STATUS_WORD } from "@/mocks/access";
import { patchAccount, setPassword } from "@/services/auth/accountStore";
import { credentialIndex, globalUsernames } from "@/services/auth/directory";
import { db, deactivateAccount, lookups, record, requireUser, roleName, rowOf, rules, saveUser, sendLogins } from "@/services/accessStore";
import { schoolName } from "@/services/branding";
import { emitNotification, resolveNotification } from "@/services/notify";
import { ServiceError } from "@/services/source";
import type { User } from "@/types/access";

/** Set when someone outside the school's own session acts (platform staff). */
export interface CredentialActor {
  id: string;
  name: string;
  role: string;
}

const by = (actor?: CredentialActor) => actor && { actor: { id: actor.id, name: actor.name, role: actor.role } };

/** The account holder hears about every change to how they sign in. */
export function tellAccountHolder(user: User, change: string, actor?: CredentialActor) {
  const who = actor ?? currentSubject();
  emitNotification("credentials-changed", { id: `credentials:${user.id}:${change}:${accessNow()}`, to: { userIds: [user.id] }, actor: { id: who.id, name: who.name }, data: { change, by: who.id === user.id ? "" : who.name } });
}

const endSessions = (userId: string) => {
  const s = db();
  const count = s.sessions.filter((x) => x.userId === userId).length;
  s.sessions = s.sessions.filter((x) => x.userId !== userId);
  return count;
};

function clearLock(user: User) {
  for (const alert of db().alerts) if (alert.userId === user.id && alert.kind === "failed-attempts") alert.resolved = true;
  resolveNotification({ module: "users", recordId: user.id, types: ["account-locked"], outcome: "Unlocked" });
}

/**
 * New temporary passwords. The old ones stop working at once and the new ones
 * are returned to be shown once: they are not stored readable anywhere.
 */
export function newPasswords(ids: string[], options: { actor?: CredentialActor; send?: boolean; reason?: "reset" | "issue"; mustChange?: boolean } = {}): IssuedCredential[] {
  const users = ids.map(requireUser).filter((u) => u.status !== "deactivated");
  if (!users.length) return [];
  const word = options.reason === "issue" ? "issued" : "reset";
  const lookup = lookups();
  const mustChange = options.mustChange ?? rules().requirePasswordChange;
  const credentials = users.map((user) => {
    const password = temporaryPassword(schoolName(), rules().password);
    setPassword(user.id, password, { temporary: true, mustChange, at: accessNow() });
    patchAccount(user.id, { mustChangePassword: mustChange });
    const locked = user.status === "locked";
    saveUser(user.id, { mustChangePassword: mustChange, failedAttempts: 0, lockedUntil: null, ...(locked && { status: user.lastLoginAt ? "active" : "invited" }) });
    if (locked) clearLock(user);
    endSessions(user.id);
    tellAccountHolder(user, `Your password was ${word}`, options.actor);
    const row = rowOf(user, lookup);
    return { accountId: user.id, name: user.name, roleName: user.roles.map((r) => roleName(r.roleId)).join(", "), detail: row.linkedLabel, username: user.username, password, mustChangePassword: mustChange };
  });
  record({
    module: "users", action: "password-reset", kind: "view-sensitive", ...by(options.actor), targets: users.map((u) => u.id),
    item: users.length === 1 ? `Password ${word} for ${users[0].name}; shown once` : `Passwords ${word} for ${users.length} accounts; shown once`,
  });
  if (options.send ?? rules().sendLoginBySms) sendDetails(users.map((u) => u.id), options.actor);
  return credentials;
}

/** Username and sign-in link by SMS or email. Never a password. */
export function sendDetails(ids: string[], actor?: CredentialActor, channel: "sms" | "email" = "sms"): { sent: number; skipped: number } {
  const users = ids.map(requireUser).filter((u) => u.status !== "deactivated");
  const sent = sendLogins(users, false, channel);
  const reached = users.filter((u) => (channel === "sms" ? u.phone : u.email));
  if (sent) {
    record({ module: "users", action: "login-sent", ...by(actor), item: sent === 1 ? `Login details sent to ${reached[0].name}` : `Login details sent to ${sent} accounts`, targets: reached.map((u) => u.id) });
  }
  return { sent, skipped: ids.length - sent };
}

/** Passwords left the app on paper: written to the log as sensitive. */
export function recordSlips(ids: string[], actor?: CredentialActor) {
  record({ module: "security", area: "exports", action: "exported", kind: "print", ...by(actor), item: `Credential slips with temporary passwords printed (${ids.length} ${ids.length === 1 ? "account" : "accounts"})`, targets: ids });
}

export function renameAccount(userId: string, username: string, actor?: CredentialActor): User {
  const user = requireUser(userId);
  const wanted = username.trim().toLowerCase();
  if (wanted === user.username) return user;
  const problem = usernameProblem(wanted, globalUsernames(userId));
  if (problem) throw new ServiceError(problem);
  const saved = saveUser(userId, { username: wanted });
  patchAccount(userId, { username: wanted });
  record({ module: "users", action: "updated", kind: "permission-change", ...by(actor), item: `Username changed for ${user.name}`, before: user.username, after: wanted, targets: [userId] });
  tellAccountHolder(saved, `Your username is now ${wanted}`, actor);
  sendDetails([userId], actor);
  return saved;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What stops this email or phone being saved on this account; null when fine. */
export function contactProblem(userId: string, contact: { email?: string | null; phone?: string | null }): string | null {
  if (contact.phone && !mobileDigits(contact.phone)) return "Enter a 10-digit mobile number starting 97 or 98.";
  if (contact.email && !EMAIL.test(contact.email.trim())) return "Enter a valid email address.";
  // A phone may be shared (then it can't sign anyone in); an email may not.
  if (contact.email && !isAvailable(credentialIndex(), "email", contact.email, userId)) return "That email address is used by another account.";
  return null;
}

export function changeContact(userId: string, contact: { email?: string | null; phone?: string | null }, actor?: CredentialActor): User {
  const user = requireUser(userId);
  const patch: { email?: string | null; phone?: string | null } = {};
  if (contact.email !== undefined && (contact.email?.trim() || null) !== user.email) patch.email = contact.email?.trim() || null;
  if (contact.phone !== undefined && (contact.phone?.trim() || null) !== user.phone) patch.phone = contact.phone ? mobileDigits(contact.phone) : null;
  if (!Object.keys(patch).length) return user;
  const problem = contactProblem(userId, patch);
  if (problem) throw new ServiceError(problem);
  const saved = saveUser(userId, patch);
  patchAccount(userId, patch);
  for (const key of Object.keys(patch) as (keyof typeof patch)[]) {
    record({ module: "users", action: "updated", kind: "permission-change", ...by(actor), item: `Login ${key} changed for ${user.name}`, before: user[key] || "—", after: saved[key] || "—", targets: [userId] });
  }
  tellAccountHolder(saved, "Your login phone or email was changed", actor);
  return saved;
}

export function unlockAccount(userId: string, actor?: CredentialActor): User {
  const user = requireUser(userId);
  if (user.status !== "locked") throw new ServiceError("This account isn't locked.");
  const saved = saveUser(userId, { status: "active", failedAttempts: 0, lockedUntil: null });
  clearLock(user);
  record({ module: "security", action: "unlocked", ...by(actor), item: `${user.name}'s account unlocked`, before: "Locked", after: "Active", targets: [userId] });
  tellAccountHolder(saved, "Your account was unlocked", actor);
  return saved;
}

export function setDisabled(userId: string, disabled: boolean, actor?: CredentialActor): User {
  const user = requireUser(userId);
  if (disabled === (user.status === "deactivated")) return user;
  patchAccount(userId, { disabled });
  if (disabled) {
    const saved = deactivateAccount(user, actor ? { reason: `by ${actor.name}` } : {});
    tellAccountHolder(saved, "Your account was disabled", actor);
    return saved;
  }
  const saved = saveUser(userId, { status: user.lastLoginAt ? "active" : "invited", failedAttempts: 0, lockedUntil: null });
  record({ module: "users", action: "reactivated", ...by(actor), item: `${user.name}'s account reactivated`, before: "Deactivated", after: STATUS_WORD[saved.status], targets: [userId] });
  tellAccountHolder(saved, "Your account was enabled", actor);
  return saved;
}

export function signOutEverywhere(userId: string, actor?: CredentialActor): number {
  const user = requireUser(userId);
  const count = endSessions(userId);
  record({ module: "security", action: "signed-out", ...by(actor), item: `${user.name} signed out of all devices`, before: `${count} ${count === 1 ? "session" : "sessions"}`, after: "None", targets: [userId] });
  return count;
}

