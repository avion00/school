/** The rules of support sessions (platform → school). Pure: time is passed in. */
import type { SupportMode, SupportSession } from "@/types/tenancy";

export const DEFAULT_SUPPORT_MINUTES = 60;

export interface SupportRequest {
  id: string;
  schoolId: string;
  platformUserId: string;
  platformUserName: string;
  mode: SupportMode;
  reason: string;
  durationMinutes?: number;
}

const start = (session: SupportSession, now: number, approvedBy?: string): SupportSession => ({
  ...session,
  status: "active",
  startedAt: now,
  expiresAt: now + session.durationMinutes * 60_000,
  ...(approvedBy && { approvedBy }),
});

/**
 * A new session. Read-only and Super Admin sessions start at once; full access
 * waits for a School Admin unless the school allows it without approval.
 */
export function openSession(request: SupportRequest, schoolAllowsFull: boolean, now: number): SupportSession {
  const reason = request.reason.trim();
  if (!reason) throw new Error("Give the reason for the support session.");
  const session: SupportSession = {
    id: request.id,
    schoolId: request.schoolId,
    platformUserId: request.platformUserId,
    platformUserName: request.platformUserName,
    mode: request.mode,
    reason,
    status: "pending",
    requestedAt: new Date(now).toISOString(),
    startedAt: null,
    expiresAt: null,
    durationMinutes: request.durationMinutes ?? DEFAULT_SUPPORT_MINUTES,
  };
  return request.mode !== "full" || schoolAllowsFull ? start(session, now) : session;
}

export function decideSession(session: SupportSession, approve: boolean, by: string, now: number): SupportSession {
  if (session.status !== "pending") throw new Error("This request has already been answered.");
  return approve ? start(session, now, by) : { ...session, status: "denied", approvedBy: by, endedAt: now };
}

/** The session as it stands at `now`: an active one past its time has expired. */
export const sessionAt = (session: SupportSession, now: number): SupportSession =>
  session.status === "active" && session.expiresAt !== null && now >= session.expiresAt ? { ...session, status: "expired", endedAt: session.expiresAt } : session;

export const isLive = (session: SupportSession, now: number) => sessionAt(session, now).status === "active";

export const minutesLeft = (session: SupportSession, now: number) => (session.expiresAt === null ? 0 : Math.max(0, Math.ceil((session.expiresAt - now) / 60_000)));

export const READ_ONLY_MESSAGE = "Read-only support access: changes are blocked. Ask the school to approve full access.";
export const NO_SESSION_MESSAGE = "Platform users can open a school only through a support session.";
