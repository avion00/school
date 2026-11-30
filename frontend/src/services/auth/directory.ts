/**
 * Every account on the platform, from each school's records and the platform's
 * staff. The server keeps this as one table with unique constraints; here it is
 * gathered when sign-in or an availability check needs it.
 */
import { buildIndex, type Account, type AccountState, type CredentialIndex } from "@/lib/auth/accounts";
import { mockHash } from "@/lib/auth/password";
import { generatePlatformUsername, loginShort } from "@/lib/auth/username";
import { withTenant } from "@/lib/tenancy/context";
import { accountRecord } from "@/services/auth/accountStore";
import { db as accessDb } from "@/services/accessStore";
import { platformState } from "@/services/platform/platformStore";
import { DEMO_PASSWORD } from "@/services/secretVault";
import type { User } from "@/types/access";
import type { SchoolId } from "@/types/tenancy";

/** The part of a school's usernames that names the school ("sun"). */
export function schoolLoginName(schoolId: SchoolId): string {
  const { schools } = platformState();
  const own = schools.find((s) => s.id === schoolId);
  return loginShort(own?.code ?? "school", schools.filter((s) => s.id !== schoolId).map((s) => s.code));
}

const meta = (id: string) => {
  const r = accountRecord(id);
  return { hash: r.passwordHash ?? mockHash(id, DEMO_PASSWORD), changedAt: r.changedAt ?? null, temporary: !!r.temporary };
};

const stateOf = (user: User): AccountState => (user.status === "deactivated" ? "disabled" : user.status === "locked" ? "locked" : user.status === "invited" ? "invited" : "active");

export function schoolAccount(user: User, schoolId: SchoolId): Account {
  return {
    id: user.id,
    identityRef: `id-${user.id}`,
    schoolId,
    name: user.name,
    username: user.username,
    email: user.email ?? undefined,
    // A student's number is a guardian's: it signs the parent in, not the child.
    phone: user.type === "student" ? undefined : (user.phone ?? undefined),
    passwordMeta: meta(user.id),
    mustChangePassword: user.mustChangePassword,
    status: stateOf(user),
    failedAttempts: user.failedAttempts,
    lockedUntil: user.lockedUntil,
    twoStep: user.twoStepEnabled,
    lastLoginAt: user.lastLoginAt,
    createdBy: user.createdBy.by,
    credentialsIssuedAt: accountRecord(user.id).credentialsIssuedAt ?? null,
  };
}

export function platformAccounts(): Account[] {
  const { identities, platformUsers } = platformState();
  const taken = new Set<string>();
  return platformUsers.flatMap((u) => {
    const who = identities.find((i) => i.id === u.identityId);
    if (!who) return [];
    const r = accountRecord(who.id);
    const username = r.username ?? generatePlatformUsername(who.name, taken);
    taken.add(username);
    const lockedUntil = r.lockedUntil ?? null;
    return [{
      id: who.id,
      identityRef: who.id,
      schoolId: null,
      name: who.name,
      username,
      email: (r.email ?? who.email) || undefined,
      phone: (r.phone ?? who.phone) || undefined,
      passwordMeta: meta(who.id),
      mustChangePassword: r.mustChangePassword ?? who.passwordMeta.mustChange,
      status: (u.status === "deactivated" || r.disabled ? "disabled" : lockedUntil ? "locked" : "active") as AccountState,
      failedAttempts: r.failedAttempts ?? 0,
      lockedUntil,
      twoStep: r.twoStep ?? who.twoStep,
      lastLoginAt: r.lastLoginAt ?? null,
      createdBy: "Platform",
      credentialsIssuedAt: r.credentialsIssuedAt ?? null,
    }];
  });
}

export const accountsOfSchool = (schoolId: SchoolId): Account[] => withTenant(schoolId, () => accessDb().users.map((u) => schoolAccount(u, schoolId)));

export const allAccounts = (): Account[] => [...platformAccounts(), ...platformState().schools.flatMap((s) => accountsOfSchool(s.id))];

export const credentialIndex = (): CredentialIndex => buildIndex(allAccounts());

export const findAccount = (accountId: string): Account | null => allAccounts().find((a) => a.id === accountId) ?? null;

/** Every username in use, so a new one is unique across all schools. */
export const globalUsernames = (exceptId?: string): Set<string> => new Set(allAccounts().filter((a) => a.id !== exceptId).map((a) => a.username));
