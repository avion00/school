/**
 * Fees & Finance. Every amount is an integer number of paisa (`Paisa`);
 * format only at display time with `formatMoney` (lib/finance/money).
 * Receipts and invoices are immutable: corrections are voids or adjustments.
 */

/** Integer paisa: Rs 1 = 100. */
import type { AuditEntry as SharedAuditEntry } from "@/types/access";

export type Paisa = number;

/* ── People & roles ───────────────────────────────────────────────────── */

export type FinanceRole = "principal" | "accountant" | "cashier";

export interface FinanceUser {
  id: string;
  name: string;
  role: FinanceRole;
}

export interface FinanceStudent {
  id: string;
  name: string;
  roll: number;
  admissionNo: string;
  classId: string;
  sectionId: string;
  className: string;
  /** "8A" */
  label: string;
  grade: number;
  guardianName: string;
  guardianRelation: "Father" | "Mother" | "Guardian";
  guardianPhone: string;
  photoUrl: string | null;
}

/* ── Structure ────────────────────────────────────────────────────────── */

export type FeeFrequency = "monthly" | "term" | "yearly" | "one-time";
export type FeeIconKey = "tuition" | "admission" | "exam" | "transport" | "computer" | "library" | "sports" | "hostel" | "other";

export interface FeeCategory {
  id: string;
  name: string;
  frequency: FeeFrequency;
  optional: boolean;
  icon: FeeIconKey;
  archived?: boolean;
}

export interface FeeStructure {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  academicYear: string;
  classId: string;
  categoryId: string;
  amount: Paisa;
  /** First billing month it applies to ("2025-12"). Earlier rows stay for history. */
  effectiveFrom: string;
}

export interface BillingCycle {
  /** "2025-12" */
  month: string;
  /** "Dec" */
  label: string;
  /** "Poush" */
  bsLabel: string;
  /** "Term I" on exam fee months. */
  term: string | null;
  status: "done" | "current" | "upcoming";
}

export interface StudentFeeAssignment {
  studentId: string;
  optionalCategoryIds: string[];
}

/* ── Concessions ──────────────────────────────────────────────────────── */

export type ConcessionKind = "staff" | "scholarship" | "sibling" | "custom" | "early";

export interface ConcessionRule {
  id: string;
  kind: ConcessionKind;
  name: string;
  enabled: boolean;
  /** Percent of the eligible lines (0–100). Sibling rules use `tiers`. */
  percent: number;
  scope: "tuition" | "all";
  /** Sibling discount by child number (2nd, 3rd and later). */
  tiers?: { child: number; percent: number }[];
  /** Early payment: paid on or before this day of the month. */
  payByDay?: number;
  /** Custom rules: the class that gets the discount. */
  classId?: string;
}

export type ScholarshipId = "merit" | "need" | "sports";

export interface Scholarship {
  id: ScholarshipId;
  name: string;
  awards: { studentId: string; percent: number }[];
}

/** A discount given to one student by hand (may need approval). */
export interface StudentConcession {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  studentId: string;
  label: string;
  percent: number;
  scope: "tuition" | "all";
  status: "active" | "pending" | "rejected" | "removed";
  approvalId: string | null;
}

/* ── Invoices ─────────────────────────────────────────────────────────── */

export interface InvoiceLine {
  id: string;
  categoryId: string;
  label: string;
  /** Gross, before concession. */
  amount: Paisa;
  concession: Paisa;
  concessionLabel: string | null;
  kind: "fee" | "late-fee";
  /** For a late fee: the overdue line it was charged on. */
  lateFeeFor?: string;
}

export interface Invoice {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  readonly id: string;
  readonly number: string;
  readonly studentId: string;
  /** Billing month ("2025-11"). */
  readonly month: string;
  readonly issueDate: string;
  readonly dueDate: string;
  readonly lines: readonly InvoiceLine[];
  readonly source: "auto" | "manual";
}

/** A correction on an invoice line (never an edit): negative reduces what is owed. */
export interface Adjustment {
  readonly id: string;
  readonly invoiceId: string;
  readonly lineId: string;
  readonly amount: Paisa;
  readonly kind: "waiver" | "discount" | "writeoff";
  readonly reason: string;
  readonly approvalId: string | null;
  readonly at: string;
  readonly by: string;
}

/** One unpaid (part of a) line. */
export interface OpenLine {
  studentId: string;
  invoiceId: string;
  invoiceNumber: string;
  lineId: string;
  categoryId: string;
  label: string;
  month: string;
  dueDate: string;
  /** Gross and concession of the original line. */
  gross: Paisa;
  concession: Paisa;
  /** Still owed. */
  open: Paisa;
  kind: "fee" | "late-fee";
}

/* ── Payments & receipts ──────────────────────────────────────────────── */

export type PaymentMethodId = "cash" | "esewa" | "khalti" | "fonepay" | "connectips" | "bank" | "cheque";

export interface Allocation {
  invoiceId: string;
  lineId: string;
  amount: Paisa;
}

export interface Payment {
  readonly id: string;
  readonly studentId: string;
  readonly method: PaymentMethodId;
  readonly reference: string | null;
  readonly amount: Paisa;
  readonly cashierId: string;
  readonly cashierName: string;
  readonly idempotencyKey: string;
  readonly paidAt: string;
  readonly allocations: readonly Allocation[];
  /** Paid more than was owed: kept as the student's advance. */
  readonly advance: Paisa;
}

export interface ReceiptItem {
  label: string;
  qty: number;
  amount: Paisa;
}

export interface Receipt extends Payment {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  readonly number: string;
  readonly fiscalYear: number;
  readonly studentName: string;
  readonly classLabel: string;
  readonly items: readonly ReceiptItem[];
  readonly concession: Paisa;
  /** Money was still owed on the paid lines afterwards. */
  readonly partial: boolean;
  readonly remarks: string;
  readonly received: Paisa | null;
  readonly change: Paisa | null;
  readonly source: "counter" | "auto";
}

export type ReceiptStatus = "paid" | "partial" | "void" | "void-pending" | "refunded" | "refund-pending";

export interface Void {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  readonly id: string;
  readonly receiptId: string;
  readonly reason: string;
  readonly approvalId: string;
  readonly requestedBy: string;
  readonly approvedBy: string;
  readonly at: string;
}

export interface Refund {
  readonly id: string;
  readonly receiptId: string;
  readonly amount: Paisa;
  readonly reason: string;
  readonly approvalId: string;
  readonly requestedBy: string;
  readonly requestedAt: string;
}

/* ── Dues ─────────────────────────────────────────────────────────────── */

export type AgingBucketId = "0-15" | "16-30" | "31-60" | "60+";

export interface LateFeeRule {
  enabled: boolean;
  percent: number;
  afterDays: number;
  /** Day of the month the preview is applied. */
  applyDay: number;
}

export type ReminderChannel = "app" | "sms" | "call";

export interface ReminderRule {
  id: string;
  /** Days relative to the due date (negative = before). */
  offsetDays: number;
  label: string;
  channels: ReminderChannel[];
  /** What else happens at this step. */
  note: string;
  enabled: boolean;
}

export interface ReminderLog {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  studentId: string;
  at: string;
  channel: "sms" | "app";
  status: "delivered" | "failed";
  source: "auto" | "manual";
}

export interface PaymentPlan {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  studentId: string;
  total: Paisa;
  instalments: { dueDate: string; amount: Paisa }[];
  createdAt: string;
  createdBy: string;
}

export interface PaymentPromise {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  studentId: string;
  date: string;
  amount: Paisa;
  note: string;
}

/* ── Reconciliation ───────────────────────────────────────────────────── */

export type GatewayId = "esewa" | "khalti" | "fonepay" | "connectips";

export interface GatewayTransaction {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  method: PaymentMethodId;
  at: string;
  payerName: string;
  reference: string;
  amount: Paisa;
  phone: string;
}

export interface BankStatementRow {
  rowNo: number;
  date: string;
  description: string;
  reference: string;
  amount: Paisa;
  phone: string;
}

export type MatchStatus = "auto" | "confirmed" | "review" | "unmatched";
export type MatchReason = "reference" | "amount-phone" | "amount-differs" | "multiple" | "phone-only" | "amount-only" | "none" | "manual";

export interface MatchCandidate {
  studentId: string;
  invoiceId: string;
  invoiceNumber: string;
  open: Paisa;
}

export interface Match {
  txnId: string;
  status: MatchStatus;
  reason: MatchReason;
  studentId: string | null;
  invoiceId: string | null;
  candidates: MatchCandidate[];
  receiptId: string | null;
}

export interface BankStatementSummary {
  fileName: string;
  rows: number;
  matched: number;
  review: number;
  unmatched: number;
  uploadedAt: string;
}

export interface CashClosing {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  readonly id: string;
  /** YYYY-MM-DD */
  readonly date: string;
  readonly expected: Paisa;
  readonly counted: Paisa;
  readonly difference: Paisa;
  readonly closedBy: string;
  readonly closedAt: string;
  readonly note: string;
}

/* ── Expenses ─────────────────────────────────────────────────────────── */

export type ExpenseCategoryId = "salaries" | "utilities" | "maintenance" | "stationery" | "transport" | "events" | "equipment";
export type ExpenseStatus = "draft" | "pending" | "approved" | "rejected";

export interface Attachment {
  name: string;
  size: number;
  url: string | null;
}

export interface Expense {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  date: string;
  categoryId: ExpenseCategoryId;
  description: string;
  vendor: string;
  amount: Paisa;
  method: PaymentMethodId;
  attachment: Attachment | null;
  status: ExpenseStatus;
  createdBy: FinanceUser;
  approvalId: string | null;
  recurringId: string | null;
}

export interface Budget {
  categoryId: ExpenseCategoryId;
  amount: Paisa;
}

export interface RecurringExpense {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  categoryId: ExpenseCategoryId;
  vendor: string;
  amount: Paisa;
  method: PaymentMethodId;
  nextDate: string;
  active: boolean;
  /** The draft waiting for review, once automation created it. */
  draftId: string | null;
}

/* ── Approvals & audit ────────────────────────────────────────────────── */

export type ApprovalKind = "refund" | "discount" | "void" | "expense" | "waiver";

export interface ApprovalRequest {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  kind: ApprovalKind;
  title: string;
  detail: string;
  amount: Paisa;
  /** The record it is about (receipt, concession, expense, invoice line). */
  targetId: string;
  reason: string;
  requestedBy: FinanceUser;
  requestedAt: string;
  status: "pending" | "approved" | "rejected";
  decidedBy: FinanceUser | null;
  decidedAt: string | null;
}

export type AuditAction = "created" | "voided" | "refunded" | "waived" | "approved" | "rejected" | "rule-changed" | "requested" | "generated" | "closed" | "reminded" | "matched" | "updated";
export type AuditArea = "payments" | "rules" | "approvals" | "billing" | "expenses";

/** The shared audit entry (services/auditService), narrowed to Finance's areas and actions. */
export type AuditEntry = SharedAuditEntry<AuditAction> & { readonly area: AuditArea };

/* ── Settings ─────────────────────────────────────────────────────────── */

export type ApprovalRuleKind = "refund" | "discount" | "void" | "expense";

export interface ApprovalRule {
  kind: ApprovalRuleKind;
  enabled: boolean;
  /** Amounts above this need approval (0 = always). */
  threshold: Paisa;
  approver: "principal" | "accountant";
}

export interface FinanceSettings {
  general: { counterName: string; billingDay: number; dueDay: number; autoSendReceipt: boolean };
  paymentMethods: Record<PaymentMethodId, boolean>;
  lateFee: LateFeeRule;
  reminders: ReminderRule[];
  approvals: ApprovalRule[];
  receiptFormat: string;
  invoiceFormat: string;
  /** Fiscal year starts Shrawan 1 (about 17 July). */
}

export type SettingsSection = "general" | "methods" | "late-fees" | "reminders" | "approvals" | "receipts" | "audit";

/* ── Reports ──────────────────────────────────────────────────────────── */

export type FinanceReportType = "collection" | "dues-aging" | "class-wise" | "income-expense" | "cashier" | "concessions" | "day-book" | "expense-category";
export type ReportFormat = "pdf" | "excel" | "csv";

export interface FinanceReportConfig {
  type: FinanceReportType;
  from: string;
  to: string;
  classId: string;
  method: PaymentMethodId | "all";
  format: ReportFormat;
}

export interface FinanceReportData {
  config: FinanceReportConfig;
  title: string;
  headers: string[];
  /** Money cells are paisa; `moneyColumns` says which. */
  rows: (string | number)[][];
  moneyColumns: number[];
  summary: { label: string; value: string }[];
}

export interface FinanceScheduledReport {
  id: string;
  name: string;
  type: FinanceReportType;
  recipient: string;
  scheduleLabel: string;
  enabled: boolean;
}

export interface MonthFigures {
  /** "2025-11" */
  month: string;
  label: string;
  billed: Paisa;
  collected: Paisa;
  expenses: Paisa;
}

export interface FinanceInsight {
  id: string;
  text: string;
}

/* ── View models ──────────────────────────────────────────────────────── */

export interface MethodShare {
  method: PaymentMethodId;
  amount: Paisa;
  count: number;
  /** Whole percent of the total. */
  percent: number;
}

export interface TodayCollection {
  date: string;
  total: Paisa;
  receipts: number;
  cash: Paisa;
  online: Paisa;
  bank: Paisa;
  closed: CashClosing | null;
  lastClosing: CashClosing | null;
}

export interface HubSummary {
  month: string;
  billed: Paisa;
  collected: Paisa;
  collectedPct: number;
  outstanding: Paisa;
  dueStudents: number;
  expenses: Paisa;
  expenseTrend: Paisa[];
  net: Paisa;
  /** Change in net balance against last month, percent. */
  netChangePct: number;
}

export interface ApprovalCounts {
  refund: number;
  discount: number;
  void: number;
  expense: number;
}

export interface AutomationSummary {
  remindersSent: number;
  reminderRule: string;
  autoMatched: number;
  lateFeeStudents: number;
  lateFeeRule: string;
  /** A billing month waiting for its invoice run (preview, then confirm). */
  invoiceRun: string | null;
}

export interface StudentSearchHit {
  student: FinanceStudent;
  due: Paisa;
  overdue: boolean;
}

export interface FeeSheet {
  student: FinanceStudent;
  lines: OpenLine[];
  /** Late fees the rule would add now (not yet on an invoice). */
  lateFees: { lineId: string; base: Paisa; fee: Paisa; days: number }[];
  concessionLabel: string | null;
  advance: Paisa;
  cashClosed: boolean;
  nextReceiptNo: string;
  /** Late fees whose waiver is waiting for approval. */
  pendingWaivers: string[];
}

export interface CollectRequest {
  studentId: string;
  /** Lines to pay, oldest first. */
  lineIds: string[];
  /** Late fees to add and pay (ids of the overdue lines). */
  lateFeeLineIds: string[];
  amount: Paisa;
  method: PaymentMethodId;
  reference: string;
  received: Paisa | null;
  remarks: string;
  sendReceipt: boolean;
  idempotencyKey: string;
}

export interface CollectResult {
  receipt: Receipt;
  /** The key had been used: this is the receipt made the first time. */
  duplicate: boolean;
}

export interface ReceiptRow {
  receipt: Receipt;
  status: ReceiptStatus;
}

export interface ReceiptDetail extends ReceiptRow {
  voidRecord: Void | null;
  refunds: Refund[];
  approval: ApprovalRequest | null;
  amountInWords: string;
  guardianName: string;
}

export type PaymentsTab = "receipts" | "invoices" | "refunds" | "voided";

export interface PaymentsQuery {
  tab: PaymentsTab;
  from: string;
  to: string;
  classId: string;
  method: PaymentMethodId | "all";
  cashier: string;
  status: string;
  search: string;
  page: number;
  pageSize: number;
}

export interface InvoiceRow {
  invoice: Invoice;
  studentName: string;
  classLabel: string;
  total: Paisa;
  open: Paisa;
  status: "paid" | "partial" | "due" | "overdue";
}

export interface RefundRow {
  refund: Refund;
  receipt: Receipt;
  approval: ApprovalRequest;
}

export interface VoidRow {
  receipt: Receipt;
  voidRecord: Void | null;
  approval: ApprovalRequest | null;
}

export interface PaymentsPageData {
  receipts: ReceiptRow[];
  invoices: InvoiceRow[];
  refunds: RefundRow[];
  voided: VoidRow[];
  total: number;
  counts: Record<PaymentsTab, number>;
}

export interface PaymentsStats {
  receipts: number;
  receiptsChangePct: number;
  collected: Paisa;
  collectedChangePct: number;
  onlinePct: number;
  voided: number;
  receiptTrend: number[];
  todayReceipts: number;
}

export interface StructureView {
  academicYear: string;
  categories: FeeCategory[];
  rows: { classId: string; className: string; students: number; amounts: Record<string, Paisa>; annual: Paisa }[];
  /** Columns of the class-wise table. */
  columns: string[];
  averageAnnual: Paisa;
  schedule: BillingCycle[];
  billingDay: number;
  /** First month a change can apply to. */
  nextMonth: string;
}

export interface StructureChange {
  classId: string;
  categoryId: string;
  amount: Paisa;
}

export interface StructurePreview {
  changes: (StructureChange & { className: string; categoryName: string; from: Paisa; students: number; monthly: Paisa })[];
  students: number;
  monthlyDifference: Paisa;
  effectiveFrom: string;
}

export interface AssignmentRow {
  student: FinanceStudent;
  base: Paisa;
  optional: { categoryId: string; label: string; amount: Paisa }[];
  concessions: { id: string; kind: ConcessionKind; label: string; pending: boolean }[];
  net: Paisa;
}

export interface InvoicePreviewRow {
  studentId: string;
  name: string;
  classLabel: string;
  gross: Paisa;
  concession: Paisa;
  net: Paisa;
  items: string[];
}

export interface InvoicePreviewData {
  month: string;
  monthLabel: string;
  students: number;
  skipped: number;
  gross: Paisa;
  concessions: Paisa;
  net: Paisa;
  rows: InvoicePreviewRow[];
}

export interface ConcessionPreview {
  students: number;
  monthly: Paisa;
  needApproval: number;
}

export interface ScholarshipCard {
  id: ScholarshipId;
  name: string;
  students: FinanceStudent[];
  percentLabel: string;
  percent: number;
  annual: Paisa;
}

export interface DefaulterRow {
  student: FinanceStudent;
  due: Paisa;
  oldestDueDate: string;
  oldestMonth: string;
  days: number;
  bucket: AgingBucketId;
  lastReminder: ReminderLog | null;
  promise: PaymentPromise | null;
  plan: PaymentPlan | null;
  status: "overdue" | "due" | "plan";
}

export interface DuesSummary {
  outstanding: Paisa;
  students: number;
  over30: Paisa;
  over30Students: number;
  promised: number;
  promisedAmount: Paisa;
  plans: number;
  trend: number[];
  aging: { bucket: AgingBucketId; label: string; amount: Paisa; students: number; percent: number }[];
  remindersSent: number;
  deliveredPct: number;
}

export interface LateFeePreview {
  rows: { student: FinanceStudent; due: Paisa; base: Paisa; fee: Paisa; lineIds: string[] }[];
  students: number;
  total: Paisa;
  applyDate: string;
  rule: string;
  /** Confirmed and waiting for its date. */
  scheduled: LateFeeRun | null;
}

export interface LateFeeRun {
  applyDate: string;
  lineIds: string[];
  waivedStudentIds: string[];
  students: number;
  total: Paisa;
  scheduledBy: string;
}

export interface TransactionRow {
  txn: GatewayTransaction;
  match: Match;
  student: FinanceStudent | null;
  candidates: (MatchCandidate & { student: FinanceStudent })[];
}

export interface ReconciliationSummary {
  auto: number;
  review: number;
  unmatched: number;
  matched: number;
  settledToday: Paisa;
  gateways: { id: GatewayId; connected: boolean; today: Paisa; lastAt: string | null }[];
  statement: BankStatementSummary;
}

export interface CashDay {
  date: string;
  expected: Paisa;
  closing: CashClosing | null;
}

export interface ExpensesView {
  month: string;
  rows: Expense[];
  spent: Paisa;
  budget: Paisa;
  pendingCount: number;
  pendingAmount: Paisa;
  drafts: number;
  recurringCount: number;
  largest: { categoryId: ExpenseCategoryId; percent: number } | null;
  budgets: { categoryId: ExpenseCategoryId; budget: Paisa; spent: Paisa; percent: number }[];
  trend: { month: string; label: string; amount: Paisa }[];
  recurring: RecurringExpense[];
  threshold: Paisa;
}

export interface ExpenseInput {
  date: string;
  categoryId: ExpenseCategoryId;
  description: string;
  vendor: string;
  amount: Paisa;
  method: PaymentMethodId;
  attachment: Attachment | null;
  recurring: boolean;
}

export interface IncomeExpense {
  fiscalYear: string;
  months: MonthFigures[];
  income: Paisa;
  expenses: Paisa;
  net: Paisa;
  collectionRate: number;
}

/** What other modules read (Dashboard, Students, Exams). */
export interface StudentFinanceSummary {
  billed: Paisa;
  paid: Paisa;
  due: Paisa;
  nextDueDate: string | null;
  status: "paid" | "due" | "overdue";
  ledger: { id: string; date: string; description: string; type: "invoice" | "payment"; amount: Paisa; method?: PaymentMethodId; receiptNo?: string }[];
}
