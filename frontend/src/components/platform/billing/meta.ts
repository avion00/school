/** Plans & Billing: tabs, paths, status words and tones. */
import type { ChipTone } from "@/components/ui/StatusChip";
import { STATUS_LABEL } from "@/lib/billing/lifecycle";
import { formatNumber } from "@/lib/format";
import { UNLIMITED } from "@/types/billing";
import type { PlanFeatureKey, PricingModel, Recurrence, SubscriptionStatus } from "@/types/billing";

export const billingPaths = {
  overview: () => "/platform/billing",
  plans: () => "/platform/billing/plans",
  plan: (id: string) => `/platform/billing/plans/${id}`,
  newPlan: () => "/platform/billing/plans/new",
  subscriptions: (query = "") => `/platform/billing/subscriptions${query ? `?${query}` : ""}`,
  subscription: (id: string) => `/platform/billing/subscriptions/${id}`,
  invoices: (query = "") => `/platform/billing/invoices${query ? `?${query}` : ""}`,
};

export const BILLING_TABS = [
  { value: "overview", label: "Overview", to: "/platform/billing" },
  { value: "plans", label: "Plans", to: "/platform/billing/plans" },
  { value: "subscriptions", label: "Subscriptions", to: "/platform/billing/subscriptions" },
  { value: "invoices", label: "Invoices", to: "/platform/billing/invoices" },
  { value: "payments", label: "Payments", to: "/platform/billing/payments" },
  { value: "dunning", label: "Reminders", to: "/platform/billing/dunning" },
  { value: "coupons", label: "Coupons", to: "/platform/billing/coupons" },
  { value: "settings", label: "Settings", to: "/platform/billing/settings" },
] as const;

export type BillingTab = (typeof BILLING_TABS)[number]["value"];

export const billingTabOf = (pathname: string): BillingTab => {
  const part = pathname.replace(/^\/platform\/billing\/?/, "").split("/")[0];
  return (BILLING_TABS.find((t) => t.value === part)?.value ?? "overview") as BillingTab;
};

export const SUBSCRIPTION_TONE: Record<SubscriptionStatus, ChipTone> = {
  trial: "info",
  active: "success",
  "past-due": "warning",
  grace: "orange",
  suspended: "danger",
  cancelled: "neutral",
};

export { STATUS_LABEL };

export const FEATURE_WORDS: Record<PlanFeatureKey, string> = {
  aiAssistant: "AI assistant",
  brandedParentApp: "Branded parent app",
  attendanceDevices: "Attendance devices",
  advancedReports: "Advanced reports & builder",
  prioritySupport: "Priority support",
};

export const PRICING_MODEL_WORDS: Record<PricingModel, string> = {
  flat: "Flat price",
  "per-student": "Per student",
  "flat-plus-per-student": "Flat + per extra student",
};

export const RECURRENCE_WORDS: Record<Recurrence, string> = { "one-time": "One-time", monthly: "Per month", yearly: "Per year" };

export const cycleWord = (cycle: "yearly" | "monthly") => (cycle === "yearly" ? "Yearly" : "Monthly");

export const limitText = (n: number) => (n >= UNLIMITED ? "Unlimited" : formatNumber(n));
