/**
 * Changing plan or cycle in the middle of a paid period: credit for the unused
 * days of the old price, a charge for the rest of the period at the new price,
 * and the net. A cycle change starts a new period on the change day. Pure, paisa.
 */
import type { Paisa } from "@/types/finance";
import type { BillingCycle } from "@/types/billing";
import { daysBetween, periodDays, periodEndFor } from "@/lib/billing/dates";
import { roundPaisa } from "@/lib/billing/pricing";

export interface ProrationSide {
  /** Plan name, for the words: "Standard". */
  name: string;
  /** Recurring price of one full period on this side (after discounts). */
  periodPrice: Paisa;
  cycle: BillingCycle;
}

export interface ProrationInput {
  from: ProrationSide;
  to: ProrationSide;
  periodStart: string;
  periodEnd: string;
  /** The day the change takes effect (counted as unused on the old plan). */
  changeDate: string;
}

export interface ProrationLine {
  label: string;
  amount: Paisa;
  kind: "credit" | "charge";
}

export interface ProrationPreview {
  lines: ProrationLine[];
  credit: Paisa;
  charge: Paisa;
  /** Positive: the school owes this now. Negative: credit carried to the next invoice. */
  net: Paisa;
  unusedDays: number;
  /** The period after the change. */
  newPeriodStart: string;
  newPeriodEnd: string;
}

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** Share of a price for `used` out of `total` days, rounded to the paisa. */
export const shareOfPeriod = (price: Paisa, part: number, total: number): Paisa => (total <= 0 ? 0 : roundPaisa((price * part) / total));

export function prorate({ from, to, periodStart, periodEnd, changeDate }: ProrationInput): ProrationPreview {
  const total = periodDays(periodStart, periodEnd);
  // Before the period: everything is unused. After it: nothing is.
  const unused = Math.min(total, Math.max(0, daysBetween(changeDate, periodEnd) + 1));
  const credit = shareOfPeriod(from.periodPrice, unused, total);
  const lines: ProrationLine[] = [];
  if (credit) lines.push({ label: `Credit for ${days(unused)} unused of ${from.name}`, amount: -credit, kind: "credit" });

  let charge: Paisa;
  let newPeriodStart = periodStart;
  let newPeriodEnd = periodEnd;
  if (from.cycle !== to.cycle) {
    // A new cycle runs from the change day for one full period.
    newPeriodStart = changeDate < periodStart ? periodStart : changeDate;
    newPeriodEnd = periodEndFor(newPeriodStart, to.cycle);
    charge = to.periodPrice;
    lines.push({ label: `${to.name}, ${to.cycle}: ${days(periodDays(newPeriodStart, newPeriodEnd))}`, amount: charge, kind: "charge" });
  } else {
    charge = shareOfPeriod(to.periodPrice, unused, total);
    if (charge) lines.push({ label: `${to.name} for ${days(unused)}`, amount: charge, kind: "charge" });
  }
  return { lines, credit, charge, net: charge - credit, unusedDays: unused, newPeriodStart, newPeriodEnd };
}
