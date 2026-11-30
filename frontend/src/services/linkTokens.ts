/** Demo invite and password-reset links, with an expiry. The server issues the real ones. */
import { addDays } from "@/lib/notifications/time";
import { accessNow } from "@/services/accessSession";
import { toAccounts } from "@/services/outbox";
import { currentSchoolId } from "@/lib/tenancy/context";
import { idTag } from "@/lib/tenancy/ids";
import { nextSequence } from "@/lib/tenancy/sequences";
import { tenantMap } from "@/lib/tenancy/tenantStore";
import { seedProfile } from "@/mocks/schools";

export type LinkKind = "invite" | "reset";

export interface LinkToken {
  token: string;
  kind: LinkKind;
  sentTo: string;
  expiresAt: string;
}

const tokens = tenantMap<string, LinkToken>("link-tokens", () => {
  const { domain, tag } = seedProfile();
  const demo = (name: string) => (tag ? `${name}-${tag}` : name);
  return [
    { token: demo("invite-demo-expired"), kind: "invite" as const, sentTo: `new.teacher@${domain}`, expiresAt: "2025-11-19T10:00:00" },
    { token: demo("reset-demo-expired"), kind: "reset" as const, sentTo: `principal@${domain}`, expiresAt: "2025-11-25T10:00:00" },
    { token: demo("invite-demo"), kind: "invite" as const, sentTo: `new.teacher@${domain}`, expiresAt: "2025-12-31T10:00:00" },
  ].map((t) => [t.token, t] as const);
});

export type LinkState = { state: "valid" | "expired"; link: LinkToken } | { state: "unknown" };

export function checkLink(token: string): LinkState {
  const link = tokens.get(token);
  if (!link) return { state: "unknown" };
  return { state: link.expiresAt >= accessNow() ? "valid" : "expired", link };
}

/** Replaces an old link with a fresh one and sends it. */
export function sendNewLink(old: LinkToken | null, email: string, kind: LinkKind = "reset"): LinkToken {
  const what = old?.kind ?? kind;
  const link: LinkToken = { token: `${what}-new-${idTag(currentSchoolId())}${nextSequence(currentSchoolId(), "link-token")}`, kind: what, sentTo: email, expiresAt: addDays(accessNow(), 7) };
  if (old) tokens.delete(old.token);
  tokens.set(link.token, link);
  toAccounts([{ contactId: `link:${email}`, name: email, phone: null, role: "staff" }], { source: "users", trigger: "New sign-in link", channels: ["email"], title: what === "invite" ? "Your invitation" : "Reset your password", body: "Use the new link to continue. It works for seven days.", label: email });
  return link;
}
