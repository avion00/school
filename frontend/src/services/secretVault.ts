/**
 * Secrets in mock mode: kept in memory only. They are never written to
 * localStorage, put into backups or recorded in the audit log.
 *
 * With a server, secrets (gateway keys, SMTP and SMS passwords, user
 * passwords, recovery codes) are stored and used ONLY on the backend; the
 * frontend sends a new value once and afterwards sees only "set / not set".
 */
import { SEED_SECRETS } from "@/mocks/settings";
import { tenantState } from "@/lib/tenancy/tenantStore";

/** The password every demo account starts with. */
export const DEMO_PASSWORD = "School@2026";

let vault = new Map<string, string>(Object.entries(SEED_SECRETS));
tenantState("secrets", { init: () => new Map<string, string>(Object.entries(SEED_SECRETS)), save: () => vault, load: (s) => (vault = s) });

export const secretVault = {
  get: (key: string) => vault.get(key) ?? null,
  set: (key: string, value: string) => void vault.set(key, value),
  remove: (key: string) => void vault.delete(key),
  reset: () => {
    vault = new Map(Object.entries(SEED_SECRETS));
  },
};

/** "••••••••4f2A": enough to recognise a key, not to use it. */
export const maskSecret = (value: string) => `${"•".repeat(8)}${value.slice(-4)}`;
