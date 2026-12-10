import { describe, expect, it } from "vitest";

import { autoMatch, hoursTotals, matchVolunteers, skillCounts } from "@/lib/parents/volunteers";
import type { Volunteer, VolunteerShift } from "@/types/parents";

const vol = (id: string, over: Partial<Volunteer> = {}): Volunteer => ({
  guardianId: id, skills: [], availability: "events-only", interests: [], backgroundCheckStatus: "not-required", hoursLogged: 0, lastVolunteeredOn: null, timesAsked: 0, ...over,
});
const shift = (id: string, over: Partial<VolunteerShift> = {}): VolunteerShift => ({
  id, schoolId: "s", eventId: "e1", eventTitle: "Sports Day", date: "2025-12-06", role: "Stage", needed: 2, hours: 3,
  assignedGuardianIds: [], invitedGuardianIds: [], checkedInGuardianIds: [], status: "open", ...over,
});

describe("matchVolunteers", () => {
  it("puts the right skill first and explains why", () => {
    const m = matchVolunteers(shift("s", { role: "First aid desk", skill: "Doctor" }), [vol("a"), vol("b", { skills: ["Doctor"] })]);
    expect(m[0].guardianId).toBe("b");
    expect(m[0].reasons).toContain("Skill: Doctor");
  });

  it("needs a background check for roles with children", () => {
    const m = matchVolunteers(shift("s", { role: "First aid" }), [vol("a"), vol("b", { backgroundCheckStatus: "done" })]);
    expect(m.map((x) => x.guardianId)).toEqual(["b"]);
  });

  it("respects weekday / weekend availability (6 Dec 2025 is a Saturday)", () => {
    const m = matchVolunteers(shift("s"), [vol("a", { availability: "weekdays" }), vol("b", { availability: "weekends" })]);
    expect(m.map((x) => x.guardianId)).toEqual(["b"]);
  });

  it("prefers people asked less often", () => {
    const m = matchVolunteers(shift("s"), [vol("a", { timesAsked: 4, hoursLogged: 20 }), vol("b")]);
    expect(m[0].guardianId).toBe("b");
  });
});

describe("autoMatch", () => {
  it("fills open places without putting anyone on two shifts that day", () => {
    const vols = ["a", "b", "c"].map((id) => vol(id));
    const out = autoMatch([shift("s1", { needed: 2 }), shift("s2", { needed: 2 })], vols);
    const all = [...out.values()].flat().map((m) => m.guardianId);
    expect(all).toHaveLength(3);
    expect(new Set(all).size).toBe(3);
  });

  it("skips filled shifts", () => {
    expect(autoMatch([shift("s", { needed: 1, assignedGuardianIds: ["a"] })], [vol("a"), vol("b")]).size).toBe(0);
  });
});

describe("hours and skills", () => {
  it("adds hours from finished shifts", () => {
    const h = hoursTotals([vol("a", { hoursLogged: 5 })], [shift("s", { status: "done", checkedInGuardianIds: ["a"] })]);
    expect(h.get("a")).toBe(8);
  });

  it("counts people per skill", () => {
    expect(skillCounts([vol("a", { skills: ["IT", "Driver"] }), vol("b", { skills: ["IT"] })])).toEqual([{ skill: "IT", count: 2 }, { skill: "Driver", count: 1 }]);
  });
});
