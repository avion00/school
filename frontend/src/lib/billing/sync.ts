/**
 * How a subscription shows up on the school (tenant): its plan id, modules,
 * left-out features and limits. Pure; the billing service writes the result.
 */
import type { AddOn, Plan, PlanLimits, Subscription, SubscriptionStatus } from "@/types/billing";
import { UNLIMITED } from "@/types/billing";
import type { ModuleKey, Plan as TenancyPlan, SchoolLimits, SchoolStatus } from "@/types/tenancy";

/** Every school has these, whatever the plan. */
export const ALWAYS_ON: ModuleKey[] = ["dashboard", "users", "settings"];

const MB_PER_GB = 1024;

/** The plan's limits plus what recurring add-ons grant. */
export function effectiveLimits(plan: Plan, addOns: Subscription["addOns"] = [], catalogue: AddOn[] = []): PlanLimits {
  const limits = { ...plan.limits };
  for (const { addOnId, qty } of addOns) {
    const addOn = catalogue.find((a) => a.id === addOnId);
    if (!addOn?.grants || addOn.recurring === "one-time") continue;
    for (const [key, per] of Object.entries(addOn.grants) as [keyof typeof addOn.grants, number][]) {
      if (limits[key] < UNLIMITED) limits[key] = Math.min(UNLIMITED, limits[key] + per * qty);
    }
  }
  return limits;
}

export const toSchoolLimits = (limits: PlanLimits): SchoolLimits => ({
  students: limits.students,
  staff: limits.staff,
  smsPerMonth: limits.smsPerMonth,
  storageMb: limits.storageGb >= UNLIMITED ? UNLIMITED : limits.storageGb * MB_PER_GB,
});

export const planModules = (plan: Pick<Plan, "modules">): ModuleKey[] => [...new Set<ModuleKey>([...ALWAYS_ON, ...plan.modules])];

/** The shape the tenancy layer (module gates, limit warnings, create school) reads. */
export const toTenancyPlan = (plan: Plan): TenancyPlan => ({
  id: plan.id,
  name: plan.name,
  modules: planModules(plan),
  excludedFeatures: [...plan.excludedFeatures],
  limits: toSchoolLimits(plan.limits),
  priceNpr: plan.pricing.yearlyPrice === null ? 0 : Math.round(plan.pricing.yearlyPrice / 100),
});

/** The school's status for a subscription status (archived schools are left alone). */
export function schoolStatusFor(status: SubscriptionStatus, current: SchoolStatus): SchoolStatus {
  if (current === "archived") return current;
  if (status === "suspended" || status === "cancelled") return "suspended";
  if (status === "trial") return "trial";
  return "active";
}

/** What the tenant record should say for this subscription. */
export function schoolPlanFields(sub: Subscription, plan: Plan, catalogue: AddOn[]) {
  return {
    planId: plan.id,
    enabledModules: planModules(plan),
    excludedFeatures: [...plan.excludedFeatures],
    limits: toSchoolLimits(effectiveLimits(plan, sub.addOns, catalogue)),
    trialEndsAt: sub.status === "trial" ? sub.trialEndsAt : undefined,
  };
}
