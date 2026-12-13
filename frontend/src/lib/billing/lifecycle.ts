/**
 * A subscription's status over time. Trial → active on the first payment;
 * active → past-due once the renewal is unpaid after its due date; past-due →
 * grace → suspended per the dunning policy; a payment brings it back; a
 * cancellation takes effect at the end of the paid period. Pure.
 */
import type { DunningPolicy, Subscription, SubscriptionStatus } from "@/types/billing";
import { addDays, daysBetween, periodEndFor } from "@/lib/billing/dates";

export const DEFAULT_DUNNING: DunningPolicy = { pastDueDays: 7, graceDays: 7, reminderDays: [-7, -1, 3, 10], autoSuspend: true };

/** Manual moves allowed from each status. Payments and dates drive the rest. */
const MANUAL: Record<SubscriptionStatus, SubscriptionStatus[]> = {
  trial: ["active", "cancelled", "suspended"],
  active: ["suspended", "cancelled"],
  "past-due": ["grace", "suspended", "active", "cancelled"],
  grace: ["suspended", "active", "cancelled"],
  suspended: ["active", "cancelled"],
  cancelled: ["active"],
};

export const canMoveTo = (from: SubscriptionStatus, to: SubscriptionStatus) => MANUAL[from].includes(to);

/** Statuses that count as a paying customer. */
export const PAYING: readonly SubscriptionStatus[] = ["active", "past-due", "grace"];
export const isPaying = (status: SubscriptionStatus) => PAYING.includes(status);

/** Can the school's people sign in? */
export const hasAccess = (status: SubscriptionStatus) => status !== "suspended" && status !== "cancelled";

type Dated = Pick<Subscription, "status" | "currentPeriodEnd" | "trialEndsAt" | "dueSince" | "cancelAtPeriodEnd">;

/** When the next payment falls due: the trial's end or the day after the paid period. Null when nothing renews. */
export function nextRenewalDate(sub: Dated): string | null {
  if (sub.status === "cancelled" || sub.cancelAtPeriodEnd) return null;
  if (sub.status === "trial") return sub.trialEndsAt ?? null;
  return addDays(sub.currentPeriodEnd, 1);
}

/** Days until the trial ends (trials) or the period ends (others); negative once passed. */
export function daysLeft(sub: Dated, today: string): number | null {
  if (sub.status === "cancelled") return null;
  const end = sub.status === "trial" ? sub.trialEndsAt : sub.currentPeriodEnd;
  return end ? daysBetween(today, end) : null;
}

/** How long the renewal has been unpaid. */
export const daysOverdue = (sub: Dated, today: string) => (sub.dueSince ? Math.max(0, daysBetween(sub.dueSince, today)) : 0);

/**
 * The status the dates say a subscription should have today. Suspension and
 * cancellation by hand stay as they are; a paid-up subscription is unchanged.
 */
export function statusOn(sub: Dated, today: string, policy: DunningPolicy = DEFAULT_DUNNING): { status: SubscriptionStatus; dueSince?: string } {
  if (sub.status === "cancelled") return { status: "cancelled" };
  if (sub.cancelAtPeriodEnd && today > sub.currentPeriodEnd) return { status: "cancelled" };
  if (sub.status === "suspended") return { status: "suspended", dueSince: sub.dueSince };
  let dueSince = sub.dueSince;
  if (!dueSince) {
    if (sub.status === "trial") {
      if (!sub.trialEndsAt || today <= sub.trialEndsAt) return { status: "trial" };
      dueSince = addDays(sub.trialEndsAt, 1);
    } else {
      if (today <= sub.currentPeriodEnd) return { status: sub.status === "active" ? "active" : sub.status };
      dueSince = addDays(sub.currentPeriodEnd, 1);
    }
  }
  const late = daysBetween(dueSince, today);
  if (late < policy.pastDueDays) return { status: "past-due", dueSince };
  if (late < policy.pastDueDays + policy.graceDays || !policy.autoSuspend) return { status: "grace", dueSince };
  return { status: "suspended", dueSince };
}

/** What a payment for the period due does to the subscription. */
export function afterPayment<T extends Pick<Subscription, "status" | "cycle" | "currentPeriodStart" | "currentPeriodEnd" | "trialEndsAt" | "dueSince">>(sub: T, today: string): T {
  if (sub.status === "cancelled") return sub;
  // A trial's first period starts the day it is paid (or the day after the trial, if later).
  const start =
    sub.status === "trial"
      ? today
      : sub.dueSince
        ? // Unpaid renewals: the new period runs on from where the paid one ended.
          addDays(sub.currentPeriodEnd, 1)
        : sub.currentPeriodStart;
  if (sub.status === "active" && !sub.dueSince) {
    // Paying ahead: the next period.
    const next = addDays(sub.currentPeriodEnd, 1);
    return { ...sub, currentPeriodStart: next, currentPeriodEnd: periodEndFor(next, sub.cycle) };
  }
  return { ...sub, status: "active", dueSince: undefined, trialEndsAt: sub.status === "trial" ? undefined : sub.trialEndsAt, currentPeriodStart: start, currentPeriodEnd: periodEndFor(start, sub.cycle) };
}

export const STATUS_LABEL: Record<SubscriptionStatus, string> = {
  trial: "Trial",
  active: "Active",
  "past-due": "Past due",
  grace: "In grace",
  suspended: "Suspended",
  cancelled: "Cancelled",
};
