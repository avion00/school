/**
 * Platform billing: what SchoolOS sells to schools and what each school is on.
 * Plans, add-ons and coupons are platform-level (no `schoolId`); subscriptions,
 * invoices and payments reference the school they bill. Every amount is
 * integer paisa.
 */
import type { Paisa } from "@/types/finance";
import type { ModuleKey, PlanFeature, SchoolId } from "@/types/tenancy";

/** A limit this high means "no limit" (Enterprise). */
export const UNLIMITED = 999_999;

/* ── Plans and add-ons ────────────────────────────────────────────────── */

export type PlanStatus = "active" | "hidden" | "archived";
export type PricingModel = "flat" | "per-student" | "flat-plus-per-student";
export type BillingCycle = "yearly" | "monthly";

export interface PlanPricing {
  model: PricingModel;
  /** Null: priced per school (Enterprise, "Contact us"). */
  yearlyPrice: Paisa | null;
  /** Only when the plan is offered monthly. */
  monthlyPrice?: Paisa;
  /** Per student per year, beyond `includedStudents` (or for all students on "per-student"). */
  perStudentPrice?: Paisa;
  includedStudents: number;
  setupFee?: Paisa;
}

export interface PlanLimits {
  students: number;
  staff: number;
  smsPerMonth: number;
  storageGb: number;
  schoolsBranches?: number;
}

export interface PlanFeatures {
  brandedParentApp: boolean;
  aiAssistant: boolean;
  attendanceDevices: boolean;
  advancedReports: boolean;
  prioritySupport: boolean;
}

export type PlanFeatureKey = keyof PlanFeatures;

export interface Plan {
  id: string;
  /** Short and stable: "STARTER". */
  code: string;
  name: string;
  tagline: string;
  status: PlanStatus;
  pricing: PlanPricing;
  modules: ModuleKey[];
  /** Parts of an included module this plan leaves out (synced to the school). */
  excludedFeatures: PlanFeature[];
  limits: PlanLimits;
  features: PlanFeatures;
  trialDays: number;
  sortOrder: number;
  /** "Most popular" */
  highlight?: string;
  updatedAt: string;
}

export type AddOnType = "sms-pack" | "extra-students" | "storage" | "branded-app" | "device-integration" | "onboarding" | "training" | "custom";
export type Recurrence = "one-time" | "monthly" | "yearly";

export interface AddOn {
  id: string;
  name: string;
  type: AddOnType;
  price: Paisa;
  /** "pack of 10,000 SMS", "50 GB", "school" */
  unit: string;
  recurring: Recurrence;
  status: "active" | "archived";
  /** Charged once with the first period of a recurring add-on (branded app). */
  setupPrice?: Paisa;
  /** What one unit adds to the school's limits while it is on the subscription (recurring add-ons only). */
  grants?: Partial<Pick<PlanLimits, "students" | "staff" | "smsPerMonth" | "storageGb">>;
  description?: string;
}

/* ── Subscriptions ────────────────────────────────────────────────────── */

export type SubscriptionStatus = "trial" | "active" | "past-due" | "grace" | "suspended" | "cancelled";

export interface SubscriptionAddOn {
  addOnId: string;
  qty: number;
}

export interface SubscriptionDiscount {
  couponId?: string;
  percent?: number;
  amount?: Paisa;
  /** yyyy-mm-dd; the discount stops after this day. */
  until?: string;
}

export type SubscriptionEventType =
  | "created" | "trial-extended" | "plan-changed" | "cycle-changed" | "add-on-added" | "add-on-removed"
  | "discount-applied" | "discount-removed" | "cancel-scheduled" | "resumed" | "suspended" | "reactivated"
  | "status-changed" | "renewed" | "price-overridden" | "payment";

export interface SubscriptionEvent {
  id: string;
  at: string;
  type: SubscriptionEventType;
  /** Plain words: "Moved from Standard to Premium". */
  text: string;
  by: string;
  /** Net amount charged (+) or credited (−) by the change. */
  amount?: Paisa;
}

export interface Subscription {
  id: string;
  schoolId: SchoolId;
  planId: string;
  cycle: BillingCycle;
  status: SubscriptionStatus;
  startedAt: string;
  /** yyyy-mm-dd */
  currentPeriodStart: string;
  /** yyyy-mm-dd: the last day paid for. */
  currentPeriodEnd: string;
  trialEndsAt?: string;
  autoRenew: boolean;
  /** Ends at the end of the current period instead of renewing. */
  cancelAtPeriodEnd?: boolean;
  cancelledAt?: string;
  /** When the unpaid renewal fell due (past-due / grace / suspended). */
  dueSince?: string;
  addOns: SubscriptionAddOn[];
  discount: SubscriptionDiscount;
  /** A negotiated yearly price instead of the plan's (Enterprise). */
  priceOverride?: Paisa;
  /** The plan's price before a price change, kept until this period ends (the new price applies at renewal). */
  priceLock?: { pricing: PlanPricing; until: string };
  /** Overpayments and credit notes on paid invoices, used by the next invoice. */
  creditBalance?: Paisa;
  notes: string;
  history: SubscriptionEvent[];
}

/** Usage on one day, read from the school's own stores (or seeded for billing-only schools). */
export interface UsageSnapshot {
  schoolId: SchoolId;
  date: string;
  students: number;
  staff: number;
  smsUsed: number;
  storageUsedGb: number;
}

/**
 * A school the billing desk knows about. The demo tenants have full records;
 * the rest are billing-only (their name and district are all there is).
 */
export interface BillingCustomer {
  schoolId: SchoolId;
  name: string;
  district: string;
  contactName: string;
  contactPhone: string;
  /** Has a tenant in the platform store (its plan and status are synced). */
  tenant: boolean;
}

/* ── Invoices, credit notes, payments (Part 2) ────────────────────────── */

export type InvoiceStatus = "draft" | "issued" | "partially-paid" | "paid" | "overdue" | "void";
export type InvoiceType = "subscription" | "add-on" | "setup" | "manual" | "proration";

export interface InvoiceLine {
  id: string;
  description: string;
  qty: number;
  unitPrice: Paisa;
  /** qty × unitPrice; negative for a credit (proration). */
  amount: Paisa;
  /** VAT applies to this line. */
  taxable: boolean;
}

export interface BillTo {
  schoolName: string;
  address: string;
  panVat?: string;
  contactName: string;
  email: string;
  phone: string;
}

export type InvoiceEventType = "created" | "issued" | "sent" | "viewed" | "payment" | "credit-note" | "overdue" | "void" | "refund";

export interface InvoiceEvent {
  at: string;
  type: InvoiceEventType;
  text: string;
  by: string;
}

/** Immutable once issued: corrections are credit notes, or a void (with a reason). */
export interface Invoice {
  id: string;
  /** "SOS-2082-00041"; empty while a draft (numbers are given on issue, so there are no gaps). */
  number: string;
  /** BS fiscal year the number belongs to (2082 = 2082/83). */
  fiscalYear?: number;
  seq?: number;
  schoolId: SchoolId;
  subscriptionId?: string;
  type: InvoiceType;
  /** yyyy-mm-dd */
  issueDate: string;
  dueDate: string;
  periodStart?: string;
  periodEnd?: string;
  lines: InvoiceLine[];
  subtotal: Paisa;
  discount: Paisa;
  taxableAmount: Paisa;
  vatRate: number;
  vatAmount: Paisa;
  total: Paisa;
  amountPaid: Paisa;
  /** Credit notes against this invoice. */
  credited: Paisa;
  /** total − amountPaid − credited (0 for drafts and void). */
  balance: Paisa;
  status: InvoiceStatus;
  billTo: BillTo;
  notes: string;
  /** Bumped when the printed copy changes (a void stamp). */
  pdfVersion: number;
  voidReason?: string;
  events: InvoiceEvent[];
}

export interface CreditNote {
  id: string;
  /** "CN-2082-00003" */
  number: string;
  fiscalYear?: number;
  seq?: number;
  invoiceId: string;
  schoolId: SchoolId;
  issueDate: string;
  amount: Paisa;
  reason: string;
  by: string;
}

export type PaymentMethod = "esewa" | "khalti" | "fonepay" | "connectips" | "bank-transfer" | "cheque" | "cash" | "card";
export type PaymentStatus = "pending" | "verifying" | "succeeded" | "failed" | "refunded" | "partially-refunded";

export interface PaymentAllocation {
  invoiceId: string;
  amount: Paisa;
}

export interface Payment {
  id: string;
  schoolId: SchoolId;
  invoiceIds: string[];
  /** How the amount was spread over the invoices (set when the payment succeeds). */
  allocations: PaymentAllocation[];
  /** Left over after the invoices: kept as credit on the subscription. */
  unallocated: Paisa;
  amount: Paisa;
  method: PaymentMethod;
  reference: string;
  gatewayTxnId?: string;
  status: PaymentStatus;
  /** Bank slip (data URL or file name) for bank transfers. */
  proofFile?: string;
  /** What the school typed for a bank slip. */
  slip?: { bank: string; date: string; reference: string };
  /** ISO time */
  receivedAt: string;
  verifiedBy?: string;
  failureReason?: string;
  refunded: Paisa;
  /** The same key submitted twice records one payment. */
  idempotencyKey: string;
  /** Who recorded it: "school" (pay flow) or a platform person's name. */
  source: string;
}

export interface Refund {
  id: string;
  paymentId: string;
  schoolId: SchoolId;
  at: string;
  amount: Paisa;
  reason: string;
  status: "pending" | "succeeded" | "failed";
  by: string;
}

/** A School Admin asked to move up a plan (Settings › Subscription & Billing). */
export interface UpgradeRequest {
  id: string;
  schoolId: SchoolId;
  planId: string;
  note: string;
  at: string;
  by: string;
  status: "open" | "done";
}

export interface DunningPolicy {
  /** Days after the due date before past-due becomes grace. */
  pastDueDays: number;
  /** Days of grace before the school is suspended. */
  graceDays: number;
  /** Reminder days relative to the due date (−7 = a week before). */
  reminderDays: number[];
  autoSuspend: boolean;
}

export interface DunningEvent {
  id: string;
  subscriptionId: string;
  schoolId: SchoolId;
  at: string;
  step: "reminder" | "past-due" | "grace" | "suspended" | "reactivated";
  channel?: "email" | "sms" | "in-app";
  note: string;
}

export interface Coupon {
  id: string;
  code: string;
  percent?: number;
  amount?: Paisa;
  planIds: string[];
  validUntil?: string;
  maxRedemptions?: number;
  redeemed: number;
  status: "active" | "expired" | "archived";
}

export interface BillingSettings {
  /** Percent, e.g. 13. */
  vatRate: number;
  invoicePrefix: string;
  paymentTermsDays: number;
  /** Yearly price × this ÷ 12 when a plan is offered monthly (1.15). */
  monthlyMarkup: number;
  extraStudentPrice: Paisa;
  dunning: DunningPolicy;
  sellerName: string;
  sellerPan: string;
  sellerAddress: string;
  sellerEmail: string;
  /** Shown on invoices for bank transfers (placeholder). */
  bankAccount: { bank: string; name: string; number: string; branch: string };
  /** Days before the period ends that the renewal invoice is issued. */
  renewalLeadDays: number;
  /** School Admins may upgrade themselves (proration invoice) instead of asking. */
  schoolCanUpgrade: boolean;
  creditNotePrefix: string;
}
