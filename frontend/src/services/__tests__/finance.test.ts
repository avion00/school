/** The finance store: headline figures and the rules that protect money. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { rs, sumMoney } from "@/lib/finance/money";
import { missingSequences } from "@/lib/finance/receiptNumber";
import { feeStatusService } from "@/services/feeStatusService";
import { financeService } from "@/services/financeService";
import { db, resetFinanceStore, setFinanceRole } from "@/services/financeStore";
import type { CollectRequest } from "@/types/finance";

const resolve = async <T,>(p: Promise<T>) => {
  const settled = p.then((value) => ({ value }), (error: unknown) => ({ error }));
  await vi.runAllTimersAsync();
  const r = await settled;
  if ("error" in r) throw r.error;
  return r.value;
};

beforeEach(() => {
  vi.useFakeTimers();
  resetFinanceStore();
});
afterEach(() => vi.useRealTimers());

const AARAV = "stu-0001";

async function aaravPayment(key = "k1"): Promise<CollectRequest> {
  const sheet = (await resolve(financeService.getFeeSheet(AARAV)))!;
  const amount = sumMoney(sheet.lines.map((l) => l.open)) + sumMoney(sheet.lateFees.map((f) => f.fee));
  return { studentId: AARAV, lineIds: sheet.lines.map((l) => l.lineId), lateFeeLineIds: sheet.lateFees.map((f) => f.lineId), amount, method: "cash", reference: "", received: rs(12_000), remarks: "", sendReceipt: true, idempotencyKey: key };
}

describe("seed figures", () => {
  it("matches the designs", async () => {
    const hub = (await resolve(financeService.getHub()))!;
    expect(hub).toMatchObject({ billed: rs(2_360_000), collected: rs(1_845_600), outstanding: rs(514_400), dueStudents: 312, expenses: rs(982_300), net: rs(863_300), collectedPct: 78, netChangePct: 6 });
    const today = (await resolve(financeService.getTodayCollection()))!;
    expect(today).toMatchObject({ total: rs(124_500), cash: rs(42_000), online: rs(74_500), bank: rs(8_000), receipts: 38 });
    const dues = (await resolve(financeService.getDuesSummary()))!;
    expect(dues.aging.map((a) => [a.amount, a.percent])).toEqual([[rs(210_400), 41], [rs(118_000), 23], [rs(102_000), 20], [rs(84_000), 16]]);
    expect(dues).toMatchObject({ over30: rs(186_000), promised: 24, promisedAmount: rs(112_000), plans: 9, remindersSent: 184, deliveredPct: 91 });
    const stats = (await resolve(financeService.getPaymentsStats()))!;
    expect(stats).toMatchObject({ receipts: 1184, receiptsChangePct: 12, collectedChangePct: 14, onlinePct: 62, voided: 3 });
    const rec = (await resolve(financeService.getReconciliation()))!;
    expect(rec).toMatchObject({ auto: 56, review: 4, unmatched: 2, settledToday: rs(74_500) });
    expect(await resolve(financeService.getApprovalCounts())).toEqual({ refund: 2, discount: 3, void: 1, expense: 2 });
    expect((await resolve(financeService.getAutomationSummary()))!.lateFeeStudents).toBe(41);
    const expenses = (await resolve(financeService.getExpenses()))!;
    expect(expenses).toMatchObject({ pendingCount: 3, pendingAmount: rs(124_000), recurringCount: 6, drafts: 1, largest: { categoryId: "salaries", percent: 68 } });
    expect((await resolve(financeService.getIncomeExpense()))!).toMatchObject({ income: rs(14_260_000), expenses: rs(9_640_000), collectionRate: 91.4 });
    expect((await resolve(financeService.getCashDay()))!.expected).toBe(rs(42_000));
  });

  it("shows the counter sheet of the design", async () => {
    const sheet = (await resolve(financeService.getFeeSheet(AARAV)))!;
    expect(sumMoney(sheet.lines.map((l) => l.gross))).toBe(rs(11_700));
    expect(sumMoney(sheet.lines.map((l) => l.concession))).toBe(rs(450));
    expect(sheet.lateFees.map((f) => f.fee)).toEqual([rs(225)]);
  });
});

describe("trust rules", () => {
  it("takes a payment once, keeps numbers gap-free and updates every total", async () => {
    const req = await aaravPayment();
    expect(req.amount).toBe(rs(11_475));
    const before = db().receipts.length;
    const first = financeService.confirmPayment(req);
    const second = financeService.confirmPayment(req); // double click
    await vi.runAllTimersAsync();
    const [a, b] = await Promise.all([first, second]);
    const third = await resolve(financeService.confirmPayment(req));
    expect([a.duplicate, b.duplicate, third.duplicate]).toEqual([false, true, true]);
    expect(new Set([a.receipt.id, b.receipt.id, third.receipt.id]).size).toBe(1);
    expect(db().receipts.length).toBe(before + 1);
    expect(a.receipt).toMatchObject({ number: "RCP-2082-004817", concession: rs(450), change: rs(525), partial: false });
    expect(sumMoney(a.receipt.items.map((i) => i.amount)) - a.receipt.concession).toBe(a.receipt.amount);
    expect(missingSequences(db().receipts.map((r) => Number(r.number.slice(-6))))).toEqual([]);
    const hub = (await resolve(financeService.getHub()))!;
    // Mangsir was owed; Poush was paid early, and the late fee is new billing.
    expect(hub).toMatchObject({ collected: rs(1_845_600 + 11_475), outstanding: rs(514_400 - 4_500), billed: rs(2_360_000 + 225 + 6_750) });
    expect(feeStatusService.hasDues(AARAV)).toBe(false);
  });

  it("freezes receipts, invoices and audit entries", () => {
    const s = db();
    expect(() => Object.assign(s.receipts[0], { amount: 1 })).toThrow();
    expect(() => Object.assign(s.invoices[0].lines[0], { amount: 1 })).toThrow();
    expect(() => Object.assign(s.audit[0], { item: "x" })).toThrow();
  });

  it("voids only after someone in another role approves", async () => {
    setFinanceRole("cashier");
    const paid = await resolve(financeService.confirmPayment(await aaravPayment()));
    expect(await resolve(financeService.requestVoid(paid.receipt.id, "Wrong student"))).toEqual({ status: "pending" });
    const [mine] = (await resolve(financeService.getApprovals(["void"]))).filter((a) => a.request.targetId === paid.receipt.id);
    await expect(resolve(financeService.decideApproval(mine.request.id, true))).rejects.toThrow(/own request/);
    setFinanceRole("accountant");
    await expect(resolve(financeService.decideApproval(mine.request.id, true))).rejects.toThrow(/Principal/);
    setFinanceRole("principal");
    await resolve(financeService.decideApproval(mine.request.id, true));
    expect(feeStatusService.hasDues(AARAV)).toBe(true);
    expect(db().audit.at(-1)?.action).toBe("voided");
  });

  it("previews before applying and never rewrites old invoices", async () => {
    const changes = [{ classId: "c8", categoryId: "tuition", amount: rs(4800) }];
    const preview = (await resolve(financeService.previewStructureChange(changes)))!;
    expect(preview.students).toBeGreaterThan(100);
    expect(preview.monthlyDifference).toBe(preview.students * rs(300));
    const old = JSON.stringify(db().invoices);
    await resolve(financeService.applyStructureChange(changes));
    expect(JSON.stringify(db().invoices)).toBe(old);
    const bill = (await resolve(financeService.getInvoicePreview()))!;
    const before = (await resolve(financeService.getHub()))!;
    const totals = await resolve(financeService.generateInvoices(bill.month));
    expect(totals.net).toBe(bill.net);
    // Next month's bills aren't dues until the month starts.
    expect((await resolve(financeService.getHub()))!).toMatchObject({ outstanding: before.outstanding, billed: before.billed, dueStudents: before.dueStudents });
    await expect(resolve(financeService.generateInvoices(bill.month))).rejects.toThrow(/already billed/);
  });

  it("locks a closed day", async () => {
    await expect(resolve(financeService.closeDay({ counted: rs(41_000), note: "", expected: rs(42_000) }))).rejects.toThrow(/difference/);
    await resolve(financeService.closeDay({ counted: rs(42_000), note: "", expected: rs(42_000) }));
    await expect(resolve(financeService.confirmPayment(await aaravPayment("k2")))).rejects.toThrow(/closed/);
  });

  it("charges the 41 previewed late fees once", async () => {
    await resolve(financeService.scheduleLateFees([]));
    const run = await resolve(financeService.runLateFees());
    expect(run.charged).toBe(41);
    expect((await resolve(financeService.getLateFeePreview()))!.students).toBe(0);
  });

  it("receipts a confirmed match and runs a bank statement through the rules", async () => {
    const review = await resolve(financeService.getTransactions("review"));
    expect(review.map((r) => r.match.reason).sort()).toEqual(["amount-differs", "amount-only", "multiple", "phone-only"]);
    const row = review.find((r) => r.match.reason === "amount-only")!;
    const receipt = await resolve(financeService.confirmMatch(row.txn.id));
    expect(receipt.amount).toBe(row.txn.amount);
    await expect(resolve(financeService.confirmMatch(row.txn.id))).rejects.toThrow(/already/);
    const invoice = db().invoices.find((i) => i.studentId === "stu-0003")!;
    const summary = await resolve(
      financeService.uploadStatement("statement.csv", [
        { rowNo: 1, date: "2025-11-26", description: "Fee", reference: invoice.number, amount: rs(4500), phone: "" },
        { rowNo: 2, date: "2025-11-26", description: "Seen", reference: receipt.reference!, amount: receipt.amount, phone: "" },
        { rowNo: 3, date: "2025-11-26", description: "Unknown", reference: "ZZ-1", amount: 12_345, phone: "" },
      ]),
    );
    expect(summary).toMatchObject({ rows: 3, matched: 2, review: 0, unmatched: 1 });
  });
});
