/**
 * The billing desk's figures: MRR / ARR, paying schools, trials, churn,
 * collection rate, outstanding, revenue by plan and average revenue per
 * school. Pure: everything is passed in. Yearly subscriptions count as ÷ 12.
 */
import type { Paisa } from "@/types/finance";
import type { AddOn, Invoice, Plan, Subscription, UsageSnapshot } from "@/types/billing";
import { isPaying } from "@/lib/billing/lifecycle";
import { pricedPlan, quote } from "@/lib/billing/pricing";

export interface MetricsInput {
  subscriptions: Subscription[];
  plans: Plan[];
  addOns: AddOn[];
  invoices: Invoice[];
  usage: UsageSnapshot[];
  extraStudentPrice: Paisa;
  /** yyyy-mm-dd, both included. */
  period: { from: string; to: string };
  today: string;
}

export interface PlanRevenue {
  planId: string;
  name: string;
  schools: number;
  arr: Paisa;
  /** Whole percent of total ARR. */
  share: number;
}

export interface BillingMetrics {
  arr: Paisa;
  mrr: Paisa;
  payingSchools: number;
  trials: number;
  churned: number;
  invoiced: Paisa;
  collected: Paisa;
  /** Whole percent; 0 when nothing was invoiced. */
  collectionRate: number;
  outstanding: Paisa;
  outstandingInvoices: number;
  revenueByPlan: PlanRevenue[];
  /** Average revenue per paying school, per year. */
  arps: Paisa;
}

/** A subscription's recurring value over a year (what it adds to ARR). */
export function annualValue(sub: Subscription, ctx: Pick<MetricsInput, "plans" | "addOns" | "usage" | "extraStudentPrice" | "today">): Paisa {
  const plan = ctx.plans.find((p) => p.id === sub.planId);
  if (!plan) return 0;
  const students = latestUsage(ctx.usage, sub.schoolId)?.students ?? 0;
  const addOns = sub.addOns.flatMap((a) => {
    const addOn = ctx.addOns.find((x) => x.id === a.addOnId);
    return addOn ? [{ addOn, qty: a.qty }] : [];
  });
  return quote({ plan: pricedPlan(plan, sub, ctx.today), cycle: sub.cycle, students, addOns, discount: sub.discount, priceOverride: sub.priceOverride, extraStudentPrice: ctx.extraStudentPrice, today: ctx.today }).annual;
}

export function latestUsage(usage: UsageSnapshot[], schoolId: string): UsageSnapshot | undefined {
  let best: UsageSnapshot | undefined;
  for (const u of usage) if (u.schoolId === schoolId && (!best || u.date > best.date)) best = u;
  return best;
}

const within = (day: string, { from, to }: { from: string; to: string }) => day >= from && day <= to;

export const openBalance = (inv: Invoice): Paisa => (inv.status === "void" || inv.status === "draft" ? 0 : Math.max(0, inv.total - inv.amountPaid - inv.credited));

export function billingMetrics(input: MetricsInput): BillingMetrics {
  const paying = input.subscriptions.filter((s) => isPaying(s.status));
  const values = new Map(paying.map((s) => [s.id, annualValue(s, input)]));
  const arr = [...values.values()].reduce((n, v) => n + v, 0);

  const byPlan = new Map<string, { schools: number; arr: Paisa }>();
  for (const s of paying) {
    const row = byPlan.get(s.planId) ?? { schools: 0, arr: 0 };
    row.schools++;
    row.arr += values.get(s.id) ?? 0;
    byPlan.set(s.planId, row);
  }
  const revenueByPlan = [...input.plans]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .filter((p) => byPlan.has(p.id))
    .map((p) => {
      const row = byPlan.get(p.id)!;
      return { planId: p.id, name: p.name, schools: row.schools, arr: row.arr, share: arr ? Math.round((row.arr / arr) * 100) : 0 };
    });

  const issued = input.invoices.filter((i) => i.status !== "void" && i.status !== "draft" && within(i.issueDate, input.period));
  const invoiced = issued.reduce((n, i) => n + i.total, 0);
  const collected = issued.reduce((n, i) => n + Math.min(i.amountPaid + i.credited, i.total), 0);
  const open = input.invoices.filter((i) => openBalance(i) > 0);

  return {
    arr,
    mrr: Math.round(arr / 12),
    payingSchools: paying.length,
    trials: input.subscriptions.filter((s) => s.status === "trial").length,
    churned: input.subscriptions.filter((s) => s.status === "cancelled" && s.cancelledAt && within(s.cancelledAt.slice(0, 10), input.period)).length,
    invoiced,
    collected,
    collectionRate: invoiced ? Math.round((collected / invoiced) * 100) : 0,
    outstanding: open.reduce((n, i) => n + openBalance(i), 0),
    outstandingInvoices: open.length,
    revenueByPlan,
    arps: paying.length ? Math.round(arr / paying.length) : 0,
  };
}
