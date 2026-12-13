import { describe, expect, it } from "vitest";

import { rs } from "@/lib/finance/money";
import { addMonths, periodEndFor } from "@/lib/billing/dates";
import { afterPayment, canMoveTo, daysLeft, nextRenewalDate, statusOn } from "@/lib/billing/lifecycle";
import { annualValue, billingMetrics } from "@/lib/billing/metrics";
import { monthlyFromYearly, pricedPlan, quote, vatOn } from "@/lib/billing/pricing";
import { prorate } from "@/lib/billing/proration";
import { effectiveLimits, schoolStatusFor, toSchoolLimits } from "@/lib/billing/sync";
import { overageSuggestions, usageState, usageVsLimits } from "@/lib/billing/usage";
import { BILLING_TODAY, DEFAULT_BILLING_SETTINGS, FISCAL_YEAR, SEED_ADD_ONS, SEED_PLANS, SEED_SUBSCRIPTIONS, SEED_USAGE } from "@/mocks/billing";
import { SEED_INVOICES } from "@/mocks/billingLedger";
import type { Subscription } from "@/types/billing";
import { UNLIMITED } from "@/types/billing";

const plan = (id: string) => SEED_PLANS.find((p) => p.id === `plan-${id}`)!;
const addOn = (id: string) => SEED_ADD_ONS.find((a) => a.id === id)!;

describe("pricing", () => {
  it("prices a plan for a year in paisa", () => {
    const q = quote({ plan: plan("standard"), cycle: "yearly", students: 600 });
    expect(q).toMatchObject({ subtotal: rs(45_000), total: rs(45_000), annual: rs(45_000), extraStudents: 0, oneTime: 0 });
  });

  it("offers monthly at yearly × 1.15 ÷ 12, rounded to the rupee", () => {
    expect(monthlyFromYearly(rs(18_000))).toBe(rs(1_725));
    expect(monthlyFromYearly(rs(45_000))).toBe(rs(4_313));
    expect(monthlyFromYearly(rs(85_000))).toBe(rs(8_146));
    expect(quote({ plan: plan("premium"), cycle: "monthly", students: 100 }).annual).toBe(rs(8_146) * 12);
  });

  it("charges students beyond the included ones, less places already bought", () => {
    const q = quote({ plan: plan("starter"), cycle: "yearly", students: 420 });
    expect(q.extraStudents).toBe(120);
    expect(q.total).toBe(rs(18_000 + 120 * 60));
    const withPlaces = quote({ plan: plan("starter"), cycle: "yearly", students: 420, addOns: [{ addOn: addOn("addon-extra-students"), qty: 100 }] });
    expect(withPlaces.extraStudents).toBe(20);
    expect(withPlaces.total).toBe(rs(18_000 + 100 * 60 + 20 * 60));
    // Monthly: the yearly extra spread over 12 months, to the paisa.
    expect(quote({ plan: plan("starter"), cycle: "monthly", students: 301 }).lines[1].amount).toBe(500);
  });

  it("splits add-ons into recurring and one-time", () => {
    const q = quote({ plan: plan("premium"), cycle: "yearly", students: 900, addOns: [{ addOn: addOn("addon-branded-app"), qty: 1 }, { addOn: addOn("addon-onboarding"), qty: 1 }] });
    expect(q.total).toBe(rs(85_000 + 10_000));
    expect(q.oneTime).toBe(rs(25_000 + 12_000));
  });

  it("applies a percent discount to the recurring total and stops it after its date", () => {
    const q = quote({ plan: plan("standard"), cycle: "yearly", students: 400, discount: { percent: 10 } });
    expect(q.discount).toBe(rs(4_500));
    expect(q.total).toBe(rs(40_500));
    expect(quote({ plan: plan("standard"), cycle: "yearly", students: 400, discount: { percent: 10, until: "2025-01-01" }, today: "2025-06-01" }).discount).toBe(0);
    // A fixed discount never makes the price negative.
    expect(quote({ plan: plan("starter"), cycle: "yearly", students: 10, discount: { amount: rs(99_999) } }).total).toBe(0);
  });

  it("rounds percent discounts half up to the paisa", () => {
    const q = quote({ plan: { ...plan("starter"), pricing: { ...plan("starter").pricing, yearlyPrice: 333 } }, cycle: "yearly", students: 1, discount: { percent: 12.5 } });
    expect(q.discount).toBe(42);
  });

  it("uses the negotiated price for a custom plan and includes every student", () => {
    expect(quote({ plan: plan("enterprise"), cycle: "yearly", students: 5_000 }).custom).toBe(true);
    const q = quote({ plan: plan("enterprise"), cycle: "yearly", students: 5_000, priceOverride: rs(2_00_000) });
    expect(q).toMatchObject({ custom: false, total: rs(2_00_000), extraStudents: 0 });
  });

  it("adds VAT at 13% by default", () => {
    expect(vatOn(rs(45_000))).toBe(rs(5_850));
    expect(vatOn(101)).toBe(13);
  });
});

describe("proration", () => {
  const base = { periodStart: "2025-04-14", periodEnd: "2026-04-13" };

  it("credits the unused days of the old plan and charges the new one for the rest", () => {
    const p = prorate({ ...base, changeDate: "2025-11-23", from: { name: "Standard", periodPrice: rs(45_000), cycle: "yearly" }, to: { name: "Premium", periodPrice: rs(85_000), cycle: "yearly" } });
    expect(p.unusedDays).toBe(142);
    expect(p.lines.map((l) => l.label)).toEqual(["Credit for 142 days unused of Standard", "Premium for 142 days"]);
    expect(p.credit).toBe(Math.round((rs(45_000) * 142) / 365));
    expect(p.charge).toBe(Math.round((rs(85_000) * 142) / 365));
    expect(p.net).toBe(p.charge - p.credit);
    expect(p.newPeriodEnd).toBe("2026-04-13");
  });

  it("gives a credit (negative net) on a downgrade", () => {
    const p = prorate({ ...base, changeDate: "2025-10-14", from: { name: "Premium", periodPrice: rs(85_000), cycle: "yearly" }, to: { name: "Starter", periodPrice: rs(18_000), cycle: "yearly" } });
    expect(p.net).toBeLessThan(0);
  });

  it("handles the first and last day and dates outside the period", () => {
    const sides = { from: { name: "A", periodPrice: rs(36_500), cycle: "yearly" as const }, to: { name: "B", periodPrice: rs(73_000), cycle: "yearly" as const } };
    expect(prorate({ ...base, ...sides, changeDate: "2025-04-14" })).toMatchObject({ unusedDays: 365, credit: rs(36_500), charge: rs(73_000) });
    expect(prorate({ ...base, ...sides, changeDate: "2026-04-13" })).toMatchObject({ unusedDays: 1, credit: rs(100), charge: rs(200) });
    expect(prorate({ ...base, ...sides, changeDate: "2026-05-01" })).toMatchObject({ unusedDays: 0, credit: 0, charge: 0, net: 0, lines: [] });
  });

  it("starts a new period when the cycle changes", () => {
    const p = prorate({ periodStart: "2025-11-05", periodEnd: "2025-12-04", changeDate: "2025-11-20", from: { name: "Premium", periodPrice: rs(8_146), cycle: "monthly" }, to: { name: "Premium", periodPrice: rs(85_000), cycle: "yearly" } });
    expect(p.unusedDays).toBe(15);
    expect(p.charge).toBe(rs(85_000));
    expect(p).toMatchObject({ newPeriodStart: "2025-11-20", newPeriodEnd: "2026-11-19" });
  });
});

describe("dates", () => {
  it("adds months without spilling past the month's end", () => {
    expect(addMonths("2025-01-31", 1)).toBe("2025-02-28");
    expect(addMonths("2025-11-05", 2)).toBe("2026-01-05");
    expect(periodEndFor("2025-04-14", "yearly")).toBe("2026-04-13");
    expect(periodEndFor("2024-02-29", "yearly")).toBe("2025-02-27");
  });
});

describe("lifecycle", () => {
  const active: Subscription = { ...SEED_SUBSCRIPTIONS[0], status: "active", currentPeriodStart: "2024-11-20", currentPeriodEnd: "2025-11-19", dueSince: undefined, cancelAtPeriodEnd: false };

  it("moves an unpaid renewal through past-due, grace and suspended", () => {
    expect(statusOn(active, "2025-11-19").status).toBe("active");
    expect(statusOn(active, "2025-11-20")).toEqual({ status: "past-due", dueSince: "2025-11-20" });
    expect(statusOn(active, "2025-11-27").status).toBe("grace");
    expect(statusOn(active, "2025-12-03").status).toBe("grace");
    expect(statusOn(active, "2025-12-04").status).toBe("suspended");
    expect(statusOn(active, "2025-12-04", { ...DEFAULT_BILLING_SETTINGS.dunning, autoSuspend: false }).status).toBe("grace");
  });

  it("ends a trial into past-due without a payment, and starts it on the first payment", () => {
    const trial = { ...active, status: "trial" as const, trialEndsAt: "2025-12-08", currentPeriodStart: "2025-11-08", currentPeriodEnd: "2025-12-08" };
    expect(statusOn(trial, "2025-12-08").status).toBe("trial");
    expect(statusOn(trial, "2025-12-09").status).toBe("past-due");
    const paid = afterPayment(trial, "2025-11-30");
    expect(paid).toMatchObject({ status: "active", currentPeriodStart: "2025-11-30", currentPeriodEnd: "2026-11-29", trialEndsAt: undefined });
  });

  it("reactivates on payment and runs the new period on from the old one", () => {
    const suspended = { ...active, status: "suspended" as const, dueSince: "2025-11-20" };
    expect(statusOn(suspended, "2026-01-01").status).toBe("suspended");
    expect(afterPayment(suspended, "2025-12-10")).toMatchObject({ status: "active", dueSince: undefined, currentPeriodStart: "2025-11-20", currentPeriodEnd: "2026-11-19" });
  });

  it("cancels at the end of the paid period", () => {
    const leaving = { ...active, currentPeriodEnd: "2026-01-10", cancelAtPeriodEnd: true };
    expect(statusOn(leaving, "2026-01-10").status).toBe("active");
    expect(statusOn(leaving, "2026-01-11").status).toBe("cancelled");
    expect(nextRenewalDate(leaving)).toBeNull();
  });

  it("knows the next renewal and the days left", () => {
    expect(nextRenewalDate({ ...active, currentPeriodEnd: "2026-04-13" })).toBe("2026-04-14");
    expect(daysLeft({ ...active, status: "trial", trialEndsAt: "2025-12-08" }, BILLING_TODAY)).toBe(12);
    expect(canMoveTo("cancelled", "suspended")).toBe(false);
    expect(canMoveTo("active", "suspended")).toBe(true);
  });
});

describe("usage", () => {
  it("flags near (80%) and over the limit", () => {
    expect(usageState(239, 300)).toBe("ok");
    expect(usageState(240, 300)).toBe("near");
    expect(usageState(300, 300)).toBe("near");
    expect(usageState(301, 300)).toBe("over");
    expect(usageState(10_000, UNLIMITED)).toBe("ok");
    const items = usageVsLimits({ students: 285, staff: 10, smsUsed: 2_100, storageUsedGb: 1 }, plan("starter").limits);
    expect(items.map((i) => [i.key, i.state, i.percent])).toEqual([["students", "near", 95], ["staff", "ok", 33], ["smsPerMonth", "over", 105], ["storageGb", "ok", 20]]);
  });

  it("suggests extra students while cheaper than the next plan, else the upgrade", () => {
    const items = usageVsLimits({ students: 285, staff: 10, smsUsed: 2_100, storageUsedGb: 4.5 }, plan("starter").limits);
    const out = overageSuggestions(items, plan("starter"), SEED_PLANS, SEED_ADD_ONS, rs(60));
    expect(out.map((s) => s.text)).toEqual(["Add 50 students", "Add an SMS pack (10,000)", "Add 50 GB storage"]);
    const busy = usageVsLimits({ students: 760, staff: 10, smsUsed: 0, storageUsedGb: 0 }, plan("standard").limits);
    // 100 more places (Rs 6,000) cost less than Premium (Rs 40,000 more).
    expect(overageSuggestions(busy, plan("standard"), SEED_PLANS, SEED_ADD_ONS, rs(60))[0]).toMatchObject({ kind: "extra-students", qty: 100 });
    const tight = { ...plan("standard"), pricing: { ...plan("standard").pricing, perStudentPrice: rs(500) } };
    expect(overageSuggestions(busy, tight, SEED_PLANS, SEED_ADD_ONS, rs(60))[0]).toMatchObject({ kind: "upgrade", planId: "plan-premium" });
  });
});

describe("sync to the school", () => {
  it("adds what recurring add-ons grant to the limits, in MB for storage", () => {
    const limits = effectiveLimits(plan("standard"), [{ addOnId: "addon-storage-50", qty: 1 }, { addOnId: "addon-extra-students", qty: 100 }, { addOnId: "addon-sms-10k", qty: 2 }], SEED_ADD_ONS);
    expect(limits).toMatchObject({ students: 900, storageGb: 70, smsPerMonth: 5_000 });
    expect(toSchoolLimits(limits).storageMb).toBe(70 * 1024);
    expect(schoolStatusFor("suspended", "active")).toBe("suspended");
    expect(schoolStatusFor("active", "suspended")).toBe("active");
    expect(schoolStatusFor("active", "archived")).toBe("archived");
  });
});

describe("metrics", () => {
  const input = { subscriptions: SEED_SUBSCRIPTIONS, plans: SEED_PLANS, addOns: SEED_ADD_ONS, invoices: SEED_INVOICES, usage: SEED_USAGE, extraStudentPrice: rs(60), period: FISCAL_YEAR, today: BILLING_TODAY };

  it("adds up the seed: ARR, MRR, paying schools and trials", () => {
    const m = billingMetrics(input);
    expect(m.payingSchools).toBe(17);
    expect(m.trials).toBe(3);
    expect(m.arr).toBe(rs(9_79_200));
    expect(m.mrr).toBe(rs(81_600));
    expect(m.arps).toBe(Math.round(rs(9_79_200) / 17));
    // Four unpaid renewals (Rs 1,26,000 + VAT), a part-paid setup and an SMS pack waiting on a bank slip.
    const renewals = SEED_INVOICES.filter((i) => i.type === "subscription" && i.balance > 0);
    expect(renewals).toHaveLength(4);
    expect(renewals.reduce((n, i) => n + i.balance, 0)).toBe(rs(1_26_000) + vatOn(rs(1_26_000)));
    expect(m.outstandingInvoices).toBe(6);
    expect(m.outstanding).toBe(SEED_INVOICES.reduce((n, i) => n + i.balance, 0));
    expect(m.revenueByPlan.reduce((n, p) => n + p.arr, 0)).toBe(m.arr);
    expect(m.churned).toBe(2);
  });

  it("counts a yearly subscription as ÷ 12 and leaves suspended schools out", () => {
    const sub = { ...SEED_SUBSCRIPTIONS[0], status: "suspended" as const };
    expect(billingMetrics({ ...input, subscriptions: [sub] }).arr).toBe(0);
    expect(annualValue(SEED_SUBSCRIPTIONS[0], input)).toBe(rs(85_000));
    expect(billingMetrics({ ...input, subscriptions: [SEED_SUBSCRIPTIONS[0]], invoices: [] })).toMatchObject({ mrr: Math.round(rs(85_000) / 12), collectionRate: 0 });
  });

  it("works out the collection rate from invoices issued in the period", () => {
    const m = billingMetrics(input);
    expect(m.collectionRate).toBe(Math.round((m.collected / m.invoiced) * 100));
    expect(m.collected).toBeLessThan(m.invoiced);
  });
});

describe("price changes", () => {
  it("keep a subscriber's old price until the lock ends", () => {
    const raised = { ...plan("starter"), pricing: { ...plan("starter").pricing, yearlyPrice: rs(19_000) } };
    const sub = { priceLock: { pricing: plan("starter").pricing, until: "2026-01-04" } };
    expect(quote({ plan: pricedPlan(raised, sub, "2026-01-04"), cycle: "yearly", students: 10 }).total).toBe(rs(18_000));
    expect(quote({ plan: pricedPlan(raised, sub, "2026-01-05"), cycle: "yearly", students: 10 }).total).toBe(rs(19_000));
    expect(pricedPlan(raised, {}, "2026-01-01")).toBe(raised);
  });
});
