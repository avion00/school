/**
 * The in-app notification store (mock mode). Events arrive through
 * `services/notify`; delivery rules live in lib/notifications. Outbound SMS and
 * email go to the Communication outbox: they are not kept here.
 */
import { tenantState } from "@/lib/tenancy/tenantStore";
import { currentSchoolId, withTenant, bindTenant } from "@/lib/tenancy/context";
import { idTag } from "@/lib/tenancy/ids";
import { effectiveAccess, type AccessSubject } from "@/lib/access/evaluate";
import { deliver, releaseDigests, type DeliveryContext } from "@/lib/notifications/deliver";
import { afterEscalation, dueEscalations, type EscalationStep } from "@/lib/notifications/escalation";
import { resolveNotifications, type Resolution } from "@/lib/notifications/resolve";
import { applyRetention } from "@/lib/notifications/retention";
import { ruleOf, type NotificationType } from "@/lib/notifications/rules";
import { addDays, addMinutes, dayOf } from "@/lib/notifications/time";
import type { EmitInput, ExternalSend, Notification, Person, Preferences } from "@/lib/notifications/types";
import { countTabs, filterNotifications, unreadCount, type NotificationFilter } from "@/lib/notifications/view";
import { diffPatch } from "@/lib/settings/diff";
import { resolveValue } from "@/lib/settings/resolve";
import { ACCESS_TODAY, accessNow, currentSubject, getSession, signedInSubject, subscribeSession } from "@/services/accessSession";
import { db as accessDb, lookups, subjectOf } from "@/services/accessStore";
import { toAccounts } from "@/services/outbox";
import { moduleAllowed } from "@/services/platform/plan";
import { MODULE_KEYS, type ModuleKey } from "@/types/tenancy";
import { commitSettings, getSettingsState, schoolSetting } from "@/services/settingsStore";
import type { User } from "@/types/access";

let items: Notification[] = [];
let seq = 0;
let version = 0;
/** Development: pretend this much time has passed (escalations, digests). */
let offset = 0;
const listeners = new Set<() => void>();
const arrivals = new Set<(list: Notification[]) => void>();
// Unit tests start with an empty list: building the demo history would load every module.
let seeding: Promise<void> | null = import.meta.env.MODE === "test" ? Promise.resolve() : null;

const newId = () => `ntf-${idTag(currentSchoolId())}${++seq}`;
export const notificationNow = () => (offset ? addMinutes(accessNow(), offset) : accessNow());

function publish(next: Notification[], arrived: Notification[] = []) {
  items = next;
  version++;
  listeners.forEach((l) => l());
  if (arrived.length) arrivals.forEach((l) => l(arrived));
}

/* ── People ───────────────────────────────────────────────────────────── */

let people = new WeakMap<User, Person>();
let peopleRoles = getSession().roles;

tenantState("notifications", {
  init: () => ({
    items: [] as Notification[], seq: 0, version: 0, offset: 0,
    seeding: (import.meta.env.MODE === "test" ? Promise.resolve() : null) as Promise<void> | null,
    people: new WeakMap<User, Person>(), peopleRoles: getSession().roles,
  }),
  save: () => ({ items, seq, version, offset, seeding, people, peopleRoles }),
  load: (s) => ({ items, seq, version, offset, seeding, people, peopleRoles } = s),
});

function personOf(subject: AccessSubject, user?: User): Person {
  const access = effectiveAccess(subject, { roles: getSession().roles, now: ACCESS_TODAY });
  return { id: subject.id, name: subject.name, roleIds: access.roleIds, permissions: access.permissions, scopes: access.scopes, links: subject.links, phone: user?.phone ?? null, contactId: user?.contactId ?? subject.id };
}

/** Everyone with an account, with what each may see. */
export function directory(): Person[] {
  if (peopleRoles !== getSession().roles) {
    peopleRoles = getSession().roles;
    people = new WeakMap();
  }
  const lookup = lookups();
  const list = accessDb().users.map((user) => {
    let person = people.get(user);
    if (!person) people.set(user, (person = personOf(subjectOf(user, lookup), user)));
    return person;
  });
  // The signed-in account (and whoever is being acted as) may not be one of the school's records.
  for (const subject of [currentSubject(), signedInSubject()]) if (!list.some((p) => p.id === subject.id)) list.push(personOf(subject));
  return list;
}

function preferences(roles: Map<string, string[]>) {
  return (personId: string): Preferences => {
    const state = getSettingsState();
    const context = { userId: personId, roleIds: roles.get(personId) ?? [] };
    const get = <K extends Parameters<typeof resolveValue>[1]>(key: K) => resolveValue(state, key, context);
    const matrix = get("notifications.matrix") as Record<string, ("app" | "sms" | "email")[]>;
    return {
      muted: get("notifications.muted") as string[],
      channels: (eventId) => matrix[eventId] ?? null,
      quiet: get("notifications.quietEnabled") ? { from: get("notifications.quietFrom") as string, to: get("notifications.quietTo") as string } : null,
      digest: { on: get("notifications.digest") === "daily", time: get("notifications.digestTime") as string },
    };
  };
}

function context(now: string, existing: Notification[], everyone = directory()): DeliveryContext {
  return {
    now,
    people: everyone,
    prefs: preferences(new Map(everyone.map((p) => [p.id, p.roleIds]))),
    schoolQuiet: schoolSetting("messaging.quietEnabled") ? { from: schoolSetting("messaging.quietFrom"), to: schoolSetting("messaging.quietTo") } : null,
    existing,
    newId,
  };
}

/* ── Outside the app ──────────────────────────────────────────────────── */

function sendExternal(list: ExternalSend[], everyone: Person[], trigger: string) {
  for (const send of list) {
    const person = everyone.find((p) => p.id === send.recipientId);
    if (!person) continue;
    const role = person.roleIds.includes("parent") ? "parents" : person.roleIds.includes("student") ? "students" : person.roleIds.some((r) => r.includes("teacher")) ? "teachers" : "staff";
    // Communication applies quiet hours to what it sends.
    toAccounts([{ contactId: person.contactId ?? person.id, name: person.name, phone: person.phone ?? null, role }], { source: "settings", trigger, channels: send.channels, title: send.title, body: send.body || send.title, kind: "alert", label: person.name });
  }
}

/* ── Writing ──────────────────────────────────────────────────────────── */

/** Notifications of modules outside the school's plan are not raised. */
const inPlan = (type: NotificationType) => {
  const module = ruleOf(type)?.module as string | undefined;
  const key = module === "fees" ? "finance" : (MODULE_KEYS as readonly string[]).includes(module ?? "") ? (module as ModuleKey) : null;
  return !key || moduleAllowed(key as ModuleKey);
};

function apply(type: NotificationType, input: EmitInput, everyone: Person[]) {
  if (!inPlan(type)) return;
  const result = deliver(type, input, context(input.at ?? notificationNow(), items, everyone));
  if (!result.added.length && !result.updated.length) return;
  const updated = new Map(result.updated.map((n) => [n.id, n]));
  publish([...result.added, ...items.map((n) => updated.get(n.id) ?? n)], [...result.added, ...result.updated].filter((n) => !n.heldUntil && !n.silent));
  sendExternal(result.external, everyone, ruleOf(type)?.label ?? "Notification");
}

/** Builds the demo's starting notifications the first time anything is needed. */
function ready(): Promise<void> {
  const school = currentSchoolId();
  seeding ??= import("@/services/notificationSeed")
    .then((m) => withTenant(school, () => m.seedNotifications()))
    .then(bindTenant((events: Awaited<ReturnType<typeof import("@/services/notificationSeed").seedNotifications>>) => {
      const everyone = directory();
      let list: Notification[] = [];
      for (const event of events.filter((e) => inPlan(e.type))) {
        // History arrives as it did then: no digest, quiet hours or outside messages.
        const result = deliver(event.type, event.input, { ...context(event.input.at!, list, everyone), schoolQuiet: null, prefs: (id) => ({ ...preferences(new Map())(id), digest: { on: false, time: "18:00" }, quiet: null }) });
        const updated = new Map(result.updated.map((n) => [n.id, n]));
        // Anything already old was chased at the time, so it isn't chased again now.
        const added = result.added.map((n) => ({
          ...n,
          readAt: event.read ? event.input.at! : null,
          escalation: { level: 2, lastAt: event.input.at! },
          ...(event.done && { priority: "done" as const, actions: [], resolvedAt: event.input.at!, resolvedBy: event.done.by, outcome: event.done.outcome }),
        }));
        list = [...added, ...list.map((n) => updated.get(n.id) ?? n)];
      }
      publish([...list, ...items]);
    }, school))
    .catch((error) => {
      if (import.meta.env.DEV) console.warn("Notification history unavailable", error);
    });
  return seeding;
}

const mine = () => items.filter((n) => n.recipientId === currentSubject().id);

/** Change some of the signed-in person's own notifications. */
function edit(ids: string[], patch: (n: Notification) => Notification) {
  const wanted = new Set(ids);
  const me = currentSubject().id;
  publish(items.map((n) => (wanted.has(n.id) && n.recipientId === me ? patch(n) : n)));
}

function escalate(step: EscalationStep, now: string, everyone: Person[]) {
  const n = step.notification;
  if (step.kind === "sms") {
    sendExternal([{ notificationId: n.id, recipientId: n.recipientId, channels: ["sms"], title: n.title, body: n.detail, sendAfter: null }], everyone, "Urgent notification unread");
  }
  if (step.kind === "backup") {
    const role = schoolSetting("messaging.backupApprover");
    const asked = new Set(items.filter((x) => x.record?.id === n.record?.id && x.type === n.type).map((x) => x.recipientId));
    const copies = everyone
      .filter((p) => p.roleIds.includes(role) && !asked.has(p.id))
      .map((p): Notification => ({ ...n, id: newId(), recipientId: p.id, detail: `Still waiting · ${n.detail}`, createdAt: now, readAt: null, escalation: { level: 2, lastAt: now } }));
    if (copies.length) publish([...copies, ...items], copies);
  }
}

/** The counter day is still open late in the afternoon: remind whoever closes it, once. */
async function remindCashClosing(now: string) {
  if (now.slice(11, 16) < "16:00") return;
  const school = currentSchoolId();
  const finance = await import("@/services/financeStore");
  withTenant(school, () => {
    const date = finance.financeToday();
    const id = `closing:${date}`;
    if (finance.isDayClosed(date) || items.some((n) => n.type === "cash-closing" && n.record?.id === id)) return;
    apply("cash-closing", { id, auto: "End of the counter day", at: now }, directory());
  });
}

export const notificationService = {
  ready,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  /** Newly delivered notifications that may be announced (toasts). */
  onArrive(listener: (list: Notification[]) => void): () => void {
    arrivals.add(listener);
    return () => void arrivals.delete(listener);
  },
  /** Goes up on every change. */
  version: () => version,
  now: notificationNow,
  mine,
  list: (filter: NotificationFilter = {}) => filterNotifications(mine(), filter, notificationNow()),
  counts: () => countTabs(mine(), notificationNow()),
  unread: () => unreadCount(mine(), notificationNow()),
  byId: (id: string) => mine().find((n) => n.id === id) ?? null,
  /** Everyone's (development tools and tests). */
  all: () => items,

  emit(type: NotificationType, input: EmitInput) {
    return ready().then(() => apply(type, input, directory()));
  },
  resolve(resolution: Resolution) {
    return ready().then(() => {
      const { list, changed } = resolveNotifications(items, resolution);
      if (changed.length) publish(list);
    });
  },

  markRead: (ids: string[]) => edit(ids, (n) => (n.readAt ? n : { ...n, readAt: notificationNow() })),
  markUnread: (ids: string[]) => edit(ids, (n) => ({ ...n, readAt: null })),
  markAllRead: () => notificationService.markRead(mine().filter((n) => !n.readAt && !n.archivedAt).map((n) => n.id)),
  archive: (ids: string[]) => edit(ids, (n) => ({ ...n, archivedAt: notificationNow(), readAt: n.readAt ?? notificationNow() })),
  unarchive: (ids: string[]) => edit(ids, (n) => ({ ...n, archivedAt: null })),
  snooze(ids: string[], until: "hour" | "tomorrow") {
    const now = notificationNow();
    const at = until === "hour" ? addMinutes(now, 60) : `${dayOf(addDays(now, 1))}T07:00:00`;
    edit(ids, (n) => ({ ...n, snoozedUntil: at }));
    return at;
  },
  /** Stop hearing about a kind: saved with the person's notification preferences. */
  setMuted(type: string, muted: boolean) {
    const me = currentSubject();
    const state = getSettingsState();
    const current = resolveValue(state, "notifications.muted", { userId: me.id, roleIds: me.roles.map((r) => r.roleId) });
    const next = muted ? [...new Set([...current, type])] : current.filter((t) => t !== type);
    commitSettings(diffPatch(state, { "notifications.muted": next }, "user", me.id));
  },

  /** Runs a button on a notification through the owning module, with its rules. */
  async perform(id: string, actionId: string, reason = ""): Promise<string> {
    const n = notificationService.byId(id);
    if (!n) throw new Error("That notification is no longer there.");
    if (n.resolvedAt) throw new Error(`Already handled by ${n.resolvedBy}.`);
    const action = n.actions.find((a) => a.id === actionId);
    if (!action) throw new Error("That action is no longer available.");
    const { runAction } = await import("@/services/notificationActions");
    const outcome = await runAction(n, action, reason);
    edit([id], (x) => ({ ...x, readAt: x.readAt ?? notificationNow() }));
    return outcome;
  },

  /** Digests, escalations and archiving. */
  runSchedulers() {
    return ready().then(async () => {
      const now = notificationNow();
      // Snoozed items whose time has come return unread.
      if (items.some((n) => n.snoozedUntil && n.snoozedUntil <= now)) publish(items.map((n) => (n.snoozedUntil && n.snoozedUntil <= now ? { ...n, snoozedUntil: null, readAt: null, createdAt: now } : n)));
      const released = releaseDigests(items, now, newId);
      if (released.digests.length || released.list !== items) publish(released.list, released.digests);
      const everyone = directory();
      const steps = dueEscalations(items, now, {
        urgentMinutes: schoolSetting("messaging.escalateMinutes"),
        approvalHours: schoolSetting("messaging.approvalReminderHours"),
        backupRole: schoolSetting("messaging.backupApprover"),
      });
      for (const step of steps) {
        const after = afterEscalation(step, now);
        publish(items.map((n) => (n.id === after.id ? after : n)), step.kind === "remind" ? [after] : []);
        escalate(step, now, everyone);
      }
      const kept = applyRetention(items, now, { archiveDays: schoolSetting("data.notificationDays"), doneDays: 7 });
      if (kept !== items) publish(kept);
      await remindCashClosing(now);
      return steps.length;
    });
  },

  /** Development: move the notification clock forward. */
  advance(minutes: number) {
    offset += minutes;
    publish([...items]);
    return notificationService.runSchedulers();
  },

  /** Tests: start over. */
  reset({ seed = false } = {}) {
    items = [];
    offset = 0;
    seeding = seed ? null : Promise.resolve();
    publish([]);
  },
};

// Switching person changes what "mine" means.
subscribeSession(() => {
  version++;
  listeners.forEach((l) => l());
});
