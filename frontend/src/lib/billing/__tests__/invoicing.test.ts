import { describe, expect, it } from "vitest";

import { allocate, matchByAmount, suggestInvoices } from "@/lib/billing/allocation";
import { amountInWords, buildInvoice, invoiceStatusOn, invoiceTotals, prorationLines, renewalLines, settle } from "@/lib/billing/invoicing";
import { billingFiscalYear, nextDocNumber, numberingGaps } from "@/lib/billing/numbering";
import { quote, vatOn } from "@/lib/billing/pricing";
import { prorate } from "@/lib/billing/proration";
import { rs } from "@/lib/finance/money";
import { SEED_PLANS } from "@/mocks/billing";
import { SEED_CREDIT_NOTES, SEED_INVOICES, SEED_PAYMENTS, SEED_REFUNDS } from "@/mocks/billingLedger";

const billTo = { schoolName: "Test School", address: "Kathmandu, Nepal", contactName: "A", email: "a@test.np", phone: "9800000000" };
const draft = (lines: Parameters<typeof buildInvoice>[0]["lines"], discount = 0) =>
  buildInvoice({ id: "inv-t", schoolId: "sch_t", type: "manual", issueDate: "2025-11-26", dueDate: "2025-12-03", lines, discount, billTo, at: "2025-11-26T09:00:00", by: "Test" });

describe("invoice totals", () => {
  it("charges VAT on taxable lines only, after the discount", () => {
    const t = invoiceTotals([{ amount: rs(10_000), taxable: true }, { amount: rs(2_000), taxable: false }], rs(1_200));
    // The discount is shared by value: 1,000 off the taxable 10,000.
    expect(t.subtotal).toBe(rs(12_000));
    expect(t.taxableAmount).toBe(rs(9_000));
    expect(t.vatAmount).toBe(rs(1_170));
    expect(t.total).toBe(rs(12_000) - rs(1_200) + rs(1_170));
  });

  it("rounds VAT to the paisa", () => {
    const t = invoiceTotals([{ amount: 33_333, taxable: true }]);
    expect(t.vatAmount).toBe(4_333);
    expect(t.total).toBe(37_666);
  });

  it("builds a renewal invoice from a quote, with the discount on the invoice", () => {
    const standard = SEED_PLANS.find((p) => p.id === "plan-standard")!;
    const q = quote({ plan: standard, cycle: "yearly", students: 900, discount: { percent: 10 } });
    const { lines, discount } = renewalLines(q);
    const inv = draft(lines, discount);
    expect(lines.map((l) => l.description)).toEqual(["Standard plan, yearly", "100 extra students beyond 800"]);
    expect(inv.subtotal).toBe(rs(45_000) + rs(6_000));
    expect(inv.discount).toBe(rs(5_100));
    expect(inv.vatAmount).toBe(vatOn(rs(45_900)));
    expect(inv.total).toBe(rs(45_900) + vatOn(rs(45_900)));
  });

  it("builds a proration invoice: credit for unused days, charge for the new plan", () => {
    const p = prorate({ from: { name: "Standard", periodPrice: rs(36_500), cycle: "yearly" }, to: { name: "Premium", periodPrice: rs(73_000), cycle: "yearly" }, periodStart: "2025-01-01", periodEnd: "2025-12-31", changeDate: "2025-12-02" });
    const inv = draft(prorationLines(p));
    expect(inv.lines).toHaveLength(2);
    expect(inv.lines[0].amount).toBeLessThan(0);
    expect(inv.subtotal).toBe(p.net);
    expect(inv.total).toBe(p.net + vatOn(p.net));
  });

  it("says the amount in words", () => {
    expect(amountInWords(rs(50_850))).toBe("Rupees fifty thousand eight hundred fifty only");
  });
});

describe("status and balance", () => {
  const issued = { ...draft([{ description: "x", qty: 1, unitPrice: rs(1_000), taxable: true }]), status: "issued" as const };

  it("moves through issued, partially paid, overdue and paid", () => {
    expect(invoiceStatusOn(issued, "2025-11-26")).toBe("issued");
    expect(invoiceStatusOn({ ...issued, amountPaid: rs(500) }, "2025-11-26")).toBe("partially-paid");
    expect(invoiceStatusOn({ ...issued, amountPaid: rs(500) }, "2025-12-10")).toBe("overdue");
    expect(invoiceStatusOn({ ...issued, amountPaid: issued.total }, "2025-12-10")).toBe("paid");
  });

  it("lets a credit note reduce the balance", () => {
    const s = settle({ ...issued, credited: rs(200) }, "2025-11-26");
    expect(s.balance).toBe(issued.total - rs(200));
    expect(s.status).toBe("partially-paid");
    expect(settle({ ...issued, credited: rs(200), amountPaid: issued.total - rs(200) }, "2025-11-26").status).toBe("paid");
  });

  it("never owes anything on a draft or a void invoice", () => {
    expect(settle({ ...issued, status: "void" }, "2025-11-26").balance).toBe(0);
    expect(settle(draft([{ description: "x", qty: 1, unitPrice: rs(10), taxable: true }]), "2025-11-26").balance).toBe(0);
  });
});

describe("allocation", () => {
  const open = [
    { id: "b", balance: rs(500), dueDate: "2025-10-01", issueDate: "2025-09-20" },
    { id: "a", balance: rs(300), dueDate: "2025-09-01", issueDate: "2025-08-20" },
    { id: "c", balance: rs(1_000), dueDate: "2025-11-01", issueDate: "2025-10-20" },
  ];

  it("pays the oldest invoices first, partly paying the last", () => {
    expect(allocate(rs(600), open)).toEqual({ allocations: [{ invoiceId: "a", amount: rs(300) }, { invoiceId: "b", amount: rs(300) }], unallocated: 0 });
  });

  it("pays the invoices chosen before the oldest", () => {
    expect(allocate(rs(1_000), open, ["c"]).allocations).toEqual([{ invoiceId: "c", amount: rs(1_000) }]);
  });

  it("keeps an overpayment as credit", () => {
    expect(allocate(rs(2_000), open)).toMatchObject({ unallocated: rs(200) });
  });

  it("suggests and matches invoices", () => {
    expect(suggestInvoices(rs(800), open)).toEqual(["a", "b"]);
    expect(matchByAmount(rs(500), open)?.id).toBe("b");
    expect(matchByAmount(rs(501), open)).toBeNull();
  });
});

describe("numbering", () => {
  it("starts again at 1 on Shrawan 1", () => {
    expect(billingFiscalYear("2025-07-16")).toBe(2081);
    expect(billingFiscalYear("2025-07-17")).toBe(2082);
    const docs = [{ fiscalYear: 2081, seq: 1 }, { fiscalYear: 2081, seq: 2 }];
    expect(nextDocNumber(docs, "2025-07-10", "SOS").number).toBe("SOS-2081-00003");
    expect(nextDocNumber(docs, "2025-07-20", "SOS").number).toBe("SOS-2082-00001");
  });

  it("finds gaps", () => {
    expect(numberingGaps([{ fiscalYear: 2082, seq: 1 }, { fiscalYear: 2082, seq: 3 }])).toEqual({ 2082: [2] });
    expect(numberingGaps([{ fiscalYear: 2082, seq: 2 }])).toEqual({ 2082: [1] });
  });
});

describe("seed ledger", () => {
  it("has about 60 invoices and 55 payments over two fiscal years, numbered without gaps", () => {
    expect(SEED_INVOICES.length).toBeGreaterThanOrEqual(55);
    expect(SEED_INVOICES.length).toBeLessThanOrEqual(65);
    expect(SEED_PAYMENTS.length).toBeGreaterThanOrEqual(45);
    expect(new Set(SEED_INVOICES.map((i) => i.fiscalYear).filter(Boolean))).toEqual(new Set([2081, 2082]));
    expect(numberingGaps(SEED_INVOICES)).toEqual({});
    expect(new Set(SEED_INVOICES.map((i) => i.number).filter(Boolean)).size).toBe(SEED_INVOICES.filter((i) => i.number).length);
  });

  it("covers every case the screens show", () => {
    const statuses = new Set(SEED_INVOICES.map((i) => i.status));
    for (const s of ["paid", "partially-paid", "overdue", "void", "draft"]) expect(statuses).toContain(s);
    expect(SEED_CREDIT_NOTES).toHaveLength(1);
    expect(SEED_PAYMENTS.filter((p) => p.status === "verifying").length).toBeGreaterThanOrEqual(2);
    expect(SEED_PAYMENTS.filter((p) => p.status === "failed")).toHaveLength(2);
    expect(SEED_REFUNDS).toHaveLength(1);
  });

  it("keeps each invoice's money consistent", () => {
    for (const inv of SEED_INVOICES) {
      const paid = SEED_PAYMENTS.filter((p) => p.status === "succeeded").flatMap((p) => p.allocations).filter((a) => a.invoiceId === inv.id).reduce((n, a) => n + a.amount, 0);
      expect(inv.amountPaid).toBe(paid);
      if (inv.status !== "void" && inv.status !== "draft") expect(inv.balance).toBe(inv.total - inv.amountPaid - inv.credited);
    }
  });
});
