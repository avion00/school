/**
 * Credentials just issued, waiting to be shown ONCE. Held in memory only, per
 * school; dismissing the card forgets the passwords.
 */
import { tenantState } from "@/lib/tenancy/tenantStore";
import { subscribeTenant } from "@/lib/tenancy/context";
import type { IssuedCredential, LinkedAccount } from "@/lib/auth/slips";

let waiting: IssuedCredential[] = [];
/** Existing accounts that just gained a child (no new password; they keep their login). */
let linked: LinkedAccount[] = [];
let version = 0;
const listeners = new Set<() => void>();
const publish = () => {
  version++;
  listeners.forEach((l) => l());
};

tenantState("issued-credentials", {
  init: () => ({ waiting: [] as IssuedCredential[], linked: [] as LinkedAccount[] }),
  save: () => ({ waiting, linked }),
  load: (state) => {
    waiting = state.waiting;
    linked = state.linked;
  },
});
subscribeTenant(publish);

export function offerCredentials(credentials: IssuedCredential[], linkedNow: LinkedAccount[] = []) {
  if (!credentials.length && !linkedNow.length) return;
  const fresh = new Set(credentials.map((c) => c.accountId));
  waiting = [...waiting.filter((c) => !fresh.has(c.accountId)), ...credentials];
  for (const l of linkedNow) {
    const same = linked.find((x) => x.accountId === l.accountId);
    linked = same ? linked.map((x) => (x === same ? { ...x, children: [...new Set([...x.children, ...l.children])] } : x)) : [...linked, l];
  }
  publish();
}

export const issuedCredentials = () => waiting;
export const issuedLinked = () => linked;
export const issuedVersion = () => version;

export function dismissCredentials() {
  waiting = [];
  linked = [];
  publish();
}

export function subscribeIssued(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
