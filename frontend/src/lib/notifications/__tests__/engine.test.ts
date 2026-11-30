import { describe, expect, it } from "vitest";

import { effectiveAccess, type AccessSubject } from "@/lib/access/evaluate";
import { NO_LINKS, type AccessLinks } from "@/lib/access/scope";

import { deliver, recipientsFor, releaseDigests, type DeliveryContext } from "../deliver";
import { afterEscalation, dueEscalations } from "../escalation";
import { resolveNotifications } from "../resolve";
import { applyRetention } from "../retention";
import { inQuietHours, nextAt } from "../time";
import type { Notification, Person, Preferences } from "../types";
import { countTabs, filterNotifications, groupByDay } from "../view";

const NOW = "2025-11-26T10:30:00";

function person(id: string, roleIds: string[], links: Partial<AccessLinks> = {}): Person {
  const subject: AccessSubject = { id, name: id, status: "active", roles: roleIds.map((roleId) => ({ roleId, source: "manual" })), twoStepEnabled: true, links: { ...NO_LINKS, ...links } };
  const access = effectiveAccess(subject, { now: NOW });
  return { id, name: id, roleIds: access.roleIds, permissions: access.permissions, scopes: access.scopes, links: subject.links };
}

const PEOPLE = [
  person("admin", ["school-admin"]),
  person("principal", ["principal"]),
  person("accountant", ["accountant"]),
  person("teacher8a", ["class-teacher"], { recordId: "t1", classTeacherOf: ["c8-A"], teachesSectionIds: ["c8-A"] }),
  person("teacher9b", ["class-teacher"], { recordId: "t2", classTeacherOf: ["c9-B"], teachesSectionIds: ["c9-B"] }),
  person("parent", ["parent"], { childIds: ["s1"], childSectionIds: ["c8-A"] }),
];

const PREFS: Preferences = { muted: [], channels: () => null, quiet: null, digest: { on: false, time: "18:00" } };

function context(over: Partial<DeliveryContext> = {}, prefs: Record<string, Partial<Preferences>> = {}): DeliveryContext {
  let n = 0;
  return { now: NOW, people: PEOPLE, prefs: (id) => ({ ...PREFS, ...prefs[id] }), schoolQuiet: { from: "21:00", to: "07:00" }, existing: [], newId: () => `n${++n}`, ...over };
}

const ids = (list: Notification[]) => list.map((n) => n.recipientId).sort();

describe("recipients", () => {
  it("sends approvals to those who may decide, never to the person asking", () => {
    const out = deliver("teacher-leave-requested", { id: "l1", actor: { id: "principal", name: "Principal" }, data: { person: "Sita" } }, context());
    expect(ids(out.added)).toEqual(["admin"]);
  });

  it("respects data scope: only the class teacher of that section", () => {
    const people = recipientsFor("student-absent", { to: { sectionIds: ["c8-A"], studentIds: ["s1"] } }, PEOPLE);
    expect(people.map((p) => p.id)).toEqual(["teacher8a"]);
  });

  it("reaches a child's parent and the accountant for payments", () => {
    const out = deliver("payment-received", { id: "r1", to: { studentIds: ["s1"] }, data: { amount: "Rs 500" } }, context());
    expect(ids(out.added)).toEqual(["accountant", "parent"]);
    expect(out.added.find((n) => n.recipientId === "parent")?.record?.route).toBe("/parent");
  });

  it("offers an action only to people allowed to take it", () => {
    const out = deliver("student-leave-requested", { id: "l2", to: { sectionIds: ["c8-A"] }, data: { person: "Aarav" } }, context());
    expect(out.added.find((n) => n.recipientId === "teacher8a")?.actions.map((a) => a.kind)).toEqual(["approve", "reject"]);
    expect(ids(out.added)).not.toContain("teacher9b");
  });
});

describe("preferences, quiet hours and channels", () => {
  it("creates nothing for a muted kind, but can't mute security", () => {
    const muted = context({}, { admin: { muted: ["teacher-leave-requested", "new-device"] } });
    expect(ids(deliver("teacher-leave-requested", { id: "l1" }, muted).added)).toEqual(["principal"]);
    expect(deliver("new-device", { id: "u1", to: { userIds: ["admin"] } }, muted).added).toHaveLength(1);
  });

  it("holds outside messages and stays silent in quiet hours, except when urgent", () => {
    const night = context({ now: "2025-11-26T22:00:00" });
    const quiet = deliver("maintenance-scheduled", { id: "m" }, night).added[0];
    expect(quiet.silent).toBe(true);
    const urgent = deliver("backup-failed", { id: "b" }, night);
    expect(urgent.added[0].silent).toBe(false);
    expect(urgent.external[0]).toMatchObject({ channels: ["email"], sendAfter: null });
    expect(inQuietHours("2025-11-26T06:59:00", { from: "21:00", to: "07:00" })).toBe(true);
    expect(nextAt("2025-11-26T22:00:00", "07:00")).toBe("2025-11-27T07:00:00");
  });

  it("uses the chosen channels where a person may choose", () => {
    const out = deliver("new-device", { id: "u1", to: { userIds: ["admin"] } }, context({}, { admin: { channels: () => [] } }));
    // Security notices can't be switched off.
    expect(out.external[0].channels).toEqual(["sms", "email"]);
  });
});

describe("duplicates and grouping", () => {
  const absent = (student: string, existing: Notification[], at = NOW) =>
    deliver("student-absent", { id: student, member: student, at, to: { sectionIds: ["c8-A"], studentIds: [student] }, data: { person: student, className: "Class 8A", sectionId: "c8-A", date: "2025-11-26" } }, context({ existing }));

  it("ignores the same event again within the window", () => {
    const first = absent("s1", []);
    expect(absent("s1", first.added, "2025-11-26T10:35:00")).toMatchObject({ added: [], updated: [] });
  });

  it("folds same-day absences into one", () => {
    let list = absent("s1", []).added;
    for (const s of ["s2", "s3"]) list = absent(s, list, "2025-11-26T10:40:00").updated;
    expect(list[0]).toMatchObject({ title: "3 students absent in Class 8A", members: ["s1", "s2", "s3"] });
  });

  it("starts a new one once the group was read", () => {
    const read = absent("s1", []).added.map((n) => ({ ...n, readAt: NOW }));
    expect(absent("s2", read).added).toHaveLength(1);
  });
});

describe("digest", () => {
  it("holds low-priority items until the digest time, then summarises them", () => {
    const ctx = context({}, { teacher8a: { digest: { on: true, time: "18:00" } } });
    const a = deliver("report-ready", { id: "r1", to: { userIds: ["teacher8a"] }, data: { title: "A" } }, ctx).added;
    const b = deliver("timetable-changed", { id: "t1", to: { teacherIds: ["t1"] } }, { ...ctx, existing: a, newId: () => "x2" }).added;
    const held = [...a, ...b];
    expect(held.every((n) => n.heldUntil === "2025-11-26T18:00:00")).toBe(true);
    expect(filterNotifications(held, {}, NOW)).toHaveLength(0);
    expect(releaseDigests(held, "2025-11-26T17:00:00", () => "d").digests).toHaveLength(0);
    const released = releaseDigests(held, "2025-11-26T18:00:00", () => "d");
    expect(released.digests[0].title).toBe("Daily digest: 2 updates");
    expect(filterNotifications(released.list, {}, "2025-11-26T18:00:00").map((n) => n.type)).toEqual(["digest"]);
  });
});

describe("escalation", () => {
  const config = { urgentMinutes: 30, approvalHours: 24, backupRole: "principal" };
  const urgent = () => deliver("account-locked", { id: "u1", data: { person: "X" } }, context()).added.slice(0, 1);

  it("sends an SMS for unread urgent items after the wait, once", () => {
    const list = urgent();
    expect(dueEscalations(list, "2025-11-26T10:50:00", config)).toHaveLength(0);
    const [step] = dueEscalations(list, "2025-11-26T11:00:00", config);
    expect(step.kind).toBe("sms");
    expect(dueEscalations([afterEscalation(step, "2025-11-26T11:00:00")], "2025-11-26T12:00:00", config)).toHaveLength(0);
    expect(dueEscalations(list.map((n) => ({ ...n, readAt: NOW })), "2025-11-26T11:00:00", config)).toHaveLength(0);
  });

  it("reminds the approver, then asks the backup", () => {
    const list = deliver("refund-requested", { id: "a1" }, context()).added.slice(0, 1);
    const [remind] = dueEscalations(list, "2025-11-27T10:30:00", config);
    expect(remind.kind).toBe("remind");
    const after = afterEscalation(remind, "2025-11-27T10:30:00");
    expect(dueEscalations([after], "2025-11-27T12:00:00", config)).toHaveLength(0);
    expect(dueEscalations([after], "2025-11-28T10:30:00", config)[0].kind).toBe("backup");
  });
});

describe("auto-resolve", () => {
  it("marks every open copy done and removes its buttons", () => {
    const list = deliver("refund-requested", { id: "a1" }, context()).added;
    expect(list.length).toBeGreaterThan(1);
    const { list: next, changed } = resolveNotifications(list, { module: "finance", recordId: "a1", by: "Dr. Sharma", outcome: "Approved", at: NOW });
    expect(changed).toHaveLength(list.length);
    expect(next.every((n) => n.priority === "done" && n.actions.length === 0 && n.resolvedBy === "Dr. Sharma")).toBe(true);
    expect(countTabs(next, NOW).action).toBe(0);
  });

  it("leaves other records alone", () => {
    const list = deliver("refund-requested", { id: "a1" }, context()).added;
    expect(resolveNotifications(list, { module: "finance", recordId: "a2", by: "x", outcome: "Approved", at: NOW }).changed).toHaveLength(0);
  });
});

describe("retention and views", () => {
  const base = deliver("report-ready", { id: "r1", to: { userIds: ["admin"] }, data: { title: "Old" } }, context()).added[0];

  it("archives old items, and done ones after a week", () => {
    const list = [
      { ...base, id: "old", createdAt: "2025-08-01T09:00:00" },
      { ...base, id: "done", resolvedAt: "2025-11-18T09:00:00" },
      { ...base, id: "fresh" },
    ];
    expect(applyRetention(list, NOW).filter((n) => n.archivedAt).map((n) => n.id)).toEqual(["old", "done"]);
  });

  it("groups by day and hides snoozed items", () => {
    const list = [
      { ...base, id: "a" },
      { ...base, id: "b", createdAt: "2025-11-25T09:00:00" },
      { ...base, id: "c", createdAt: "2025-11-22T09:00:00" },
      { ...base, id: "d", createdAt: "2025-10-01T09:00:00" },
      { ...base, id: "e", snoozedUntil: "2025-11-26T12:00:00" },
    ];
    expect(groupByDay(filterNotifications(list, {}, NOW), NOW).map((g) => g.group)).toEqual(["Today", "Yesterday", "This week", "Older"]);
    expect(filterNotifications(list, { q: "old" }, NOW)).toHaveLength(4);
  });
});
