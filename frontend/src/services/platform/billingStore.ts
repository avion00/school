/**
 * Platform billing data: plans, add-ons, customers, subscriptions, usage,
 * invoices, payments and settings. Not part of any school's partition. Saved
 * to `sms:platform:billing`. The tenancy view of the plans (platform store) is
 * kept in step from here: billing is the source of truth for what a plan is.
 */
import { toTenancyPlan } from "@/lib/billing/sync";
import { platformKey, readJson, removeKey, writeJson } from "@/lib/tenancy/storage";
import { DEFAULT_BILLING_SETTINGS, SEED_ADD_ONS, SEED_CUSTOMERS, SEED_PLANS, SEED_SUBSCRIPTIONS, SEED_USAGE } from "@/mocks/billing";
import { SEED_CREDIT_NOTES, SEED_INVOICES, SEED_PAYMENTS, SEED_REFUNDS } from "@/mocks/billingLedger";
import { platformState, updatePlatform } from "@/services/platform/platformStore";
import type { AddOn, BillingCustomer, BillingSettings, CreditNote, Invoice, Payment, Plan, Refund, Subscription, UpgradeRequest, UsageSnapshot } from "@/types/billing";

export interface BillingState {
  /** 2: Part 2 invoices and payments (a version 1 copy keeps its subscriptions, and gets the new ledger). */
  version: 2;
  plans: Plan[];
  addOns: AddOn[];
  customers: BillingCustomer[];
  subscriptions: Subscription[];
  usage: UsageSnapshot[];
  invoices: Invoice[];
  payments: Payment[];
  creditNotes: CreditNote[];
  refunds: Refund[];
  upgradeRequests: UpgradeRequest[];
  settings: BillingSettings;
  seq: number;
}

const KEY = platformKey("billing");

const seed = (): BillingState => ({
  version: 2,
  plans: structuredClone(SEED_PLANS),
  addOns: structuredClone(SEED_ADD_ONS),
  customers: structuredClone(SEED_CUSTOMERS),
  subscriptions: structuredClone(SEED_SUBSCRIPTIONS),
  usage: structuredClone(SEED_USAGE),
  invoices: structuredClone(SEED_INVOICES),
  payments: structuredClone(SEED_PAYMENTS),
  creditNotes: structuredClone(SEED_CREDIT_NOTES),
  refunds: structuredClone(SEED_REFUNDS),
  upgradeRequests: [],
  settings: structuredClone(DEFAULT_BILLING_SETTINGS),
  seq: 1,
});

function load(): BillingState {
  const saved = readJson<(Omit<BillingState, "version"> & { version: number }) | null>(KEY, null);
  if (!saved || !Array.isArray(saved.subscriptions)) return seed();
  const fresh = seed();
  if (saved.version === 1) {
    // Part 1 invoices had another shape: start the ledger again, keep everything else.
    return { ...fresh, ...saved, version: 2, invoices: fresh.invoices, payments: fresh.payments, creditNotes: fresh.creditNotes, refunds: fresh.refunds, upgradeRequests: [], settings: { ...DEFAULT_BILLING_SETTINGS, ...saved.settings } };
  }
  if (saved.version !== 2) return fresh;
  return { ...fresh, ...saved, version: 2, settings: { ...DEFAULT_BILLING_SETTINGS, ...saved.settings } };
}

let state = load();
let version = 0;
const listeners = new Set<() => void>();

export const billingState = () => state;
export const billingVersion = () => version;

export function subscribeBilling(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The tenancy layer reads plans from the platform store: keep it the same as billing's. */
function mirrorPlans() {
  const next = state.plans.map(toTenancyPlan);
  if (JSON.stringify(next) !== JSON.stringify(platformState().plans)) updatePlatform(() => ({ plans: next }));
}

/** The one way billing data changes: saved, mirrored and announced. */
export function updateBilling(change: (current: BillingState) => Partial<BillingState>) {
  state = { ...state, ...change(state) };
  version++;
  writeJson(KEY, state);
  mirrorPlans();
  listeners.forEach((l) => l());
}

export function nextBillingId(prefix: string): string {
  const n = state.seq;
  state = { ...state, seq: n + 1 };
  return `${prefix}-${Date.now().toString(36)}${n}`;
}

export const findPlan = (id: string | undefined) => state.plans.find((p) => p.id === id) ?? null;
export const findSubscription = (id: string) => state.subscriptions.find((s) => s.id === id) ?? null;
export const subscriptionOf = (schoolId: string) =>
  state.subscriptions.filter((s) => s.schoolId === schoolId).sort((a, b) => (a.status === "cancelled" ? 1 : 0) - (b.status === "cancelled" ? 1 : 0))[0] ?? null;
export const customerOf = (schoolId: string) => state.customers.find((c) => c.schoolId === schoolId) ?? null;

export function saveSubscription(sub: Subscription) {
  updateBilling((s) => ({ subscriptions: s.subscriptions.map((x) => (x.id === sub.id ? sub : x)) }));
}

mirrorPlans();

/** Tests: back to the seed. */
export function resetBillingStore() {
  removeKey(KEY);
  state = seed();
  version++;
  mirrorPlans();
  listeners.forEach((l) => l());
}
