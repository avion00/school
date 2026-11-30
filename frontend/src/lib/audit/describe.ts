/** An entry as a sentence: "Anita Karki voided receipt RCP-2082-004790 — reason: duplicate entry". */
import type { AuditEntry, AuditKind } from "@/types/access";

import { kindOf } from "./kinds";

const VERB: Record<string, string> = {
  voided: "voided",
  refunded: "refunded",
  waived: "waived",
  generated: "generated",
  closed: "closed",
  matched: "matched",
  requested: "asked to change",
  reminded: "sent a reminder about",
  unlocked: "unlocked",
  locked: "locked",
  deactivated: "deactivated",
  reactivated: "reactivated",
  "password-reset": "reset the password of",
  published: "published",
  submitted: "submitted",
  returned: "returned",
};

const KIND_VERB: Record<AuditKind, string> = {
  create: "created",
  update: "changed",
  delete: "removed",
  approve: "approved",
  reject: "rejected",
  "view-sensitive": "viewed",
  export: "exported",
  print: "printed",
  "sign-in": "signed in",
  "sign-out": "signed out",
  "sign-in-failed": "could not sign in",
  "permission-change": "changed access for",
  "settings-change": "changed the setting",
  revert: "reverted",
  "access-request": "asked for access to",
  "access-grant": "gave access to",
  other: "updated",
};

const noun = (type: string) => type.replace(/-/g, " ");

export function describe(entry: AuditEntry): string {
  const who = entry.actor.name;
  const kind = kindOf(entry);
  const why = entry.reason ? ` — ${entry.result === "failed" ? "failed" : "reason"}: ${entry.reason}` : "";
  if (kind === "sign-in" || kind === "sign-out" || kind === "sign-in-failed") return `${who} ${KIND_VERB[kind]}${why}`;
  const record = entry.record;
  if (record) {
    const verb = entry.result === "failed" ? `tried to ${entry.action.replace(/ed$/, "")}` : (VERB[entry.action] ?? KIND_VERB[kind]);
    const type = noun(record.type);
    // "receipt RCP-1" rather than "receipt Receipt RCP-1".
    const label = record.label.toLowerCase().startsWith(type.toLowerCase()) ? record.label.slice(type.length).trim() : record.label;
    return `${who} ${verb} ${type} ${label}${why}`.replace(/\s+/g, " ");
  }
  return `${who}: ${entry.item}${why}`;
}
