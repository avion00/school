/** Labels, tones and icons shared by the finance pages. */
import {
  BookOpen,
  Bus,
  FileText,
  GraduationCap,
  Hotel,
  Laptop2,
  PartyPopper,
  Plug,
  Receipt,
  Trophy,
  Users,
  Wrench,
  Monitor,
  PencilRuler,
  Fuel,
  type LucideIcon,
} from "lucide-react";

import type { ChipTone, FinanceChipTone } from "@/components/ui/StatusChip";
import { ROLE_LABEL } from "@/lib/finance/approvals";
import { formatShortDateTime } from "@/lib/finance/calendar";
import type {
  ApprovalRequest,
  AuditAction,
  ExpenseCategoryId,
  ExpenseStatus,
  FeeFrequency,
  FeeIconKey,
  InvoiceRow,
  MatchReason,
  PaymentMethodId,
  ReceiptStatus,
} from "@/types/finance";

export const METHOD_IDS: PaymentMethodId[] = ["cash", "esewa", "khalti", "fonepay", "connectips", "bank", "cheque"];

/** Status is always shown as words; the colour only reinforces it. */
export const RECEIPT_STATUS: Record<ReceiptStatus, { label: string; tone: FinanceChipTone }> = {
  paid: { label: "Paid", tone: "fin-paid" },
  partial: { label: "Partial", tone: "fin-partial" },
  void: { label: "Void", tone: "fin-void" },
  "void-pending": { label: "Void pending", tone: "fin-pending" },
  refunded: { label: "Refunded", tone: "fin-partial" },
  "refund-pending": { label: "Refund pending", tone: "fin-pending" },
};

export const INVOICE_STATUS: Record<InvoiceRow["status"], { label: string; tone: FinanceChipTone }> = {
  paid: { label: "Paid", tone: "fin-paid" },
  partial: { label: "Partial", tone: "fin-partial" },
  due: { label: "Due", tone: "fin-due" },
  overdue: { label: "Overdue", tone: "fin-overdue" },
};

export const REQUEST_STATUS: Record<"pending" | "approved" | "rejected", { label: string; tone: FinanceChipTone }> = {
  pending: { label: "Pending approval", tone: "fin-pending" },
  approved: { label: "Approved", tone: "fin-paid" },
  rejected: { label: "Rejected", tone: "fin-overdue" },
};

export const EXPENSE_STATUS: Record<ExpenseStatus, { label: string; tone: FinanceChipTone }> = {
  approved: { label: "Approved", tone: "fin-paid" },
  pending: { label: "Pending", tone: "fin-pending" },
  draft: { label: "Draft", tone: "fin-due" },
  rejected: { label: "Rejected", tone: "fin-overdue" },
};

export const FREQUENCY_LABEL: Record<FeeFrequency, string> = { monthly: "Monthly", term: "Per term", yearly: "Yearly", "one-time": "One-time" };

export const FEE_ICON: Record<FeeIconKey, { icon: LucideIcon; tone: ChipTone }> = {
  tuition: { icon: GraduationCap, tone: "brand" },
  admission: { icon: Trophy, tone: "orange" },
  exam: { icon: FileText, tone: "violet" },
  transport: { icon: Bus, tone: "info" },
  computer: { icon: Laptop2, tone: "success" },
  library: { icon: BookOpen, tone: "violet" },
  sports: { icon: PartyPopper, tone: "orange" },
  hostel: { icon: Hotel, tone: "info" },
  other: { icon: Receipt, tone: "neutral" },
};

export const EXPENSE_CATEGORY: Record<ExpenseCategoryId, { label: string; icon: LucideIcon; tone: ChipTone }> = {
  salaries: { label: "Salaries", icon: Users, tone: "brand" },
  utilities: { label: "Utilities", icon: Plug, tone: "info" },
  maintenance: { label: "Maintenance", icon: Wrench, tone: "warning" },
  stationery: { label: "Stationery", icon: PencilRuler, tone: "violet" },
  transport: { label: "Transport", icon: Fuel, tone: "orange" },
  events: { label: "Events", icon: PartyPopper, tone: "success" },
  equipment: { label: "Equipment", icon: Monitor, tone: "neutral" },
};

export const MATCH_REASON: Record<MatchReason, { label: string; tone: ChipTone }> = {
  reference: { label: "Reference = invoice no.", tone: "success" },
  "amount-phone": { label: "Amount + parent phone", tone: "success" },
  "amount-differs": { label: "Amount differs", tone: "warning" },
  multiple: { label: "Multiple possible", tone: "info" },
  "phone-only": { label: "Parent phone only", tone: "warning" },
  "amount-only": { label: "Amount only", tone: "warning" },
  none: { label: "No match", tone: "danger" },
  manual: { label: "Chosen by hand", tone: "neutral" },
};

export const AUDIT_ACTION: Record<AuditAction, { label: string; tone: ChipTone }> = {
  created: { label: "Created", tone: "success" },
  voided: { label: "Voided", tone: "danger" },
  refunded: { label: "Refunded", tone: "warning" },
  waived: { label: "Waived", tone: "info" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  "rule-changed": { label: "Rule changed", tone: "violet" },
  requested: { label: "Requested", tone: "orange" },
  generated: { label: "Generated", tone: "brand" },
  closed: { label: "Closed", tone: "neutral" },
  reminded: { label: "Reminded", tone: "info" },
  matched: { label: "Matched", tone: "success" },
  updated: { label: "Updated", tone: "neutral" },
};

/** "Anita K. (Cashier) · 25 Nov, 3:40 PM" */
export const requestedBy = (r: ApprovalRequest) => `${r.requestedBy.name} (${ROLE_LABEL[r.requestedBy.role]}) · ${formatShortDateTime(r.requestedAt)}`;

/** Page links with their filters, so every card, row and quick action lands in the right place. */
export const financePaths = {
  hub: "/finance",
  structure: "/finance/structure",
  assign: (tab: "class" | "student" | "concessions" = "class") => (tab === "class" ? "/finance/assign" : `/finance/assign?tab=${tab}`),
  collect: (studentId?: string) => (studentId ? `/finance/collect?student=${studentId}` : "/finance/collect"),
  payments: (tab: "receipts" | "invoices" | "refunds" | "voided" = "receipts", id?: string) => {
    const query = new URLSearchParams();
    if (tab !== "receipts") query.set("tab", tab);
    if (id) query.set("id", id);
    const text = query.toString();
    return text ? `/finance/payments?${text}` : "/finance/payments";
  },
  dues: (aging?: string) => (aging ? `/finance/dues?aging=${encodeURIComponent(aging)}` : "/finance/dues"),
  reconciliation: (tab: "matched" | "review" | "unmatched" = "review") => `/finance/reconciliation?tab=${tab}`,
  expenses: (status?: "pending" | "draft") => (status ? `/finance/expenses?status=${status}` : "/finance/expenses"),
  reports: "/finance/reports",
  settings: (section?: string) => (section ? `/finance/settings?section=${section}` : "/finance/settings"),
};
