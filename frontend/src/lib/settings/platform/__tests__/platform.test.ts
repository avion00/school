import { describe, expect, it } from "vitest";

import { DEFAULT_SECURITY_RULES } from "@/lib/access/security";
import { resolveSetting } from "@/lib/settings/resolve";
import type { SettingsState } from "@/types/settings";

import { activateDue, draftChanges, makeChange, rollback, rollbackProblem, valuesAt, type PlatformChange } from "../changes";
import { enforceSecurityRules, enforceValue, weakerRules } from "../enforce";
import { impactOf } from "../impact";
import { appliesTo, formatPlatformValue, PLATFORM_DEFAULTS, platformDef, validatePlatform } from "../schema";

const actor = { id: "u1", name: "Owner" };

describe("enforcement", () => {
  it("raises a weaker minimum and keeps a stricter school value", () => {
    expect(enforceValue("min", 8, 6)).toEqual({ value: 8, clamped: true });
    expect(enforceValue("min", 8, 12)).toEqual({ value: 12, clamped: false });
    expect(enforceValue("min", 8, 8)).toEqual({ value: 8, clamped: false });
  });

  it("lowers a weaker maximum", () => {
    expect(enforceValue("max", 5, 8)).toEqual({ value: 5, clamped: true });
    expect(enforceValue("max", 5, 3)).toEqual({ value: 3, clamped: false });
  });

  it("holds a switch on only while the platform turns it on", () => {
    expect(enforceValue("on", true, false)).toEqual({ value: true, clamped: true });
    expect(enforceValue("on", false, false)).toEqual({ value: false, clamped: false });
    expect(enforceValue("on", false, true)).toEqual({ value: true, clamped: false });
  });

  it("locks a value whatever the school stored", () => {
    expect(enforceValue("lock", ["email"], ["phone"])).toEqual({ value: ["email"], clamped: true });
    expect(enforceValue("lock", "a", undefined)).toEqual({ value: "a", clamped: false });
  });

  it("applies the platform's rules to a school's security rules", () => {
    const school = { ...DEFAULT_SECURITY_RULES, password: { ...DEFAULT_SECURITY_RULES.password, minLength: 6 }, lockoutAttempts: 9, twoStepRoles: ["school-admin"] };
    const { rules, locks } = enforceSecurityRules(school, { ...PLATFORM_DEFAULTS, "security.passwordMinLength": 10, "security.lockoutAttempts": 5 });
    expect(rules.password.minLength).toBe(10);
    expect(rules.lockoutAttempts).toBe(5);
    expect(rules.twoStepRoles).toEqual(expect.arrayContaining(["school-admin", "principal", "accountant"]));
    expect(locks["password.minLength"]).toMatchObject({ note: "Set by platform (min 10)", clamped: true });
    // Switches the platform leaves off hold nothing.
    expect(locks["password.requireSymbol"]).toBeUndefined();
    expect(weakerRules(school, { "security.passwordMinLength": 10 }).map((l) => l.key)).toContain("security.passwordMinLength");
  });
});

describe("scope resolution", () => {
  const base: SettingsState = { school: {}, role: {}, user: {}, platform: { "regional.timeZone": "Asia/Kathmandu" } };

  it("lets a school override a platform default", () => {
    expect(resolveSetting({ ...base, school: { "regional.dateFormat": "yyyy-mm-dd" } }, "regional.dateFormat").source).toBe("school");
    expect(resolveSetting(base, "regional.timeZone").source).toBe("platform");
  });

  it("puts an enforced value over the school's and the person's", () => {
    const state: SettingsState = {
      ...base,
      school: { "regional.calendar": "ad" },
      user: { u: { "regional.calendar": "both" } },
      enforced: { "regional.calendar": { kind: "lock", value: "bs", note: "Set by platform" } },
    };
    const r = resolveSetting(state, "regional.calendar", { userId: "u", roleIds: [] });
    expect(r).toMatchObject({ value: "bs", source: "enforced", enforced: "Set by platform" });
  });

  it("clamps a weaker numeric school value and keeps a stricter one", () => {
    const enforced = { "messaging.fallbackHours": { kind: "max" as const, value: 6, note: "Set by platform (max 6)" } };
    expect(resolveSetting({ ...base, school: { "messaging.fallbackHours": 12 }, enforced }, "messaging.fallbackHours")).toMatchObject({ value: 6, source: "enforced" });
    expect(resolveSetting({ ...base, school: { "messaging.fallbackHours": 2 }, enforced }, "messaging.fallbackHours")).toMatchObject({ value: 2, source: "school", enforced: "Set by platform (max 6)" });
  });

  it("says where each scope applies", () => {
    expect(appliesTo(platformDef("security.passwordMinLength"))).toBe("All schools · can be stricter");
    expect(appliesTo(platformDef("defaults.regional.calendar"))).toBe("New schools");
    expect(appliesTo(platformDef("domains.console"))).toBe("Platform console");
    expect(appliesTo(platformDef("signin.identifiers"))).toBe("All schools · locked");
  });

  it("validates values against the registry", () => {
    expect(validatePlatform("security.passwordMinLength", 4)).toBe("Use 6 or more.");
    expect(validatePlatform("security.ipAllowlist", ["10.0.0.0/8"])).toBeNull();
    expect(validatePlatform("security.ipAllowlist", ["nope"])).toMatch(/address/);
    expect(formatPlatformValue("security.passwordMinLength", 10)).toBe("10 characters");
    expect(formatPlatformValue("signin.googleClientId", "abc")).toBe("••••••••");
  });
});

describe("impact", () => {
  const schools = [
    { schoolId: "a", name: "Sunrise", value: 6 },
    { schoolId: "b", name: "Himalayan", value: 8 },
    { schoolId: "c", name: "Everest", value: 12 },
  ];

  it("counts the schools whose value conflicts with a stricter rule", () => {
    const impact = impactOf("security.passwordMinLength", 8, 10, schools);
    expect(impact.mode).toBe("conflicting");
    expect(impact.affected.map((a) => a.schoolId)).toEqual(["a", "b"]);
    expect(impact.examples[0]).toBe("Sunrise uses 6-character passwords — will be raised to 10 characters.");
    expect(impact.summary).toMatch(/^2 schools of 3/);
  });

  it("changes nothing for schools when a rule is loosened", () => {
    const impact = impactOf("security.passwordMinLength", 8, 6, [{ schoolId: "b", name: "Himalayan", value: 8 }]);
    expect(impact.affected).toHaveLength(0);
    expect(impact.summary).toMatch(/looser/);
  });

  it("reaches new schools only for a default, unless pushed to existing ones", () => {
    const regional = [
      { schoolId: "a", name: "Sunrise", value: "bs" },
      { schoolId: "b", name: "Himalayan", value: "ad" },
    ];
    expect(impactOf("defaults.regional.calendar", "bs", "ad", regional)).toMatchObject({ mode: "new-only", affected: [] });
    const pushed = impactOf("defaults.regional.calendar", "bs", "ad", regional, { applyToExisting: true });
    expect(pushed.mode).toBe("existing");
    expect(pushed.affected.map((a) => a.schoolId)).toEqual(["a"]);
  });

  it("reaches every school for a platform-wide value and none for the console's own", () => {
    expect(impactOf("brand.productName", "SchoolOS", "Vidya", schools).affected).toHaveLength(3);
    expect(impactOf("security.consoleTimeout", 30, 15, schools).mode).toBe("console");
    expect(impactOf("brand.productName", "SchoolOS", "SchoolOS", schools).mode).toBe("none");
  });
});

describe("change management", () => {
  const values = { "security.passwordMinLength": 8, "brand.productName": "SchoolOS" };
  const draft = (key: "security.passwordMinLength" | "brand.productName", after: unknown) => draftChanges(values, { [key]: after })[0];
  const change = (over: Partial<Parameters<typeof makeChange>[0]> & { draft: ReturnType<typeof draft> }): PlatformChange =>
    makeChange({ id: "c1", at: "2025-11-26T10:00", actor, impact: "", affected: 0, ...over });

  it("finds only the drafts that differ", () => {
    expect(draftChanges(values, { "security.passwordMinLength": 8, "brand.productName": "Vidya" })).toEqual([{ key: "brand.productName", section: "general", before: "SchoolOS", after: "Vidya" }]);
  });

  it("applies now, or from a later time", () => {
    expect(change({ draft: draft("brand.productName", "Vidya") }).status).toBe("applied");
    const later = change({ draft: draft("security.passwordMinLength", 10), appliesFrom: "2025-11-27T09:00" });
    expect(later).toMatchObject({ status: "scheduled", appliesFrom: "2025-11-27T09:00", beforeText: "8 characters", afterText: "10 characters" });
  });

  it("respects Applies from in resolution and activates when due", () => {
    const later = change({ draft: draft("security.passwordMinLength", 10), appliesFrom: "2025-11-27T09:00" });
    expect(valuesAt(values, [later], "2025-11-27T08:59")["security.passwordMinLength"]).toBe(8);
    expect(valuesAt(values, [later], "2025-11-27T09:00")["security.passwordMinLength"]).toBe(10);
    const early = activateDue(values, [later], "2025-11-26T12:00");
    expect(early.activated).toHaveLength(0);
    const due = activateDue(values, [later], "2025-11-27T09:30");
    expect(due.values["security.passwordMinLength"]).toBe(10);
    expect(due.changes[0].status).toBe("applied");
    expect(due.activated.map((c) => c.id)).toEqual(["c1"]);
  });

  it("rolls back an applied change with a new change, once", () => {
    const applied = change({ draft: draft("brand.productName", "Vidya") });
    const after = { ...values, "brand.productName": "Vidya" };
    const result = rollback(applied, { values: after, changes: [applied] }, { id: "c2", at: "2025-11-26T11:00", actor, impact: "", affected: 0 });
    expect(result.values["brand.productName"]).toBe("SchoolOS");
    expect(result.created).toMatchObject({ reverts: "c1", before: "Vidya", after: "SchoolOS", status: "applied" });
    expect(result.changes.find((c) => c.id === "c1")?.status).toBe("rolled-back");
    expect(rollbackProblem(result.changes.find((c) => c.id === "c1")!, result.values)).toMatch(/already/);
  });

  it("cancels a scheduled change instead of reverting it", () => {
    const later = change({ draft: draft("security.passwordMinLength", 10), appliesFrom: "2025-11-27T09:00" });
    const result = rollback(later, { values, changes: [later] }, { id: "c2", at: "2025-11-26T11:00", actor, impact: "", affected: 0 });
    expect(result.created).toBeNull();
    expect(result.changes[0].status).toBe("cancelled");
    expect(valuesAt(values, result.changes, "2025-11-28T00:00")["security.passwordMinLength"]).toBe(8);
  });

  it("won't roll back a change that was changed again since", () => {
    const applied = change({ draft: draft("brand.productName", "Vidya") });
    expect(rollbackProblem(applied, { ...values, "brand.productName": "Other" })).toMatch(/changed again/);
  });
});
