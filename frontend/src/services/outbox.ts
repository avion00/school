/**
 * How other modules' stores (attendance, finance, exams, timetable, teachers)
 * put their messages in the ONE communication outbox. Writes run one
 * microtask later, so a store that is still being built is never re-entered.
 */
import { captureSchool } from "@/lib/tenancy/context";
import { audienceOf, createMessage, db, dir, send } from "@/services/commStore";
import type { AudienceRole, AudienceRule, Channel, Contact, MessageKind, SourceModule } from "@/types/communication";

export interface OutboxInput {
  source: SourceModule;
  trigger: string;
  automationId?: string | null;
  /** Channels; attendance's "call" is a voice call. */
  channels: (Channel | "call")[];
  title: string;
  body: string;
  kind?: MessageKind;
  /** Audience label shown in Campaigns / Logs. */
  label: string;
}

const channelsOf = (list: (Channel | "call")[]): Channel[] => [...new Set(list.map((c) => (c === "call" ? "voice" : c)))];

function later(run: () => void) {
  const here = captureSchool();
  queueMicrotask(() => {
    try {
      here(run);
    } catch {
      // The source module already recorded its own entry; the outbox copy is best effort.
    }
  });
}

function go(input: OutboxInput, rules: AudienceRule[]) {
  if (!rules.length || !input.channels.length) return;
  send({ kind: input.kind ?? "message", source: input.source, trigger: input.trigger, automationId: input.automationId ?? null, audience: audienceOf(rules, input.label, "static"), channels: channelsOf(input.channels), content: { title: input.title, body: input.body } });
}

/** The parents of these students (siblings' parents once). */
export function toParents(studentIds: string[], input: OutboxInput) {
  later(() => {
    const d = dir();
    const ids = [...new Set(studentIds.map((id) => d.parentOf.get(id)).filter((x): x is string => !!x))];
    if (ids.length) go(input, [{ kind: "people", ids }]);
  });
}

/** Specific people by contact id (teachers use their teacher id). */
export function toPeople(ids: string[], input: OutboxInput) {
  later(() => {
    const known = ids.filter((id) => dir().byId.has(id));
    if (known.length) go(input, [{ kind: "people", ids: known }]);
  });
}

/** Everyone in these roles. */
export function toRoles(roles: AudienceRole[], input: OutboxInput) {
  later(() => go(input, roles.map((role) => ({ kind: "role" as const, role }))));
}

/** Parents of these sections ("c8-A"). */
export function toSections(sectionIds: string[], input: OutboxInput) {
  later(() => go(input, sectionIds.map((sectionId) => ({ kind: "section" as const, role: "parents" as const, sectionId }))));
}

/** A send that already happened at `at` (e.g. this morning's scheduled fee reminders), once per id. */
export function logSent(id: string, at: string, studentIds: string[], input: OutboxInput) {
  later(() => {
    if (db().messages.some((m) => m.id === id)) return;
    const d = dir();
    const ids = [...new Set(studentIds.map((sid) => d.parentOf.get(sid)).filter((x): x is string => !!x))];
    if (!ids.length) return;
    createMessage({ id, at, kind: input.kind ?? "reminder", source: input.source, trigger: input.trigger, automationId: input.automationId ?? null, audience: audienceOf([{ kind: "people", ids }], input.label, "static"), channels: channelsOf(input.channels), content: { title: input.title, body: input.body }, createdBy: "Automation" });
  });
}

export interface AccountContact {
  contactId: string;
  name: string;
  role: AudienceRole;
  phone: string | null;
  email?: string | null;
}

/**
 * Login details, reminders and security notices to account holders. People the
 * directory doesn't know yet (office staff, new accounts) are added to it.
 */
export function toAccounts(accounts: AccountContact[], input: OutboxInput) {
  later(() => {
    const d = dir();
    for (const a of accounts) {
      const known = d.byId.get(a.contactId);
      if (known) {
        // The directory may not have the address the account signs in with.
        if (!known.email && a.email) known.email = a.email;
        continue;
      }
      const contact: Contact = { id: a.contactId, name: a.name, role: a.role, phone: a.phone, email: a.email ?? null, hasApp: false, language: "en", optedOut: [], studentIds: [], detail: "Account" };
      d.contacts.push(contact);
      d.byId.set(contact.id, contact);
    }
    const ids = [...new Set(accounts.map((a) => a.contactId))];
    if (ids.length) go(input, [{ kind: "people", ids }]);
  });
}
