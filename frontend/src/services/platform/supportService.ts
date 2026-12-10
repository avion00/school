/**
 * Support sessions: the only way platform staff reach a school's data. Read-only
 * starts at once; full access needs a School Admin's approval unless the school
 * allows it. Every step is written to the platform's and the school's logs, and
 * the School Admins are told.
 */
import { platformCan } from "@/lib/access/platform";
import { currentSchoolId, switchTenant, withTenant } from "@/lib/tenancy/context";
import { decideSession, isLive, openSession, sessionAt } from "@/lib/tenancy/support";
import { formatDateTime } from "@/lib/format";
import { setSignedInUser, currentSubject, accessNow } from "@/services/accessSession";
import { db as accessDb } from "@/services/accessStore";
import { auditService } from "@/services/auditService";
import { emitNotification, resolveNotification } from "@/services/notify";
import { schoolSetting } from "@/services/settingsStore";
import { enterSupport, getMockSession, identityById, leaveSupport, platformUserOf } from "@/services/platform/authSession";
import { platformAudit } from "@/services/platform/platformAudit";
import { findSchool, nextPlatformId, notifyPlatform, platformState, requireSchool, updatePlatform } from "@/services/platform/platformStore";
import { NO_LINKS } from "@/lib/access/scope";
import type { SupportMode, SupportSession } from "@/types/tenancy";

const MODE_WORD: Record<SupportMode, string> = { "read-only": "read-only", full: "full access", manage: "Super Admin" };

/** A Super Admin's session lasts a working day. */
const MANAGE_MINUTES = 8 * 60;

/** The signed-in platform person, if they hold the permission. */
function platformActor(permission: "platform.support.access" | "platform.support.full" | "platform.schools.manage") {
  const session = getMockSession();
  const user = platformUserOf(session?.identityId);
  const identity = identityById(session?.identityId);
  if (!user || !identity) throw new Error("Only platform staff can do that.");
  if (!platformCan(user.platformRoles, permission)) throw new Error("You don't have access to do that.");
  return { id: identity.id, name: identity.name, role: user.platformRoles[0] };
}

const save = (session: SupportSession) => updatePlatform((s) => ({ supportSessions: [session, ...s.supportSessions.filter((x) => x.id !== session.id)].slice(0, 100) }));

export const supportSessions = () => platformState().supportSessions.map((s) => sessionAt(s, Date.now()));
export const findSession = (id: string) => supportSessions().find((s) => s.id === id) ?? null;

const schoolAdmins = () => accessDb().users.filter((u) => u.status !== "deactivated" && u.roles.some((r) => r.roleId === "school-admin")).map((u) => u.id);

/** One line in both logs. */
function record(session: SupportSession, action: string, item: string, platformActorOf: { id: string; name: string; role: string }, schoolActor: { id: string; name: string; role: string }) {
  platformAudit.record({ actor: platformActorOf, action, item: `${item} · ${requireSchool(session.schoolId).name}`, targets: [session.schoolId, session.id] });
  withTenant(session.schoolId, () =>
    auditService.record({ module: "security", area: "support", action, item, actor: schoolActor, targets: [session.id], reason: session.reason }),
  );
}

const asSupport = (session: SupportSession) => ({
  id: `support-${session.platformUserId}`,
  name: `${session.mode === "manage" ? "Super Admin" : "Support"}: ${session.platformUserName}`,
  role: "school-admin",
});

function announceStart(session: SupportSession) {
  withTenant(session.schoolId, () =>
    emitNotification("support-session-started", {
      id: session.id, auto: "Support session", to: { userIds: schoolAdmins() },
      data: { person: session.platformUserName, detail: `${MODE_WORD[session.mode]} · ${session.reason}`, when: formatDateTime(accessNow()) },
    }),
  );
}

export function requestSupport(schoolId: string, mode: SupportMode, reason: string, durationMinutes?: number): SupportSession {
  const actor = platformActor(mode === "manage" ? "platform.schools.manage" : mode === "full" ? "platform.support.full" : "platform.support.access");
  const school = requireSchool(schoolId);
  if (school.status === "archived" && mode !== "manage") throw new Error("This school is archived.");
  const allowed = withTenant(schoolId, () => schoolSetting("system.supportFullAccess"));
  const session = openSession({ id: nextPlatformId("sup"), schoolId, platformUserId: actor.id, platformUserName: actor.name, mode, reason, durationMinutes }, allowed, Date.now());
  save(session);
  if (session.status === "active") {
    record(session, "support-started", `Support session started (${MODE_WORD[mode]})`, actor, asSupport(session));
    announceStart(session);
  } else {
    record(session, "support-requested", "Full support access requested", actor, asSupport(session));
    notifyPlatform({ at: new Date().toISOString(), type: "support-requested", title: `Waiting for ${school.name}`, detail: `${actor.name} asked for full support access`, schoolId });
    withTenant(schoolId, () =>
      emitNotification("support-access-requested", { id: session.id, actor: null, to: { userIds: schoolAdmins() }, data: { person: actor.name, reason: session.reason } }),
    );
  }
  return session;
}

/** A School Admin of the school answers a request for full access. */
export function decideSupport(sessionId: string, approve: boolean): SupportSession {
  const session = findSession(sessionId);
  if (!session) throw new Error("That support request no longer exists.");
  const me = currentSubject();
  if (session.schoolId !== currentSchoolId() || me.id.startsWith("support-") || !me.roles.some((r) => r.roleId === "school-admin")) {
    throw new Error("Only a School Admin of this school can answer.");
  }
  const decided = decideSession(session, approve, me.name, Date.now());
  save(decided);
  const by = { id: me.id, name: me.name, role: "school-admin" };
  const word = approve ? "approved" : "denied";
  record(decided, `support-${word}`, `Full support access ${word}`, by, by);
  resolveNotification({ module: "settings", recordId: sessionId, types: ["support-access-requested"], outcome: approve ? "Approved" : "Denied" });
  notifyPlatform({ at: new Date().toISOString(), type: "support-decided", title: `Support access ${word}`, detail: `${requireSchool(session.schoolId).name} · by ${me.name}`, schoolId: session.schoolId });
  if (approve) announceStart(decided);
  return decided;
}

/**
 * A Platform Super Admin goes straight into a school with full control: no
 * approval, no reason to type. Reuses their live session for that school.
 */
export function manageSchool(schoolId: string): SupportSession {
  const actor = platformActor("platform.schools.manage");
  const live = supportSessions().find((s) => s.schoolId === schoolId && s.platformUserId === actor.id && s.mode === "manage" && s.status === "active");
  const session = live ?? requestSupport(schoolId, "manage", "Platform administration", MANAGE_MINUTES);
  openSupport(session.id);
  return session;
}

/** The platform person goes into the school their live session is for. */
export function openSupport(sessionId: string) {
  const actor = platformActor("platform.support.access");
  const session = findSession(sessionId);
  if (!session || session.platformUserId !== actor.id) throw new Error("That support session isn't yours.");
  if (!isLive(session, Date.now())) throw new Error("That support session isn't active.");
  enterSupport(session.id, session.schoolId);
  switchTenant(session.schoolId);
  applySupportSubject(session);
}

/** Acting inside a school during support: its School Admin's view, named as support. */
export function applySupportSubject(session: SupportSession) {
  setSignedInUser({ ...asSupport(session), status: "active", roles: [{ roleId: "school-admin", source: "manual" }], twoStepEnabled: true, links: NO_LINKS });
}

function close(session: SupportSession, status: "ended" | "expired", by: { id: string; name: string; role: string }) {
  const closed: SupportSession = { ...session, status, endedAt: status === "expired" ? (session.expiresAt ?? Date.now()) : Date.now() };
  save(closed);
  record(closed, `support-${status}`, `Support session ${status}`, by, asSupport(closed));
  withTenant(closed.schoolId, () =>
    emitNotification("support-session-ended", { id: `${closed.id}:ended`, auto: "Support session", to: { userIds: schoolAdmins() }, data: { person: closed.platformUserName, detail: status === "expired" ? "The time ran out" : "Ended by support" } }),
  );
  if (getMockSession()?.supportSessionId === closed.id) leaveSupport();
}

/** Ended by the support person, or by a School Admin of the school. */
export function endSupport(sessionId: string) {
  const session = findSession(sessionId);
  if (!session || !findSchool(session.schoolId)) throw new Error("That support session no longer exists.");
  if (session.status !== "active" && session.status !== "pending") return;
  const mine = getMockSession()?.identityId === session.platformUserId;
  const me = currentSubject();
  if (!mine && !(session.schoolId === currentSchoolId() && me.roles.some((r) => r.roleId === "school-admin"))) throw new Error("You can't end that session.");
  const by = mine ? { id: session.platformUserId, name: session.platformUserName, role: "platform-support" } : { id: me.id, name: me.name, role: "school-admin" };
  close(session, "ended", by);
}

/** Closes sessions whose time has run out. Call it on a timer; returns how many. */
export function expireSupportSessions(now = Date.now()): number {
  const due = platformState().supportSessions.filter((s) => s.status === "active" && sessionAt(s, now).status === "expired");
  for (const session of due) close(session, "expired", { id: "system", name: "Automation", role: "system" });
  return due.length;
}

/** The live session the signed-in platform person is inside, if any. */
export function currentSupport(now = Date.now()): SupportSession | null {
  const id = getMockSession()?.supportSessionId;
  if (!id) return null;
  const session = platformState().supportSessions.find((s) => s.id === id);
  return session && isLive(session, now) ? session : null;
}
