/** Invoices and payments: words and tones. */
import type { StatusChipTone } from "@/components/ui/StatusChip";
import { INVOICE_TYPE_LABEL } from "@/lib/billing/invoicing";
import type { InvoiceStatus, InvoiceType, PaymentMethod, PaymentStatus } from "@/types/billing";
import type { PaymentMethodId } from "@/types/finance";

export { INVOICE_TYPE_LABEL };
export { METHOD_LABEL } from "@/services/platform/billingLedger";

export const INVOICE_STATUS: Record<InvoiceStatus, { label: string; tone: StatusChipTone }> = {
  draft: { label: "Draft", tone: "neutral" },
  issued: { label: "Issued", tone: "fin-pending" },
  "partially-paid": { label: "Partially paid", tone: "fin-partial" },
  paid: { label: "Paid", tone: "fin-paid" },
  overdue: { label: "Overdue", tone: "fin-overdue" },
  void: { label: "Void", tone: "fin-void" },
};

export const INVOICE_STATUSES: InvoiceStatus[] = ["draft", "issued", "partially-paid", "paid", "overdue", "void"];

export const INVOICE_TYPE_TONE: Record<InvoiceType, StatusChipTone> = {
  subscription: "brand",
  proration: "violet",
  "add-on": "info",
  setup: "orange",
  manual: "neutral",
};

export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: StatusChipTone }> = {
  pending: { label: "Pending", tone: "fin-pending" },
  verifying: { label: "To verify", tone: "warning" },
  succeeded: { label: "Succeeded", tone: "fin-paid" },
  failed: { label: "Failed", tone: "danger" },
  refunded: { label: "Refunded", tone: "fin-void" },
  "partially-refunded": { label: "Part refunded", tone: "fin-partial" },
};

/** Billing methods drawn with the Finance method chips (same colour dots). */
export const METHOD_CHIP: Partial<Record<PaymentMethod, PaymentMethodId>> = {
  esewa: "esewa",
  khalti: "khalti",
  fonepay: "fonepay",
  connectips: "connectips",
  "bank-transfer": "bank",
  cheque: "cheque",
  cash: "cash",
};

export const ledgerPaths = {
  invoices: (query = "") => `/platform/billing/invoices${query ? `?${query}` : ""}`,
  invoice: (id: string) => `/platform/billing/invoices/${id}`,
  payments: (query = "") => `/platform/billing/payments${query ? `?${query}` : ""}`,
};

/** A fresh key per form open: the same submit twice records one payment. */
export const newIdempotencyKey = () => `idem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
