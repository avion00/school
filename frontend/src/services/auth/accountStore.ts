/**
 * What sign-in knows about accounts beyond the school's own records: password
 * hashes, lock state of platform accounts and the changes made to sign-in
 * details. Saved to `sms:platform:accounts` so they survive reloads. The server
 * keeps all of this; nothing here is secure.
 */
import { mockHash } from "@/lib/auth/password";
import { platformKey, readJson, removeKey, writeJson } from "@/lib/tenancy/storage";
import { DEMO_PASSWORD } from "@/services/secretVault";

export interface AccountRecord {
  /** Absent: the demo's default password. */
  passwordHash?: string;
  changedAt?: string | null;
  temporary?: boolean;
  mustChangePassword?: boolean;
  username?: string;
  email?: string | null;
  phone?: string | null;
  twoStep?: boolean;
  disabled?: boolean;
  /** Platform accounts only (school accounts keep these on the school's record). */
  failedAttempts?: number;
  lockedUntil?: string | null;
  lastLoginAt?: string | null;
  credentialsIssuedAt?: string | null;
}

const KEY = platformKey("accounts");
let records = readJson<Record<string, AccountRecord>>(KEY, {});
const listeners = new Set<() => void>();
let version = 0;

export const accountRecord = (accountId: string): AccountRecord => records[accountId] ?? {};

export function patchAccount(accountId: string, patch: AccountRecord) {
  records = { ...records, [accountId]: { ...records[accountId], ...patch } };
  version++;
  writeJson(KEY, records);
  listeners.forEach((l) => l());
}

export const passwordMatches = (accountId: string, password: string) => mockHash(accountId, password) === (records[accountId]?.passwordHash ?? mockHash(accountId, DEMO_PASSWORD));

export function setPassword(accountId: string, password: string, options: { temporary: boolean; mustChange: boolean; at: string }) {
  patchAccount(accountId, {
    passwordHash: mockHash(accountId, password),
    changedAt: options.at,
    temporary: options.temporary,
    mustChangePassword: options.mustChange,
    ...(options.temporary && { credentialsIssuedAt: options.at }),
  });
}

export const accountVersion = () => version;

export function subscribeAccounts(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** "Reset all passwords to dev defaults": every changed sign-in detail is forgotten. */
export function resetAccountRecords() {
  records = {};
  version++;
  removeKey(KEY);
  listeners.forEach((l) => l());
}
