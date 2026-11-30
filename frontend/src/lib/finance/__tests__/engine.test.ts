import { describe, expect, it } from "vitest";

import { agingSummary, bucketOf } from "@/lib/finance/aging";
import { allocatePayment } from "@/lib/finance/allocation";
import { canDecide, requiresApproval } from "@/lib/finance/approvals";
import { applyConcessions, ruleGrants, type Grant } from "@/lib/finance/concessions";
import { buildInvoiceDrafts, previewTotals, billedKey } from "@/lib/finance/invoicing";
import { lateFeeByStudent, lateFeeLines } from "@/lib/finance/lateFees";
import { amountInWords, parseMoney, percentOf, rs, splitMoney, sumMoney } from "@/lib/finance/money";
import { formatMoney } from "@/lib/format";
import { matchBatch, matchTransaction, type MatchableInvoice } from "@/lib/finance/reconciliation";
import { fiscalYearOf, formatProblem, missingSequences, nextNumber } from "@/lib/finance/receiptNumber";
import { parseStatement } from "@/lib/finance/statement";
import type { ApprovalRule, ConcessionRule, FeeCategory, FinanceRole, OpenLine } from "@/types/finance";

const line = (over: Partial<OpenLine> & Pick<OpenLine, "lineId" | "dueDate" | "open">): OpenLine => ({
  studentId: "s1", invoiceId: `inv-${over.lineId}`, invoiceNumber: `INV-${over.lineId}`, categoryId: "tuition", label: "Tuition Fee",
  month: over.dueDate.slice(0, 7), gross: over.open, concession: 0, kind: "fee", ...over,
});

describe("money", () => {
  it("keeps paisa exact where floats would drift", () => {
    expect(sumMoney([rs(0.1), rs(0.2)])).toBe(30);
    expect(parseMoney("1,200.5")).toBe(120_050);
    expect(parseMoney("12.345")).toBeNull();
    expect(parseMoney("-4")).toBeNull();
  });
  it("rounds percentages half-up to the paisa", () => {
    expect(percentOf(1, 50)).toBe(1); // 0.5 paisa
    expect(percentOf(-1, 50)).toBe(-1);
    expect(percentOf(rs(4500), 5)).toBe(rs(225));
    expect(percentOf(rs(33.33), 2.5)).toBe(83); // 83.325
  });
  it("splits without losing a paisa", () => {
    const parts = splitMoney(100, 3);
    expect(parts).toEqual([34, 33, 33]);
    expect(sumMoney(parts)).toBe(100);
  });
  it("formats with lakh grouping and writes amounts in words", () => {
    expect(formatMoney(rs(485_000))).toBe("Rs 4,85,000");
    expect(formatMoney(rs(225.5))).toBe("Rs 225.50");
    expect(formatMoney(-rs(450))).toBe("−Rs 450");
    expect(formatMoney(rs(1_840_000), { compact: true })).toBe("Rs 18.4L");
    expect(amountInWords(rs(6200))).toBe("Rupees six thousand two hundred only");
    expect(amountInWords(rs(12_34_567) + 50)).toBe("Rupees twelve lakh thirty-four thousand five hundred sixty-seven and fifty paisa only");
  });
});

describe("concessions", () => {
  const lines = [{ id: "t", categoryId: "tuition", amount: rs(4000) }, { id: "x", categoryId: "transport", amount: rs(1000) }];
  const grant = (kind: Grant["kind"], percent: number, scope: Grant["scope"] = "tuition"): Grant => ({ id: kind, kind, label: kind, percent, scope });

  it("stacks in a fixed order on what is left", () => {
    // Scholarship 50% first (2,000), then sibling 10% of the remaining 2,000.
    const r = applyConcessions(lines, [grant("sibling", 10), grant("scholarship", 50)]);
    expect(r.lines[0]).toEqual({ id: "t", concession: rs(2200), labels: ["scholarship", "sibling"] });
    expect(r.lines[1].concession).toBe(0);
  });
  it("never discounts more than the line, or the cap", () => {
    expect(applyConcessions(lines, [grant("staff", 100), grant("sibling", 10)]).lines[0]).toEqual({ id: "t", concession: rs(4000), labels: ["staff"] });
    expect(applyConcessions(lines, [grant("custom", 80, "all")], { maxPercent: 50 }).total).toBe(rs(2500));
  });
  it("gives sibling tiers and staff discounts from the rules", () => {
    const rules: ConcessionRule[] = [
      { id: "sib", kind: "sibling", name: "Sibling", enabled: true, percent: 0, scope: "tuition", tiers: [{ child: 2, percent: 10 }, { child: 3, percent: 15 }] },
      { id: "staff", kind: "staff", name: "Staff", enabled: false, percent: 100, scope: "tuition" },
    ];
    expect(ruleGrants({ childNumber: 1, staffChild: true }, rules)).toEqual([]);
    expect(ruleGrants({ childNumber: 2, staffChild: false }, rules)[0].percent).toBe(10);
    expect(ruleGrants({ childNumber: 4, staffChild: false }, rules)[0].percent).toBe(15);
  });
});

describe("invoicing", () => {
  const categories: FeeCategory[] = [
    { id: "tuition", name: "Tuition Fee", frequency: "monthly", optional: false, icon: "tuition" },
    { id: "transport", name: "Transport Fee", frequency: "monthly", optional: true, icon: "transport" },
    { id: "exam", name: "Exam Fee", frequency: "term", optional: false, icon: "exam" },
  ];
  const structures = ["tuition", "transport", "exam"].map((c, i) => ({ id: c, academicYear: "2025–26", classId: "c8", categoryId: c, amount: rs([4500, 1500, 1200][i]), effectiveFrom: "2025-04" }));
  const students = [
    { id: "a", classId: "c8", optionalCategoryIds: ["transport"], grants: [{ id: "g", kind: "sibling" as const, label: "Sibling 10%", percent: 10, scope: "tuition" as const }] },
    { id: "b", classId: "c8", optionalCategoryIds: [], grants: [] },
  ];

  it("bills each frequency in its month and totals the preview", () => {
    const dec = buildInvoiceDrafts({ month: "2025-12", students, categories, structures });
    expect(previewTotals(dec)).toEqual({ students: 2, gross: rs(10_500), concessions: rs(450), net: rs(10_050) });
    const jan = buildInvoiceDrafts({ month: "2026-01", students, categories, structures });
    expect(jan[1].lines.map((l) => l.categoryId)).toEqual(["tuition", "exam"]);
  });
  it("never bills a category twice, and a later structure leaves earlier months alone", () => {
    const raised = [...structures, { id: "t2", academicYear: "2025–26", classId: "c8", categoryId: "tuition", amount: rs(4800), effectiveFrom: "2025-12" }];
    const drafts = buildInvoiceDrafts({ month: "2025-12", students, categories, structures: raised, billed: new Set([billedKey("a", "tuition")]) });
    expect(drafts[0].lines.map((l) => l.categoryId)).toEqual(["transport"]);
    expect(drafts[1].lines[0].amount).toBe(rs(4800));
    expect(buildInvoiceDrafts({ month: "2025-11", students, categories, structures: raised })[1].lines[0].amount).toBe(rs(4500));
  });
});

describe("late fees", () => {
  const rule = { enabled: true, percent: 5, afterDays: 15, applyDay: 1 };
  const lines = [
    line({ lineId: "old", dueDate: "2025-11-05", open: rs(4500) }), // 21 days
    line({ lineId: "edge", dueDate: "2025-11-11", open: rs(1000) }), // 15 days: not yet
    line({ lineId: "done", dueDate: "2025-10-01", open: rs(900) }),
    line({ lineId: "fee", dueDate: "2025-10-01", open: rs(45), kind: "late-fee" }),
  ];
  it("charges only lines past the grace days, once, and never a late fee on a late fee", () => {
    const charges = lateFeeLines(lines, rule, "2025-11-26", new Set(["done"]));
    expect(charges).toEqual([{ studentId: "s1", lineId: "old", base: rs(4500), fee: rs(225), days: 21 }]);
    expect(lateFeeByStudent(charges)).toMatchObject({ students: 1, total: rs(225) });
    expect(lateFeeLines(lines, { ...rule, enabled: false }, "2025-11-26")).toEqual([]);
  });
});

describe("payment allocation", () => {
  const lines = [line({ lineId: "2", dueDate: "2025-12-05", open: rs(4050) }), line({ lineId: "1", dueDate: "2025-11-05", open: rs(4500) })];
  it("pays the oldest due first, partially if need be", () => {
    const r = allocatePayment(lines, rs(5000));
    expect(r.allocations).toEqual([{ invoiceId: "inv-1", lineId: "1", amount: rs(4500) }, { invoiceId: "inv-2", lineId: "2", amount: rs(500) }]);
    expect(r.remaining).toBe(rs(3550));
    expect(r.advance).toBe(0);
  });
  it("keeps an overpayment as an advance", () => {
    const r = allocatePayment(lines, rs(9000));
    expect(r.advance).toBe(rs(450));
    expect(r.remaining).toBe(0);
  });
  it("refuses fractions of a paisa", () => {
    expect(() => allocatePayment(lines, 10.5)).toThrow();
  });
});

describe("reconciliation", () => {
  const inv = (n: number, phone: string, open: number): MatchableInvoice => ({ invoiceId: `i${n}`, invoiceNumber: `INV-2082-00000${n}`, studentId: `s${n}`, phone, open: rs(open) });
  const invoices = [inv(1, "+977 9841000001", 4500), inv(2, "+977-9841000002", 7700), inv(3, "9841000002", 7700), inv(4, "9841000004", 6200)];
  const txn = (reference: string, amount: number, phone = "") => ({ id: "t", reference, amount: rs(amount), phone });

  it("matches by invoice number, ignoring punctuation", () => {
    expect(matchTransaction(txn("inv 2082 000001", 4500), invoices)).toMatchObject({ status: "auto", reason: "reference", studentId: "s1" });
    expect(matchTransaction(txn("INV-2082-000001", 9000), invoices)).toMatchObject({ status: "review", reason: "amount-differs" });
  });
  it("then by amount and parent phone", () => {
    expect(matchTransaction(txn("X1", 6200, "98-4100-0004"), invoices)).toMatchObject({ status: "auto", reason: "amount-phone", invoiceId: "i4" });
  });
  it("sends anything ambiguous to review and leaves the rest unmatched", () => {
    const two = matchTransaction(txn("X2", 7700, "9841000002"), invoices);
    expect(two).toMatchObject({ status: "review", reason: "multiple" });
    expect(two.candidates).toHaveLength(2);
    expect(matchTransaction(txn("X3", 100, "9841000004"), invoices)).toMatchObject({ status: "review", reason: "phone-only" });
    expect(matchTransaction(txn("X4", 4500), invoices)).toMatchObject({ status: "review", reason: "amount-only" });
    expect(matchTransaction(txn("X5", 123), invoices)).toMatchObject({ status: "unmatched", reason: "none", studentId: null });
  });
  it("matches an invoice only once in a batch", () => {
    const [a, b] = matchBatch([{ ...txn("INV-2082-000001", 4500), id: "a" }, { ...txn("INV-2082-000001", 4500), id: "b" }], invoices);
    expect(a.status).toBe("auto");
    expect(b.status).not.toBe("auto");
  });
});

describe("receipt numbers", () => {
  const format = "RCP-{FY}-{000000}";
  it("turns the fiscal year on Shrawan 1", () => {
    expect(fiscalYearOf("2025-07-16")).toBe(2081);
    expect(fiscalYearOf("2025-07-17")).toBe(2082);
    expect(fiscalYearOf("2026-01-10")).toBe(2082);
  });
  it("counts without gaps and restarts in a new fiscal year", () => {
    const a = nextNumber({ 2081: 9000 }, "2025-07-20", format);
    const b = nextNumber(a.counters, "2025-11-26", format);
    const old = nextNumber(b.counters, "2025-07-01", format);
    expect([a.number, b.number, old.number]).toEqual(["RCP-2082-000001", "RCP-2082-000002", "RCP-2081-009001"]);
    expect(missingSequences([4, 5, 7])).toEqual([6]);
  });
  it("rejects formats that would repeat numbers", () => {
    expect(formatProblem(format)).toBeNull();
    expect(formatProblem("RCP-{000000}")).toMatch(/FY/);
    expect(formatProblem("RCP-{FY}")).toMatch(/sequence/);
  });
});

describe("aging", () => {
  it("puts boundaries in the right bucket", () => {
    expect([0, 15, 16, 30, 31, 60, 61].map(bucketOf)).toEqual(["0-15", "0-15", "16-30", "16-30", "31-60", "31-60", "60+"]);
  });
  it("sums open amounts and students per bucket", () => {
    const rows = agingSummary(
      [line({ lineId: "a", dueDate: "2025-12-05", open: 100 }), line({ lineId: "b", dueDate: "2025-10-01", open: 300 }), line({ lineId: "c", dueDate: "2025-10-01", open: 0 })],
      "2025-11-26",
    );
    expect(rows.map((r) => [r.amount, r.students, r.percent])).toEqual([[100, 1, 25], [0, 0, 0], [300, 1, 75], [0, 0, 0]]);
  });
});

describe("maker–checker", () => {
  const rules: ApprovalRule[] = [
    { kind: "void", enabled: true, threshold: 0, approver: "principal" },
    { kind: "expense", enabled: true, threshold: rs(50_000), approver: "accountant" },
  ];
  const user = (role: FinanceRole, id: string = role) => ({ id, name: id, role });
  const asked = (kind: "void" | "expense", by: FinanceRole) => ({ kind, status: "pending" as const, requestedBy: user(by) });

  it("queues only what is above the threshold", () => {
    expect(requiresApproval(rules, "expense", rs(50_000))).toBe(false);
    expect(requiresApproval(rules, "expense", rs(50_001))).toBe(true);
    expect(requiresApproval(rules, "void", 1)).toBe(true);
    expect(requiresApproval(rules, "refund", rs(1))).toBe(false); // no rule configured
  });
  it("never lets the maker or the same role approve", () => {
    expect(canDecide(asked("void", "principal"), user("principal"), rules).ok).toBe(false);
    expect(canDecide(asked("void", "cashier"), user("cashier", "other"), rules).ok).toBe(false);
    expect(canDecide(asked("void", "cashier"), user("accountant"), rules).ok).toBe(false);
    expect(canDecide(asked("void", "cashier"), user("principal"), rules).ok).toBe(true);
  });
  it("hands the approver's own requests to the other senior role", () => {
    expect(canDecide(asked("void", "principal"), user("accountant"), rules).ok).toBe(true);
    expect(canDecide(asked("expense", "cashier"), user("accountant"), rules).ok).toBe(true);
    expect(canDecide({ ...asked("void", "cashier"), status: "approved" }, user("principal"), rules).ok).toBe(false);
  });
});

describe("bank statement", () => {
  it("reads incoming rows by header name and skips the rest", () => {
    const parsed = parseStatement([
      ["Txn Date", "Narration", "Ref No.", "Credit"],
      ["2025-11-24", "Fee", "INV-2082-008001", "4,500.00"],
      ["24/11/2025", "Charges", "X", ""],
      ["", "", "", ""],
    ]);
    expect(parsed).toMatchObject({ skipped: 1, problem: null });
    expect(parsed.rows).toEqual([{ rowNo: 1, date: "2025-11-24", description: "Fee", reference: "INV-2082-008001", amount: rs(4500), phone: "" }]);
  });
  it("says which column is missing", () => {
    expect(parseStatement([["Narration"], ["x"]]).problem).toMatch(/“date” and a column named “amount”/);
  });
});
