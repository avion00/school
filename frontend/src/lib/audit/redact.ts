/**
 * What a viewer may read of an entry. Secrets are masked for everyone, always;
 * phone numbers and fee amounts follow the viewer's field permissions. The
 * stored entry is never changed: this makes a copy for display and export.
 */
import type { AuditEntry, AuditFieldChange } from "@/types/access";

import type { AuditScope, AuditViewer } from "./scope";

export const MASK = "••••••";
export const HIDDEN = "Hidden for your role";

const SECRET_NAME = /(secret|password|passcode|api[-_ ]?key|private[-_ ]?key|token|pin\b|otp|recovery code)/i;
/** "key: sk_live_abc123", "password=hunter2" inside free text. */
const SECRET_IN_TEXT = /\b((?:secret(?: key)?|password|api key|token|otp|pin)\s*[:=]\s*)(\S+)/gi;
const KEY_LIKE = /\b(?:sk|pk|key|tok)_[A-Za-z0-9_]{6,}\b/g;
const PHONE = /(?:\+977[- ]?)?\b9[678]\d{8}\b/g;
const MONEY = /\b(?:Rs\.?|NPR)\s?[\d,]+(?:\.\d+)?/g;

export const isSecretField = (name: string) => SECRET_NAME.test(name);

/** Entries about keys, passwords and two-step sign-in. */
export const isSecretEntry = (e: Pick<AuditEntry, "action" | "item" | "area" | "changes">) =>
  e.action === "key-changed" || e.area === "integrations" || SECRET_NAME.test(e.item) || !!e.changes?.some((c) => isSecretField(c.field) || isSecretField(c.label));

const maskPhoneText = (text: string) => text.replace(PHONE, (p) => `${p.slice(0, p.length - 8)}••••••${p.slice(-2)}`);

export function redact<T extends AuditEntry>(entry: T, viewer: Pick<AuditViewer, "phones" | "fees">, scope?: Pick<AuditScope, "secretDetails"> | null): T {
  const hideDetails = isSecretEntry(entry) && scope?.secretDetails === false;
  const clean = (text: string): string => {
    let out = text.replace(SECRET_IN_TEXT, `$1${MASK}`).replace(KEY_LIKE, MASK);
    if (!viewer.phones) out = maskPhoneText(out);
    if (!viewer.fees && entry.module === "fees") out = out.replace(MONEY, "Rs •••");
    return out;
  };
  const value = (v: string | null, secret: boolean) => (v === null ? null : secret ? MASK : hideDetails ? HIDDEN : clean(v));
  const change = (c: AuditFieldChange): AuditFieldChange => {
    const secret = isSecretField(c.field) || isSecretField(c.label);
    return { ...c, before: value(c.before, secret), after: value(c.after, secret) };
  };
  const secretLine = entry.action === "key-changed";
  return {
    ...entry,
    item: clean(entry.item),
    before: value(entry.before, secretLine),
    after: value(entry.after, secretLine),
    reason: entry.reason ? clean(entry.reason) : entry.reason,
    rule: entry.rule,
    changes: entry.changes?.map(change),
    meta: entry.meta && Object.fromEntries(Object.entries(entry.meta).map(([k, v]) => [k, isSecretField(k) ? MASK : typeof v === "string" ? clean(v) : v])),
  };
}
