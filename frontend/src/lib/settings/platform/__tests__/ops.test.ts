import { describe, expect, it } from "vitest";

import {
  aiAvailability,
  allowedExtensions,
  announcementFor,
  announcementStatus,
  DEFAULT_AI_FEATURES,
  DEFAULT_MAINTENANCE,
  flagAllows,
  flagMatches,
  flagReach,
  maintenanceState,
  pendingAcceptances,
  rolloutBucket,
  smsCostRupees,
  uploadKind,
  uploadMaxBytes,
  type Announcement,
  type PlatformFlag,
} from "../ops";

const facts = { global: true, features: DEFAULT_AI_FEATURES, planId: "plan-starter", schoolOn: true, schoolsCanTurnOff: true };

describe("AI availability", () => {
  it("follows global switch → plan → school → feature", () => {
    expect(aiAvailability("assistant", facts)).toEqual({ enabled: true, reason: null });
    expect(aiAvailability("assistant", { ...facts, global: false }).reason).toBe("global");
    // Paper review is only on Standard and up.
    expect(aiAvailability("paper-review", facts).reason).toBe("plan");
    expect(aiAvailability("paper-review", { ...facts, planId: "plan-premium" }).enabled).toBe(true);
    expect(aiAvailability("assistant", { ...facts, schoolOn: false }).reason).toBe("school");
    expect(aiAvailability("assistant", { ...facts, schoolOn: false, schoolsCanTurnOff: false }).enabled).toBe(true);
    expect(aiAvailability("assistant", { ...facts, features: { ...DEFAULT_AI_FEATURES, assistant: { ...DEFAULT_AI_FEATURES.assistant, enabled: false } } }).reason).toBe("feature");
  });

  it("the kill switch wins over everything", () => {
    expect(aiAvailability("insights", { ...facts, global: false, planId: "plan-enterprise" }).enabled).toBe(false);
  });
});

const flag = (extra: Partial<PlatformFlag>): PlatformFlag => ({ key: "parent-app-meetings", name: "", description: "", type: "release", status: "off", plans: [], schools: [], percent: 0, includeBeta: false, startsAt: null, endsAt: null, notes: "", owner: "", createdAt: "", changedAt: "", archived: false, ...extra });
const NOW = "2026-12-12T10:00:00.000Z";
const schools = Array.from({ length: 200 }, (_, i) => ({ id: `sch_${i}`, planId: i % 2 ? "plan-premium" : "plan-starter" }));

describe("feature flags", () => {
  it("buckets are stable and spread out", () => {
    expect(rolloutBucket("x", "sch_1")).toBe(rolloutBucket("x", "sch_1"));
    const on = flagReach(flag({ status: "percent", percent: 30 }), schools, NOW).length;
    expect(on).toBeGreaterThan(40);
    expect(on).toBeLessThan(80);
    // Raising the share keeps everyone who already had it.
    const at30 = new Set(flagReach(flag({ status: "percent", percent: 30 }), schools, NOW).map((s) => s.id));
    const at50 = new Set(flagReach(flag({ status: "percent", percent: 50 }), schools, NOW).map((s) => s.id));
    expect([...at30].every((id) => at50.has(id))).toBe(true);
  });

  it("targets plans, schools, dates and beta", () => {
    expect(flagMatches(flag({ status: "plans", plans: ["plan-premium"] }), schools[1], NOW)).toBe(true);
    expect(flagMatches(flag({ status: "plans", plans: ["plan-premium"] }), schools[0], NOW)).toBe(false);
    expect(flagMatches(flag({ status: "schools", schools: ["sch_3"] }), schools[3], NOW)).toBe(true);
    expect(flagMatches(flag({ status: "all", startsAt: "2027-01-01T00:00:00.000Z" }), schools[0], NOW)).toBe(false);
    expect(flagMatches(flag({ status: "all", endsAt: "2026-12-01T00:00:00.000Z" }), schools[0], NOW)).toBe(false);
    expect(flagMatches(flag({ status: "schools", schools: [], includeBeta: true }), { id: "b", planId: null, beta: true }, NOW)).toBe(true);
    expect(flagMatches(flag({ status: "all", archived: true }), schools[0], NOW)).toBe(false);
  });

  it("a kill switch that is on blocks the feature", () => {
    expect(flagAllows(flag({ type: "kill-switch", status: "off" }), schools[0], NOW)).toBe(true);
    expect(flagAllows(flag({ type: "kill-switch", status: "all" }), schools[0], NOW)).toBe(false);
  });
});

describe("maintenance windows", () => {
  const w = { ...DEFAULT_MAINTENANCE, enabled: true, scope: "selected" as const, schoolIds: ["sch_a", "sch_b"], from: "2026-12-13T02:00", until: "2026-12-13T04:00" };
  it("is upcoming, live and ended for chosen schools only", () => {
    expect(maintenanceState(w, "sch_a", "2026-12-12T10:00")).toBe("upcoming");
    expect(maintenanceState(w, "sch_a", "2026-12-13T03:00")).toBe("live");
    expect(maintenanceState(w, "sch_a", "2026-12-13T04:00")).toBe("ended");
    expect(maintenanceState(w, "sch_c", "2026-12-13T03:00")).toBe("off");
    expect(maintenanceState({ ...w, scope: "all" }, "sch_c", "2026-12-13T03:00")).toBe("live");
    expect(maintenanceState({ ...w, enabled: false }, "sch_a", "2026-12-13T03:00")).toBe("off");
  });
});

describe("SMS cost and uploads", () => {
  it("prices credits in rupees", () => {
    expect(smsCostRupees(100, 60)).toBe(60);
    expect(smsCostRupees(3, 45)).toBe(1.35);
  });

  it("picks the platform's limit when it is smaller", () => {
    const limits = { imageMb: 2, documentMb: 10, importMb: 10, allowedTypes: [".png", ".jpg", ".pdf", ".csv", ".xlsx"] };
    expect(uploadKind(".png,.jpg")).toBe("image");
    expect(uploadKind(".csv,.xlsx")).toBe("import");
    expect(uploadKind(".pdf,.jpg")).toBe("document");
    expect(uploadMaxBytes("image", 5 * 1024 * 1024, limits)).toBe(2 * 1024 * 1024);
    expect(uploadMaxBytes("document", 5 * 1024 * 1024, limits)).toBe(5 * 1024 * 1024);
    expect(allowedExtensions(".pdf,.doc,.docx", limits)).toEqual([".pdf"]);
  });
});

describe("announcements and policies", () => {
  const a: Announcement = { id: "a", title: "t", message: "m", type: "info", audience: "plans", plans: ["plan-premium"], schoolIds: [], roles: [], startsAt: "2026-12-10T00:00:00.000Z", endsAt: "2026-12-20T00:00:00.000Z", dismissible: true, link: "", views: 0, createdAt: "", createdBy: "" };
  it("reaches the right people while live", () => {
    expect(announcementStatus(a, NOW)).toBe("live");
    expect(announcementFor(a, { schoolId: "s", planId: "plan-premium", roleIds: ["school-admin"] }, NOW)).toBe(true);
    expect(announcementFor(a, { schoolId: "s", planId: "plan-premium", roleIds: ["teacher"] }, NOW)).toBe(false);
    expect(announcementFor(a, { schoolId: "s", planId: "plan-starter", roleIds: ["school-admin"] }, NOW)).toBe(false);
    expect(announcementStatus(a, "2026-12-21T00:00:00.000Z")).toBe("ended");
  });

  it("asks only for unaccepted latest versions that need it", () => {
    const v = (version: number, requireAcceptance: boolean) => ({ version, publishedAt: "", summary: "", body: "", requireAcceptance, publishedBy: "" });
    const docs = { privacy: [v(2, true), v(1, true)], terms: [v(1, true)], cookies: [v(1, false)] };
    const pending = pendingAcceptances(docs, [{ docId: "terms", version: 1, schoolId: "s", userId: "u", name: "", at: "" }, { docId: "privacy", version: 1, schoolId: "s", userId: "u", name: "", at: "" }], "u");
    expect(pending.map((p) => `${p.docId}@${p.version.version}`)).toEqual(["privacy@2"]);
  });
});
