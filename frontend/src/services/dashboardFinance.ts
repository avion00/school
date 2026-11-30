/**
 * The Dashboard's fee figures, derived from the finance store (amounts in
 * paisa). The old hard-coded fee mocks are gone.
 */
import { addDays, monthOf } from "@/lib/finance/calendar";
import { sumMoney } from "@/lib/finance/money";
import { PAYMENT_METHOD } from "@/lib/finance/paymentMethods";
import { getFinanceFacts } from "@/services/financeStore";
import type { Collection, FeeCollectionProgress, FeeDefaulter, FeeIncome, Payment, PaymentMethod, TimeRange } from "@/types/dashboard";
import type { Receipt } from "@/types/finance";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const total = (receipts: Receipt[]) => sumMoney(receipts.map((r) => r.amount));
/** Receipts of the `days` days ending `back` days before today. */
function window_(days: number, back = 0) {
  const f = getFinanceFacts();
  const to = addDays(f.today, -back);
  const from = addDays(to, 1 - days);
  return f.receipts().filter((r) => r.paidAt.slice(0, 10) >= from && r.paidAt.slice(0, 10) <= to);
}

export function dashboardFeeStats() {
  const months = getFinanceFacts().months();
  const now = months[months.length - 1];
  return { feesCollectedThisMonth: now.collected, monthlyFeeTarget: now.billed };
}

/** This month: money in, and what is still owed on part-paid and unpaid bills. */
export function feeProgress(): FeeCollectionProgress {
  const f = getFinanceFacts();
  const collected = dashboardFeeStats().feesCollectedThisMonth;
  const partial = f.partlyPaidOpen();
  return { collected, partial, pending: f.outstanding() - partial };
}

export function feeCollection(range: TimeRange): Collection {
  const months = getFinanceFacts().months();
  const now = months[months.length - 1];
  if (range === "week") return { collected: total(window_(7)), target: Math.round(now.billed / 4) };
  if (range === "month") return { collected: now.collected, target: now.billed };
  return { collected: sumMoney(months.map((m) => m.collected)), target: sumMoney(months.map((m) => m.billed)) };
}

export function feeIncome(range: TimeRange): FeeIncome {
  const f = getFinanceFacts();
  const change = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 100) : null);
  if (range === "week") {
    const week = window_(7);
    const points = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(f.today, i - 6);
      const name = DAY_NAMES[new Date(`${date}T00:00`).getDay()];
      return { label: name.charAt(0), fullLabel: name, amount: total(week.filter((r) => r.paidAt.startsWith(date))) };
    });
    return { points, changePct: change(total(week), total(window_(7, 7))) };
  }
  const months = f.months();
  if (range === "month") {
    const month = f.receipts().filter((r) => monthOf(r.paidAt) === monthOf(f.today));
    const points = [0, 1, 2, 3].map((week) => ({
      label: `W${week + 1}`,
      fullLabel: `Week ${week + 1}`,
      // The fourth week runs to the end of the month.
      amount: total(month.filter((r) => Math.min(3, Math.floor((Number(r.paidAt.slice(8, 10)) - 1) / 7)) === week)),
    }));
    return { points, changePct: change(total(month), f.priorPeriodCollected) };
  }
  return { points: months.map((m) => ({ label: m.label.charAt(0), fullLabel: m.label, amount: m.collected })), changePct: null };
}

export function topDefaulters(limit = 4): FeeDefaulter[] {
  return getFinanceFacts()
    .defaulters()
    .slice(0, limit)
    .map((d) => ({ id: d.student.id, name: d.student.name, className: d.student.className, amountDue: d.due }));
}

export function recentPayments(limit = 4): Payment[] {
  return getFinanceFacts()
    .receipts()
    .slice(0, limit)
    .map((r) => ({ id: r.id, receiptNo: r.number, studentName: r.studentName, method: PAYMENT_METHOD[r.method].label as PaymentMethod, amount: r.amount, paidAt: r.paidAt }));
}

/** "Fee received from …" for the activity feed. */
export function latestFeeReceipt() {
  const r = getFinanceFacts().receipts()[0];
  return r ? { studentName: r.studentName, at: r.paidAt } : null;
}
