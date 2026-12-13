/**
 * Plans & Billing (mock). Every call checks the platform person's permission
 * and every write goes to the platform audit log. A subscription change is
 * applied to its school at once: plan, modules, limits and (on suspension or
 * reactivation) its status. A real backend replaces this module's internals;
 * the screens only use `billingService`.
 */
import { platformCan, type PlatformPermission } from "@/lib/access/platform";
import { addDays, daysBetween } from "@/lib/billing/dates";
import { canMoveTo, daysLeft, hasAccess, isPaying, nextRenewalDate, STATUS_LABEL } from "@/lib/billing/lifecycle";
import { annualValue, billingMetrics, latestUsage, openBalance, type BillingMetrics, type PlanRevenue } from "@/lib/billing/metrics";
import { planPeriodPrice, pricedPlan, quote, type Quote } from "@/lib/billing/pricing";
import { prorate, type ProrationPreview } from "@/lib/billing/proration";
import { schoolPlanFields, schoolStatusFor } from "@/lib/billing/sync";
import { overageSuggestions, usageVsLimits, type UsageItem, type UsageSuggestion } from "@/lib/billing/usage";
import { withTenant } from "@/lib/tenancy/context";
import { BILLING_TODAY, FISCAL_MONTHS, FISCAL_YEAR } from "@/mocks/billing";
import { ACCESS_TODAY } from "@/services/accessSession";
import { platformDayOffset } from "@/services/platform/enforcedRules";
import { smsUsedThisMonth } from "@/services/commStore";
import { platformRequest, QUICK_DELAY, ServiceError } from "@/services/source";
import { asSystem } from "@/services/platform/accessPolicy";
import { getMockSession, identityById, platformUserOf } from "@/services/platform/authSession";
import { headCounts } from "@/services/platform/headCounts";
import { platformAudit } from "@/services/platform/platformAudit";
import { findSchool, notifyPlatform, saveSchool } from "@/services/platform/platformStore";
import {
  billingState, customerOf, findPlan, findSubscription, nextBillingId, saveSubscription, subscriptionOf, updateBilling,
} from "@/services/platform/billingStore";
import type {
  AddOn, BillingCustomer, BillingCycle, Invoice, Payment, Plan, Subscription, SubscriptionDiscount, SubscriptionEvent, SubscriptionStatus, UsageSnapshot,
} from "@/types/billing";
import type { Paisa } from "@/types/finance";
import type { ModuleKey, School } from "@/types/tenancy";
import { ensureBillingAutomation, prorationInvoice } from "@/services/platform/billingLedger";

/** The billing day: the demo's day, moved by dev time travel (dev panel › Platform date). */
export const today = () => addDays(ACCESS_TODAY || BILLING_TODAY, platformDayOffset());

/* ── Who is acting ────────────────────────────────────────────────────── */

export interface Actor {
  id: string;
  name: string;
  role: string;
}

export function actor(permission: PlatformPermission): Actor {
  const session = getMockSession();
  const user = platformUserOf(session?.identityId);
  const identity = identityById(session?.identityId);
  if (session?.scope !== "platform" || !user || !identity) throw new ServiceError("Only platform staff can do that.");
  if (!platformCan(user.platformRoles, permission)) throw new ServiceError("You don't have access to do that.");
  return { id: identity.id, name: identity.name, role: user.platformRoles[0] };
}

export const SYSTEM: Actor = { id: "system", name: "Billing automation", role: "system" };

/* ── Usage ────────────────────────────────────────────────────────────── */

/** Today's usage: live from a tenant's own stores, the last snapshot otherwise. */
export function usageOf(schoolId: string): UsageSnapshot {
  const last = latestUsage(billingState().usage, schoolId);
  const base: UsageSnapshot = last ?? { schoolId, date: today(), students: 0, staff: 0, smsUsed: 0, storageUsedGb: 0 };
  if (!customerOf(schoolId)?.tenant || !findSchool(schoolId)) return base;
  try {
    const counts = headCounts(schoolId);
    const sms = asSystem(() => withTenant(schoolId, smsUsedThisMonth));
    // A suspended school's records can't be read: keep the last snapshot then.
    if (!counts.students && base.students) return base;
    return { ...base, date: today(), students: counts.students, staff: counts.staff, smsUsed: sms || base.smsUsed };
  } catch {
    return base;
  }
}

const usageMap = () => new Map(billingState().customers.map((c) => [c.schoolId, usageOf(c.schoolId)]));

/* ── Rows ─────────────────────────────────────────────────────────────── */

export interface SubscriptionRow {
  id: string;
  schoolId: string;
  schoolName: string;
  district: string;
  tenant: boolean;
  planId: string;
  planName: string;
  cycle: BillingCycle;
  status: SubscriptionStatus;
  /** Recurring per period, before VAT. */
  amount: Paisa;
  annual: Paisa;
  renewal: string | null;
  daysLeft: number | null;
  trialEndsAt?: string;
  /** When the unpaid renewal fell due. */
  dueSince?: string;
  autoRenew: boolean;
  cancelAtPeriodEnd: boolean;
  students: number;
  studentLimit: number;
  /** The worst limit state: "near" or "over" needs a look. */
  usageState: UsageItem["state"];
  usage: UsageItem[];
  discountLabel: string | null;
  balance: Paisa;
}

export const addOnsOf = (sub: Subscription) =>
  sub.addOns.flatMap((a) => {
    const addOn = billingState().addOns.find((x) => x.id === a.addOnId);
    return addOn ? [{ addOn, qty: a.qty }] : [];
  });

export function quoteFor(sub: Pick<Subscription, "planId" | "cycle" | "addOns" | "discount" | "priceOverride" | "schoolId" | "priceLock">, plan: Plan | null = findPlan(sub.planId), students = usageOf(sub.schoolId).students): Quote | null {
  if (!plan) return null;
  return quote({
    plan: plan.id === sub.planId ? pricedPlan(plan, sub, today()) : plan, cycle: sub.cycle, students, addOns: addOnsOf(sub as Subscription), discount: sub.discount, priceOverride: sub.priceOverride,
    extraStudentPrice: billingState().settings.extraStudentPrice, monthlyMarkup: billingState().settings.monthlyMarkup, today: today(),
  });
}

const discountLabel = (d: SubscriptionDiscount) => (d.percent ? `${d.percent}% off` : d.amount ? "Fixed discount" : null);
const balanceOf = (schoolId: string) => billingState().invoices.filter((i) => i.schoolId === schoolId).reduce((n, i) => n + openBalance(i), 0);

function toRow(sub: Subscription, usage: UsageSnapshot = usageOf(sub.schoolId)): SubscriptionRow {
  const plan = findPlan(sub.planId);
  const customer = customerOf(sub.schoolId);
  const school = findSchool(sub.schoolId);
  const q = quoteFor(sub, plan, usage.students);
  const items = plan ? usageVsLimits(usage, { ...plan.limits, students: school?.limits.students ?? plan.limits.students }) : [];
  const worst = items.some((i) => i.state === "over") ? "over" : items.some((i) => i.state === "near") ? "near" : "ok";
  return {
    id: sub.id, schoolId: sub.schoolId, schoolName: school?.name ?? customer?.name ?? sub.schoolId, district: customer?.district ?? "", tenant: !!customer?.tenant,
    planId: sub.planId, planName: plan?.name ?? sub.planId, cycle: sub.cycle, status: sub.status,
    amount: q?.total ?? 0, annual: q?.annual ?? 0, renewal: nextRenewalDate(sub), daysLeft: daysLeft(sub, today()), trialEndsAt: sub.trialEndsAt, dueSince: sub.dueSince,
    autoRenew: sub.autoRenew, cancelAtPeriodEnd: !!sub.cancelAtPeriodEnd,
    students: usage.students, studentLimit: items[0]?.limit ?? 0, usageState: worst, usage: items,
    discountLabel: discountLabel(sub.discount), balance: balanceOf(sub.schoolId),
  };
}

/* ── Overview ─────────────────────────────────────────────────────────── */

export type BillingPeriod = "year" | "quarter" | "month";

export interface BillingOverview {
  period: BillingPeriod;
  periodLabel: string;
  metrics: BillingMetrics;
  /** ARR a year ago, from when each subscription started and ended. */
  arrLastYear: Paisa;
  /** MRR at the end of each of the last 12 months. */
  mrrSeries: number[];
  revenue: { label: string; invoiced: number; collected: number }[];
  byPlan: (PlanRevenue & { allSchools: number })[];
  renewals: { subscriptionId: string; schoolId: string; schoolName: string; planName: string; amount: Paisa; date: string; days: number }[];
  trials: { subscriptionId: string; schoolId: string; schoolName: string; planId: string; planName: string; daysLeft: number; usage: string }[];
  attention: { key: string; label: string; count: number; tone: "warning" | "danger"; to: string }[];
  activity: { id: string; at: string; title: string; detail: string; amount?: Paisa; tone: "success" | "warning" | "danger" | "info" | "brand" | "neutral" }[];
}

const PERIODS: Record<BillingPeriod, { label: string; months: number }> = {
  year: { label: `This Year (${FISCAL_YEAR.label})`, months: 12 },
  quarter: { label: "This Quarter", months: 3 },
  month: { label: "This Month", months: 1 },
};

/** Fiscal-month windows (17th to 16th), up to the current one. */
function fiscalWindows(period: BillingPeriod) {
  const windows: { label: string; from: string; to: string }[] = [];
  for (let i = 0; i < 12; i++) {
    const from = addMonthsDay(FISCAL_YEAR.from, i);
    if (from > today()) break;
    windows.push({ label: FISCAL_MONTHS[i], from, to: addDays(addMonthsDay(FISCAL_YEAR.from, i + 1), -1) });
  }
  return windows.slice(-PERIODS[period].months);
}

function addMonthsDay(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

/** What the subscriptions were worth on a past day (current prices). */
function arrOn(day: string, ctx: Parameters<typeof annualValue>[1]) {
  return billingState().subscriptions
    // Started by then, not yet cancelled, past any trial and not yet suspended.
    .filter((s) => s.status !== "trial" && s.startedAt.slice(0, 10) <= day && (!s.cancelledAt || s.cancelledAt.slice(0, 10) > day))
    .filter((s) => s.status !== "suspended" || (s.dueSince ?? "9999") > day)
    .reduce((n, s) => n + annualValue(s, ctx), 0);
}

function overview(period: BillingPeriod): BillingOverview {
  actor("platform.billing.view");
  ensureBillingAutomation();
  const st = billingState();
  const usageBy = usageMap();
  const usage = [...usageBy.values()];
  const windows = fiscalWindows(period);
  const ctx = { plans: st.plans, addOns: st.addOns, usage, extraStudentPrice: st.settings.extraStudentPrice, today: today() };
  const metrics = billingMetrics({ ...ctx, subscriptions: st.subscriptions, invoices: st.invoices, period: { from: windows[0]?.from ?? FISCAL_YEAR.from, to: today() } });
  const rows = st.subscriptions.map((s) => toRow(s, usageBy.get(s.schoolId)));

  const revenue = windows.map((w) => {
    const inWindow = (d: string) => d >= w.from && d <= w.to;
    return {
      label: w.label,
      invoiced: st.invoices.filter((i) => i.status !== "void" && i.status !== "draft" && inWindow(i.issueDate)).reduce((n, i) => n + i.total, 0),
      collected: st.payments.filter((p) => (p.status === "succeeded" || p.status === "partially-refunded" || p.status === "refunded") && inWindow(p.receivedAt.slice(0, 10))).reduce((n, p) => n + p.amount - p.refunded, 0),
    };
  });

  const mrrSeries = Array.from({ length: 12 }, (_, i) => Math.round(arrOn(addMonthsDay(today(), i - 11), ctx) / 12));

  const byPlan = [...st.plans]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((p) => {
      const rev = metrics.revenueByPlan.find((r) => r.planId === p.id);
      return { planId: p.id, name: p.name, schools: rev?.schools ?? 0, arr: rev?.arr ?? 0, share: rev?.share ?? 0, allSchools: st.subscriptions.filter((s) => s.planId === p.id && s.status !== "cancelled").length };
    })
    .filter((p) => p.allSchools);

  const horizon = addDays(today(), 30);
  const renewals = rows
    .filter((r) => r.renewal && r.status === "active" && r.renewal >= today() && r.renewal <= horizon)
    .sort((a, b) => a.renewal!.localeCompare(b.renewal!))
    .map((r) => ({ subscriptionId: r.id, schoolId: r.schoolId, schoolName: r.schoolName, planName: r.planName, amount: r.amount, date: r.renewal!, days: daysBetween(today(), r.renewal!) }));

  const trials = rows
    .filter((r) => r.status === "trial")
    .sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0))
    .map((r) => ({ subscriptionId: r.id, schoolId: r.schoolId, schoolName: r.schoolName, planId: r.planId, planName: r.planName, daysLeft: r.daysLeft ?? 0, usage: `${r.students.toLocaleString("en-IN")} of ${r.studentLimit.toLocaleString("en-IN")} students` }));

  const count = (status: SubscriptionStatus) => rows.filter((r) => r.status === status).length;
  const near = rows.filter((r) => r.status !== "cancelled" && r.usage[0] && r.usage[0].state !== "ok").length;
  const failed = st.payments.filter((p) => p.status === "failed").length;
  const attention: BillingOverview["attention"] = [
    { key: "past-due", label: "Past due", count: count("past-due"), tone: "warning" as const, to: "/platform/billing/subscriptions?status=past-due" },
    { key: "grace", label: "In grace period", count: count("grace"), tone: "warning" as const, to: "/platform/billing/subscriptions?status=grace" },
    { key: "suspended", label: "Suspended", count: count("suspended"), tone: "danger" as const, to: "/platform/billing/subscriptions?status=suspended" },
    { key: "near", label: "Near the student limit", count: near, tone: "warning" as const, to: "/platform/billing/subscriptions?usage=near" },
    { key: "failed", label: "Failed payments", count: failed, tone: "danger" as const, to: "/platform/billing/payments" },
  ].filter((a) => a.count > 0);

  const names = new Map(rows.map((r) => [r.schoolId, r.schoolName]));
  const TONE: Partial<Record<SubscriptionEvent["type"], BillingOverview["activity"][number]["tone"]>> = {
    created: "info", "plan-changed": "brand", suspended: "danger", reactivated: "success", "status-changed": "warning", payment: "success", "cancel-scheduled": "warning",
  };
  const activity = [
    ...st.subscriptions.flatMap((s) => s.history.map((h) => ({ id: h.id, at: h.at, title: names.get(s.schoolId) ?? s.schoolId, detail: h.text, tone: TONE[h.type] ?? ("neutral" as const), amount: undefined as Paisa | undefined }))),
    ...st.payments.filter((p) => p.status === "succeeded").map((p) => ({ id: p.id, at: p.receivedAt, title: names.get(p.schoolId) ?? p.schoolId, detail: "Payment received", tone: "success" as const, amount: p.amount as Paisa | undefined })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8);

  return {
    period, periodLabel: PERIODS[period].label, metrics, arrLastYear: arrOn(addMonthsDay(today(), -12), ctx), mrrSeries, revenue, byPlan, renewals, trials, attention,
    activity,
  };
}

/* ── Subscription detail ──────────────────────────────────────────────── */

export interface SubscriptionDetail extends SubscriptionRow {
  payments: Payment[];
  subscription: Subscription;
  customer: BillingCustomer | null;
  plan: Plan | null;
  quote: Quote | null;
  addOns: { addOn: AddOn; qty: number }[];
  suggestions: UsageSuggestion[];
  invoices: Invoice[];
  school: School | null;
}

function detail(id: string): SubscriptionDetail | null {
  actor("platform.billing.view");
  ensureBillingAutomation();
  const sub = findSubscription(id);
  if (!sub) return null;
  const row = toRow(sub);
  const plan = findPlan(sub.planId);
  const st = billingState();
  return {
    ...row, subscription: sub, customer: customerOf(sub.schoolId), plan, quote: quoteFor(sub, plan, row.students), addOns: addOnsOf(sub),
    suggestions: plan ? overageSuggestions(row.usage, plan, st.plans, st.addOns, st.settings.extraStudentPrice) : [],
    invoices: st.invoices.filter((i) => i.schoolId === sub.schoolId).sort((a, b) => b.issueDate.localeCompare(a.issueDate)),
    payments: st.payments.filter((p) => p.schoolId === sub.schoolId).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
    school: findSchool(sub.schoolId),
  };
}

/* ── Sync with the school (tenant) ────────────────────────────────────── */

/** Applies a subscription to its school: plan, modules, limits and access. */
export function syncSchool(sub: Subscription, by: Actor) {
  const school = findSchool(sub.schoolId);
  const plan = findPlan(sub.planId);
  if (!school || !plan) return;
  const status = schoolStatusFor(sub.status, school.status);
  const next: School = { ...school, ...schoolPlanFields(sub, plan, billingState().addOns), status };
  if (JSON.stringify(next) === JSON.stringify(school)) return;
  saveSchool(next);
  if (status !== school.status) {
    const word = status === "suspended" ? "suspended" : "reactivated";
    platformAudit.record({ actor: by, action: `school-${word}`, item: `${school.name} ${word} (billing: ${STATUS_LABEL[sub.status].toLowerCase()})`, targets: [school.id] });
    notifyPlatform({ at: new Date().toISOString(), type: "school-status", title: `${school.name} ${word}`, detail: `Subscription ${STATUS_LABEL[sub.status].toLowerCase()} · by ${by.name}`, schoolId: school.id });
  }
}

/** A tenant whose plan was saved before billing existed (or edited by hand) follows its subscription. */
function reconcileTenants() {
  for (const customer of billingState().customers.filter((c) => c.tenant)) {
    const school = findSchool(customer.schoolId);
    const sub = subscriptionOf(customer.schoolId);
    if (school && sub && !findPlan(school.planId)) syncSchool(sub, SYSTEM);
  }
}

/* ── Writes ───────────────────────────────────────────────────────────── */

export function event(type: SubscriptionEvent["type"], text: string, by: Actor, amount?: Paisa): SubscriptionEvent {
  return { id: nextBillingId("sev"), at: new Date().toISOString(), type, text, by: by.name, ...(amount !== undefined && { amount }) };
}

function requireSubscription(id: string) {
  const sub = findSubscription(id);
  if (!sub) throw new ServiceError("That subscription no longer exists.");
  return sub;
}

export const schoolName = (sub: Pick<Subscription, "schoolId">) => findSchool(sub.schoolId)?.name ?? customerOf(sub.schoolId)?.name ?? sub.schoolId;

/** Saves, syncs the school and writes the audit entry. */
export function commit(sub: Subscription, by: Actor, action: string, item: string, history: SubscriptionEvent) {
  const next = { ...sub, history: [...sub.history, history] };
  saveSubscription(next);
  syncSchool(next, by);
  platformAudit.record({ actor: by, action: `billing-${action}`, item: `${schoolName(sub)}: ${item}`, targets: [sub.schoolId, sub.id] });
  return next;
}

export interface PlanChangeInput {
  subscriptionId: string;
  planId: string;
  cycle: BillingCycle;
  /** Defaults to today. */
  date?: string;
}

export interface PlanChangePreview {
  from: { planName: string; cycle: BillingCycle; periodPrice: Paisa };
  to: { planName: string; cycle: BillingCycle; periodPrice: Paisa };
  proration: ProrationPreview | null;
  newQuote: Quote | null;
  /** Modules the school gains or loses. */
  gains: ModuleKey[];
  loses: ModuleKey[];
  /** Usage that would be over the new plan's limits. */
  over: UsageItem[];
  custom: boolean;
}

function previewPlanChange(input: PlanChangeInput): PlanChangePreview {
  actor("platform.billing.view");
  return planChangePreview(input);
}

/** The preview without the permission check (the school's own upgrade uses it too). */
export function planChangePreview({ subscriptionId, planId, cycle, date = today() }: PlanChangeInput): PlanChangePreview {
  const sub = requireSubscription(subscriptionId);
  const oldPlan = findPlan(sub.planId);
  const newPlan = findPlan(planId);
  if (!oldPlan || !newPlan) throw new ServiceError("Choose a plan.");
  const usage = usageOf(sub.schoolId);
  const oldQ = quoteFor(sub, oldPlan, usage.students);
  const newQ = quoteFor({ ...sub, planId, cycle, priceOverride: planId === sub.planId ? sub.priceOverride : undefined, priceLock: undefined }, newPlan, usage.students);
  const custom = !!newQ?.custom;
  // A trial has paid nothing: there is nothing to credit.
  const proration =
    sub.status === "trial" || !oldQ || !newQ || custom
      ? null
      : prorate({ from: { name: oldPlan.name, periodPrice: oldQ.total, cycle: sub.cycle }, to: { name: newPlan.name, periodPrice: newQ.total, cycle }, periodStart: sub.currentPeriodStart, periodEnd: sub.currentPeriodEnd, changeDate: date });
  return {
    from: { planName: oldPlan.name, cycle: sub.cycle, periodPrice: oldQ?.total ?? 0 },
    to: { planName: newPlan.name, cycle, periodPrice: newQ?.total ?? 0 },
    proration, newQuote: newQ,
    gains: newPlan.modules.filter((m) => !oldPlan.modules.includes(m)),
    loses: oldPlan.modules.filter((m) => !newPlan.modules.includes(m)),
    over: usageVsLimits(usage, newPlan.limits).filter((i) => i.state === "over"),
    custom,
  };
}

function changePlan(input: PlanChangeInput, by: Actor = actor("platform.subscriptions.manage")): Subscription {
  const sub = requireSubscription(input.subscriptionId);
  if (sub.status === "cancelled") throw new ServiceError("Resume the subscription before changing its plan.");
  const preview = planChangePreview(input);
  const plan = findPlan(input.planId)!;
  if (preview.custom) throw new ServiceError(`${plan.name} has no list price. Set the school's price first.`);
  const samePlan = input.planId === sub.planId;
  if (samePlan && input.cycle === sub.cycle) throw new ServiceError("That's the plan the school is on already.");
  const p = preview.proration;
  const next: Subscription = {
    ...sub, planId: plan.id, cycle: input.cycle,
    priceOverride: samePlan ? sub.priceOverride : undefined,
    priceLock: undefined,
    ...(p && { currentPeriodStart: p.newPeriodStart, currentPeriodEnd: p.newPeriodEnd }),
  };
  const words = samePlan ? `Billing changed to ${input.cycle}` : `Moved from ${preview.from.planName} to ${preview.to.planName}${input.cycle !== sub.cycle ? `, ${input.cycle}` : ""}`;
  const saved = commit(next, by, samePlan ? "cycle-changed" : "plan-changed", words, event(samePlan ? "cycle-changed" : "plan-changed", words, by, p?.net));
  // The difference is invoiced now (or kept as credit when the new plan costs less).
  if (p) prorationInvoice(saved, p, words, by);
  return saved;
}

function setAddOn(subscriptionId: string, addOnId: string, qty: number): Subscription {
  const by = actor("platform.subscriptions.manage");
  const sub = requireSubscription(subscriptionId);
  const addOn = billingState().addOns.find((a) => a.id === addOnId);
  if (!addOn) throw new ServiceError("That add-on no longer exists.");
  if (!Number.isInteger(qty) || qty < 0) throw new ServiceError("Enter a whole number.");
  const had = sub.addOns.find((a) => a.addOnId === addOnId)?.qty ?? 0;
  if (qty > 0 && addOn.status !== "active" && !had) throw new ServiceError("That add-on is no longer sold.");
  const addOns = qty ? [...sub.addOns.filter((a) => a.addOnId !== addOnId), { addOnId, qty }] : sub.addOns.filter((a) => a.addOnId !== addOnId);
  const removed = qty === 0;
  const words = removed ? `${addOn.name} removed` : had ? `${addOn.name}: ${had} → ${qty}` : `${addOn.name}${qty > 1 ? ` × ${qty}` : ""} added`;
  return commit({ ...sub, addOns }, by, removed ? "add-on-removed" : "add-on-added", words, event(removed ? "add-on-removed" : "add-on-added", words, by));
}

function applyDiscount(subscriptionId: string, discount: SubscriptionDiscount): Subscription {
  const by = actor("platform.subscriptions.manage");
  const sub = requireSubscription(subscriptionId);
  if (discount.percent !== undefined && (discount.percent < 0 || discount.percent > 100)) throw new ServiceError("A discount is between 0% and 100%.");
  if (discount.amount !== undefined && discount.amount < 0) throw new ServiceError("Enter a positive amount.");
  const clean: SubscriptionDiscount = discount.percent ? { percent: discount.percent, until: discount.until } : discount.amount ? { amount: discount.amount, until: discount.until } : {};
  const removed = !clean.percent && !clean.amount;
  const words = removed ? "Discount removed" : `${clean.percent ? `${clean.percent}%` : `Rs ${(clean.amount! / 100).toLocaleString("en-IN")}`} discount applied${clean.until ? ` until ${clean.until}` : ""}`;
  return commit({ ...sub, discount: clean }, by, removed ? "discount-removed" : "discount-applied", words, event(removed ? "discount-removed" : "discount-applied", words, by));
}

function setPriceOverride(subscriptionId: string, price: Paisa | null): Subscription {
  const by = actor("platform.subscriptions.manage");
  const sub = requireSubscription(subscriptionId);
  if (price !== null && price <= 0) throw new ServiceError("Enter the yearly price.");
  const words = price === null ? "Negotiated price removed: back to the plan's price" : `Yearly price set to Rs ${(price / 100).toLocaleString("en-IN")}`;
  return commit({ ...sub, priceOverride: price ?? undefined }, by, "price-overridden", words, event("price-overridden", words, by));
}

function extendTrial(subscriptionId: string, days: number): Subscription {
  const by = actor("platform.subscriptions.manage");
  const sub = requireSubscription(subscriptionId);
  if (sub.status !== "trial") throw new ServiceError("Only a trial can be extended.");
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new ServiceError("Extend by 1 to 90 days.");
  const trialEndsAt = addDays(sub.trialEndsAt ?? today(), days);
  const words = `Trial extended by ${days} days, to ${trialEndsAt}`;
  return commit({ ...sub, trialEndsAt, currentPeriodEnd: trialEndsAt }, by, "trial-extended", words, event("trial-extended", words, by));
}

function cancel(subscriptionId: string, reason: string): Subscription {
  const by = actor("platform.subscriptions.manage");
  const sub = requireSubscription(subscriptionId);
  if (sub.status === "cancelled") throw new ServiceError("Already cancelled.");
  if (!reason.trim()) throw new ServiceError("Say why the subscription is ending.");
  // Trials end now; paid periods run to their end.
  if (sub.status === "trial") {
    const words = `Trial cancelled: ${reason.trim()}`;
    return commit({ ...sub, status: "cancelled", cancelledAt: new Date().toISOString(), autoRenew: false }, by, "cancelled", words, event("status-changed", words, by));
  }
  const words = `Cancels at the end of the period (${sub.currentPeriodEnd}): ${reason.trim()}`;
  return commit({ ...sub, cancelAtPeriodEnd: true, autoRenew: false }, by, "cancel-scheduled", words, event("cancel-scheduled", words, by));
}

function resume(subscriptionId: string): Subscription {
  const by = actor("platform.subscriptions.manage");
  const sub = requireSubscription(subscriptionId);
  if (sub.status === "cancelled") {
    const words = "Subscription restarted";
    return commit({ ...sub, status: "active", cancelledAt: undefined, cancelAtPeriodEnd: false, autoRenew: true, currentPeriodStart: today(), currentPeriodEnd: addDays(addMonthsDay(today(), sub.cycle === "yearly" ? 12 : 1), -1) }, by, "resumed", words, event("resumed", words, by));
  }
  if (!sub.cancelAtPeriodEnd) throw new ServiceError("This subscription isn't ending.");
  const words = "Cancellation withdrawn: renews as usual";
  return commit({ ...sub, cancelAtPeriodEnd: false, autoRenew: true }, by, "resumed", words, event("resumed", words, by));
}

function setAutoRenew(subscriptionId: string, autoRenew: boolean): Subscription {
  const by = actor("platform.subscriptions.manage");
  const sub = requireSubscription(subscriptionId);
  const words = autoRenew ? "Automatic renewal turned on" : "Automatic renewal turned off";
  return commit({ ...sub, autoRenew }, by, "auto-renew", words, event("status-changed", words, by));
}

function suspend(subscriptionId: string, reason: string): Subscription {
  const by = actor("platform.subscriptions.manage");
  const sub = requireSubscription(subscriptionId);
  if (!canMoveTo(sub.status, "suspended")) throw new ServiceError(`A ${STATUS_LABEL[sub.status].toLowerCase()} subscription can't be suspended.`);
  if (!reason.trim()) throw new ServiceError("Say why the school is being suspended.");
  const words = `Suspended: ${reason.trim()}`;
  return commit({ ...sub, status: "suspended", dueSince: sub.dueSince ?? today() }, by, "suspended", words, event("suspended", words, by));
}

function reactivate(subscriptionId: string): Subscription {
  const by = actor("platform.subscriptions.manage");
  const sub = requireSubscription(subscriptionId);
  if (sub.status !== "suspended") throw new ServiceError("Only a suspended subscription can be reactivated.");
  const trial = !!sub.trialEndsAt && sub.trialEndsAt >= today();
  const words = trial ? "Reactivated: back on the trial" : balanceOf(sub.schoolId) ? "Reactivated without payment: the invoice stays open" : "Reactivated";
  return commit({ ...sub, status: trial ? "trial" : "active" }, by, "reactivated", words, event("reactivated", words, by));
}

/* ── Plans and add-ons ────────────────────────────────────────────────── */

export type PlanInput = Omit<Plan, "id" | "updatedAt"> & { id?: string };

export function validatePlan(input: PlanInput): Partial<Record<"name" | "code" | "price" | "modules" | "limits" | "trialDays", string>> {
  const errors: ReturnType<typeof validatePlan> = {};
  if (input.name.trim().length < 2) errors.name = "Enter the plan's name.";
  if (!/^[A-Z0-9-]{2,20}$/.test(input.code)) errors.code = "Use 2–20 capital letters, digits or hyphens.";
  else if (billingState().plans.some((p) => p.code === input.code && p.id !== input.id)) errors.code = "Another plan has this code.";
  const { yearlyPrice, perStudentPrice, model } = input.pricing;
  if (model === "per-student" ? !perStudentPrice : yearlyPrice !== null && yearlyPrice <= 0) errors.price = model === "per-student" ? "Enter the price per student." : "Enter the yearly price, or mark it as custom.";
  if (!input.modules.length) errors.modules = "Include at least one module.";
  if (Object.values(input.limits).some((n) => n !== undefined && (!Number.isInteger(n) || n < 0))) errors.limits = "Limits are whole numbers, 0 or more.";
  if (!Number.isInteger(input.trialDays) || input.trialDays < 0 || input.trialDays > 90) errors.trialDays = "0 to 90 days.";
  return errors;
}

/** How many subscriptions (not cancelled) are on a plan. */
export const planSubscribers = (planId: string) => billingState().subscriptions.filter((s) => s.planId === planId && s.status !== "cancelled").length;

function savePlan(input: PlanInput): Plan {
  const by = actor("platform.plans.manage");
  const problem = Object.values(validatePlan(input))[0];
  if (problem) throw new ServiceError(problem);
  const existing = input.id ? findPlan(input.id) : null;
  const plan: Plan = { ...input, id: existing?.id ?? `plan-${input.code.toLowerCase()}-${nextBillingId("p").slice(-4)}`, name: input.name.trim(), tagline: input.tagline.trim(), updatedAt: new Date().toISOString() };
  const priceChanged = !!existing && JSON.stringify(existing.pricing) !== JSON.stringify(plan.pricing);
  updateBilling((s) => ({
    plans: existing ? s.plans.map((p) => (p.id === plan.id ? plan : p)) : [...s.plans, plan],
    // Schools already on the plan keep the old price until their paid period (or trial) ends.
    subscriptions: priceChanged
      ? s.subscriptions.map((sub) => (sub.planId === plan.id && sub.status !== "cancelled" && !sub.priceLock ? { ...sub, priceLock: { pricing: structuredClone(existing!.pricing), until: sub.currentPeriodEnd } } : sub))
      : s.subscriptions,
  }));
  if (existing) {
    const accessChanged = JSON.stringify([existing.modules, existing.limits, existing.excludedFeatures]) !== JSON.stringify([plan.modules, plan.limits, plan.excludedFeatures]);
    platformAudit.record({ actor: by, action: priceChanged ? "billing-plan-price-changed" : "billing-plan-updated", item: `Plan ${plan.name} updated${priceChanged ? ": price changed (applies at each school's next renewal)" : ""}${accessChanged ? ": modules or limits changed for every school on it" : ""}`, targets: [plan.id] });
    // Modules and limits apply to every school on the plan at once.
    if (accessChanged) billingState().subscriptions.filter((s) => s.planId === plan.id && s.status !== "cancelled").forEach((s) => syncSchool(s, by));
  } else {
    platformAudit.record({ actor: by, action: "billing-plan-created", item: `Plan ${plan.name} created`, targets: [plan.id] });
  }
  return plan;
}

function setPlanStatus(planId: string, status: Plan["status"]): Plan {
  const by = actor("platform.plans.manage");
  const plan = findPlan(planId);
  if (!plan) throw new ServiceError("That plan no longer exists.");
  const next = { ...plan, status, updatedAt: new Date().toISOString() };
  updateBilling((s) => ({ plans: s.plans.map((p) => (p.id === planId ? next : p)) }));
  platformAudit.record({ actor: by, action: `billing-plan-${status}`, item: `Plan ${plan.name} ${status === "active" ? "shown" : status}`, targets: [planId] });
  return next;
}

/** Deletes a plan nobody is on; one with subscribers is archived instead (they keep it). */
function removePlan(planId: string): "deleted" | "archived" {
  const by = actor("platform.plans.manage");
  const plan = findPlan(planId);
  if (!plan) throw new ServiceError("That plan no longer exists.");
  if (billingState().subscriptions.some((s) => s.planId === planId)) {
    setPlanStatus(planId, "archived");
    return "archived";
  }
  updateBilling((s) => ({ plans: s.plans.filter((p) => p.id !== planId) }));
  platformAudit.record({ actor: by, action: "billing-plan-deleted", item: `Plan ${plan.name} deleted`, targets: [planId] });
  return "deleted";
}

export type AddOnInput = Omit<AddOn, "id"> & { id?: string };

function saveAddOn(input: AddOnInput): AddOn {
  const by = actor("platform.plans.manage");
  if (input.name.trim().length < 2) throw new ServiceError("Enter the add-on's name.");
  if (!Number.isInteger(input.price) || input.price < 0) throw new ServiceError("Enter the price.");
  const existing = input.id ? billingState().addOns.find((a) => a.id === input.id) : null;
  const addOn: AddOn = { ...input, id: existing?.id ?? nextBillingId("addon"), name: input.name.trim() };
  updateBilling((s) => ({ addOns: existing ? s.addOns.map((a) => (a.id === addOn.id ? addOn : a)) : [...s.addOns, addOn] }));
  platformAudit.record({ actor: by, action: existing ? (existing.price !== addOn.price ? "billing-add-on-price-changed" : "billing-add-on-updated") : "billing-add-on-created", item: `Add-on ${addOn.name} ${existing ? "updated" : "created"}`, targets: [addOn.id] });
  return addOn;
}

/* ── New schools and the Schools page ─────────────────────────────────── */

/** A school created in the console starts on a trial of its plan. Called by `createSchool`. */
export function startTrial(school: School, contact: { name: string; phone: string }, by: Actor): Subscription {
  const plan = findPlan(school.planId);
  if (!plan) throw new ServiceError("Choose a plan.");
  const trialEndsAt = addDays(today(), plan.trialDays || 30);
  const sub: Subscription = {
    id: nextBillingId("sub"), schoolId: school.id, planId: plan.id, cycle: "yearly", status: "trial", startedAt: new Date().toISOString(),
    currentPeriodStart: today(), currentPeriodEnd: trialEndsAt, trialEndsAt, autoRenew: true, addOns: [], discount: {}, notes: "",
    history: [{ id: nextBillingId("sev"), at: new Date().toISOString(), type: "created", text: `Trial of ${plan.name} started (${plan.trialDays} days)`, by: by.name }],
  };
  const customer: BillingCustomer = { schoolId: school.id, name: school.name, district: "", contactName: contact.name, contactPhone: contact.phone, tenant: true };
  updateBilling((s) => ({
    subscriptions: [...s.subscriptions, sub],
    customers: [...s.customers.filter((c) => c.schoolId !== school.id), customer],
    usage: [...s.usage, { schoolId: school.id, date: today(), students: 0, staff: 0, smsUsed: 0, storageUsedGb: 0 }],
  }));
  platformAudit.record({ actor: by, action: "billing-trial-started", item: `${school.name}: trial of ${plan.name} until ${trialEndsAt}`, targets: [school.id, sub.id] });
  return sub;
}

export const trialEndFor = (planId: string) => addDays(today(), findPlan(planId)?.trialDays || 30);

/** The Schools page set the plan by hand: the subscription follows (no proration). */
export function followSchoolPlan(schoolId: string, planId: string, by: Actor) {
  const sub = subscriptionOf(schoolId);
  const plan = findPlan(planId);
  if (!sub || !plan || sub.planId === planId) return;
  const words = `Plan set to ${plan.name} from the school's page`;
  saveSubscription({ ...sub, planId, history: [...sub.history, event("plan-changed", words, by)] });
  platformAudit.record({ actor: by, action: "billing-plan-changed", item: `${schoolName(sub)}: ${words}`, targets: [schoolId, sub.id] });
}

/** The Schools page suspended or reactivated the school: the subscription follows. */
export function followSchoolStatus(schoolId: string, status: "active" | "suspended", by: Actor) {
  const sub = subscriptionOf(schoolId);
  if (!sub) return;
  if (status === "suspended" && hasAccess(sub.status)) {
    saveSubscription({ ...sub, status: "suspended", history: [...sub.history, event("suspended", "Suspended from the school's page", by)] });
  } else if (status === "active" && sub.status === "suspended") {
    const trial = !!sub.trialEndsAt && sub.trialEndsAt >= today();
    saveSubscription({ ...sub, status: trial ? "trial" : "active", history: [...sub.history, event("reactivated", "Reactivated from the school's page", by)] });
  }
}

/* ── Public API ───────────────────────────────────────────────────────── */

const request = <T>(build: () => T, empty: T) => platformRequest(build, empty, QUICK_DELAY);

export const billingService = {
  getOverview: (period: BillingPeriod = "year") => request<BillingOverview | null>(() => overview(period), null),
  getPlans: () => request(() => (actor("platform.billing.view"), [...billingState().plans].sort((a, b) => a.sortOrder - b.sortOrder).map((p) => ({ plan: p, subscribers: planSubscribers(p.id) }))), [] as { plan: Plan; subscribers: number }[]),
  getPlan: (id: string) => request(() => (actor("platform.billing.view"), findPlan(id)), null),
  getAddOns: () => request(() => (actor("platform.billing.view"), billingState().addOns), [] as AddOn[]),
  getSubscriptions: () =>
    request(() => {
      actor("platform.billing.view");
      ensureBillingAutomation();
      const usage = usageMap();
      return billingState().subscriptions.map((s) => toRow(s, usage.get(s.schoolId)));
    }, [] as SubscriptionRow[]),
  getSubscription: (id: string) => request(() => detail(id), null),
  getSubscriptionForSchool: (schoolId: string) => request(() => (actor("platform.billing.view"), subscriptionOf(schoolId)?.id ?? null), null),
  previewPlanChange: (input: PlanChangeInput) => request(() => previewPlanChange(input), null),
  /** For non-React callers and tests. */
  periodPrice: (plan: Plan, cycle: BillingCycle) => planPeriodPrice(plan, cycle, undefined, billingState().settings.monthlyMarkup),
  isPaying,

  changePlan: async (input: PlanChangeInput) => changePlan(input),
  setAddOn: async (v: { subscriptionId: string; addOnId: string; qty: number }) => setAddOn(v.subscriptionId, v.addOnId, v.qty),
  applyDiscount: async (v: { subscriptionId: string; discount: SubscriptionDiscount }) => applyDiscount(v.subscriptionId, v.discount),
  setPriceOverride: async (v: { subscriptionId: string; price: Paisa | null }) => setPriceOverride(v.subscriptionId, v.price),
  extendTrial: async (v: { subscriptionId: string; days: number }) => extendTrial(v.subscriptionId, v.days),
  cancel: async (v: { subscriptionId: string; reason: string }) => cancel(v.subscriptionId, v.reason),
  resume: async (subscriptionId: string) => resume(subscriptionId),
  setAutoRenew: async (v: { subscriptionId: string; autoRenew: boolean }) => setAutoRenew(v.subscriptionId, v.autoRenew),
  suspend: async (v: { subscriptionId: string; reason: string }) => suspend(v.subscriptionId, v.reason),
  reactivate: async (subscriptionId: string) => reactivate(subscriptionId),
  savePlan: async (input: PlanInput) => savePlan(input),
  setPlanStatus: async (v: { planId: string; status: Plan["status"] }) => setPlanStatus(v.planId, v.status),
  removePlan: async (planId: string) => removePlan(planId),
  saveAddOn: async (input: AddOnInput) => saveAddOn(input),
  /** "Send reminder" from the overview (the reminder flow itself is Part 3). */
  sendReminder: async (subscriptionId: string) => {
    const by = actor("platform.subscriptions.manage");
    const sub = requireSubscription(subscriptionId);
    platformAudit.record({ actor: by, action: "billing-reminder-sent", item: `${schoolName(sub)}: renewal reminder sent`, targets: [sub.schoolId, sub.id] });
    return customerOf(sub.schoolId)?.contactName ?? schoolName(sub);
  },
};

export { changePlan, requireSubscription, extendTrial, previewPlanChange, reactivate, savePlan, removePlan, setAddOn, suspend, cancel, resume, applyDiscount, overview as billingOverview, detail as subscriptionDetail };

reconcileTenants();
