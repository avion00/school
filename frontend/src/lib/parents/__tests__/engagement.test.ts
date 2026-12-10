import { describe, expect, it } from "vitest";
import type { EngagementStats } from "@/types/parents";
import { bandOf, engagementScore } from "../engagement";

const stats = (over: Partial<EngagementStats> = {}): EngagementStats => ({
  guardianId: "g",
  appLastActiveDays: 2,
  readRate: 1,
  meetingsAttended: 2,
  meetingsInvited: 2,
  consentsAnswered: 3,
  consentsSent: 3,
  requestsOnTime: 1,
  requestsTotal: 1,
  history: [],
  ...over,
});

describe("engagement", () => {
  it("scores a fully engaged parent 100", () => {
    expect(engagementScore(stats())).toMatchObject({ score: 100, band: "high" });
  });
  it("scores an absent parent 0, with plain reasons", () => {
    const r = engagementScore(stats({ appLastActiveDays: null, readRate: 0, meetingsAttended: 0, consentsAnswered: 0, requestsOnTime: 0 }));
    expect(r.score).toBe(0);
    expect(r.band).toBe("low");
    expect(r.explanation[0]).toBe("Has never opened the parent app.");
    expect(r.explanation).toHaveLength(5);
  });
  it("leaves out parts the school hasn't used", () => {
    const r = engagementScore(stats({ meetingsInvited: 0, meetingsAttended: 0, consentsSent: 0, consentsAnswered: 0, requestsTotal: 0, requestsOnTime: 0, appLastActiveDays: 20, readRate: 0.5 }));
    // app 0.5×30 + read 0.5×25 over 55
    expect(r.score).toBe(50);
    expect(r.explanation[2]).toBe("No meetings to attend yet.");
  });
  it("bands scores", () => {
    expect([bandOf(70), bandOf(69), bandOf(40), bandOf(39)]).toEqual(["high", "medium", "medium", "low"]);
  });
});
