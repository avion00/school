/**
 * "My Account": the acting person's password, two-step sign-in, devices,
 * sign-ins and access in plain words. People manage their own account without
 * the Users & Access permissions. Rules come from Users & Access › Security.
 */
import { scopedService } from "@/services/tenantClient";
import { tenantMap } from "@/lib/tenancy/tenantStore";
import { effectiveAccess } from "@/lib/access/evaluate";
import { MODULE_LABEL, MODULES, type Permission } from "@/lib/access/permissions";
import type { ScopeKind } from "@/lib/access/scope";
import { checkPassword, isLockedOut, mustUseTwoStep, registerFailure, UNLOCKED, type LockState } from "@/lib/access/security";
import { addDays } from "@/lib/communication/time";
import { accessNow, ACCESS_TODAY, getSession } from "@/services/accessSession";
import { db } from "@/services/accessStore";
import { secretVault } from "@/services/secretVault";
import { accountRecord, passwordMatches, patchAccount, setPassword } from "@/services/auth/accountStore";
import { tellAccountHolder } from "@/services/auth/credentials";
import { SettingsError, settingsRequest } from "@/services/settingsService";
import { commitSettings, getSettingsState, logSettings, readSetting } from "@/services/settingsStore";
import { diffPatch } from "@/lib/settings/diff";
import type { LoginEvent, Session } from "@/types/access";

const me = () => getSession().user;
const account = () => db().users.find((u) => u.id === me().id) ?? null;

const locks = tenantMap<string, LockState>("account-locks");

/** This browser, listed first among the sessions. */
const thisDevice = (userId: string): Session => ({ id: `ses-current-${userId}`, userId, device: "Windows PC", browser: "Chrome", location: "Kathmandu", ip: "192.168.1.45", lastActive: accessNow() });

function ensureSessions(userId: string): Session[] {
  const s = db();
  const current = thisDevice(userId);
  if (!s.sessions.some((x) => x.id === current.id)) s.sessions = [...s.sessions, current];
  return s.sessions.filter((x) => x.userId === userId).sort((a, b) => (a.id === current.id ? -1 : b.id === current.id ? 1 : b.lastActive.localeCompare(a.lastActive)));
}

/** The last 20 sign-ins: today's real events, then the recent habit. */
function signIns(userId: string): LoginEvent[] {
  const real = db()
    .events.filter((e) => e.userId === userId)
    .sort((a, b) => b.at.localeCompare(a.at));
  const devices = ["Windows PC", "Android phone", "Windows PC", "Windows PC", "iPhone"];
  const earlier: LoginEvent[] = Array.from({ length: 20 }, (_, i) => {
    const failed = i === 6 || i === 15;
    return {
      id: `hist-${userId}-${i}`,
      userId,
      at: `${addDays(ACCESS_TODAY, -(i + 1))}T${String(8 + (i % 3)).padStart(2, "0")}:${String((i * 17) % 60).padStart(2, "0")}:00`,
      success: !failed,
      reason: failed ? "Wrong password" : null,
      device: devices[i % devices.length],
      location: i % 7 === 6 ? "Pokhara" : "Kathmandu",
    };
  });
  return [...real, ...earlier].slice(0, 20);
}

const SCOPE_WORDS: Record<ScopeKind, string> = {
  all: "the whole school",
  "own-class": "your own class",
  "own-classes": "the classes you teach",
  "own-subjects": "your subjects",
  "own-record": "your own record",
  "own-children": "your children",
};

/** The person's roles and what they can see and do, in plain words. */
export function accessInWords() {
  const { user, roles } = getSession();
  const access = effectiveAccess(user, { roles, now: ACCESS_TODAY });
  const mine = user.roles.flatMap((a) => roles.find((r) => r.id === a.roleId) ?? []);
  const areas = MODULES.filter((m) => access.permissions.has(`${m}.view` as Permission)).map((m) => {
    const scope = access.scopes[m];
    const verbs = (["create", "edit", "approve", "export", "delete"] as const).filter((v) => access.permissions.has(`${m}.${v}` as Permission));
    const can = verbs.map((v) => ({ create: "add", edit: "change", approve: "approve", export: "export", delete: "delete" })[v]);
    return {
      module: MODULE_LABEL[m],
      sees: scope.all ? SCOPE_WORDS.all : scope.kinds.map((k) => SCOPE_WORDS[k]).join(" and ") || "nothing yet",
      can: can.length ? `You can also ${can.join(", ")}.` : "View only.",
    };
  });
  return { roles: mine.map((r) => ({ id: r.id, name: r.name, description: r.description, color: r.color })), areas };
}

/** The record this account belongs to (teacher, student or children), when there is one. */
export function linkedRecords(): { label: string; to: string | null }[] {
  const links = me().links;
  const out: { label: string; to: string | null }[] = [];
  const teacherId = (links as { teacherId?: string | null }).teacherId;
  if (teacherId) out.push({ label: "Your teacher record", to: `/teachers/${teacherId}` });
  if (links.studentId) out.push({ label: "Your student record", to: `/students/${links.studentId}` });
  links.childIds.forEach((id, i) => out.push({ label: `Child ${i + 1}`, to: `/students/${id}` }));
  return out;
}

/** Contact details from the account, used until the person saves their own. */
export function accountDefaults() {
  const user = account();
  return { fullName: user?.name ?? me().name, email: user?.email ?? "", phone: user?.phone ?? "" };
}

export interface AccountSecurity {
  username: string;
  passwordChangedAt: string;
  /** Still the demo's password (the page shows it as a hint). */
  demoPassword: boolean;
  twoStep: { method: "app" | "sms"; enabledAt: string } | null;
  twoStepRequired: boolean;
  recoveryCodesLeft: number;
  sessions: (Session & { current: boolean })[];
  signIns: LoginEvent[];
}

function security(): AccountSecurity {
  const { user, rules } = getSession();
  const sessions = ensureSessions(user.id);
  const saved = readSetting("security.twoStepSetup");
  const twoStep = saved ?? (user.twoStepEnabled && mustUseTwoStep(user.roles.map((r) => r.roleId), rules) ? { method: "app" as const, enabledAt: "2025-08-04T10:00:00" } : null);
  return {
    username: account()?.username ?? user.name,
    passwordChangedAt: accountRecord(user.id).changedAt ?? (readSetting("security.passwordChangedAt") || "2025-07-14T09:30:00"),
    demoPassword: !accountRecord(user.id).passwordHash,
    twoStep,
    twoStepRequired: mustUseTwoStep(user.roles.map((r) => r.roleId), rules),
    recoveryCodesLeft: secretVault.get(`recovery:${user.id}`)?.split(",").length ?? 0,
    sessions: sessions.map((s) => ({ ...s, current: s.id === thisDevice(user.id).id })),
    signIns: signIns(user.id),
  };
}

const log = (action: string, label: string, after: string, before = "") => logSettings({ section: "security", action, label, before, after });

const own = (patch: Record<string, unknown>) => commitSettings(diffPatch(getSettingsState(), patch, "user", me().id), { silent: true });

function signOutOthers(): number {
  const s = db();
  const current = thisDevice(me().id).id;
  const others = s.sessions.filter((x) => x.userId === me().id && x.id !== current).length;
  s.sessions = s.sessions.filter((x) => x.userId !== me().id || x.id === current);
  return others;
}

export const accountService = scopedService({
  getSecurity: () => settingsRequest(security),

  changePassword: (input: { current: string; next: string; signOutOthers: boolean }) =>
    settingsRequest(() => {
      const { user, rules } = getSession();
      const now = accessNow();
      const lock = locks.get(user.id) ?? UNLOCKED;
      if (isLockedOut(lock, now)) throw new SettingsError(`Too many wrong passwords. Try again after ${rules.lockoutMinutes} minutes.`);
      if (!passwordMatches(user.id, input.current)) {
        const result = registerFailure(lock, rules, now);
        locks.set(user.id, result);
        if (result.justLocked) {
          log("locked", "Password", `Locked after ${rules.lockoutAttempts} wrong passwords`);
          throw new SettingsError(`Too many wrong passwords. Your password change is locked for ${rules.lockoutMinutes} minutes.`);
        }
        throw new SettingsError("Your current password isn't right.");
      }
      const name = [...me().name.split(/\s+/), account()?.username ?? ""];
      const problems = checkPassword(input.next, rules.password, name);
      if (problems.length) throw new SettingsError(problems[0]);
      if (passwordMatches(user.id, input.next)) throw new SettingsError("Choose a password you haven't been using.");
      locks.delete(user.id);
      setPassword(user.id, input.next, { temporary: false, mustChange: false, at: now });
      patchAccount(user.id, { mustChangePassword: false });
      const row = account();
      if (row) tellAccountHolder(row, "Your password was changed");
      const signedOut = input.signOutOthers ? signOutOthers() : 0;
      own({ "security.passwordChangedAt": now });
      log("password-changed", "Password", signedOut ? `Changed · ${signedOut} other ${signedOut === 1 ? "session" : "sessions"} signed out` : "Changed");
      return { signedOut };
    }),

  enableTwoStep: (method: "app" | "sms", code: string) =>
    settingsRequest(() => {
      if (!/^\d{6}$/.test(code)) throw new SettingsError("Enter the 6-digit code.");
      own({ "security.twoStepSetup": { method, enabledAt: accessNow() } });
      const row = account();
      if (row) row.twoStepEnabled = true;
      if (row) patchAccount(row.id, { twoStep: true });
      log("two-step-on", "Two-step sign-in", method === "app" ? "On · authenticator app" : "On · SMS", "Off");
    }),

  disableTwoStep: () =>
    settingsRequest(() => {
      if (security().twoStepRequired) throw new SettingsError("Your role must keep two-step sign-in on.");
      own({ "security.twoStepSetup": null });
      const row = account();
      if (row) row.twoStepEnabled = false;
      if (row) patchAccount(row.id, { twoStep: false });
      secretVault.remove(`recovery:${me().id}`);
      log("two-step-off", "Two-step sign-in", "Off", "On");
    }),

  /** Ten one-time codes. They are shown once; the old ones stop working. */
  generateRecoveryCodes: () =>
    settingsRequest(() => {
      const bytes = crypto.getRandomValues(new Uint8Array(50));
      const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      const codes = Array.from({ length: 10 }, (_, i) => {
        const part = [...bytes.slice(i * 5, i * 5 + 5)].map((b) => letters[b % letters.length]).join("");
        return `${part}-${part.split("").reverse().join("")}`;
      });
      secretVault.set(`recovery:${me().id}`, codes.join(","));
      log("recovery-codes", "Recovery codes", "New codes created");
      return codes;
    }),

  signOutSession: (sessionId: string) =>
    settingsRequest(() => {
      const s = db();
      const session = s.sessions.find((x) => x.id === sessionId && x.userId === me().id);
      if (!session) throw new SettingsError("That session has already ended.");
      s.sessions = s.sessions.filter((x) => x.id !== sessionId);
      log("signed-out", "Device session", `Signed out ${session.device} · ${session.location}`);
    }),

  signOutOthers: () =>
    settingsRequest(() => {
      const count = signOutOthers();
      log("signed-out", "Device sessions", `Signed out of ${count} other ${count === 1 ? "device" : "devices"}`);
      return count;
    }),

  /** Remembers which message contact the acting person is, so their choices apply to what they receive. */
  linkContact: () => {
    const contactId = account()?.contactId;
    if (contactId) own({ "notifications.contactId": contactId });
  },

  reset: () => locks.clear(),
});
