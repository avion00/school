/**
 * Credentials just issued, waiting to be shown ONCE. Held in memory only, per
 * school; dismissing the card forgets the passwords.
 */
import { tenantState } from "@/lib/tenancy/tenantStore";
import { subscribeTenant } from "@/lib/tenancy/context";
import type { IssuedCredential } from "@/lib/auth/slips";

let waiting: IssuedCredential[] = [];
let version = 0;
const listeners = new Set<() => void>();
const publish = () => {
  version++;
  listeners.forEach((l) => l());
};

tenantState("issued-credentials", {
  init: () => [] as IssuedCredential[],
  save: () => waiting,
  load: (list) => (waiting = list),
});
subscribeTenant(publish);

export function offerCredentials(credentials: IssuedCredential[]) {
  if (!credentials.length) return;
  const fresh = new Set(credentials.map((c) => c.accountId));
  waiting = [...waiting.filter((c) => !fresh.has(c.accountId)), ...credentials];
  publish();
}

export const issuedCredentials = () => waiting;
export const issuedVersion = () => version;

export function dismissCredentials() {
  waiting = [];
  publish();
}

export function subscribeIssued(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
