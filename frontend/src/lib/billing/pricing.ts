/**
 * What a school pays for one billing period: plan + extra students + add-ons −
 * discount. Pure and in paisa; VAT is added on the invoice (Part 2).
 */
import type { Paisa } from "@/types/finance";
import type { AddOn, BillingCycle, Plan, Subscription, SubscriptionDiscount } from "@/types/billing";

export const DEFAULT_VAT_RATE = 13;
export const DEFAULT_MONTHLY_MARKUP = 1.15;

/** Rounds a positive or negative paisa value to the nearest paisa, halves away from zero. */
export const roundPaisa = (value: number): Paisa => (value < 0 ? -Math.round(-value) : Math.round(value));

/** Monthly price offered for a yearly price: yearly × markup ÷ 12, rounded to the whole rupee. */
export const monthlyFromYearly = (yearly: Paisa, markup = DEFAULT_MONTHLY_MARKUP): Paisa => Math.round((yearly * markup) / 12 / 100) * 100;

/** A yearly amount spread over one period of the cycle. */
const perCycle = (yearly: Paisa, cycle: BillingCycle): Paisa => (cycle === "yearly" ? yearly : roundPaisa(yearly / 12));

export interface QuoteLine {
  label: string;
  amount: Paisa;
  kind: "plan" | "extra-students" | "add-on" | "discount" | "one-time";
}

export interface QuoteInput {
  plan: Plan;
  cycle: BillingCycle;
  students: number;
  addOns?: { addOn: AddOn; qty: number }[];
  discount?: SubscriptionDiscount;
  /** Negotiated yearly price (replaces the plan price). */
  priceOverride?: Paisa;
  /** Used when the plan itself has no per-student price. */
  extraStudentPrice?: Paisa;
  monthlyMarkup?: number;
  /** yyyy-mm-dd: a discount with `until` before this day no longer applies. */
  today?: string;
}

export interface Quote {
  cycle: BillingCycle;
  lines: QuoteLine[];
  /** Recurring charges for one period, before the discount. */
  subtotal: Paisa;
  discount: Paisa;
  /** Recurring, per period, after the discount (before VAT). */
  total: Paisa;
  /** Charged once, with the first invoice (setup fee, one-time add-ons). */
  oneTime: Paisa;
  /** The recurring total over a year: what ARR counts. */
  annual: Paisa;
  /** Students beyond what the plan includes. */
  extraStudents: number;
  /** The plan has no list price and no override was given. */
  custom: boolean;
}

/** The plan's own price for one period of the cycle. */
export function planPeriodPrice(plan: Plan, cycle: BillingCycle, priceOverride?: Paisa, markup = DEFAULT_MONTHLY_MARKUP): Paisa | null {
  const yearly = priceOverride ?? plan.pricing.yearlyPrice;
  if (yearly === null) return null;
  if (cycle === "yearly") return yearly;
  if (priceOverride === undefined && plan.pricing.monthlyPrice !== undefined) return plan.pricing.monthlyPrice;
  return monthlyFromYearly(yearly, markup);
}

const s = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

export function quote(input: QuoteInput): Quote {
  const { plan, cycle, students, addOns = [], discount = {}, priceOverride, monthlyMarkup = DEFAULT_MONTHLY_MARKUP, today } = input;
  const lines: QuoteLine[] = [];
  const base = planPeriodPrice(plan, cycle, priceOverride, monthlyMarkup);
  const custom = base === null;
  const cycleWord = cycle === "yearly" ? "year" : "month";

  let extraStudents = 0;
  const perStudent = plan.pricing.perStudentPrice ?? input.extraStudentPrice ?? 0;
  if (plan.pricing.model === "per-student") {
    lines.push({ label: `${plan.name}: ${s(students, "student")} per ${cycleWord}`, amount: perCycle(students * perStudent, cycle), kind: "plan" });
  } else {
    lines.push({ label: `${plan.name} plan, ${cycle}`, amount: base ?? 0, kind: "plan" });
    // A negotiated price covers every student.
    if (priceOverride === undefined) {
      // Places already bought as an "extra students" add-on are charged there.
      const reserved = addOns.filter((a) => a.addOn.type === "extra-students").reduce((n, a) => n + a.qty * (a.addOn.grants?.students ?? 1), 0);
      extraStudents = Math.max(0, students - plan.pricing.includedStudents - reserved);
      if (extraStudents && perStudent) lines.push({ label: `${s(extraStudents, "extra student")} beyond ${plan.pricing.includedStudents.toLocaleString("en-IN")}`, amount: perCycle(extraStudents * perStudent, cycle), kind: "extra-students" });
    }
  }

  let oneTime = plan.pricing.setupFee ?? 0;
  if (plan.pricing.setupFee) lines.push({ label: `${plan.name} setup`, amount: plan.pricing.setupFee, kind: "one-time" });
  for (const { addOn, qty } of addOns) {
    if (qty <= 0) continue;
    const name = qty > 1 ? `${addOn.name} × ${qty}` : addOn.name;
    if (addOn.setupPrice) {
      oneTime += addOn.setupPrice * qty;
      lines.push({ label: `${name}: setup`, amount: addOn.setupPrice * qty, kind: "one-time" });
    }
    if (addOn.recurring === "one-time") {
      oneTime += addOn.price * qty;
      lines.push({ label: name, amount: addOn.price * qty, kind: "one-time" });
      continue;
    }
    const yearly = (addOn.recurring === "yearly" ? addOn.price : addOn.price * 12) * qty;
    lines.push({ label: name, amount: cycle === "monthly" && addOn.recurring === "monthly" ? addOn.price * qty : perCycle(yearly, cycle), kind: "add-on" });
  }

  const subtotal = lines.filter((l) => l.kind !== "one-time" && l.kind !== "discount").reduce((n, l) => n + l.amount, 0);
  const active = !discount.until || !today || today <= discount.until;
  let off = 0;
  if (active && discount.percent) off = roundPaisa((subtotal * Math.round(discount.percent * 100)) / 10_000);
  else if (active && discount.amount) off = cycle === "yearly" ? discount.amount : roundPaisa(discount.amount / 12);
  off = Math.min(off, subtotal);
  if (off) lines.push({ label: discount.percent ? `Discount ${discount.percent}%` : "Discount", amount: -off, kind: "discount" });

  const total = subtotal - off;
  return { cycle, lines, subtotal, discount: off, total, oneTime, annual: cycle === "yearly" ? total : total * 12, extraStudents, custom };
}

/** VAT on an amount, rounded to the paisa. */
export const vatOn = (amount: Paisa, rate = DEFAULT_VAT_RATE): Paisa => roundPaisa((amount * Math.round(rate * 100)) / 10_000);

/** The plan as this subscription pays for it today: a price locked before a price change holds until its date. */
export function pricedPlan(plan: Plan, sub: Pick<Subscription, "priceLock">, today?: string): Plan {
  const lock = sub.priceLock;
  return lock && (!today || today <= lock.until) ? { ...plan, pricing: lock.pricing } : plan;
}
