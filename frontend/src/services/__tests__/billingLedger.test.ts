/**
 * Plans & Billing part 2 end to end, on the mock store: renewal invoices,
 * proration on upgrade, online and bank payments, retries, void and credit
 * notes, trial conversion and gap-free numbering.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { numberingGaps } from "@/lib/billing/numbering";
import { switchTenant } from "@/lib/tenancy/context";
import { EVEREST_ID, HIMALAYAN_ID, SUNRISE_ID } from "@/lib/tenancy/ids";
import { resetMockGateways, setGatewayOutcome } from "@/services/payments";
import { installTenancy } from "@/services/platform/accessPolicy";
import { actAsPlatformUser, actAsSchoolUser, signOutSession } from "@/services/platform/authSession";
import { billingService } from "@/services/platform/billingService";
import { bannerFor, ledgerService } from "@/services/platform/billingLedger";
import { billingState, subscriptionOf } from "@/services/platform/billingStore";
import { platformAudit } from "@/services/platform/platformAudit";
import { platformState } from "@/services/platform/platformStore";

const OWNER = "id-platform-owner";
const invoicesOf = (schoolId: string) => billingState().invoices.filter((i) => i.schoolId === schoolId);
const asSchoolAdmin = (schoolId: string, tag: string) => {
  switchTenant(schoolId);
  actAsSchoolUser(schoolId, `u-${tag}-principal`);
};

beforeAll(() => installTenancy());
beforeEach(() => {
  signOutSession();
  switchTenant(SUNRISE_ID);
  setGatewayOutcome("succeeded");
  resetMockGateways();
});

describe("automation", () => {
  it("issues renewal invoices within 15 days, with VAT on the taxable lines", () => {
    actAsPlatformUser(OWNER);
    ledgerService.invoices();
    // Everest's trial ends 2025-12-08: its first invoice is out, with setup.
    const first = invoicesOf(EVEREST_ID).find((i) => i.type === "subscription");
    expect(first).toBeTruthy();
    expect(first!.status).toBe("issued");
    expect(first!.number).toMatch(/^SOS-2082-\d{5}$/);
    expect(first!.vatAmount).toBe(Math.round(first!.taxableAmount * 0.13));
    expect(first!.total).toBe(first!.subtotal - first!.discount + first!.vatAmount);
    // Running again makes no duplicate.
    const before = billingState().invoices.length;
    ledgerService.runAutomation();
    expect(billingState().invoices.length).toBe(before);
  });
});

describe("school pays", () => {
  it("converts Everest's trial on its first eSewa payment, notifies the platform and keeps a receipt", async () => {
    actAsPlatformUser(OWNER);
    ledgerService.invoices();
    asSchoolAdmin(EVEREST_ID, "e");
    const b = ledgerService.school()!;
    expect(b.subscription.status).toBe("trial");
    // 12 days left: no banner yet; at 7 days or less there is one.
    expect(b.banner).toBeNull();
    expect(bannerFor({ ...b.subscription, trialEndsAt: "2025-12-02" }, b.invoices)?.kind).toBe("trial-ending");
    const inv = b.invoices.find((i) => i.balance > 0)!;
    const key = "test-esewa-1";
    const { payment, created } = await ledgerService.startGatewayPayment({ invoiceIds: [inv.id], method: "esewa", idempotencyKey: key });
    expect(created.redirectUrl).toContain("esewa");
    // The same key again is the same payment.
    const again = await ledgerService.startGatewayPayment({ invoiceIds: [inv.id], method: "esewa", idempotencyKey: key });
    expect(again.payment.id).toBe(payment.id);
    const done = await ledgerService.confirmGatewayPayment(payment.id);
    expect(done.status).toBe("succeeded");
    expect(billingState().invoices.find((i) => i.id === inv.id)!.status).toBe("paid");
    expect(subscriptionOf(EVEREST_ID)!.status).toBe("active");
    expect(platformState().notifications.some((n) => n.type === "billing" && /Payment received/i.test(n.title) && n.schoolId === EVEREST_ID)).toBe(true);
  });

  it("lets a failed gateway payment be retried", async () => {
    actAsPlatformUser(OWNER);
    const issued = ledgerService.createAndIssue({ schoolId: HIMALAYAN_ID, type: "add-on", lines: [{ description: "SMS pack", qty: 1, unitPrice: 500_000, taxable: true }] });
    asSchoolAdmin(HIMALAYAN_ID, "h");
    setGatewayOutcome("failed");
    const first = await ledgerService.startGatewayPayment({ invoiceIds: [issued.id], method: "khalti", idempotencyKey: "k-1" });
    const failed = await ledgerService.confirmGatewayPayment(first.payment.id);
    expect(failed.status).toBe("failed");
    expect(billingState().invoices.find((i) => i.id === issued.id)!.balance).toBe(issued.total);
    setGatewayOutcome("succeeded");
    const retry = await ledgerService.startGatewayPayment({ invoiceIds: [issued.id], method: "khalti", idempotencyKey: "k-2" });
    expect((await ledgerService.confirmGatewayPayment(retry.payment.id)).status).toBe("succeeded");
    expect(billingState().invoices.find((i) => i.id === issued.id)!.status).toBe("paid");
  });

  it("marks a bank transfer paid only after the platform verifies the slip", () => {
    actAsPlatformUser(OWNER);
    const issued = ledgerService.createAndIssue({ schoolId: HIMALAYAN_ID, type: "setup", lines: [{ description: "Training day", qty: 1, unitPrice: 1_000_000, taxable: true }] });
    asSchoolAdmin(HIMALAYAN_ID, "h");
    const slip = ledgerService.submitBankSlip({ invoiceIds: [issued.id], amount: issued.total, bank: "Nabil Bank", date: "2025-11-25", reference: "DEP-1", proofFile: "slip.jpg", idempotencyKey: "slip-1" });
    expect(slip.status).toBe("verifying");
    expect(billingState().invoices.find((i) => i.id === issued.id)!.status).toBe("issued");
    actAsPlatformUser(OWNER);
    const row = ledgerService.payments().rows.find((r) => r.payment.id === slip.id)!;
    expect(row.match?.id).toBe(issued.id);
    expect(ledgerService.verifyPayment(slip.id).status).toBe("succeeded");
    expect(billingState().invoices.find((i) => i.id === issued.id)!.status).toBe("paid");
  });
});

describe("plan changes", () => {
  it("raises a proration invoice when Himalayan upgrades mid-period", () => {
    actAsPlatformUser(OWNER);
    const sub = subscriptionOf(HIMALAYAN_ID)!;
    const before = invoicesOf(HIMALAYAN_ID).length;
    billingService.changePlan({ subscriptionId: sub.id, planId: "plan-premium", cycle: sub.cycle });
    const added = invoicesOf(HIMALAYAN_ID).slice(before);
    const pro = added.find((i) => i.type === "proration");
    expect(pro).toBeTruthy();
    expect(pro!.total).toBeGreaterThan(0);
    expect(pro!.vatAmount).toBe(Math.round(pro!.taxableAmount * 0.13));
  });
});

describe("corrections", () => {
  it("voids and credits without changing what was issued, and audits both", () => {
    actAsPlatformUser(OWNER);
    const a = ledgerService.createAndIssue({ schoolId: HIMALAYAN_ID, type: "manual", lines: [{ description: "Data import", qty: 1, unitPrice: 300_000, taxable: true }] });
    const voided = ledgerService.void(a.id, "Issued in error");
    expect(voided.status).toBe("void");
    expect(voided.number).toBe(a.number);
    expect(voided.lines).toEqual(a.lines);
    expect(voided.total).toBe(a.total);
    expect(() => ledgerService.void(a.id, "again")).toThrow(/Already void/);
    expect(() => ledgerService.saveDraft(a.id, { schoolId: HIMALAYAN_ID, type: "manual", lines: [{ description: "x", qty: 1, unitPrice: 1, taxable: true }] })).toThrow(/can't be changed/);

    const b = ledgerService.createAndIssue({ schoolId: HIMALAYAN_ID, type: "manual", lines: [{ description: "Custom report", qty: 1, unitPrice: 200_000, taxable: true }] });
    const note = ledgerService.creditNote(b.id, 50_000, "Goodwill");
    expect(note.number).toMatch(/^CN-2082-\d{5}$/);
    const after = billingState().invoices.find((i) => i.id === b.id)!;
    expect(after.total).toBe(b.total);
    expect(after.balance).toBe(b.total - 50_000);
    const actions = platformAudit.entries().map((e) => e.action);
    expect(actions).toContain("billing-invoice-voided");
    expect(actions).toContain("billing-credit-note");
  });

  it("keeps invoice and credit-note numbers gap-free per fiscal year", () => {
    expect(numberingGaps(billingState().invoices.filter((i) => i.number))).toEqual({});
    expect(numberingGaps(billingState().creditNotes)).toEqual({});
  });
});
