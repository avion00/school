import { describe as suite, expect, it } from "vitest";

import { effectiveAccess, type AccessSubject } from "@/lib/access/evaluate";
import { NO_LINKS } from "@/lib/access/scope";
import { auditService } from "@/services/auditService";
import type { AuditEntry } from "@/types/access";

import { describe } from "../describe";
import { canonical, sealChain, verifyChain } from "../hashChain";
import { kindOf } from "../kinds";
import { HIDDEN, MASK, redact } from "../redact";
import { isArchived } from "../retention";
import { auditScopeOf, filterByAuditScope, type AuditViewer } from "../scope";

const entry = (over: Partial<AuditEntry> = {}): AuditEntry => ({
  id: "a1",
  at: "2025-11-26T10:00:00",
  module: "fees",
  area: "payments",
  actor: { id: "u-anita", name: "Anita Karki", role: "cashier" },
  action: "voided",
  item: "Receipt RCP-2082-004790",
  before: "Paid · Rs 3,300",
  after: "Void",
  device: { ip: "192.168.1.78", os: "Windows" },
  source: "user",
  rule: null,
  targets: [],
  ...over,
});

function viewer(roleId: string): AuditViewer {
  const subject: AccessSubject = { id: roleId, name: roleId, status: "active", roles: [{ roleId, source: "manual" }], twoStepEnabled: true, links: NO_LINKS };
  const access = effectiveAccess(subject, { now: "2025-11-26" });
  return { permissions: access.permissions, roleIds: access.roleIds, phones: access.fields.studentPhones, fees: access.fields.fees === "amounts" };
}

const THREE = [entry(), entry({ id: "a2", item: "Two" }), entry({ id: "a3", item: "Three" })];

suite("hash chain", () => {
  it("hashes the same content the same whatever the key order", () => {
    expect(canonical({ b: 1, a: [2, { d: 3, c: 4 }], hash: "x" })).toBe('{"a":[2,{"c":4,"d":3}],"b":1}');
  });

  it("verifies an untouched chain", async () => {
    expect(await verifyChain(await sealChain(THREE))).toEqual({ ok: true, count: 3 });
  });

  it("reports the first entry that was changed", async () => {
    const chain = await sealChain(THREE);
    chain[1] = { ...chain[1], after: "Paid" };
    expect(await verifyChain(chain)).toMatchObject({ ok: false, index: 1, id: "a2", reason: "changed" });
  });

  it("notices a removed or reordered entry", async () => {
    const chain = await sealChain(THREE);
    expect(await verifyChain([chain[0], chain[2]])).toMatchObject({ ok: false, index: 1, reason: "link" });
    expect(await verifyChain([chain[1], chain[0], chain[2]])).toMatchObject({ ok: false, index: 0 });
  });

  it("is kept by the service as entries are written, and finds tampering", async () => {
    const first = auditService.record({ module: "exams", action: "approved", item: "Marks" });
    auditService.record({ module: "exams", action: "published", item: "Results" });
    expect((await auditService.verify()).ok).toBe(true);
    expect(auditService.tamper(first.id)).toBe(true);
    expect(await auditService.verify()).toMatchObject({ ok: false, id: first.id });
    // Loading the module's history again rebuilds the chain.
    auditService.seed("exams", []);
    expect((await auditService.verify()).ok).toBe(true);
  });

  it("freezes entries and records a view once", () => {
    const view = auditService.logView({ key: "fees:payments", module: "fees", what: "Fee amounts" });
    expect(view && Object.isFrozen(view)).toBe(true);
    expect(auditService.logView({ key: "fees:payments", module: "fees", what: "Fee amounts" })).toBeNull();
    expect(kindOf(view!)).toBe("view-sensitive");
  });
});

suite("redaction", () => {
  const secret = entry({
    module: "settings", area: "integrations", action: "key-changed", item: "Khalti secret key changed",
    before: "sk_live_abc123456", after: "sk_live_zzz987654",
    changes: [{ field: "secretKey", label: "Secret key", before: "sk_live_abc123456", after: "sk_live_zzz987654" }],
  });

  it("masks secrets for everyone, the School Admin included", () => {
    const seen = redact(secret, viewer("school-admin"), auditScopeOf(viewer("school-admin")));
    expect(JSON.stringify(seen)).not.toMatch(/sk_live/);
    expect(seen.changes?.[0].after).toBe(MASK);
  });

  it("hides what changed around keys from the principal", () => {
    const seen = redact(entry({ module: "settings", area: "integrations", action: "updated", item: "Khalti", before: "Merchant 1", after: "Merchant 2" }), viewer("principal"), auditScopeOf(viewer("principal")));
    expect(seen.after).toBe(HIDDEN);
  });

  it("masks phone numbers and amounts the viewer may not see", () => {
    const e = entry({ item: "Called 9841000121 about Rs 3,300", before: null, after: null });
    expect(redact(e, { phones: false, fees: false }).item).toBe("Called 98••••••21 about Rs •••");
    expect(redact(e, { phones: true, fees: true }).item).toBe(e.item);
  });

  it("masks secrets written into free text", () => {
    expect(redact(entry({ item: "password: hunter22" }), viewer("school-admin")).item).toBe(`password: ${MASK}`);
  });
});

suite("plain words", () => {
  it("describes an action on a record with its reason", () => {
    expect(describe(entry({ record: { module: "fees", type: "receipt", id: "r1", label: "RCP-2082-004790", route: null }, reason: "duplicate entry" }))).toBe("Anita Karki voided receipt RCP-2082-004790 — reason: duplicate entry");
  });

  it("doesn't repeat the record type, and falls back to the entry's own words", () => {
    expect(describe(entry({ record: { module: "fees", type: "receipt", id: "r1", label: "Receipt RCP-1", route: null } }))).toBe("Anita Karki voided receipt RCP-1");
    expect(describe(entry({ item: "Late fees applied" }))).toBe("Anita Karki: Late fees applied");
  });
});

suite("scope", () => {
  const list = [entry({ id: "f" }), entry({ id: "e", module: "exams" }), entry({ id: "s", module: "settings" })];
  const seen = (role: string) => filterByAuditScope(list, auditScopeOf(viewer(role))).map((e) => e.id);

  it("gives admins everything, owners their module, others nothing", () => {
    expect(seen("school-admin")).toEqual(["f", "e", "s"]);
    expect(seen("principal")).toEqual(["f", "e", "s"]);
    expect(seen("accountant")).toEqual(["f"]);
    expect(seen("exam-coordinator")).toEqual(["e"]);
    expect(seen("teacher")).toEqual([]);
    expect(auditScopeOf(viewer("parent"))).toBeNull();
  });

  it("only the School Admin reads secret-related details", () => {
    expect(auditScopeOf(viewer("school-admin"))?.secretDetails).toBe(true);
    expect(auditScopeOf(viewer("principal"))?.secretDetails).toBe(false);
  });
});

suite("retention", () => {
  it("keeps finance five years and everything else at least one", () => {
    expect(isArchived({ at: "2024-01-01T00:00", module: "exams" }, "2025-11-26", 30)).toBe(true);
    expect(isArchived({ at: "2025-06-01T00:00", module: "exams" }, "2025-11-26", 30)).toBe(false);
    expect(isArchived({ at: "2021-06-01T00:00", module: "fees" }, "2025-11-26", 365)).toBe(false);
    expect(isArchived({ at: "2019-06-01T00:00", module: "fees" }, "2025-11-26", 365)).toBe(true);
  });
});
