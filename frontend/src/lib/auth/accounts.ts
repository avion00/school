/**
 * One account per person per school (or a platform account), and the global
 * index that turns what someone types into exactly one account. Pure.
 */
import { detectIdentifier, mobileDigits, normalizeIdentifier, type IdentifierKind } from "./identifier";

export type AccountState = "active" | "invited" | "locked" | "disabled";

export interface PasswordMeta {
  /** Mock hash: the server will use a real password hash. */
  hash: string;
  changedAt: string | null;
  temporary: boolean;
}

export interface Account {
  id: string;
  /** The person behind it (one per account in the demo). */
  identityRef: string;
  /** Null for platform staff. */
  schoolId: string | null;
  name: string;
  username: string;
  email?: string;
  /** The number usable to sign in (students have none: theirs is a guardian's). */
  phone?: string;
  passwordMeta: PasswordMeta;
  mustChangePassword: boolean;
  status: AccountState;
  failedAttempts: number;
  lockedUntil: string | null;
  twoStep: boolean;
  lastLoginAt: string | null;
  createdBy: string;
  credentialsIssuedAt: string | null;
}

export type Indexed = Pick<Account, "id" | "username" | "email" | "phone">;

export interface CredentialIndex {
  username: Map<string, string[]>;
  email: Map<string, string[]>;
  phone: Map<string, string[]>;
}

const push = (map: Map<string, string[]>, key: string, id: string) => {
  const list = map.get(key);
  if (!list) map.set(key, [id]);
  else if (!list.includes(id)) list.push(id);
};

export function buildIndex(accounts: Iterable<Indexed>): CredentialIndex {
  const index: CredentialIndex = { username: new Map(), email: new Map(), phone: new Map() };
  for (const a of accounts) {
    push(index.username, normalizeIdentifier(a.username, "username"), a.id);
    if (a.email) push(index.email, normalizeIdentifier(a.email, "email"), a.id);
    const phone = a.phone ? mobileDigits(a.phone) : null;
    if (phone) push(index.phone, phone, a.id);
  }
  return index;
}

export type Resolution =
  | { status: "found"; accountId: string; kind: IdentifierKind }
  /** The email or phone belongs to several accounts, so it can't be used to sign in. */
  | { status: "ambiguous"; kind: "email" | "phone" }
  | { status: "unknown"; kind: IdentifierKind };

export function resolveLogin(index: CredentialIndex, typed: string): Resolution {
  const kind = detectIdentifier(typed);
  // A username made of digits is not possible, so a phone-like entry is only ever a phone.
  const ids = index[kind].get(normalizeIdentifier(typed, kind)) ?? [];
  if (ids.length === 1) return { status: "found", accountId: ids[0], kind };
  if (ids.length > 1 && kind !== "username") return { status: "ambiguous", kind };
  return { status: "unknown", kind };
}

export const AMBIGUOUS_MESSAGE: Record<"email" | "phone", string> = {
  phone: "This phone number is linked to more than one account — please sign in with your username.",
  email: "This email address is linked to more than one account — please sign in with your username.",
};

/** Is this identifier free for the account `ownId` to use? */
export function isAvailable(index: CredentialIndex, kind: IdentifierKind, value: string, ownId?: string): boolean {
  return (index[kind].get(normalizeIdentifier(value, kind)) ?? []).every((id) => id === ownId);
}

/** Identifiers used by more than one account (usernames must never appear here). */
export const duplicates = (index: CredentialIndex, kind: IdentifierKind) => [...index[kind]].filter(([, ids]) => ids.length > 1).map(([value]) => value);
