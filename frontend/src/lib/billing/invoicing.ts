/**
 * Invoices from what a school owes: a renewal (plan + extra students +
 * recurring add-ons − discount), a plan change (proration), one-time add-ons
 * or setup, or lines typed by hand. VAT is charged on taxable lines only,
 * after the discount, and everything is rounded to the paisa. Pure.
 */
import type { Paisa } from "@/types/finance";
import type { AddOn, BillTo, Invoice, InvoiceLine, InvoiceStatus, InvoiceType } from "@/types/billing";
import { amountInWords } from "@/lib/finance/money";
import { DEFAULT_VAT_RATE, roundPaisa, vatOn, type Quote } from "@/lib/billing/pricing";
import type { ProrationPreview } from "@/lib/billing/proration";

export { amountInWords };

export type LineInput = Omit<InvoiceLine, "id" | "amount"> & { amount?: Paisa };

export interface InvoiceTotals {
  subtotal: Paisa;
  discount: Paisa;
  taxableAmount: Paisa;
  vatAmount: Paisa;
  total: Paisa;
}

/** Subtotal, discount, the taxable part, VAT and total. The discount is shared between taxable and non-taxable lines by value. */
export function invoiceTotals(lines: Pick<InvoiceLine, "amount" | "taxable">[], discount: Paisa = 0, vatRate = DEFAULT_VAT_RATE): InvoiceTotals {
  const subtotal = lines.reduce((n, l) => n + l.amount, 0);
  const taxableBase = lines.filter((l) => l.taxable).reduce((n, l) => n + l.amount, 0);
  const off = Math.max(0, Math.min(discount, Math.max(0, subtotal)));
  const taxableOff = subtotal > 0 ? roundPaisa((off * taxableBase) / subtotal) : 0;
  const taxableAmount = Math.max(0, taxableBase - taxableOff);
  const vatAmount = vatOn(taxableAmount, vatRate);
  return { subtotal, discount: off, taxableAmount, vatAmount, total: subtotal - off + vatAmount };
}

/** What is still owed. Drafts and void invoices owe nothing. */
export const balanceOf = (inv: Pick<Invoice, "status" | "total" | "amountPaid" | "credited">): Paisa =>
  inv.status === "draft" || inv.status === "void" ? 0 : Math.max(0, inv.total - inv.amountPaid - inv.credited);

/** The status the money and dates say (a draft or void invoice stays as it is). */
export function invoiceStatusOn(inv: Pick<Invoice, "status" | "total" | "amountPaid" | "credited" | "dueDate">, today: string): InvoiceStatus {
  if (inv.status === "draft" || inv.status === "void") return inv.status;
  const balance = Math.max(0, inv.total - inv.amountPaid - inv.credited);
  if (balance === 0) return "paid";
  if (today > inv.dueDate) return "overdue";
  return inv.amountPaid + inv.credited > 0 ? "partially-paid" : "issued";
}

/** Recomputes totals, balance and status after lines or money change. */
export function settle(inv: Invoice, today: string): Invoice {
  const t = invoiceTotals(inv.lines, inv.discount, inv.vatRate);
  const next = { ...inv, ...t };
  const status = invoiceStatusOn(next, today);
  return { ...next, status, balance: balanceOf({ ...next, status }) };
}

export interface BuildInput {
  id: string;
  schoolId: string;
  subscriptionId?: string;
  type: InvoiceType;
  issueDate: string;
  dueDate: string;
  periodStart?: string;
  periodEnd?: string;
  lines: LineInput[];
  discount?: Paisa;
  vatRate?: number;
  billTo: BillTo;
  notes?: string;
  at: string;
  by: string;
}

/** A draft: no number yet (it gets one when issued). */
export function buildInvoice(input: BuildInput): Invoice {
  const lines: InvoiceLine[] = input.lines.map((l, i) => ({ id: `${input.id}-${i + 1}`, description: l.description, qty: l.qty, unitPrice: l.unitPrice, amount: l.amount ?? roundPaisa(l.qty * l.unitPrice), taxable: l.taxable }));
  const vatRate = input.vatRate ?? DEFAULT_VAT_RATE;
  const t = invoiceTotals(lines, input.discount ?? 0, vatRate);
  return {
    id: input.id, number: "", schoolId: input.schoolId, subscriptionId: input.subscriptionId, type: input.type,
    issueDate: input.issueDate, dueDate: input.dueDate, periodStart: input.periodStart, periodEnd: input.periodEnd,
    lines, ...t, vatRate, amountPaid: 0, credited: 0, balance: 0, status: "draft", billTo: input.billTo, notes: input.notes ?? "", pdfVersion: 1,
    events: [{ at: input.at, type: "created", text: "Draft created", by: input.by }],
  };
}

/** Renewal lines from a quote; the quote's discount becomes the invoice discount. One-time charges only on a first invoice. */
export function renewalLines(q: Quote, opts: { includeOneTime?: boolean; period?: string } = {}): { lines: LineInput[]; discount: Paisa } {
  const lines: LineInput[] = q.lines
    .filter((l) => l.kind !== "discount" && (opts.includeOneTime || l.kind !== "one-time"))
    .map((l) => ({ description: l.kind === "plan" && opts.period ? `${l.label} (${opts.period})` : l.label, qty: 1, unitPrice: l.amount, amount: l.amount, taxable: true }));
  return { lines, discount: q.discount };
}

/** Lines for a plan change: the credit for unused days and the new charge. */
export function prorationLines(p: ProrationPreview): LineInput[] {
  return p.lines.map((l) => ({ description: l.label, qty: 1, unitPrice: l.amount, amount: l.amount, taxable: true }));
}

/** Lines for one-time items (SMS packs, onboarding, a recurring add-on's first year). */
export function addOnLines(items: { addOn: AddOn; qty: number }[]): LineInput[] {
  return items.flatMap(({ addOn, qty }) => {
    const out: LineInput[] = [{ description: `${addOn.name}${addOn.unit && addOn.unit !== "school" ? ` (${addOn.unit})` : ""}`, qty, unitPrice: addOn.price, taxable: true }];
    if (addOn.setupPrice) out.push({ description: `${addOn.name}: setup`, qty, unitPrice: addOn.setupPrice, taxable: true });
    return out;
  });
}

export const INVOICE_TYPE_LABEL: Record<InvoiceType, string> = { subscription: "Subscription", "add-on": "Add-on", setup: "Setup", manual: "Manual", proration: "Plan change" };
