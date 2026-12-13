/**
 * Billing ledger seed: invoices, credit notes and payments for the previous
 * and current fiscal year (2081/82 and 2082/83). Renewals come from each
 * subscription's periods; a dozen hand-made rows add the cases the screens
 * need (partial, void, credit note, bank slips to verify, failed, refunded).
 * Numbers are given in issue-date order, so each year's sequence has no gaps.
 */
import { addDays, addMonths, periodEndFor } from "@/lib/billing/dates";
import { addOnLines, buildInvoice, renewalLines, settle, type LineInput } from "@/lib/billing/invoicing";
import { billingFiscalYear } from "@/lib/billing/numbering";
import { quote } from "@/lib/billing/pricing";
import { rs } from "@/lib/finance/money";
import type { Paisa } from "@/types/finance";
import type { BillTo, BillingCustomer, CreditNote, Invoice, InvoiceType, Payment, PaymentMethod, Refund, Subscription } from "@/types/billing";
import {
  BILLING_TODAY, DEFAULT_BILLING_SETTINGS, PREVIOUS_FISCAL_YEAR, SEED_ADD_ONS, SEED_CUSTOMERS, SEED_EXTRA_STUDENT, SEED_ROWS, SEED_SUBSCRIPTIONS, seedPlanOf,
} from "@/mocks/billing";

const slug = (name: string) => name.toLowerCase().replace(/^shree /, "").split(" ")[0].replace(/[^a-z]/g, "");

/** Who an invoice is addressed to, from the billing customer. */
export function billToFor(c: Pick<BillingCustomer, "schoolId" | "name" | "district" | "contactName" | "contactPhone">, index = 0): BillTo {
  return {
    schoolName: c.name,
    address: `${c.district || "Kathmandu"}, Nepal`,
    ...(index % 3 !== 2 && { panVat: String(301_000_000 + ((index * 7_919) % 600_000)) }),
    contactName: c.contactName,
    email: `accounts@${slug(c.name) || "school"}.edu.np`,
    phone: c.contactPhone,
  };
}

const ONLINE: PaymentMethod[] = ["esewa", "khalti", "fonepay", "connectips"];
const METHODS: PaymentMethod[] = ["esewa", "bank-transfer", "khalti", "connectips", "fonepay", "esewa", "cheque", "bank-transfer", "khalti", "cash"];
const BY = "Platform Owner";

type Plan = "paid" | "unpaid" | "partial" | "slip" | "void" | "draft" | "credit" | "failed-then-paid" | "duplicate-refunded" | "failed";

interface Row {
  sub: Subscription;
  type: InvoiceType;
  issue: string;
  due: string;
  periodStart?: string;
  periodEnd?: string;
  lines: LineInput[];
  discount: Paisa;
  notes?: string;
  plan: Plan;
  /** For partial payments and credit notes. */
  amount?: Paisa;
  reason?: string;
}

function renewalRow(sub: Subscription, start: string, plan: Plan): Row {
  const r = SEED_ROWS.find((x) => x.id === sub.schoolId)!;
  const addOns = sub.addOns.map((a) => ({ addOn: SEED_ADD_ONS.find((x) => x.id === a.addOnId)!, qty: a.qty }));
  const q = quote({ plan: seedPlanOf(r.plan), cycle: sub.cycle, students: r.students, addOns, discount: sub.discount, priceOverride: sub.priceOverride, extraStudentPrice: SEED_EXTRA_STUDENT });
  const end = periodEndFor(start, sub.cycle);
  const first = start === sub.startedAt.slice(0, 10);
  const { lines, discount } = renewalLines(q, { includeOneTime: first, period: `${start} to ${end}` });
  const lead = sub.cycle === "yearly" ? DEFAULT_BILLING_SETTINGS.renewalLeadDays : 5;
  return { sub, type: "subscription", issue: addDays(start, -lead), due: start, periodStart: start, periodEnd: end, lines, discount, plan };
}

function rows(): Row[] {
  const out: Row[] = [];
  const sub = (schoolId: string) => SEED_SUBSCRIPTIONS.find((s) => s.schoolId === schoolId)!;
  for (const s of SEED_SUBSCRIPTIONS) {
    if (s.status === "trial") continue;
    if (s.cycle === "monthly") {
      // The last 12 months (Bagmati) or since it started (Bhanubhakta).
      for (let start = addMonths(s.currentPeriodStart, -11); start <= s.currentPeriodStart; start = addMonths(start, 1)) {
        if (start < s.startedAt.slice(0, 10)) continue;
        const failed = s.schoolId === "sch_bagmati" && start === addMonths(s.currentPeriodStart, -2);
        out.push(renewalRow(s, start, failed ? "failed-then-paid" : "paid"));
      }
      continue;
    }
    // The period before the current one, and the current one.
    for (const start of [addMonths(s.currentPeriodStart, -12), s.currentPeriodStart]) {
      if (start < s.startedAt.slice(0, 10)) continue;
      if (addDays(start, -15) < PREVIOUS_FISCAL_YEAR.from) continue;
      out.push(renewalRow(s, start, s.schoolId === "sch_shivapuri" && start === s.currentPeriodStart ? "duplicate-refunded" : "paid"));
    }
    if (s.dueSince && s.status !== "cancelled") {
      const plan: Plan = s.schoolId === "sch_lumbini" ? "slip" : s.schoolId === "sch_kanchenjunga" ? "failed" : "unpaid";
      out.push(renewalRow(s, s.dueSince, plan));
    }
  }

  const addOn = (id: string, qty = 1) => addOnLines([{ addOn: SEED_ADD_ONS.find((a) => a.id === id)!, qty }]);
  const custom = (description: string, rupees: number, taxable = true): LineInput => ({ description, qty: 1, unitPrice: rs(rupees), taxable });
  const extra = (schoolId: string, type: InvoiceType, issue: string, lines: LineInput[], plan: Plan, more: Partial<Row> = {}): Row => ({ sub: sub(schoolId), type, issue, due: addDays(issue, 7), lines, discount: 0, plan, ...more });

  out.push(
    extra("sch_saraswati", "setup", "2025-07-21", addOn("addon-onboarding"), "paid"),
    extra("sch_pathibhara", "setup", "2025-08-02", addOn("addon-onboarding"), "paid"),
    extra("sch_karnali", "setup", "2025-10-11", addOn("addon-onboarding"), "partial", { amount: rs(6_000), due: "2025-12-05", notes: "Paying in two parts, as agreed." }),
    extra("sch_narayani", "add-on", "2025-10-02", addOn("addon-sms-10k", 2), "paid"),
    extra("sch_phewa", "add-on", "2025-08-20", addOn("addon-sms-10k", 3), "void", { reason: "Wrong quantity: the school asked for one pack." }),
    extra("sch_phewa", "add-on", "2025-08-21", addOn("addon-sms-10k"), "paid"),
    extra("sch_janapriya", "manual", "2025-09-15", [custom("Custom report: board exam results by district", 15_000), custom("Data entry help (2 days)", 4_000)], "paid"),
    extra("sch_gyanodaya", "manual", "2025-10-20", [custom("Teacher training workshop (1 day)", 8_000)], "credit", { amount: rs(2_000), reason: "Half-day session only: Rs 2,000 credited." }),
    extra("sch_tilottama", "add-on", "2024-12-02", addOn("addon-sms-10k"), "paid"),
    extra("sch_himalayan", "add-on", "2025-02-10", addOn("addon-sms-10k"), "paid"),
    extra(SEED_SUBSCRIPTIONS[0].schoolId, "add-on", "2025-11-21", addOn("addon-sms-10k"), "slip", { due: "2025-11-30" }),
    extra("sch_janapriya", "add-on", "2025-01-14", addOn("addon-sms-10k"), "paid"),
    extra("sch_lumbini", "add-on", "2025-03-03", addOn("addon-sms-10k"), "paid"),
    extra("sch_bagmati", "add-on", "2025-05-19", addOn("addon-sms-10k"), "paid"),
    extra("sch_shivapuri", "add-on", "2025-09-08", addOn("addon-sms-10k", 2), "paid"),
    extra("sch_bhanubhakta", "add-on", "2025-10-28", addOn("addon-sms-10k"), "paid"),
    extra("sch_makalu", "setup", "2025-11-25", addOn("addon-onboarding"), "draft", { notes: "Training booked for December." }),
  );
  return out;
}

function build(): { invoices: Invoice[]; payments: Payment[]; creditNotes: CreditNote[]; refunds: Refund[] } {
  const all = rows().sort((a, b) => a.issue.localeCompare(b.issue));
  const invoices: Invoice[] = [];
  const payments: Payment[] = [];
  const creditNotes: CreditNote[] = [];
  const refunds: Refund[] = [];
  const counters = new Map<number, number>();
  let p = 0;
  const pay = (inv: Invoice, amount: Paisa, at: string, status: Payment["status"], extra: Partial<Payment> = {}): Payment => {
    p++;
    const method = extra.method ?? METHODS[p % METHODS.length];
    const online = ONLINE.includes(method);
    const payment: Payment = {
      id: `pay-${String(p).padStart(4, "0")}`, schoolId: inv.schoolId, invoiceIds: [inv.id], allocations: status === "succeeded" ? [{ invoiceId: inv.id, amount }] : [], unallocated: 0,
      amount, method, reference: online ? `${method.toUpperCase().slice(0, 3)}-${(870_000 + p * 4_271).toString(36).toUpperCase()}` : method === "cheque" ? `CHQ ${4_100_200 + p}` : method === "cash" ? `Cash ${p}` : `NB${(20_251_100 + p * 13).toString()}`,
      ...(online && { gatewayTxnId: `${method === "esewa" ? "0007" : method === "khalti" ? "KHL" : method === "fonepay" ? "FP" : "CIPS"}${(9_900_000 + p * 7_213).toString()}` }),
      status, receivedAt: `${at}T${String(9 + (p % 8)).padStart(2, "0")}:${String((p * 7) % 60).padStart(2, "0")}:00`,
      ...(status === "succeeded" && { verifiedBy: online ? "Gateway" : BY }), refunded: 0, idempotencyKey: `seed-${p}`, source: online ? "school" : BY, ...extra,
    };
    payments.push(payment);
    return payment;
  };

  all.forEach((row, i) => {
    const customer = SEED_CUSTOMERS.find((c) => c.schoolId === row.sub.schoolId)!;
    const id = `inv-${String(i + 1).padStart(4, "0")}`;
    let inv = buildInvoice({
      id, schoolId: row.sub.schoolId, subscriptionId: row.sub.id, type: row.type, issueDate: row.issue, dueDate: row.due, periodStart: row.periodStart, periodEnd: row.periodEnd,
      lines: row.lines, discount: row.discount, billTo: billToFor(customer, SEED_CUSTOMERS.indexOf(customer)), notes: row.notes, at: `${row.issue}T09:00:00`, by: "Billing automation",
    });
    if (row.plan === "draft") {
      invoices.push(inv);
      return;
    }
    const fy = billingFiscalYear(row.issue);
    const seq = (counters.get(fy) ?? 0) + 1;
    counters.set(fy, seq);
    inv = { ...inv, number: `SOS-${fy}-${String(seq).padStart(5, "0")}`, fiscalYear: fy, seq, status: "issued", events: [...inv.events, { at: `${row.issue}T09:00:00`, type: "issued", text: "Issued", by: "Billing automation" }, { at: `${row.issue}T09:01:00`, type: "sent", text: `Sent to ${inv.billTo.email}`, by: "Billing automation" }] };
    inv = settle(inv, BILLING_TODAY);
    const paidOn = addDays(row.due, -((i % 6) + 1));
    const paidIn = (amount: Paisa, at: string, extra: Partial<Payment> = {}) => {
      const payment = pay(inv, amount, at, "succeeded", extra);
      inv = settle({ ...inv, amountPaid: inv.amountPaid + amount, events: [...inv.events, { at: payment.receivedAt, type: "payment", text: `Rs ${(amount / 100).toLocaleString("en-IN")} received (${payment.method})`, by: payment.verifiedBy ?? BY }] }, BILLING_TODAY);
      return payment;
    };
    switch (row.plan) {
      case "paid":
        paidIn(inv.total, paidOn < row.issue ? row.issue : paidOn);
        break;
      case "partial":
        paidIn(row.amount!, addDays(row.issue, 3), { method: "bank-transfer" });
        break;
      case "failed-then-paid":
        pay(inv, inv.total, paidOn, "failed", { method: "esewa", failureReason: "Cancelled at eSewa by the payer.", allocations: [] });
        paidIn(inv.total, addDays(paidOn, 1), { method: "khalti" });
        break;
      case "failed":
        pay(inv, inv.total, addDays(row.due, 2), "failed", { method: "fonepay", failureReason: "QR expired before payment." });
        break;
      case "duplicate-refunded": {
        paidIn(inv.total, paidOn, { method: "connectips" });
        const dup = pay(inv, inv.total, paidOn, "refunded", { method: "connectips", refunded: inv.total, allocations: [], unallocated: 0 });
        refunds.push({ id: "ref-0001", paymentId: dup.id, schoolId: inv.schoolId, at: `${addDays(paidOn, 2)}T11:00:00`, amount: inv.total, reason: "Paid twice by mistake: the second payment was returned.", status: "succeeded", by: BY });
        break;
      }
      case "slip":
        pay(inv, inv.balance, addDays(BILLING_TODAY, -1), "verifying", { method: "bank-transfer", source: "school", proofFile: "bank-slip.jpg", slip: { bank: "Nabil Bank", date: addDays(BILLING_TODAY, -1), reference: `DEP-${String(i * 97 + 3_001)}` }, verifiedBy: undefined });
        break;
      case "credit": {
        const fyc = billingFiscalYear(row.issue);
        creditNotes.push({ id: "cn-0001", number: `CN-${fyc}-00001`, invoiceId: inv.id, schoolId: inv.schoolId, issueDate: addDays(row.issue, 2), amount: row.amount!, reason: row.reason!, by: BY });
        inv = settle({ ...inv, credited: row.amount!, events: [...inv.events, { at: `${addDays(row.issue, 2)}T10:00:00`, type: "credit-note", text: `Credit note CN-${fyc}-00001: Rs ${(row.amount! / 100).toLocaleString("en-IN")}`, by: BY }] }, BILLING_TODAY);
        paidIn(inv.balance, addDays(row.issue, 5), { method: "esewa" });
        break;
      }
      case "void":
        inv = { ...inv, status: "void", balance: 0, voidReason: row.reason, pdfVersion: 2, events: [...inv.events, { at: `${addDays(row.issue, 1)}T10:00:00`, type: "void", text: `Void: ${row.reason}`, by: BY }] };
        break;
      case "unpaid":
        break;
    }
    invoices.push(inv);
  });
  return { invoices, payments, creditNotes, refunds };
}

const ledger = build();
export const SEED_INVOICES = ledger.invoices;
export const SEED_PAYMENTS = ledger.payments;
export const SEED_CREDIT_NOTES = ledger.creditNotes;
export const SEED_REFUNDS = ledger.refunds;
