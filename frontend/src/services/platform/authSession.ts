/**
 * Acting as the signed-in account: it belongs to exactly one school (or to the
 * platform), and that decides the school the app works in. Passwords and the
 * sign-in steps are in services/authService.ts.
 */
import { switchTenant, withTenant } from "@/lib/tenancy/context";
import { setDevUser, setSignedInUser } from "@/services/accessSession";
import { db as accessDb, subjectOf } from "@/services/accessStore";
import { platformState, updatePlatform } from "@/services/platform/platformStore";
import { getMockSession, saveSession } from "@/services/platform/sessionStore";
import type { User } from "@/types/access";
import type { Identity, Membership, SchoolId } from "@/types/tenancy";

export { getMockSession, mockSessionVersion, subscribeMockSession, type MockSession } from "@/services/platform/sessionStore";

export const identityById = (id: string | null | undefined) => platformState().identities.find((i) => i.id === id) ?? null;
export const platformUserOf = (identityId: string | null | undefined) => platformState().platformUsers.find((u) => u.identityId === identityId && u.status === "active") ?? null;

/** The school this person's account is in (none for platform staff). */
export const membershipsOf = (identityId: string) =>
  platformState().memberships.filter((m) => m.identityId === identityId && m.status !== "deactivated" && platformState().schools.some((s) => s.id === m.schoolId && s.status !== "archived"));

const accountIn = (schoolId: SchoolId, userId: string): User | null => withTenant(schoolId, () => accessDb().users.find((u) => u.id === userId) ?? null);

/**
 * The person behind a school account: their membership, made the first time the
 * account signs in.
 */
export function membershipFor(schoolId: SchoolId, user: User): Membership {
  const known = platformState().memberships.find((m) => m.schoolId === schoolId && m.userId === user.id);
  if (known) return known;
  const identity: Identity = {
    id: `id-${user.id}`, name: user.name, email: user.email ?? "", phone: user.phone ?? "", avatar: user.avatar,
    passwordMeta: { changedAt: null, mustChange: user.mustChangePassword }, twoStep: user.twoStepEnabled,
  };
  const membership: Membership = {
    identityId: identity.id, schoolId, roles: user.roles.map((r) => ({ ...r })), status: user.status === "invited" ? "invited" : "active",
    userId: user.id, linkedRecord: { ...user.linkedRecord },
  };
  updatePlatform((s) => ({
    identities: s.identities.some((i) => i.id === identity.id) ? s.identities : [...s.identities, identity],
    memberships: [...s.memberships, membership],
  }));
  return membership;
}

export class SignInError extends Error {}

/**
 * Be a school account: its school becomes the current one. Called once sign-in
 * has succeeded, and by the development panel.
 */
export function actAsSchoolUser(schoolId: SchoolId, userId: string, options: { remember?: boolean } = {}) {
  const account = accountIn(schoolId, userId);
  if (!account) throw new SignInError("That account no longer exists.");
  const membership = membershipFor(schoolId, account);
  switchTenant(schoolId);
  setDevUser(null);
  setSignedInUser(subjectOf(account));
  saveSession({ identityId: membership.identityId, accountId: userId, scope: "school", schoolId, remember: options.remember ?? true });
}

export function actAsPlatformUser(identityId: string, options: { remember?: boolean } = {}) {
  if (!platformUserOf(identityId)) throw new SignInError("That platform user no longer exists.");
  setDevUser(null);
  saveSession({ identityId, accountId: identityId, scope: "platform", schoolId: null, remember: options.remember ?? true });
}

export const signOutSession = () => saveSession(null);

/** A platform person goes into (and out of) a school; supportService checks the right to. */
export function enterSupport(supportSessionId: string, schoolId: SchoolId) {
  const session = getMockSession();
  if (session?.scope !== "platform") throw new SignInError("Only platform staff can open a support session.");
  saveSession({ ...session, schoolId, supportSessionId });
}

export function leaveSupport() {
  const session = getMockSession();
  if (session?.scope === "platform") saveSession({ identityId: session.identityId, accountId: session.accountId, scope: "platform", schoolId: null, remember: session.remember });
}

/** After a reload: act as the signed-in person's account again. */
export function restoreSchoolSubject() {
  const session = getMockSession();
  if (session?.scope !== "school" || !session.schoolId) return;
  const userId = session.accountId ?? membershipsOf(session.identityId).find((m) => m.schoolId === session.schoolId)?.userId;
  const user = userId ? accountIn(session.schoolId, userId) : null;
  if (!user || user.status === "deactivated") return saveSession(null);
  withTenant(session.schoolId, () => setSignedInUser(subjectOf(user)));
}
