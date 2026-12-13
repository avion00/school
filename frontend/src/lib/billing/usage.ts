/** Usage against a plan's limits and what to suggest when a school is close. Pure. */
import type { AddOn, Plan, PlanLimits, UsageSnapshot } from "@/types/billing";
import { UNLIMITED } from "@/types/billing";

export const NEAR_LIMIT_PERCENT = 80;

export type UsageKey = "students" | "staff" | "smsPerMonth" | "storageGb";
export type UsageState = "ok" | "near" | "over";

export interface UsageItem {
  key: UsageKey;
  label: string;
  used: number;
  limit: number;
  unlimited: boolean;
  /** Whole percent, capped at 999. */
  percent: number;
  state: UsageState;
}

const LABEL: Record<UsageKey, string> = { students: "Students", staff: "Staff", smsPerMonth: "SMS this month", storageGb: "Storage (GB)" };

export function usageState(used: number, limit: number): UsageState {
  if (limit >= UNLIMITED) return "ok";
  if (used > limit) return "over";
  return limit > 0 && (used / limit) * 100 >= NEAR_LIMIT_PERCENT ? "near" : "ok";
}

export function usageItem(key: UsageKey, used: number, limit: number): UsageItem {
  const unlimited = limit >= UNLIMITED;
  const percent = unlimited || limit <= 0 ? 0 : Math.min(999, Math.round((used / limit) * 100));
  return { key, label: LABEL[key], used, limit, unlimited, percent, state: usageState(used, limit) };
}

export function usageVsLimits(usage: Pick<UsageSnapshot, "students" | "staff" | "smsUsed" | "storageUsedGb">, limits: PlanLimits): UsageItem[] {
  return [
    usageItem("students", usage.students, limits.students),
    usageItem("staff", usage.staff, limits.staff),
    usageItem("smsPerMonth", usage.smsUsed, limits.smsPerMonth),
    usageItem("storageGb", usage.storageUsedGb, limits.storageGb),
  ];
}

export const needsAttention = (items: UsageItem[]) => items.filter((i) => i.state !== "ok");

export interface UsageSuggestion {
  key: UsageKey;
  /** "Add 200 students" / "Upgrade to Premium" / "Add an SMS pack (10,000)" */
  text: string;
  kind: "extra-students" | "upgrade" | "add-on";
  qty?: number;
  planId?: string;
  addOnId?: string;
}

/** Rounds up to the next 50 students, with room for 10% growth. */
export const studentsToAdd = (used: number, limit: number) => Math.max(50, Math.ceil((Math.max(used, limit) * 1.1 - limit) / 50) * 50);

/**
 * Suggestions for the limits a school is near or over. Extra students are
 * suggested while they cost less than the next plan up; otherwise the upgrade.
 */
export function overageSuggestions(items: UsageItem[], plan: Plan, plans: Plan[], addOns: AddOn[], extraStudentPrice: number): UsageSuggestion[] {
  const out: UsageSuggestion[] = [];
  const bigger = plans
    .filter((p) => p.status === "active" && p.sortOrder > plan.sortOrder && p.pricing.yearlyPrice !== null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  for (const item of needsAttention(items)) {
    if (item.key === "students") {
      const qty = studentsToAdd(item.used, item.limit);
      const next = bigger.find((p) => p.limits.students >= item.limit + qty);
      const extraCost = qty * (plan.pricing.perStudentPrice ?? extraStudentPrice);
      const upgradeCost = next && plan.pricing.yearlyPrice !== null ? next.pricing.yearlyPrice! - plan.pricing.yearlyPrice : Infinity;
      if (next && upgradeCost <= extraCost) out.push({ key: "students", kind: "upgrade", planId: next.id, text: `Upgrade to ${next.name}` });
      else out.push({ key: "students", kind: "extra-students", qty, text: `Add ${qty.toLocaleString("en-IN")} students` });
    } else if (item.key === "smsPerMonth") {
      const pack = addOns.find((a) => a.type === "sms-pack" && a.status === "active");
      if (pack) out.push({ key: item.key, kind: "add-on", addOnId: pack.id, text: `Add an SMS pack (${pack.name.replace(/^\D+/, "")})` });
    } else if (item.key === "storageGb") {
      const storage = addOns.find((a) => a.type === "storage" && a.status === "active");
      if (storage) out.push({ key: item.key, kind: "add-on", addOnId: storage.id, text: `Add ${storage.unit} storage` });
    } else if (bigger[0]) {
      out.push({ key: item.key, kind: "upgrade", planId: bigger[0].id, text: `Upgrade to ${bigger[0].name}` });
    }
  }
  return out;
}
