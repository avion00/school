/**
 * Sign-in security rules: passwords, lockout, sign-out after inactivity,
 * allowed hours, 2-step for sensitive actions, and the security score.
 */
import { isSensitive, type Permission } from "./permissions";

export interface PasswordRule {
  minLength: number;
  requireUppercase: boolean;
  requireNumber: boolean;
  requireSymbol: boolean;
}

export interface SecurityRules {
  /** Sensitive actions ask for a 2-step code once per session. */
  twoStepForSensitive: boolean;
  /** Roles that must have 2-step on. */
  twoStepRoles: string[];
  lockoutAttempts: number;
  lockoutMinutes: number;
  password: PasswordRule;
  sessionTimeoutMinutes: number;
  staffHours: { enabled: boolean; from: string; to: string };
  inactiveDays: number;
  activationReminderDays: number;
  expiryReminderDays: number;
  /** How long parents keep read-only results after a child leaves. */
  parentReadOnlyDays: number;
  sendLoginBySms: boolean;
  /** New and reset accounts must choose their own password at the next sign-in. */
  requirePasswordChange: boolean;
  /** How a new student's username is made. */
  studentUsernameStyle: "name" | "admission";
}

export const DEFAULT_SECURITY_RULES: SecurityRules = {
  twoStepForSensitive: true,
  twoStepRoles: ["school-admin", "principal", "accountant"],
  lockoutAttempts: 5,
  lockoutMinutes: 15,
  password: { minLength: 8, requireUppercase: true, requireNumber: true, requireSymbol: false },
  sessionTimeoutMinutes: 30,
  staffHours: { enabled: true, from: "06:00", to: "20:00" },
  inactiveDays: 90,
  activationReminderDays: 7,
  expiryReminderDays: 3,
  parentReadOnlyDays: 90,
  sendLoginBySms: true,
  requirePasswordChange: true,
  studentUsernameStyle: "name",
};

/* ── Passwords ────────────────────────────────────────────────────────── */

/** What is wrong with a password; empty = it passes. */
export function checkPassword(password: string, rule: PasswordRule, personal: string[] = []): string[] {
  const problems: string[] = [];
  if (password.length < rule.minLength) problems.push(`Use at least ${rule.minLength} characters.`);
  if (rule.requireUppercase && !/[A-Z]/.test(password)) problems.push("Add a capital letter.");
  if (rule.requireNumber && !/\d/.test(password)) problems.push("Add a number.");
  if (rule.requireSymbol && !/[^A-Za-z0-9]/.test(password)) problems.push("Add a symbol such as ! or #.");
  const lower = password.toLowerCase();
  if (personal.some((p) => p.length >= 3 && lower.includes(p.toLowerCase()))) problems.push("Don't use your name or username.");
  return problems;
}

export function passwordRuleText(rule: PasswordRule): string {
  const parts = [`at least ${rule.minLength} characters`];
  if (rule.requireUppercase) parts.push("a capital letter");
  if (rule.requireNumber) parts.push("a number");
  if (rule.requireSymbol) parts.push("a symbol");
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/* ── Lockout ──────────────────────────────────────────────────────────── */

export interface LockState {
  failedAttempts: number;
  /** ISO time the lock ends. */
  lockedUntil: string | null;
}

export const UNLOCKED: LockState = { failedAttempts: 0, lockedUntil: null };

const ms = (iso: string) => new Date(iso).getTime();
const pad = (n: number) => String(n).padStart(2, "0");
/** Local "YYYY-MM-DDTHH:MM:SS", the same shape as the times it was given. */
const localIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

export const isLockedOut = (state: LockState, now: string) => !!state.lockedUntil && ms(state.lockedUntil) > ms(now);

/** Records a wrong password; the Nth in a row locks the account. */
export function registerFailure(state: LockState, rules: Pick<SecurityRules, "lockoutAttempts" | "lockoutMinutes">, now: string): LockState & { justLocked: boolean } {
  if (isLockedOut(state, now)) return { ...state, justLocked: false };
  // An expired lock starts the count again.
  const failedAttempts = (state.lockedUntil ? 0 : state.failedAttempts) + 1;
  if (failedAttempts < rules.lockoutAttempts) return { failedAttempts, lockedUntil: null, justLocked: false };
  return { failedAttempts, lockedUntil: localIso(new Date(ms(now) + rules.lockoutMinutes * 60_000)), justLocked: true };
}

/* ── Sessions and hours ───────────────────────────────────────────────── */

export const sessionExpired = (lastActiveAt: string, rules: Pick<SecurityRules, "sessionTimeoutMinutes">, now: string) =>
  ms(now) - ms(lastActiveAt) >= rules.sessionTimeoutMinutes * 60_000;

/** Is "HH:MM" (or an ISO date-time) inside the allowed sign-in hours? */
export function withinAllowedHours(at: string, hours: SecurityRules["staffHours"]): boolean {
  if (!hours.enabled) return true;
  const time = at.includes("T") ? at.slice(11, 16) : at;
  return hours.from <= hours.to ? time >= hours.from && time <= hours.to : time >= hours.from || time <= hours.to;
}

/* ── 2-step ───────────────────────────────────────────────────────────── */

export const needsVerification = (permission: Permission, rules: Pick<SecurityRules, "twoStepForSensitive">, verified: boolean) =>
  rules.twoStepForSensitive && isSensitive(permission) && !verified;

export const mustUseTwoStep = (roleIds: string[], rules: Pick<SecurityRules, "twoStepRoles">) => roleIds.some((r) => rules.twoStepRoles.includes(r));

/* ── Score ────────────────────────────────────────────────────────────── */

export interface ScoreInput {
  admins: number;
  adminsWithTwoStep: number;
  lockedAccounts: number;
  failedToday: number;
  inactiveAccounts: number;
  rules: SecurityRules;
}

export interface ScorePart {
  id: "two-step" | "locked" | "inactive" | "rules";
  label: string;
  max: number;
  lost: number;
  detail: string;
}

/** Out of 100: points come off for gaps, each with the reason. */
export function securityScore(i: ScoreInput): { score: number; parts: ScorePart[] } {
  const without = Math.max(0, i.admins - i.adminsWithTwoStep);
  const ruleGaps = [
    [!i.rules.twoStepForSensitive, 10, "2-step is off for sensitive actions"],
    [i.rules.password.minLength < 8, 4, "passwords can be shorter than 8"],
    [!i.rules.password.requireSymbol, 2, "passwords don't need a symbol"],
    [!i.rules.password.requireNumber, 2, "passwords don't need a number"],
    [i.rules.lockoutAttempts > 5, 3, "more than 5 wrong passwords are allowed"],
    [i.rules.sessionTimeoutMinutes > 60, 3, "people stay signed in over an hour"],
  ] as const;
  const gaps = ruleGaps.filter(([bad]) => bad);
  const parts: ScorePart[] = [
    { id: "two-step", label: "2-step for admins", max: 30, lost: i.admins ? Math.round((without / i.admins) * 30) : 0, detail: `${i.adminsWithTwoStep} of ${i.admins} admins use it` },
    { id: "locked", label: "Locked accounts and failed sign-ins", max: 20, lost: Math.min(20, Math.min(10, i.lockedAccounts * 2) + Math.min(10, Math.round(i.failedToday / 5))), detail: `${i.lockedAccounts} locked, ${i.failedToday} failed today` },
    { id: "inactive", label: "Unused accounts", max: 20, lost: Math.min(20, Math.round(i.inactiveAccounts / 20)), detail: `${i.inactiveAccounts} not used for ${i.rules.inactiveDays} days` },
    { id: "rules", label: "Strength of the rules", max: 30, lost: Math.min(30, gaps.reduce((n, [, points]) => n + points, 0)), detail: gaps.length ? gaps.map(([, , why]) => why).join("; ") : "All rules are strong" },
  ];
  return { score: Math.max(0, 100 - parts.reduce((n, p) => n + p.lost, 0)), parts };
}
