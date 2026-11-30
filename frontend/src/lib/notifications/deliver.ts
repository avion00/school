/**
 * One event → the notifications it creates: who receives it (within what they
 * may see), their preferences, duplicates, grouping, quiet hours, the digest,
 * and what should also leave the app through Communication.
 */
import { scopeAllows } from "@/lib/access/scope";
import { moduleOf, type ModuleId } from "@/lib/access/permissions";
import type { NotifyChannel } from "@/types/settings";

import { ruleOf, type NotificationRule, type NotificationType, type RecipientSpec } from "./rules";
import { addMinutes, dayOf, inQuietHours, minutesBetween, nextAt } from "./time";
import type { EmitInput, ExternalSend, Notification, Person, Portal, Preferences, Quiet, Targets } from "./types";

export const DEDUPE_MINUTES = 10;

export interface DeliveryContext {
  now: string;
  people: Person[];
  prefs: (personId: string) => Preferences;
  /** The school's quiet hours (a person's own take precedence). */
  schoolQuiet: Quiet | null;
  /** Notifications already stored (for duplicates and grouping). */
  existing: Notification[];
  newId: () => string;
  dedupeMinutes?: number;
}

export interface Delivery {
  added: Notification[];
  updated: Notification[];
  external: ExternalSend[];
  /** Recipients left out because they muted this kind. */
  muted: string[];
}

export function portalOf(person: Pick<Person, "roleIds">): Portal {
  const only = (id: string) => person.roleIds.length > 0 && person.roleIds.every((r) => r === id);
  if (only("parent")) return "parent";
  if (only("student")) return "student";
  if (person.roleIds.length > 0 && person.roleIds.every((r) => r === "teacher" || r === "class-teacher")) return "teacher";
  return "staff";
}

const overlaps = (a: readonly string[], b: readonly string[] | undefined) => !!b && a.some((x) => b.includes(x));

/** May this person see the sections an event concerns? */
function withinScope(person: Person, module: ModuleId, targets: Targets): boolean {
  if (!targets.sectionIds?.length) return true;
  const scope = person.scopes[module];
  if (!scope) return false;
  return targets.sectionIds.some((sectionId) => scopeAllows(scope, person.links, { sectionId }));
}

function matches(spec: RecipientSpec, person: Person, targets: Targets, rule: NotificationRule): boolean {
  const links = person.links;
  switch (spec.to) {
    case "users":
      return !!targets.userIds?.includes(person.id) || (!!person.contactId && !!targets.contactIds?.includes(person.contactId));
    case "teachers":
      return !!links.recordId && !!targets.teacherIds?.includes(links.recordId) && (person.roleIds.includes("teacher") || person.roleIds.includes("class-teacher"));
    case "class-teacher":
      return overlaps(links.classTeacherOf ?? [], targets.sectionIds);
    case "parents":
      return overlaps(links.childIds ?? [], targets.studentIds);
    case "students":
      return !!links.studentId && !!targets.studentIds?.includes(links.studentId);
    case "roles":
      return overlaps(person.roleIds, spec.roles);
    case "can":
      return person.permissions.has(spec.permission) && withinScope(person, moduleOf(spec.permission) ?? (rule.module as ModuleId), targets);
  }
}

/** Everyone a rule reaches for these targets, once each. */
export function recipientsFor(type: NotificationType, input: Pick<EmitInput, "to" | "actor">, people: Person[]): Person[] {
  const rule = ruleOf(type);
  if (!rule) return [];
  const targets = input.to ?? {};
  return people.filter((p) => {
    if (!rule.includeActor && input.actor?.id === p.id) return false;
    // An approval is never sent to the person who asked.
    if (!p.permissions.has("notifications.view")) return false;
    return rule.recipients.some((spec) => matches(spec, p, targets, rule));
  });
}

const channelsFor = (rule: NotificationRule, prefs: Preferences): NotifyChannel[] => {
  const wanted = rule.external ?? [];
  const chosen = rule.eventId ? prefs.channels(rule.eventId) : null;
  // Notices a person can't mute also ignore their channel choices.
  return rule.mutable === false || !chosen ? wanted : wanted.filter((c) => chosen.includes(c));
};

export function deliver(type: NotificationType, input: EmitInput, ctx: DeliveryContext): Delivery {
  const out: Delivery = { added: [], updated: [], external: [], muted: [] };
  const rule = ruleOf(type);
  if (!rule) return out;
  const now = input.at ?? ctx.now;
  const data = input.data ?? {};
  const member = input.member ?? input.id;
  const dedupeKey = `${type}:${input.id}:${member}`;
  const groupKey = rule.group?.(data) ?? null;

  for (const person of recipientsFor(type, input, ctx.people)) {
    const prefs = ctx.prefs(person.id);
    if (rule.mutable !== false && prefs.muted.includes(type)) {
      out.muted.push(person.id);
      continue;
    }
    const mine = ctx.existing.filter((n) => n.recipientId === person.id);
    const window = ctx.dedupeMinutes ?? DEDUPE_MINUTES;
    if (mine.some((n) => n.dedupeKey === dedupeKey && !n.resolvedAt && Math.abs(minutesBetween(n.createdAt, now)) < window)) continue;

    const group = groupKey ? mine.find((n) => n.groupKey === groupKey && !n.readAt && !n.archivedAt && !n.resolvedAt && dayOf(n.createdAt) === dayOf(now)) : null;
    if (group) {
      if (group.members.includes(member)) continue;
      const members = [...group.members, member];
      out.updated.push({
        ...group,
        members,
        title: rule.groupedTitle ? rule.groupedTitle(data, members.length) : group.title,
        detail: rule.detail(data),
        data,
        createdAt: now,
        dedupeKey,
      });
      continue;
    }

    const quiet = prefs.quiet ?? ctx.schoolQuiet;
    const quietNow = rule.priority !== "urgent" && !!quiet && inQuietHours(now, quiet);
    const held = rule.digestible && rule.priority !== "urgent" && prefs.digest.on ? nextAt(now, prefs.digest.time) : null;
    const id = ctx.newId();
    out.added.push({
      id,
      recipientId: person.id,
      type,
      category: rule.category,
      priority: rule.priority,
      title: rule.title(data),
      detail: rule.detail(data),
      actor: input.auto ? null : (input.actor ?? null),
      source: input.auto ? { kind: "auto", rule: input.auto } : { kind: "person" },
      record: { module: rule.module, id: input.id, route: rule.route(data, input.id, portalOf(person)) },
      actions: (rule.actions ?? []).filter((a) => !a.requiresPermission || person.permissions.has(a.requiresPermission)),
      data,
      groupKey,
      dedupeKey,
      members: [member],
      mention: !!rule.mention,
      createdAt: now,
      readAt: null,
      archivedAt: null,
      snoozedUntil: null,
      resolvedAt: null,
      resolvedBy: null,
      outcome: null,
      heldUntil: held,
      silent: quietNow,
      escalation: { level: 0, lastAt: null },
    });
    const channels = channelsFor(rule, prefs);
    if (channels.length && !held) {
      const sendAfter = quietNow && quiet ? nextAt(now, quiet.to) : null;
      out.external.push({ notificationId: id, recipientId: person.id, channels, title: rule.title(data), body: rule.detail(data), sendAfter });
    }
  }
  return out;
}

/** Digest times that have arrived: each person's held notifications become one summary. */
export function releaseDigests(list: Notification[], now: string, newId: () => string): { list: Notification[]; digests: Notification[] } {
  const due = list.filter((n) => n.heldUntil && n.heldUntil <= now);
  if (!due.length) return { list, digests: [] };
  const byPerson = new Map<string, Notification[]>();
  for (const n of due) byPerson.set(n.recipientId, [...(byPerson.get(n.recipientId) ?? []), n]);

  const digests: Notification[] = [];
  const folded = new Set<string>();
  const alone = new Set<string>();
  for (const [recipientId, items] of byPerson) {
    if (items.length === 1) {
      alone.add(items[0].id);
      continue;
    }
    const rule = ruleOf("digest")!;
    const data = { count: items.length, summary: items.slice(0, 3).map((n) => n.title).join(" · ") + (items.length > 3 ? ` · and ${items.length - 3} more` : "") };
    items.forEach((n) => folded.add(n.id));
    digests.push({
      ...items[0],
      id: newId(),
      recipientId,
      type: "digest",
      category: rule.category,
      priority: "info",
      title: rule.title(data),
      detail: rule.detail(data),
      actor: null,
      source: { kind: "auto", rule: "Daily digest" },
      record: { module: "system", id: "digest", route: "/notifications?tab=all" },
      actions: rule.actions ?? [],
      data,
      groupKey: null,
      dedupeKey: null,
      members: items.map((n) => n.id),
      mention: false,
      createdAt: now,
      readAt: null,
      heldUntil: null,
      silent: false,
    });
  }
  return {
    digests,
    list: [
      ...digests,
      ...list.map((n) => {
        if (alone.has(n.id)) return { ...n, heldUntil: null, createdAt: now };
        // Kept (they are in the digest), filed away so they aren't listed twice.
        if (folded.has(n.id)) return { ...n, heldUntil: null, archivedAt: now };
        return n;
      }),
    ],
  };
}

export const remindAfter = (now: string, hours: number) => addMinutes(now, hours * 60);
