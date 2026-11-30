import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setMockScenario } from "../mockScenario";

// The mock scenario store reads localStorage; give the node test env a tiny one.
const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

const services = await import("../dashboard");

describe("dashboard services (mock mode)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    setMockScenario("normal");
  });

  /** Runs a service call through its simulated network delay. */
  async function resolve<T>(p: Promise<T>): Promise<T> {
    await vi.runAllTimersAsync();
    return p;
  }

  it("returns data shaped like the designs", async () => {
    const stats = await resolve(services.getDashboardStats());
    expect(stats).toMatchObject({ totalStudents: 1245, totalTeachers: 68, attendanceTodayPct: 92.4 });
    const week = await resolve(services.getWeeklyAttendance("week"));
    expect(week).toHaveLength(7);
    expect(week.filter((d) => d.percent === null)).toHaveLength(2); // weekend
    const payments = await resolve(services.getRecentPayments());
    // Fee figures are the finance store's (paisa).
    expect(payments).toHaveLength(4);
    expect(payments[0].receiptNo).toBe("RCP-2082-004816");
    expect(stats).toMatchObject({ feesCollectedThisMonth: 184_560_000, monthlyFeeTarget: 236_000_000 });
  });

  it("returns the service's empty shape in the empty scenario", async () => {
    setMockScenario("empty");
    expect(await resolve(services.getDashboardStats())).toBeNull();
    expect(await resolve(services.getTeachersToday())).toEqual([]);
  });

  it("rejects in the error scenario", async () => {
    setMockScenario("error");
    const p = services.getNotices();
    const assertion = expect(p).rejects.toThrow(/Simulated network error/);
    await vi.runAllTimersAsync();
    await assertion;
  });

  it("remembers decided approvals and sent reminders across refetches", async () => {
    const before = await resolve(services.getPendingApprovals());
    await resolve(services.decideApproval(before[0].id, "approve"));
    const after = await resolve(services.getPendingApprovals());
    expect(after.map((a) => a.id)).not.toContain(before[0].id);

    const defaulters = await resolve(services.getFeeDefaulters());
    await resolve(services.remindDefaulters([defaulters[0].id]));
    const reminded = await resolve(services.getFeeDefaulters());
    expect(reminded.find((d) => d.id === defaulters[0].id)?.reminded).toBe(true);
  });
});
