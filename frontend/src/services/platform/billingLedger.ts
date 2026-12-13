/**
 * Plans & Billing Part 2 (mock): invoices, credit notes, payments, refunds,
 * the school's own pay flow and the billing automation (renewal invoices,
 * overdue, lifecycle after a payment). Every write is audited. Invoices are
 * immutable once issued: corrections are credit notes or a void.
 *
 * Nothing here runs at import time (billingService imports this module and
 * this module imports billingService): automation runs on the first read.
 */
import { allocate } from "@/lib/billing/allocation";
import { addDays, daysBetween, periodEndFor } from "@/lib/billing/dates";
import { addOnLines, buildInvoice, prorationLines, renewalLines, settle, type LineInput } from "@/lib/billing/invoicing";
import { billingFiscalYear, nextDocNumber } from "@/lib/billing/numbering";
import type { ProrationPreview } from "@/lib/billing/proration";
import { usageVsLimits, type UsageItem } from "@/lib/billing/usage";
import { formatMoney } from "@/lib/format";
import { currentSchoolId, withTenant } from "@/lib/tenancy/context";
import { billToFor } from "@/mocks/billingLedger";
import { getSession } from "@/services/accessSession";
import { emitNotification } from "@/services/notify";
import { gatewayFor, isGatewayMethod, type CreatedPayment, type GatewayId } from "@/services/payments";
import { asSystem } from "@/services/platform/accessPolicy";
import {
  actor, commit, event, planChangePreview, quoteFor, schoolName, SYSTEM, today, usageOf, changePlan, type Actor, type PlanChangePreview,
} from "@/services/platform/billingService";
import { billingState, customerOf, findPlan, nextBillingId, saveSubscription, subscriptionOf, updateBilling } from "@/services/platform/billingStore";
import { platformAudit } from "@/services/platform/platformAudit";
import { nextOpsId, updateOps } from "@/services/platform/platformOpsStore";
import { schoolAdmins } from "@/services/platform/platformSettingsService";
import { findSchool, notifyPlatform } from "@/services/platform/platformStore";
import { ServiceError } from "@/services/source";
import type { CreditNote, Invoice, InvoiceEvent, InvoiceStatus, InvoiceType, Payment, PaymentMethod, Plan, Refund, Subscription, UpgradeRequest } from "@/types/billing";
import type { Paisa } from "@/types/finance";

const nowIso = () => new Date().toISOString();
const money = (p: Paisa) => formatMoney(p);
const settings = () => billingState().settings;

/* ── Small helpers ────────────────────────────────────────────────────── */

const findInvoice = (id: string) => billingState().invoices.find((i) => i.id === id) ?? null;
const requireInvoice = (id: string) => {
  const inv = findInvoice(id);
  if (!inv) throw new ServiceError("That invoice no longer exists.");
  return inv;
};
const findPayment = (id: string) => billingState().payments.find((p) => p.id === id) ?? null;
const requirePayment = (id: string) => {
  const p = findPayment(id);
  if (!p) throw new ServiceError("That payment no longer exists.");
  return p;
};
const nameOf = (schoolId: string) => schoolName({ schoolId });
const ev = (type: InvoiceEvent["type"], text: string, by: Actor | string): InvoiceEvent => ({ at: nowIso(), type, text, by: typeof by === "string" ? by : by.name });

function saveInvoices(changed: Invoice[]) {
  const byId = new Map(changed.map((c) => [c.id, c]));
  updateBilling((s) => ({ invoices: [...s.invoices.map((i) => byId.get(i.id) ?? i), ...changed.filter((c) => !s.invoices.some((i) => i.id === c.id))] }));
}

function upsertInvoice(inv: Invoice) {
  updateBilling((s) => ({ invoices: s.invoices.some((i) => i.id === inv.id) ? s.invoices.map((i) => (i.id === inv.id ? inv : i)) : [...s.invoices, inv] }));
}

function upsertPayment(p: Payment) {
  updateBilling((s) => ({ payments: s.payments.some((x) => x.id === p.id) ? s.payments.map((x) => (x.id === p.id ? p : x)) : [...s.payments, p] }));
}

export const billToOf = (schoolId: string) => {
  const c = customerOf(schoolId);
  const school = findSchool(schoolId);
  return billToFor({ schoolId, name: school?.name ?? c?.name ?? schoolId, district: c?.district ?? "", contactName: c?.contactName ?? "School Admin", contactPhone: c?.contactPhone ?? "" }, Math.max(0, billingState().customers.findIndex((x) => x.schoolId === schoolId)));
};

/** Tells the school's admins (in the app; email goes through the platform outbox). Tenants only. */
function tellSchool(schoolId: string, id: string, title: string, message: string) {
  const c = customerOf(schoolId);
  updateOps((s) => ({ outbox: [{ id: nextOpsId("ob"), channel: "email" as const, to: billToOf(schoolId).email, subject: title, at: nowIso(), status: "sent" as const, by: "Billing" }, ...s.outbox].slice(0, 50) }));
  if (!c?.tenant || !findSchool(schoolId)) return;
  try {
    asSystem(() => withTenant(schoolId, () => emitNotification("subscription-billing", { id, to: { userIds: schoolAdmins() }, data: { title, message } })));
  } catch {
    // A suspended school's people can't be read: the email above still goes.
  }
}

const tellPlatform = (title: string, detail: string, schoolId?: string) => notifyPlatform({ at: nowIso(), type: "billing", title, detail, schoolId });

function audit(by: Actor, action: string, item: string, targets: string[]) {
  platformAudit.record({ actor: by, action: `billing-${action}`, item, targets });
}

/* ── Issuing ──────────────────────────────────────────────────────────── */

/** Numbers a draft, applies any credit the school holds and marks it issued. */
function issue(inv: Invoice, by: Actor): Invoice {
  if (inv.status !== "draft") throw new ServiceError("Only a draft can be issued.");
  if (!inv.lines.length) throw new ServiceError("Add at least one line.");
  if (inv.total <= 0) throw new ServiceError("The total must be more than zero.");
  const issueDate = today() > inv.issueDate ? today() : inv.issueDate;
  const n = nextDocNumber(billingState().invoices, issueDate, settings().invoicePrefix);
  let next: Invoice = settle({ ...inv, number: n.number, fiscalYear: n.fiscalYear, seq: n.seq, issueDate, status: "issued", events: [...inv.events, ev("issued", "Issued", by)] }, today());
  // Credit from an earlier overpayment or credit note pays what it can.
  const sub = inv.subscriptionId ? billingState().subscriptions.find((s) => s.id === inv.subscriptionId) : subscriptionOf(inv.schoolId);
  if (sub?.creditBalance) {
    const use = Math.min(sub.creditBalance, next.balance);
    next = settle({ ...next, amountPaid: next.amountPaid + use, events: [...next.events, ev("payment", `${money(use)} paid from the school's credit`, by)] }, today());
    saveSubscription({ ...sub, creditBalance: sub.creditBalance - use });
  }
  upsertInvoice(next);
  audit(by, "invoice-issued", `${nameOf(inv.schoolId)}: invoice ${next.number} issued, ${money(next.total)}`, [inv.schoolId, inv.id]);
  tellSchool(inv.schoolId, `inv-issued:${inv.id}`, `Invoice ${next.number}: ${money(next.total)}`, `Due by ${next.dueDate}. Pay from Settings › Subscription & Billing.`);
  return next;
}

interface DraftInput {
  schoolId: string;
  type: InvoiceType;
  lines: LineInput[];
  discount?: Paisa;
  dueDate?: string;
  notes?: string;
  subscriptionId?: string;
  periodStart?: string;
  periodEnd?: string;
}

function draft(input: DraftInput, by: Actor): Invoice {
  if (!customerOf(input.schoolId)) throw new ServiceError("Choose a school.");
  const lines = input.lines.filter((l) => l.description.trim());
  if (!lines.length) throw new ServiceError("Add at least one line.");
  if (lines.some((l) => !(l.qty > 0) || l.unitPrice === undefined || Number.isNaN(l.unitPrice))) throw new ServiceError("Each line needs a quantity and a price.");
  const due = input.dueDate ?? addDays(today(), settings().paymentTermsDays);
  if (due < today()) throw new ServiceError("The due date can't be in the past.");
  return buildInvoice({
    id: nextBillingId("inv"), schoolId: input.schoolId, subscriptionId: input.subscriptionId ?? subscriptionOf(input.schoolId)?.id, type: input.type, issueDate: today(), dueDate: due,
    periodStart: input.periodStart, periodEnd: input.periodEnd, lines, discount: input.discount ?? 0, vatRate: settings().vatRate, billTo: billToOf(input.schoolId), notes: input.notes, at: nowIso(), by: by.name,
  });
}

/* ── Automation ───────────────────────────────────────────────────────── */

/** The renewal invoice for the period after `sub`'s current one (or after its trial). */
function renewalInvoice(sub: Subscription, by: Actor): Invoice | null {
  const plan = findPlan(sub.planId);
  const q = quoteFor(sub, plan);
  if (!plan || !q || q.custom) return null;
  const trial = sub.status === "trial";
  const end = trial ? sub.trialEndsAt ?? sub.currentPeriodEnd : sub.currentPeriodEnd;
  const start = addDays(end, 1);
  const periodEnd = periodEndFor(start, sub.cycle);
  const { lines, discount } = renewalLines(q, { includeOneTime: trial, period: `${start} to ${periodEnd}` });
  const inv = draft({ schoolId: sub.schoolId, type: "subscription", lines, discount, dueDate: start > today() ? start : today(), subscriptionId: sub.id, periodStart: start, periodEnd, notes: trial ? "Your first year after the trial." : "" }, by);
  return issue(inv, by);
}

/**
 * The daily run: renewal invoices N days before a period (or trial) ends,
 * and overdue marks after the due date.
 */
export function runBillingAutomation(): { renewals: Invoice[]; overdue: Invoice[] } {
  const day = today();
  const lead = settings().renewalLeadDays;
  const renewals: Invoice[] = [];
  for (const sub of billingState().subscriptions) {
    if (sub.status === "cancelled" || sub.cancelAtPeriodEnd || !sub.autoRenew || sub.dueSince) continue;
    const end = sub.status === "trial" ? sub.trialEndsAt : sub.currentPeriodEnd;
    if (!end || daysBetween(day, end) > lead) continue;
    const start = addDays(end, 1);
    if (billingState().invoices.some((i) => i.subscriptionId === sub.id && i.type === "subscription" && i.periodStart === start && i.status !== "void")) continue;
    try {
      const inv = renewalInvoice(sub, SYSTEM);
      if (inv) renewals.push(inv);
    } catch {
      // A plan without a price (Enterprise) is invoiced by hand.
    }
  }
  const overdue: Invoice[] = [];
  const changed = billingState().invoices.flatMap((inv) => {
    if (inv.status === "draft" || inv.status === "void") return [];
    const next = settle(inv, day);
    if (next.status === inv.status) return [];
    if (next.status === "overdue") {
      const late = { ...next, events: [...next.events, ev("overdue", `Overdue: due ${inv.dueDate}`, SYSTEM)] };
      overdue.push(late);
      return [late];
    }
    return [next];
  });
  if (changed.length) saveInvoices(changed);
  for (const inv of overdue) tellSchool(inv.schoolId, `inv-overdue:${inv.id}`, `Invoice ${inv.number} is overdue`, `${money(inv.balance)} was due on ${inv.dueDate}. Pay now to keep the school running.`);
  return { renewals, overdue };
}

let ranOn = "";
/** Runs the automation once per billing day (on the first read). */
export function ensureBillingAutomation() {
  const day = today();
  if (ranOn === day) return;
  ranOn = day;
  try {
    runBillingAutomation();
  } catch {
    ranOn = "";
  }
}

/** A plan change: the net is invoiced now, or kept as credit when it is negative. Called by changePlan. */
export function prorationInvoice(sub: Subscription, p: ProrationPreview, words: string, by: Actor): Invoice | null {
  if (p.net === 0) return null;
  if (p.net < 0) {
    saveSubscription({ ...sub, creditBalance: (sub.creditBalance ?? 0) - p.net });
    audit(by, "credit-added", `${nameOf(sub.schoolId)}: ${money(-p.net)} credit from the plan change`, [sub.schoolId, sub.id]);
    return null;
  }
  const inv = draft({ schoolId: sub.schoolId, type: "proration", lines: prorationLines(p), subscriptionId: sub.id, periodStart: p.newPeriodStart, periodEnd: p.newPeriodEnd, notes: words }, by);
  return issue(inv, by);
}

/* ── Payments: success, lifecycle ─────────────────────────────────────── */

/** A renewal invoice paid in full moves the subscription on: trial → active, past-due / suspended → active, the period to the invoice's. */
function afterInvoicePaid(inv: Invoice, by: Actor) {
  if (inv.type !== "subscription" || !inv.subscriptionId || !inv.periodStart || !inv.periodEnd) return;
  const sub = billingState().subscriptions.find((s) => s.id === inv.subscriptionId);
  if (!sub || sub.status === "cancelled") return;
  const behind = sub.status === "trial" || sub.status === "past-due" || sub.status === "grace" || sub.status === "suspended";
  if (!behind && inv.periodEnd <= sub.currentPeriodEnd) return;
  const from = sub.status;
  const next: Subscription = { ...sub, status: "active", dueSince: undefined, trialEndsAt: undefined, currentPeriodStart: inv.periodStart, currentPeriodEnd: inv.periodEnd };
  const words = from === "trial" ? `Trial converted: paid ${inv.number}` : from === "active" ? `Renewed to ${inv.periodEnd}: paid ${inv.number}` : `Back to active: paid ${inv.number}`;
  commit(next, by, "payment", words, event("payment", words, by, inv.total));
}

function applySuccess(payment: Payment, by: Actor, verifiedBy: string): Payment {
  const open = billingState().invoices.filter((i) => i.schoolId === payment.schoolId && i.balance > 0);
  const { allocations, unallocated } = allocate(payment.amount, open, payment.invoiceIds);
  const changed: Invoice[] = [];
  for (const a of allocations) {
    const inv = open.find((i) => i.id === a.invoiceId)!;
    changed.push(settle({ ...inv, amountPaid: inv.amountPaid + a.amount, events: [...inv.events, ev("payment", `${money(a.amount)} received (${METHOD_LABEL[payment.method]}${payment.reference ? `, ${payment.reference}` : ""})`, verifiedBy)] }, today()));
  }
  const done: Payment = { ...payment, status: "succeeded", allocations, unallocated, verifiedBy, invoiceIds: allocations.map((a) => a.invoiceId) };
  upsertPayment(done);
  if (changed.length) saveInvoices(changed);
  if (unallocated) {
    const sub = subscriptionOf(payment.schoolId);
    if (sub) saveSubscription({ ...sub, creditBalance: (sub.creditBalance ?? 0) + unallocated });
  }
  for (const inv of changed) if (inv.status === "paid") afterInvoicePaid(inv, by);
  const numbers = changed.map((i) => i.number).join(", ");
  audit(by, "payment-succeeded", `${nameOf(payment.schoolId)}: ${money(payment.amount)} by ${METHOD_LABEL[payment.method]}${numbers ? ` for ${numbers}` : ""}${unallocated ? ` (${money(unallocated)} kept as credit)` : ""}`, [payment.schoolId, payment.id]);
  tellPlatform(`Payment received: ${money(payment.amount)}`, `${nameOf(payment.schoolId)} · ${METHOD_LABEL[payment.method]}${numbers ? ` · ${numbers}` : ""}`, payment.schoolId);
  tellSchool(payment.schoolId, `pay-ok:${payment.id}`, `Payment received: ${money(payment.amount)}`, `Thank you. ${numbers ? `${numbers} ${changed.length === 1 ? "is" : "are"} updated. ` : ""}Your receipt is in Settings › Subscription & Billing.`);
  return done;
}

export const METHOD_LABEL: Record<PaymentMethod, string> = { esewa: "eSewa", khalti: "Khalti", fonepay: "Fonepay", connectips: "ConnectIPS", "bank-transfer": "Bank transfer", cheque: "Cheque", cash: "Cash", card: "Card" };

/* ── Platform: invoices ───────────────────────────────────────────────── */

export interface InvoiceRow {
  invoice: Invoice;
  schoolName: string;
  planId: string | null;
  planName: string;
  /** Days past the due date while something is owed. */
  daysOverdue: number;
}

const rowOf = (inv: Invoice): InvoiceRow => {
  const sub = inv.subscriptionId ? billingState().subscriptions.find((s) => s.id === inv.subscriptionId) : subscriptionOf(inv.schoolId);
  const plan = sub ? findPlan(sub.planId) : null;
  return { invoice: inv, schoolName: nameOf(inv.schoolId), planId: plan?.id ?? null, planName: plan?.name ?? "", daysOverdue: inv.balance > 0 && today() > inv.dueDate ? daysBetween(inv.dueDate, today()) : 0 };
};

export interface InvoiceKpis {
  invoicedThisYear: Paisa;
  collected: Paisa;
  outstanding: Paisa;
  overdue: Paisa;
  overdueCount: number;
  fiscalYear: number;
}

function invoiceKpis(): InvoiceKpis {
  const fy = billingFiscalYear(today());
  const st = billingState();
  const issued = st.invoices.filter((i) => i.status !== "draft" && i.status !== "void" && i.fiscalYear === fy);
  const overdue = st.invoices.filter((i) => i.status === "overdue");
  return {
    fiscalYear: fy,
    invoicedThisYear: issued.reduce((n, i) => n + i.total, 0),
    collected: st.payments.filter((p) => p.status !== "pending" && p.status !== "verifying" && p.status !== "failed" && billingFiscalYear(p.receivedAt.slice(0, 10)) === fy).reduce((n, p) => n + p.amount - p.refunded, 0),
    outstanding: st.invoices.reduce((n, i) => n + i.balance, 0),
    overdue: overdue.reduce((n, i) => n + i.balance, 0),
    overdueCount: overdue.length,
  };
}

export interface InvoiceDetail extends InvoiceRow {
  payments: Payment[];
  creditNotes: CreditNote[];
  seller: { name: string; pan: string; address: string; email: string; bank: { bank: string; name: string; number: string; branch: string } };
  /** The link a school can pay from. */
  payLink: string;
}

function invoiceDetail(id: string): InvoiceDetail | null {
  const inv = findInvoice(id);
  if (!inv) return null;
  const st = billingState();
  const s = st.settings;
  return {
    ...rowOf(inv),
    payments: st.payments.filter((p) => p.invoiceIds.includes(inv.id) || p.allocations.some((a) => a.invoiceId === inv.id)).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
    creditNotes: st.creditNotes.filter((c) => c.invoiceId === inv.id),
    seller: { name: s.sellerName, pan: s.sellerPan, address: s.sellerAddress, email: s.sellerEmail, bank: s.bankAccount },
    payLink: `${typeof window === "undefined" ? "" : window.location.origin}/settings/billing?pay=${inv.id}`,
  };
}

function saveDraft(id: string | null, input: DraftInput, issueNow: boolean): Invoice {
  const by = actor("platform.invoices.manage");
  let inv = draft(input, by);
  if (id) {
    const old = requireInvoice(id);
    if (old.status !== "draft") throw new ServiceError("An issued invoice can't be changed. Use a credit note, or void it.");
    inv = { ...inv, id: old.id, events: old.events, lines: inv.lines.map((l, i) => ({ ...l, id: `${old.id}-${i + 1}` })) };
  }
  upsertInvoice(inv);
  if (!id) audit(by, "invoice-drafted", `${nameOf(inv.schoolId)}: draft invoice, ${money(inv.total)}`, [inv.schoolId, inv.id]);
  return issueNow ? issue(inv, by) : inv;
}

function deleteDraft(id: string) {
  const by = actor("platform.invoices.manage");
  const inv = requireInvoice(id);
  if (inv.status !== "draft") throw new ServiceError("Only drafts can be deleted. Void an issued invoice instead.");
  updateBilling((s) => ({ invoices: s.invoices.filter((i) => i.id !== id) }));
  audit(by, "invoice-draft-deleted", `${nameOf(inv.schoolId)}: draft invoice deleted`, [inv.schoolId, id]);
}

function sendInvoice(id: string, channels: ("email" | "sms")[]) {
  const by = actor("platform.invoices.manage");
  const inv = requireInvoice(id);
  if (inv.status === "draft") throw new ServiceError("Issue the invoice before sending it.");
  if (inv.status === "void") throw new ServiceError("A void invoice can't be sent.");
  if (!channels.length) throw new ServiceError("Choose email, SMS or both.");
  const to = channels.map((c) => (c === "email" ? inv.billTo.email : inv.billTo.phone)).join(" and ");
  updateOps((s) => ({
    outbox: [
      ...channels.map((c) => ({ id: nextOpsId("ob"), channel: c, to: c === "email" ? inv.billTo.email : inv.billTo.phone, subject: `Invoice ${inv.number}: ${money(inv.balance || inv.total)}`, at: nowIso(), status: "sent" as const, by: by.name })),
      ...s.outbox,
    ].slice(0, 50),
  }));
  upsertInvoice({ ...inv, events: [...inv.events, ev("sent", `Sent to ${to}`, by)] });
  tellSchool(inv.schoolId, `inv-sent:${inv.id}:${Date.now()}`, `Invoice ${inv.number}: ${money(inv.balance || inv.total)}`, `Due by ${inv.dueDate}. Pay from Settings › Subscription & Billing.`);
  audit(by, "invoice-sent", `${nameOf(inv.schoolId)}: invoice ${inv.number} sent by ${channels.join(" and ")}`, [inv.schoolId, inv.id]);
  return to;
}

/** Sensitive: the UI asks for the 2-step code first. */
function voidInvoice(id: string, reason: string): Invoice {
  const by = actor("platform.invoices.manage");
  const inv = requireInvoice(id);
  if (inv.status === "void") throw new ServiceError("Already void.");
  if (inv.status === "draft") throw new ServiceError("Delete the draft instead.");
  if (inv.amountPaid > 0) throw new ServiceError("Money was received against this invoice. Refund it or issue a credit note instead.");
  if (!reason.trim()) throw new ServiceError("Say why the invoice is void.");
  const next: Invoice = { ...inv, status: "void", balance: 0, voidReason: reason.trim(), pdfVersion: inv.pdfVersion + 1, events: [...inv.events, ev("void", `Void: ${reason.trim()}`, by)] };
  upsertInvoice(next);
  audit(by, "invoice-voided", `${nameOf(inv.schoolId)}: invoice ${inv.number} void (${reason.trim()})`, [inv.schoolId, inv.id]);
  return next;
}

function creditNote(invoiceId: string, amount: Paisa, reason: string): CreditNote {
  const by = actor("platform.invoices.manage");
  const inv = requireInvoice(invoiceId);
  if (inv.status === "draft" || inv.status === "void") throw new ServiceError("Credit notes are for issued invoices.");
  if (!Number.isInteger(amount) || amount <= 0) throw new ServiceError("Enter the amount to credit.");
  if (amount > inv.total - inv.credited) throw new ServiceError(`At most ${money(inv.total - inv.credited)} can be credited on this invoice.`);
  if (!reason.trim()) throw new ServiceError("Say why you are crediting the school.");
  const n = nextDocNumber(billingState().creditNotes, today(), settings().creditNotePrefix);
  const note: CreditNote = { id: nextBillingId("cn"), number: n.number, fiscalYear: n.fiscalYear, seq: n.seq, invoiceId, schoolId: inv.schoolId, issueDate: today(), amount, reason: reason.trim(), by: by.name };
  // What the invoice no longer owes reduces its balance; the rest becomes credit.
  const toBalance = Math.min(amount, inv.balance);
  const toCredit = amount - toBalance;
  const next = settle({ ...inv, credited: inv.credited + amount - toCredit, events: [...inv.events, ev("credit-note", `Credit note ${note.number}: ${money(amount)} (${note.reason})`, by)] }, today());
  updateBilling((s) => ({ creditNotes: [...s.creditNotes, note] }));
  upsertInvoice(next);
  if (toCredit) {
    const sub = subscriptionOf(inv.schoolId);
    if (sub) saveSubscription({ ...sub, creditBalance: (sub.creditBalance ?? 0) + toCredit });
  }
  audit(by, "credit-note", `${nameOf(inv.schoolId)}: credit note ${note.number} on ${inv.number}, ${money(amount)} (${note.reason})`, [inv.schoolId, inv.id, note.id]);
  tellSchool(inv.schoolId, `cn:${note.id}`, `Credit note ${note.number}: ${money(amount)}`, `On invoice ${inv.number}: ${note.reason}`);
  return note;
}

/* ── Platform: payments ───────────────────────────────────────────────── */

export interface PaymentRow {
  payment: Payment;
  schoolName: string;
  invoiceNumbers: { id: string; number: string }[];
  /** Bank slips: the open invoice whose balance matches. */
  match: { id: string; number: string; balance: Paisa } | null;
}

const paymentRow = (p: Payment): PaymentRow => {
  const st = billingState();
  const ids = p.allocations.length ? p.allocations.map((a) => a.invoiceId) : p.invoiceIds;
  const nums = ids.flatMap((id) => {
    const inv = st.invoices.find((i) => i.id === id);
    return inv ? [{ id, number: inv.number || "Draft" }] : [];
  });
  let match: PaymentRow["match"] = null;
  if (p.status === "verifying" || p.status === "pending") {
    const open = st.invoices.filter((i) => i.schoolId === p.schoolId && i.balance > 0);
    const hit = open.find((i) => p.invoiceIds.includes(i.id) && i.balance === p.amount) ?? open.find((i) => i.balance === p.amount);
    if (hit) match = { id: hit.id, number: hit.number, balance: hit.balance };
  }
  return { payment: p, schoolName: nameOf(p.schoolId), invoiceNumbers: nums, match };
};

export const ONLINE_METHODS: PaymentMethod[] = ["esewa", "khalti", "fonepay", "connectips", "card"];

export interface PaymentKpis {
  receivedThisMonth: Paisa;
  onlineShare: number;
  toVerify: number;
  failed: number;
  /** Today's succeeded amount per method (gateway tiles). */
  today: Partial<Record<PaymentMethod, Paisa>>;
}

function paymentKpis(): PaymentKpis {
  const st = billingState();
  const month = today().slice(0, 7);
  const ok = st.payments.filter((p) => p.status === "succeeded" || p.status === "partially-refunded" || p.status === "refunded");
  const fy = billingFiscalYear(today());
  const year = ok.filter((p) => billingFiscalYear(p.receivedAt.slice(0, 10)) === fy);
  const yearTotal = year.reduce((n, p) => n + p.amount, 0);
  const online = year.filter((p) => ONLINE_METHODS.includes(p.method)).reduce((n, p) => n + p.amount, 0);
  const todays: PaymentKpis["today"] = {};
  for (const p of ok.filter((x) => x.receivedAt.slice(0, 10) === today())) todays[p.method] = (todays[p.method] ?? 0) + p.amount;
  return {
    receivedThisMonth: ok.filter((p) => p.receivedAt.slice(0, 7) === month).reduce((n, p) => n + p.amount - p.refunded, 0),
    onlineShare: yearTotal ? Math.round((online / yearTotal) * 100) : 0,
    toVerify: st.payments.filter((p) => p.status === "verifying").length,
    failed: st.payments.filter((p) => p.status === "failed").length,
    today: todays,
  };
}

export interface RecordPaymentInput {
  schoolId: string;
  method: PaymentMethod;
  amount: Paisa;
  reference: string;
  date: string;
  invoiceIds: string[];
  proofFile?: string;
  idempotencyKey: string;
}

function recordPayment(input: RecordPaymentInput): Payment {
  const by = actor("platform.payments.manage");
  const again = billingState().payments.find((p) => p.idempotencyKey === input.idempotencyKey);
  if (again) return again;
  if (!customerOf(input.schoolId)) throw new ServiceError("Choose a school.");
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new ServiceError("Enter the amount received.");
  if (input.date > today()) throw new ServiceError("The date can't be in the future.");
  if (input.method !== "cash" && !input.reference.trim()) throw new ServiceError("Enter the cheque number or bank reference.");
  const payment: Payment = {
    id: nextBillingId("pay"), schoolId: input.schoolId, invoiceIds: input.invoiceIds, allocations: [], unallocated: 0, amount: input.amount, method: input.method, reference: input.reference.trim(),
    status: "pending", proofFile: input.proofFile, receivedAt: `${input.date}T${new Date().toTimeString().slice(0, 8)}`, refunded: 0, idempotencyKey: input.idempotencyKey, source: by.name,
  };
  return applySuccess(payment, by, by.name);
}

function verifyPayment(id: string): Payment {
  const by = actor("platform.payments.manage");
  const p = requirePayment(id);
  if (p.status !== "verifying" && p.status !== "pending") throw new ServiceError("This payment isn't waiting to be checked.");
  return applySuccess(p, by, by.name);
}

function rejectPayment(id: string, reason: string): Payment {
  const by = actor("platform.payments.manage");
  const p = requirePayment(id);
  if (p.status !== "verifying" && p.status !== "pending") throw new ServiceError("This payment isn't waiting to be checked.");
  if (!reason.trim()) throw new ServiceError("Say why, so the school can fix it.");
  const next: Payment = { ...p, status: "failed", failureReason: reason.trim(), verifiedBy: by.name };
  upsertPayment(next);
  audit(by, "payment-rejected", `${nameOf(p.schoolId)}: ${money(p.amount)} ${METHOD_LABEL[p.method]} rejected (${reason.trim()})`, [p.schoolId, p.id]);
  tellSchool(p.schoolId, `pay-rejected:${p.id}`, `Payment not accepted: ${money(p.amount)}`, `${reason.trim()} Please check and pay again.`);
  return next;
}

/** Sensitive: the UI asks for the 2-step code first. */
async function refundPayment(id: string, amount: Paisa, reason: string): Promise<Refund> {
  const by = actor("platform.payments.manage");
  const p = requirePayment(id);
  if (p.status !== "succeeded" && p.status !== "partially-refunded") throw new ServiceError("Only a received payment can be refunded.");
  const left = p.amount - p.refunded;
  if (!Number.isInteger(amount) || amount <= 0 || amount > left) throw new ServiceError(`Refund between Rs 0.01 and ${money(left)}.`);
  if (!reason.trim()) throw new ServiceError("Say why the money is going back.");
  if (isGatewayMethod(p.method)) {
    const r = await gatewayFor(p.method as GatewayId).refund(p.id, amount);
    if (r.status === "failed") throw new ServiceError(`${METHOD_LABEL[p.method]} refused the refund. Try again later.`);
  }
  // Credit first, then the invoices it paid (newest first): they owe again.
  let rest = amount;
  const fromCredit = Math.min(rest, p.unallocated);
  rest -= fromCredit;
  const allocations = p.allocations.map((a) => ({ ...a }));
  const changed: Invoice[] = [];
  for (const a of [...allocations].reverse()) {
    if (!rest) break;
    const take = Math.min(rest, a.amount);
    a.amount -= take;
    rest -= take;
    const inv = findInvoice(a.invoiceId);
    if (inv) changed.push(settle({ ...inv, amountPaid: inv.amountPaid - take, events: [...inv.events, ev("refund", `${money(take)} refunded: ${reason.trim()}`, by)] }, today()));
  }
  const refund: Refund = { id: nextBillingId("ref"), paymentId: p.id, schoolId: p.schoolId, at: nowIso(), amount, reason: reason.trim(), status: "succeeded", by: by.name };
  const refunded = p.refunded + amount;
  upsertPayment({ ...p, refunded, unallocated: p.unallocated - fromCredit, allocations: allocations.filter((a) => a.amount > 0), status: refunded >= p.amount ? "refunded" : "partially-refunded" });
  if (changed.length) saveInvoices(changed);
  if (fromCredit) {
    const sub = subscriptionOf(p.schoolId);
    if (sub) saveSubscription({ ...sub, creditBalance: Math.max(0, (sub.creditBalance ?? 0) - fromCredit) });
  }
  updateBilling((s) => ({ refunds: [...s.refunds, refund] }));
  audit(by, "payment-refunded", `${nameOf(p.schoolId)}: ${money(amount)} refunded on ${p.reference || METHOD_LABEL[p.method]} (${reason.trim()})`, [p.schoolId, p.id, refund.id]);
  tellSchool(p.schoolId, `refund:${refund.id}`, `Refund: ${money(amount)}`, `${reason.trim()} It reaches the account it came from in a few working days.`);
  return refund;
}

/** Spreads a received payment again, over the invoices chosen (then the oldest). */
function reallocate(id: string, invoiceIds: string[]): Payment {
  const by = actor("platform.payments.manage");
  const p = requirePayment(id);
  if (p.status !== "succeeded") throw new ServiceError("Only a received payment can be moved.");
  const st = billingState();
  // Undo the old allocation.
  const undone = new Map<string, Invoice>();
  for (const a of p.allocations) {
    const inv = st.invoices.find((i) => i.id === a.invoiceId);
    if (inv) undone.set(inv.id, settle({ ...inv, amountPaid: inv.amountPaid - a.amount }, today()));
  }
  const open = st.invoices.map((i) => undone.get(i.id) ?? i).filter((i) => i.schoolId === p.schoolId && i.balance > 0);
  const { allocations, unallocated } = allocate(p.amount - p.refunded, open, invoiceIds);
  for (const a of allocations) {
    const inv = open.find((i) => i.id === a.invoiceId)!;
    undone.set(inv.id, settle({ ...inv, amountPaid: inv.amountPaid + a.amount, events: [...inv.events, ev("payment", `${money(a.amount)} moved here from ${p.reference || METHOD_LABEL[p.method]}`, by)] }, today()));
  }
  saveInvoices([...undone.values()]);
  const sub = subscriptionOf(p.schoolId);
  if (sub && unallocated !== p.unallocated) saveSubscription({ ...sub, creditBalance: Math.max(0, (sub.creditBalance ?? 0) - p.unallocated + unallocated) });
  const next = { ...p, allocations, unallocated, invoiceIds: allocations.map((a) => a.invoiceId) };
  upsertPayment(next);
  for (const inv of undone.values()) if (inv.status === "paid") afterInvoicePaid(inv, by);
  audit(by, "payment-reallocated", `${nameOf(p.schoolId)}: ${money(p.amount)} moved to ${allocations.map((a) => findInvoice(a.invoiceId)?.number).join(", ") || "credit"}`, [p.schoolId, p.id]);
  return next;
}

/* ── Statement ────────────────────────────────────────────────────────── */

export interface StatementLine {
  date: string;
  text: string;
  debit: Paisa;
  credit: Paisa;
  balance: Paisa;
}

function statement(schoolId: string): StatementLine[] {
  const st = billingState();
  const items = [
    ...st.invoices.filter((i) => i.schoolId === schoolId && i.status !== "draft").map((i) => ({ date: i.issueDate, text: `Invoice ${i.number}${i.status === "void" ? " (void)" : ""}`, debit: i.status === "void" ? 0 : i.total, credit: 0 })),
    ...st.payments.filter((p) => p.schoolId === schoolId && p.status !== "failed" && p.status !== "pending" && p.status !== "verifying").map((p) => ({ date: p.receivedAt.slice(0, 10), text: `Payment, ${METHOD_LABEL[p.method]}${p.reference ? ` ${p.reference}` : ""}`, debit: 0, credit: p.amount })),
    ...st.refunds.filter((r) => r.schoolId === schoolId).map((r) => ({ date: r.at.slice(0, 10), text: `Refund: ${r.reason}`, debit: r.amount, credit: 0 })),
    ...st.creditNotes.filter((c) => c.schoolId === schoolId).map((c) => ({ date: c.issueDate, text: `Credit note ${c.number}`, debit: 0, credit: c.amount })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  let balance = 0;
  return items.map((i) => {
    balance += i.debit - i.credit;
    return { ...i, balance };
  });
}

/* ── The school's side (Settings › Subscription & Billing) ────────────── */

function schoolActor(): Actor & { schoolId: string } {
  const session = getSession();
  if (!session.user.roles.some((r) => r.roleId === "school-admin")) throw new ServiceError("Only a School Admin can manage the subscription.");
  return { id: session.user.id, name: session.user.name, role: "school-admin", schoolId: currentSchoolId() };
}

export type BillingBanner = { kind: "trial-ending" | "overdue" | "grace" | "suspended"; days: number; invoiceId: string | null; amount: Paisa } | null;

export interface SchoolBilling {
  subscription: Subscription;
  plan: Plan | null;
  plans: Plan[];
  amount: Paisa;
  renewal: string | null;
  daysLeft: number | null;
  usage: UsageItem[];
  invoices: Invoice[];
  payments: Payment[];
  balance: Paisa;
  credit: Paisa;
  canUpgrade: boolean;
  openRequest: UpgradeRequest | null;
  banner: BillingBanner;
  smsPack: { id: string; name: string; price: Paisa } | null;
  extraStudents: { id: string; price: Paisa } | null;
  bank: { bank: string; name: string; number: string; branch: string };
}

/** What the banner in the school app says, if anything. */
export function bannerFor(sub: Subscription | null, invoices: Invoice[]): BillingBanner {
  if (!sub) return null;
  const overdue = invoices.filter((i) => i.status === "overdue").sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const amount = invoices.reduce((n, i) => n + i.balance, 0);
  if (sub.status === "grace" || sub.status === "past-due") return { kind: "grace", days: sub.dueSince ? daysBetween(sub.dueSince, today()) : 0, invoiceId: overdue?.id ?? null, amount };
  if (overdue) return { kind: "overdue", days: daysBetween(overdue.dueDate, today()), invoiceId: overdue.id, amount };
  if (sub.status === "trial" && sub.trialEndsAt) {
    const days = daysBetween(today(), sub.trialEndsAt);
    if (days <= 7) return { kind: "trial-ending", days, invoiceId: invoices.find((i) => i.balance > 0)?.id ?? null, amount };
  }
  return null;
}

function schoolBilling(schoolId: string = currentSchoolId()): SchoolBilling | null {
  ensureBillingAutomation();
  const sub = subscriptionOf(schoolId);
  if (!sub) return null;
  const st = billingState();
  const plan = findPlan(sub.planId);
  const usage = usageOf(schoolId);
  const school = findSchool(schoolId);
  const invoices = st.invoices.filter((i) => i.schoolId === schoolId && i.status !== "draft").sort((a, b) => b.issueDate.localeCompare(a.issueDate));
  const q = quoteFor(sub, plan, usage.students);
  const sms = st.addOns.find((a) => a.type === "sms-pack" && a.status === "active");
  const extra = st.addOns.find((a) => a.type === "extra-students" && a.status === "active");
  return {
    subscription: sub, plan, plans: st.plans.filter((p) => p.status === "active").sort((a, b) => a.sortOrder - b.sortOrder),
    amount: q?.total ?? 0,
    renewal: sub.status === "trial" ? sub.trialEndsAt ?? null : addDays(sub.currentPeriodEnd, 1),
    daysLeft: sub.status === "cancelled" ? null : daysBetween(today(), sub.status === "trial" ? sub.trialEndsAt ?? sub.currentPeriodEnd : sub.currentPeriodEnd),
    usage: plan ? usageVsLimits(usage, { ...plan.limits, students: school?.limits.students ?? plan.limits.students }) : [],
    invoices, payments: st.payments.filter((p) => p.schoolId === schoolId).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
    balance: invoices.reduce((n, i) => n + i.balance, 0), credit: sub.creditBalance ?? 0,
    canUpgrade: st.settings.schoolCanUpgrade, openRequest: st.upgradeRequests.find((r) => r.schoolId === schoolId && r.status === "open") ?? null,
    banner: bannerFor(sub, invoices),
    smsPack: sms ? { id: sms.id, name: sms.name, price: sms.price } : null,
    extraStudents: extra ? { id: extra.id, price: extra.price } : null,
    bank: st.settings.bankAccount,
  };
}

function requestUpgrade(planId: string, note: string): UpgradeRequest {
  const me = schoolActor();
  const plan = findPlan(planId);
  if (!plan) throw new ServiceError("Choose a plan.");
  const req: UpgradeRequest = { id: nextBillingId("upr"), schoolId: me.schoolId, planId, note: note.trim(), at: nowIso(), by: me.name, status: "open" };
  updateBilling((s) => ({ upgradeRequests: [...s.upgradeRequests.filter((r) => !(r.schoolId === me.schoolId && r.status === "open")), req] }));
  tellPlatform(`Upgrade requested: ${plan.name}`, `${nameOf(me.schoolId)} · ${me.name}${req.note ? ` · “${req.note}”` : ""}`, me.schoolId);
  audit(me, "upgrade-requested", `${nameOf(me.schoolId)}: ${me.name} asked for ${plan.name}`, [me.schoolId]);
  return req;
}

function schoolUpgradePreview(planId: string): PlanChangePreview {
  const me = schoolActor();
  const sub = subscriptionOf(me.schoolId);
  if (!sub) throw new ServiceError("No subscription found.");
  return planChangePreview({ subscriptionId: sub.id, planId, cycle: sub.cycle });
}

/** The School Admin upgrades: the plan changes now and the difference is invoiced (returned to pay). */
function schoolUpgrade(planId: string): Invoice | null {
  const me = schoolActor();
  if (!settings().schoolCanUpgrade) throw new ServiceError("Ask the SchoolOS team to change your plan.");
  const sub = subscriptionOf(me.schoolId);
  if (!sub) throw new ServiceError("No subscription found.");
  const plan = findPlan(planId);
  const current = findPlan(sub.planId);
  if (!plan || !current || plan.sortOrder <= current.sortOrder) throw new ServiceError("Choose a bigger plan. To move down, ask the SchoolOS team.");
  const before = billingState().invoices.length;
  changePlan({ subscriptionId: sub.id, planId, cycle: sub.cycle }, me);
  const created = billingState().invoices.slice(before).find((i) => i.type === "proration");
  updateBilling((s) => ({ upgradeRequests: s.upgradeRequests.map((r) => (r.schoolId === me.schoolId && r.status === "open" ? { ...r, status: "done" as const } : r)) }));
  tellPlatform(`${nameOf(me.schoolId)} upgraded to ${plan.name}`, created ? `Invoice ${created.number}: ${money(created.total)}` : "No charge", me.schoolId);
  return created ?? null;
}

/** "Buy SMS pack" / "Add students": an add-on invoice, issued now. Recurring add-ons go on the subscription at once. */
function schoolBuyAddOn(addOnId: string, qty: number): Invoice {
  const me = schoolActor();
  const addOn = billingState().addOns.find((a) => a.id === addOnId && a.status === "active");
  if (!addOn) throw new ServiceError("That isn't sold any more.");
  if (!Number.isInteger(qty) || qty < 1 || qty > 10_000) throw new ServiceError("Enter how many.");
  const sub = subscriptionOf(me.schoolId);
  const inv = issue(draft({ schoolId: me.schoolId, type: "add-on", lines: addOnLines([{ addOn, qty }]), subscriptionId: sub?.id, notes: `Ordered by ${me.name}.` }, me), me);
  if (sub && addOn.recurring !== "one-time") {
    const had = sub.addOns.find((a) => a.addOnId === addOnId)?.qty ?? 0;
    const words = `${addOn.name} +${qty} (ordered by the school)`;
    commit({ ...sub, addOns: [...sub.addOns.filter((a) => a.addOnId !== addOnId), { addOnId, qty: had + qty }] }, me, "add-on-added", words, event("add-on-added", words, me));
  }
  tellPlatform(`${nameOf(me.schoolId)} ordered ${addOn.name}${qty > 1 ? ` × ${qty}` : ""}`, `Invoice ${inv.number}: ${money(inv.total)}`, me.schoolId);
  return inv;
}

function schoolInvoices(ids: string[], schoolId: string) {
  const invs = ids.map((id) => findInvoice(id)).filter((i): i is Invoice => !!i && i.schoolId === schoolId && i.balance > 0);
  if (!invs.length) throw new ServiceError("Choose an invoice to pay.");
  return invs;
}

/** Starts an online payment: the gateway's redirect or QR, and a pending payment (idempotent). */
async function startGatewayPayment(input: { invoiceIds: string[]; method: GatewayId; idempotencyKey: string }): Promise<{ payment: Payment; created: CreatedPayment }> {
  const me = schoolActor();
  const invs = schoolInvoices(input.invoiceIds, me.schoolId);
  const amount = invs.reduce((n, i) => n + i.balance, 0);
  const gateway = gatewayFor(input.method);
  const created = await gateway.createPayment({ invoiceIds: invs.map((i) => i.id), amount, returnUrl: `${typeof window === "undefined" ? "" : window.location.origin}/settings/billing`, idempotencyKey: input.idempotencyKey });
  const again = billingState().payments.find((p) => p.idempotencyKey === input.idempotencyKey);
  if (again) return { payment: again, created };
  const payment: Payment = {
    id: nextBillingId("pay"), schoolId: me.schoolId, invoiceIds: invs.map((i) => i.id), allocations: [], unallocated: 0, amount, method: input.method, reference: created.gatewayRef,
    status: "pending", receivedAt: nowIso(), refunded: 0, idempotencyKey: input.idempotencyKey, source: "school",
  };
  upsertPayment(payment);
  return { payment, created };
}

/** After the gateway step: asks the gateway (the server does this for real) and settles the payment. */
async function confirmGatewayPayment(paymentId: string): Promise<Payment> {
  const me = schoolActor();
  const p = requirePayment(paymentId);
  if (p.schoolId !== me.schoolId) throw new ServiceError("That payment isn't this school's.");
  if (p.status !== "pending") return p;
  const r = await gatewayFor(p.method as GatewayId).verifyPayment(p.reference);
  if (r.status === "pending") return p;
  if (r.status === "failed") {
    const failed: Payment = { ...p, status: "failed", failureReason: r.failureReason };
    upsertPayment(failed);
    tellPlatform(`Payment failed: ${money(p.amount)}`, `${nameOf(p.schoolId)} · ${METHOD_LABEL[p.method]} · ${r.failureReason ?? ""}`, p.schoolId);
    audit(me, "payment-failed", `${nameOf(p.schoolId)}: ${money(p.amount)} by ${METHOD_LABEL[p.method]} failed (${r.failureReason})`, [p.schoolId, p.id]);
    return failed;
  }
  return applySuccess({ ...p, gatewayTxnId: r.gatewayTxnId }, me, "Gateway");
}

/** Bank transfer: the slip waits for the platform to check it. */
function submitBankSlip(input: { invoiceIds: string[]; amount: Paisa; bank: string; date: string; reference: string; proofFile: string; idempotencyKey: string }): Payment {
  const me = schoolActor();
  const again = billingState().payments.find((p) => p.idempotencyKey === input.idempotencyKey);
  if (again) return again;
  const invs = schoolInvoices(input.invoiceIds, me.schoolId);
  if (!input.proofFile) throw new ServiceError("Add a photo of the bank slip.");
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new ServiceError("Enter the amount you deposited.");
  if (!input.reference.trim()) throw new ServiceError("Enter the deposit or transfer reference.");
  if (input.date > today()) throw new ServiceError("The deposit date can't be in the future.");
  const payment: Payment = {
    id: nextBillingId("pay"), schoolId: me.schoolId, invoiceIds: invs.map((i) => i.id), allocations: [], unallocated: 0, amount: input.amount, method: "bank-transfer", reference: input.reference.trim(),
    status: "verifying", proofFile: input.proofFile, slip: { bank: input.bank.trim() || settings().bankAccount.bank, date: input.date, reference: input.reference.trim() }, receivedAt: nowIso(), refunded: 0, idempotencyKey: input.idempotencyKey, source: "school",
  };
  upsertPayment(payment);
  tellPlatform(`Bank slip to check: ${money(input.amount)}`, `${nameOf(me.schoolId)} · ${invs.map((i) => i.number).join(", ")}`, me.schoolId);
  audit(me, "bank-slip-uploaded", `${nameOf(me.schoolId)}: bank slip for ${money(input.amount)} (${input.reference.trim()})`, [me.schoolId, payment.id]);
  return payment;
}

/* ── API ──────────────────────────────────────────────────────────────── */

export interface InvoiceFilter {
  status?: InvoiceStatus | "all";
  schoolId?: string;
}

export const ledgerService = {
  invoices: () => {
    actor("platform.billing.view");
    ensureBillingAutomation();
    return { rows: [...billingState().invoices].sort((a, b) => (b.issueDate.localeCompare(a.issueDate) || (b.seq ?? 1e9) - (a.seq ?? 1e9))).map(rowOf), kpis: invoiceKpis() };
  },
  invoice: (id: string) => {
    actor("platform.billing.view");
    ensureBillingAutomation();
    return invoiceDetail(id);
  },
  payments: () => {
    actor("platform.billing.view");
    ensureBillingAutomation();
    return { rows: [...billingState().payments].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).map(paymentRow), kpis: paymentKpis() };
  },
  statement: (schoolId: string) => (actor("platform.billing.view"), statement(schoolId)),
  openInvoices: (schoolId: string) => billingState().invoices.filter((i) => i.schoolId === schoolId && i.balance > 0),
  saveDraft: (id: string | null, input: DraftInput) => saveDraft(id, input, false),
  createAndIssue: (input: DraftInput) => saveDraft(null, input, true),
  issueDraft: (id: string) => issue(requireInvoice(id), actor("platform.invoices.manage")),
  deleteDraft,
  send: sendInvoice,
  void: voidInvoice,
  creditNote,
  recordPayment,
  verifyPayment,
  rejectPayment,
  refundPayment,
  reallocate,
  /** The school's own page. */
  school: schoolBilling,
  requestUpgrade,
  schoolUpgradePreview,
  schoolUpgrade,
  schoolBuyAddOn,
  startGatewayPayment,
  confirmGatewayPayment,
  submitBankSlip,
  /** Dev and tests. */
  runAutomation: runBillingAutomation,
};

export type { DraftInput };
