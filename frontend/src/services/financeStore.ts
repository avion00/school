/**
 * The ONE finance store (in memory). Receipts, invoices, voids and audit
 * entries are frozen and only ever appended; everything shown elsewhere
 * (balances, statuses, totals) is derived from them.
 *
 * services/financeService.ts is the public API; other modules read
 * getFinanceFacts() (or services/feeStatusService).
 */
import { seedProfile } from "@/mocks/schools";
import { idTag } from "@/lib/tenancy/ids";
import { currentSchoolId } from "@/lib/tenancy/context";
import { setSequence, resetSequences, sequenceByPeriod } from "@/lib/tenancy/sequences";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { allocatePayment } from "@/lib/finance/allocation";
import { requiresApproval, ruleFor } from "@/lib/finance/approvals";
import { addDays, formatDayMonth, monthLabel, monthOf } from "@/lib/finance/calendar";
import { ruleGrants, type Grant } from "@/lib/finance/concessions";
import { lateFeeByStudent, lateFeeLines } from "@/lib/finance/lateFees";
import { sumMoney } from "@/lib/finance/money";
import { formatMoney } from "@/lib/format";
import { matchBatch, type MatchableInvoice } from "@/lib/finance/reconciliation";
import { nextNumber, type Counters } from "@/lib/finance/receiptNumber";
import { WARNING_RULES } from "@/lib/reports/earlyWarning";
import {
  createFinanceSeed,
  DEFAULT_SETTINGS,
  DEVICES,
  EXPENSE_CATEGORIES,
  FEE_CATEGORIES,
  FINANCE_MONTH,
  FINANCE_TODAY,
  FINANCE_USERS,
  monthHistory,
  PRIOR_PERIOD,
  SYSTEM_CASHIER,
  buildStructures,
  CONCESSION_RULES,
  type FinanceSeed,
} from "@/mocks/finance";
import { FINANCE_SUBJECTS } from "@/mocks/accessRoles";
import { createMockStudents } from "@/mocks/students";
import { currentSubject, resetSession, setDevUser, subscribeSession } from "@/services/accessSession";
import { getRosterFacts } from "@/services/attendanceService";
import { auditService } from "@/services/auditService";
import { flagDefaulters, receiptsForMatches, recurringDraftsDue, scheduleReminders } from "@/services/automationService";
import { nextSchoolDay } from "@/services/holidayService";
import { emitNotification } from "@/services/notify";
import { logSent } from "@/services/outbox";
import { scheduleStore } from "@/services/scheduleStore";
import { ServiceError } from "@/services/source";
import type {
  Adjustment,
  ApprovalKind,
  ApprovalRequest,
  AuditEntry,
  CashClosing,
  ConcessionRule,
  FeeCategory,
  FeeStructure,
  FinanceRole,
  FinanceSettings,
  FinanceStudent,
  FinanceUser,
  GatewayTransaction,
  Invoice,
  InvoiceLine,
  LateFeeRun,
  Match,
  MonthFigures,
  OpenLine,
  Paisa,
  PaymentMethodId,
  Receipt,
  ReceiptItem,
  ReceiptStatus,
  Refund,
  StudentFinanceSummary,
} from "@/types/finance";
import { smsSignature } from "@/services/branding";
import type { AuditFieldChange, AuditRecordRef } from "@/types/access";
import { childNumberOf, primaryGuardianFact } from "@/services/parentsStore";

export { FINANCE_MONTH, FINANCE_TODAY };

export interface FinanceState extends Omit<FinanceSeed, "autoMatched" | "unmatchedTxns" | "receiptCounter" | "invoiceCounter" | "audit"> {
  /** This module's part of the ONE audit log, oldest first (read only). */
  readonly audit: readonly AuditEntry[];
  students: Map<string, FinanceStudent>;
  categories: FeeCategory[];
  structures: FeeStructure[];
  rules: ConcessionRule[];
  adjustments: Adjustment[];
  refunds: Refund[];
  txns: GatewayTransaction[];
  matches: Map<string, Match>;
  settings: FinanceSettings;
  budgets: Map<string, Paisa>;
  receiptCounters: Counters;
  invoiceCounters: Counters;
  invoiceById: Map<string, Invoice>;
  receiptById: Map<string, Receipt>;
  idempotency: Map<string, string>;
  lateFeeRun: LateFeeRun | null;
  /** Bumped on every change; derived data is rebuilt when it moves. */
  version: number;
  seq: number;
}

let store: FinanceState | null = null;

/** The shared school roster, with admission numbers for students who have a full profile. */
function directory(): FinanceStudent[] {
  const roster = getRosterFacts();
  const sections = new Map(roster.sections.map((s) => [s.sectionId, s]));
  const profiles = new Map(createMockStudents().map((s) => [s.id, s.admissionNo]));
  return roster.students().map((s) => {
    const sec = sections.get(s.sectionId)!;
    return {
      id: s.id,
      name: s.name,
      roll: s.roll,
      admissionNo: profiles.get(s.id) ?? `R-${sec.label}-${String(s.roll).padStart(3, "0")}`,
      classId: sec.classId,
      sectionId: s.sectionId,
      className: sec.className,
      label: sec.label,
      grade: sec.grade,
      // The fee payer: the family's main contact, from the parents store.
      guardianName: payerOf(s.id)?.name ?? s.guardianName,
      guardianRelation: payerOf(s.id)?.relation ?? s.guardianRelation,
      guardianPhone: payerOf(s.id)?.phone ?? s.guardianPhone,
      photoUrl: s.photoUrl,
    };
  });
}

const payerOf = (studentId: string) => primaryGuardianFact(studentId);

/**
 * Receipt and invoice numbers live in the per-school sequence store
 * (`receipt:{FY}`, `invoice:{FY}`); the state's counters are a view of it.
 */
function bindCounters(state: FinanceState, schoolId: string) {
  for (const kind of ["receipt", "invoice"] as const) {
    const field = `${kind}Counters` as const;
    const save = (counters: Counters) => Object.entries(counters).forEach(([year, last]) => setSequence(schoolId, `${kind}:${year}`, last));
    resetSequences(schoolId, `${kind}:`);
    save(state[field]);
    Object.defineProperty(state, field, { enumerable: true, configurable: true, get: () => sequenceByPeriod(schoolId, kind), set: save });
  }
}

function build(): FinanceState {
  const list = directory();
  const seed = createFinanceSeed(list, childNumberOf);
  const { autoMatched, unmatchedTxns, receiptCounter, invoiceCounter, audit, ...rest } = seed;
  auditService.seed("fees", audit);
  const state: FinanceState = {
    ...rest,
    invoices: seed.invoices.map(freezeDeep),
    receipts: seed.receipts.map(freezeDeep),
    voids: seed.voids.map(freezeDeep),
    get audit() {
      return auditService.entries({ modules: ["fees"] }) as AuditEntry[];
    },
    students: new Map(list.map((s) => [s.id, s])),
    // A new school has the template's fee categories and sets its own amounts.
    categories: FEE_CATEGORIES.filter((c) => seedProfile().templates?.feeCategoryIds.includes(c.id) ?? true).map((c) => ({ ...c })),
    structures: seedProfile().empty ? [] : buildStructures(),
    rules: CONCESSION_RULES.map((r) => ({ ...r })),
    adjustments: [],
    refunds: seed.approvals
      .filter((a) => a.kind === "refund")
      .map((a, i) => freezeDeep({ id: `rf-${i + 1}`, receiptId: a.targetId, amount: a.amount, reason: a.reason, approvalId: a.id, requestedBy: a.requestedBy.name, requestedAt: a.requestedAt })),
    txns: [...autoMatched.map((m) => m.txn), ...unmatchedTxns],
    matches: new Map(),
    settings: structuredClone(DEFAULT_SETTINGS),
    budgets: new Map(EXPENSE_CATEGORIES.map((c) => [c.id, c.budget])),
    receiptCounters: { 2082: receiptCounter },
    invoiceCounters: { 2082: invoiceCounter },
    // Both are re-bound to the school's sequence store below.
    invoiceById: new Map(seed.invoices.map((i) => [i.id, i])),
    receiptById: new Map(seed.receipts.map((r) => [r.id, r])),
    idempotency: new Map(seed.receipts.map((r) => [r.idempotencyKey, r.id])),
    lateFeeRun: null,
    version: 1,
    seq: 1,
  };
  bindCounters(state, currentSchoolId());
  for (const { txn, receiptId } of autoMatched) {
    const receipt = state.receiptById.get(receiptId)!;
    state.matches.set(txn.id, {
      txnId: txn.id, status: "auto", reason: "reference", studentId: receipt.studentId,
      invoiceId: receipt.allocations[0]?.invoiceId ?? null, candidates: [], receiptId,
    });
  }
  return state;
}

/** Students changed class or section (Academics): ledgers stay, the labels follow. */
export function refreshFinanceStudents() {
  if (!store) return;
  for (const s of directory()) if (store.students.has(s.id)) store.students.set(s.id, s);
  store.version++;
}

export function db(): FinanceState {
  if (!store) {
    store = build();
    // What automation does when the day starts: match what came in, draft recurring bills.
    matchIncoming(store.txns.filter((t) => !store!.matches.has(t.id)));
    draftRecurring();
    sendScheduledReminders();
  }
  return store;
}

/** Tests: start again from the seed. */
export function resetFinanceStore() {
  scheduleStore.reset("finance");
  store = null;
  cache = null;
  resetSession();
  clockStart = null;
}

export const touch = () => {
  db().version++;
};
export const nextId = (prefix: string) => `${prefix}-n${idTag(currentSchoolId())}${db().seq++}`;

export function freezeDeep<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeDeep);
    Object.freeze(value);
  }
  return value;
}

/* ── Clock ────────────────────────────────────────────────────────────── */

let clockStart: number | null = null;
const pad = (n: number) => String(n).padStart(2, "0");

export const financeToday = () => FINANCE_TODAY;

/** "Now" in the demo: today from 11:00, moving with the real clock. */
export function financeNow(): string {
  clockStart ??= Date.now();
  const seconds = Math.min(11 * 3600 + Math.floor((Date.now() - clockStart) / 1000), 23 * 3600 + 59 * 60);
  return `${FINANCE_TODAY}T${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

/* ── Who is signed in (finance role) ──────────────────────────────────── */

/** The finance role comes from the current user's access roles. */
export function financeRoleOf(roleIds: string[]): FinanceRole {
  if (roleIds.some((r) => r === "school-admin" || r === "principal")) return "principal";
  return roleIds.includes("accountant") ? "accountant" : "cashier";
}

export const getFinanceRole = (): FinanceRole => financeRoleOf(currentSubject().roles.map((r) => r.roleId));

/** Tests and demos: act as the finance identity with this role. */
export const setFinanceRole = (next: FinanceRole) => setDevUser(FINANCE_SUBJECTS[next]);

export const subscribeFinanceRole = subscribeSession;

export function currentUser(): FinanceUser {
  const user = currentSubject();
  return { id: user.id, name: user.name, role: getFinanceRole() };
}

/* ── Audit (append only, in the shared log) ───────────────────────────── */

type AuditInput = Pick<AuditEntry, "action" | "area" | "item"> &
  Partial<Pick<AuditEntry, "before" | "after" | "rule" | "reason" | "record">> & { auto?: boolean; changes?: AuditFieldChange[]; targets?: string[] };

/** What a receipt is, for the audit log and the receipt's own history. */
export const receiptRef = (receipt: { id: string; number: string }): AuditRecordRef => ({ module: "fees", type: "receipt", id: receipt.id, label: receipt.number, route: `/finance/payments?id=${receipt.id}` });

export function writeAudit({ auto, ...entry }: AuditInput): AuditEntry {
  db(); // The seeded history comes first.
  const user = currentUser();
  return auditService.record({
    ...entry,
    module: "fees",
    at: financeNow(),
    auto,
    actor: auto ? undefined : { id: user.id, name: user.name, role: user.role },
    device: DEVICES[auto ? "system" : user.role],
  }) as AuditEntry;
}

/* ── Derived: balances ────────────────────────────────────────────────── */

interface Derived {
  version: number;
  voided: Set<string>;
  /** Everything unpaid, including months billed early (payable at the counter). */
  open: OpenLine[];
  openByStudent: Map<string, OpenLine[]>;
  /** What is owed now: unpaid lines of months that have started. */
  dues: OpenLine[];
  duesByStudent: Map<string, OpenLine[]>;
  paidByLine: Map<string, Paisa>;
  adjustByLine: Map<string, Paisa>;
  defaulters: Set<string>;
}

let cache: Derived | null = null;

tenantState("finance", {
  init: () => ({ store: null as FinanceState | null, cache: null as Derived | null }),
  save: () => ({ store, cache }),
  load: (s) => ({ store, cache } = s),
});

export function derived(): Derived {
  const s = db();
  if (cache && cache.version === s.version) return cache;
  const voided = new Set(s.voids.map((v) => v.receiptId));
  const paidByLine = new Map<string, Paisa>();
  for (const r of s.receipts) {
    if (voided.has(r.id)) continue;
    for (const a of r.allocations) paidByLine.set(a.lineId, (paidByLine.get(a.lineId) ?? 0) + a.amount);
  }
  const adjustByLine = new Map<string, Paisa>();
  for (const a of s.adjustments) adjustByLine.set(a.lineId, (adjustByLine.get(a.lineId) ?? 0) + a.amount);
  const open: OpenLine[] = [];
  const openByStudent = new Map<string, OpenLine[]>();
  for (const inv of s.invoices) {
    for (const l of inv.lines) {
      const left = l.amount - l.concession + (adjustByLine.get(l.id) ?? 0) - (paidByLine.get(l.id) ?? 0);
      if (left <= 0) continue;
      const line: OpenLine = {
        studentId: inv.studentId, invoiceId: inv.id, invoiceNumber: inv.number, lineId: l.id, categoryId: l.categoryId, label: l.label,
        month: inv.month, dueDate: inv.dueDate, gross: l.amount, concession: l.concession, open: left, kind: l.kind,
      };
      open.push(line);
      const own = openByStudent.get(inv.studentId);
      if (own) own.push(line);
      else openByStudent.set(inv.studentId, [line]);
    }
  }
  const dues = open.filter((l) => l.month <= FINANCE_MONTH);
  const duesByStudent = new Map<string, OpenLine[]>();
  for (const line of dues) {
    const own = duesByStudent.get(line.studentId);
    if (own) own.push(line);
    else duesByStudent.set(line.studentId, [line]);
  }
  cache = { version: s.version, voided, open, openByStudent, dues, duesByStudent, paidByLine, adjustByLine, defaulters: flagDefaulters(open, financeToday()) };
  return cache;
}

export const openLinesOf = (studentId: string): OpenLine[] => derived().openByStudent.get(studentId) ?? [];
export const duesOf = (studentId: string): OpenLine[] => derived().duesByStudent.get(studentId) ?? [];
export const dueOf = (studentId: string): Paisa => sumMoney(duesOf(studentId).map((l) => l.open));
export const outstandingTotal = () => sumMoney(derived().dues.map((l) => l.open));

export function requireStudent(id: string): FinanceStudent {
  const s = db().students.get(id);
  if (!s) throw new ServiceError("Student not found.");
  return s;
}

export function requireReceipt(id: string): Receipt {
  const r = db().receiptById.get(id);
  if (!r) throw new ServiceError("Receipt not found.");
  return r;
}

export const approvalById = (id: string) => db().approvals.find((a) => a.id === id) ?? null;
export const pendingFor = (kind: ApprovalKind, targetId: string) => db().approvals.find((a) => a.kind === kind && a.targetId === targetId && a.status === "pending") ?? null;

/** Refunds that have been approved. */
export const approvedRefunds = (): Refund[] => db().refunds.filter((r) => approvalById(r.approvalId)?.status === "approved");

export function receiptStatus(r: Receipt): ReceiptStatus {
  if (derived().voided.has(r.id)) return "void";
  if (pendingFor("void", r.id)) return "void-pending";
  const refunds = db().refunds.filter((f) => f.receiptId === r.id);
  if (refunds.some((f) => approvalById(f.approvalId)?.status === "approved")) return "refunded";
  if (refunds.some((f) => approvalById(f.approvalId)?.status === "pending")) return "refund-pending";
  return r.partial ? "partial" : "paid";
}

/** Receipts that count as money received. */
export const liveReceipts = () => {
  const { voided } = derived();
  return db().receipts.filter((r) => !voided.has(r.id));
};

export const dayOf = (stamp: string) => stamp.slice(0, 10);

/* ── Month figures ────────────────────────────────────────────────────── */

/** Money received in a month: receipts less voids and approved refunds. */
export function collectedIn(month: string): Paisa {
  const received = sumMoney(liveReceipts().filter((r) => monthOf(r.paidAt) === month).map((r) => r.amount));
  const returned = sumMoney(approvedRefunds().filter((f) => monthOf(approvalById(f.approvalId)!.decidedAt!) === month).map((f) => f.amount));
  return received - returned;
}

export const spentIn = (month: string): Paisa =>
  sumMoney(db().expenses.filter((e) => e.status === "approved" && monthOf(e.date) === month).map((e) => e.amount));

/** April to today. This month's "billed" is what came in plus what is still owed. */
export function monthFigures(): MonthFigures[] {
  const collected = collectedIn(FINANCE_MONTH);
  return [
    ...monthHistory(),
    { month: FINANCE_MONTH, label: "Nov", billed: collected + outstandingTotal(), collected, expenses: spentIn(FINANCE_MONTH) },
  ];
}

/* ── Fees & discounts ─────────────────────────────────────────────────── */

/** Every discount a student gets: school rules, scholarships and hand-given ones. */
export function grantsFor(studentId: string, rules = db().rules): Grant[] {
  const s = db();
  const facts = { childNumber: s.childNumber.get(studentId) ?? 1, staffChild: s.staffChildren.has(studentId), classId: s.students.get(studentId)?.classId };
  const grants = ruleGrants(facts, rules);
  for (const sch of s.scholarships) {
    const award = sch.awards.find((a) => a.studentId === studentId);
    if (award) grants.push({ id: `sch-${sch.id}`, kind: "scholarship", label: `${sch.id === "merit" ? "Merit" : sch.id === "need" ? "Need-based" : "Sports"} ${award.percent}%`, percent: award.percent, scope: "tuition" });
  }
  for (const c of s.concessions) {
    if (c.studentId === studentId && c.status === "active") grants.push({ id: c.id, kind: "custom", label: c.label, percent: c.percent, scope: c.scope });
  }
  return grants;
}

/* ── Issuing documents ────────────────────────────────────────────────── */

export function issueInvoice(input: { studentId: string; month: string; dueDate: string; lines: Omit<InvoiceLine, "id">[]; source: Invoice["source"] }): Invoice {
  const s = db();
  const today = financeToday();
  const next = nextNumber(s.invoiceCounters, today, s.settings.invoiceFormat);
  s.invoiceCounters = next.counters;
  const id = nextId("inv");
  const invoice: Invoice = freezeDeep({
    // A due date on a holiday or Saturday moves to the next school day (Communication › Holidays).
    id, schoolId: currentSchoolId(), number: next.number, studentId: input.studentId, month: input.month, issueDate: today, dueDate: nextSchoolDay(input.dueDate),
    lines: input.lines.map((l, i) => ({ ...l, id: `${id}-${i + 1}` })), source: input.source,
  });
  s.invoices.push(invoice);
  s.invoiceById.set(id, invoice);
  return invoice;
}

export const isDayClosed = (date: string): CashClosing | null => db().closings.find((c) => c.date === date) ?? null;

export interface IssueInput {
  studentId: string;
  lines: OpenLine[];
  amount: Paisa;
  method: PaymentMethodId;
  reference: string | null;
  idempotencyKey: string;
  source: Receipt["source"];
  remarks?: string;
  received?: Paisa | null;
}

/** Allocates the money (oldest dues first) and writes the next receipt in the sequence. */
export function issueReceipt(input: IssueInput): Receipt {
  const s = db();
  const student = requireStudent(input.studentId);
  const paidAt = financeNow();
  const result = allocatePayment(input.lines, input.amount);
  const byId = new Map(input.lines.map((l) => [l.lineId, l]));
  const { paidByLine, adjustByLine } = derived();
  const items: ReceiptItem[] = [];
  let concession = 0;
  let partial = false;
  for (const a of result.allocations) {
    const line = byId.get(a.lineId)!;
    const untouched = !paidByLine.has(a.lineId) && !adjustByLine.has(a.lineId);
    // A line paid in one go shows its price and the discount; a part payment shows what was paid.
    const whole = untouched && a.amount === line.open;
    if (whole) concession += line.concession;
    if (a.amount < line.open) partial = true;
    items.push({ label: `${line.label} · ${monthLabel(line.month)}`, qty: 1, amount: whole ? line.gross : a.amount });
  }
  if (result.advance > 0) items.push({ label: "Advance", qty: 1, amount: result.advance });

  const next = nextNumber(s.receiptCounters, dayOf(paidAt), s.settings.receiptFormat);
  const cashier = input.source === "auto" ? SYSTEM_CASHIER : currentUser();
  const received = input.method === "cash" ? (input.received ?? input.amount) : null;
  const receipt: Receipt = freezeDeep({
    id: nextId("rcp"),
    schoolId: currentSchoolId(),
    number: next.number,
    fiscalYear: next.fiscalYear,
    studentId: student.id,
    studentName: student.name,
    classLabel: student.label,
    method: input.method,
    reference: input.reference,
    amount: input.amount,
    cashierId: cashier.id,
    cashierName: cashier.name,
    idempotencyKey: input.idempotencyKey,
    paidAt,
    allocations: result.allocations,
    advance: result.advance,
    items,
    concession,
    partial,
    remarks: input.remarks ?? "",
    received,
    change: received === null ? null : received - input.amount,
    source: input.source,
  });
  // The number is only used up once the receipt exists, so the sequence has no gaps.
  s.receipts.push(receipt);
  s.receiptById.set(receipt.id, receipt);
  s.receiptCounters = next.counters;
  s.idempotency.set(input.idempotencyKey, receipt.id);
  touch();
  writeAudit({ action: "created", area: "payments", item: `Receipt ${receipt.number}`, after: `${formatMoney(receipt.amount)} · ${student.name}`, auto: input.source === "auto", rule: input.source === "auto" ? "Matched online payments are receipted automatically" : null, record: receiptRef(receipt), targets: [receipt.studentId] });
  emitNotification("payment-received", { id: receipt.id, to: { studentIds: [receipt.studentId] }, auto: input.source === "auto" ? "Online payment confirmed" : undefined, data: { amount: formatMoney(receipt.amount), person: student.name, number: receipt.number, method: receipt.method, date: receipt.paidAt.slice(0, 10) } });
  return receipt;
}

/* ── Late fees ────────────────────────────────────────────────────────── */

export function lateFeeCharges(studentId?: string) {
  const s = db();
  const lines = studentId ? openLinesOf(studentId) : derived().open;
  return lateFeeLines(lines, s.settings.lateFee, financeToday(), s.lateFeeHandled);
}

/** Puts late fees on an invoice for one student and marks the overdue lines as charged. */
export function chargeLateFees(studentId: string, overdueLineIds: string[], source: Invoice["source"]): Invoice | null {
  const s = db();
  const charges = lateFeeCharges(studentId).filter((c) => overdueLineIds.includes(c.lineId));
  if (!charges.length) return null;
  const lines = new Map(openLinesOf(studentId).map((l) => [l.lineId, l]));
  const invoice = issueInvoice({
    studentId,
    month: FINANCE_MONTH,
    dueDate: financeToday(),
    source,
    lines: charges.map((c) => ({
      categoryId: "late-fee", label: `Late fee (${lines.get(c.lineId)?.label ?? "dues"})`, amount: c.fee, concession: 0, concessionLabel: null, kind: "late-fee" as const, lateFeeFor: c.lineId,
    })),
  });
  charges.forEach((c) => s.lateFeeHandled.add(c.lineId));
  touch();
  return invoice;
}

export const lateFeePreviewRows = () => lateFeeByStudent(lateFeeCharges());

/* ── Reconciliation ───────────────────────────────────────────────────── */

export function matchableInvoices(): MatchableInvoice[] {
  const s = db();
  const out = new Map<string, MatchableInvoice>();
  for (const l of derived().open) {
    const entry = out.get(l.invoiceId);
    if (entry) entry.open += l.open;
    else out.set(l.invoiceId, { invoiceId: l.invoiceId, invoiceNumber: l.invoiceNumber, studentId: l.studentId, phone: s.students.get(l.studentId)?.guardianPhone ?? "", open: l.open });
  }
  return [...out.values()];
}

/** Dues to pay with matched money: the matched invoice first, then the oldest. */
export function linesForMatch(studentId: string, invoiceId: string | null): OpenLine[] {
  const own = openLinesOf(studentId);
  const first = own.filter((l) => l.invoiceId === invoiceId);
  return first.length ? first : own;
}

/** Runs the matching rules over new money and receipts whatever matched. */
export function matchIncoming(txns: GatewayTransaction[]): Match[] {
  const s = store!;
  if (!txns.length) return [];
  const matches = matchBatch(txns, matchableInvoices());
  matches.forEach((m) => s.matches.set(m.txnId, m));
  for (const m of receiptsForMatches(matches)) {
    if (isDayClosed(financeToday())) break;
    const txn = s.txns.find((t) => t.id === m.txnId)!;
    const receipt = issueReceipt({
      studentId: m.studentId!, lines: linesForMatch(m.studentId!, m.invoiceId), amount: txn.amount, method: txn.method,
      reference: txn.reference, idempotencyKey: `match-${txn.id}`, source: "auto",
    });
    s.matches.set(m.txnId, { ...m, receiptId: receipt.id });
  }
  touch();
  return matches;
}

/* ── Recurring expenses ───────────────────────────────────────────────── */

export function draftRecurring() {
  const s = store!;
  for (const r of recurringDraftsDue(s.recurring, financeToday())) {
    const id = nextId("ex");
    s.expenses.push({
      id, date: financeToday(), categoryId: r.categoryId, description: r.name, vendor: r.vendor, amount: r.amount, method: r.method,
      attachment: null, status: "draft", createdBy: FINANCE_USERS.accountant, approvalId: null, recurringId: r.id,
    });
    r.draftId = id;
    writeAudit({ action: "created", area: "expenses", item: `Draft expense: ${r.name}`, after: formatMoney(r.amount), auto: true, rule: `Recurring expense due ${formatDayMonth(r.nextDate)}` });
  }
}

/* ── Reminders ────────────────────────────────────────────────────────── */

/** Today's reminders, as the schedule's rules call for them. */
export function sendScheduledReminders() {
  const s = store!;
  const today = financeToday();
  const already = new Set(s.reminders.filter((r) => r.at.startsWith(today) && r.source === "manual").map((r) => r.studentId));
  const due = scheduleReminders(derived().open, s.settings.reminders, today, already);
  if (!due.length) return;
  // The seeded month log already counts this morning's run, so these take the place of as many older entries.
  let replace = due.length;
  for (let i = s.reminders.length - 1; i >= 0 && replace > 0; i--) {
    const r = s.reminders[i];
    if (r.source === "auto" && r.status === "delivered" && !r.id.startsWith("rl-f")) {
      s.reminders.splice(i, 1);
      replace--;
    }
  }
  for (const d of due) s.reminders.push({ id: nextId("rl"), studentId: d.studentId, at: `${today}T08:00:00`, channel: d.channel, status: "delivered", source: "auto" });
  // This morning's run is in the communication outbox too (rule "Fee due in 3 days").
  for (const channel of [...new Set(due.map((d) => d.channel))]) {
    logSent(`msg-fee-${today}-${channel}`, `${today}T08:00:00`, due.filter((d) => d.channel === channel).map((d) => d.studentId), { source: "finance", trigger: "Fee due in 3 days", automationId: "auto-fee", channels: [channel === "sms" ? "sms" : "app"], title: "Fee reminder", body: `Dear Parent, fees are due soon. Please pay at the earliest to avoid a late fee. ${smsSignature()}`, kind: "reminder", label: "Parents with fees due" });
  }
  touch();
  for (const rule of s.settings.reminders) {
    const count = due.filter((d) => d.ruleId === rule.id).length;
    if (count) writeAudit({ action: "reminded", area: "billing", item: `Fee reminders to ${count} ${count === 1 ? "family" : "families"}`, auto: true, rule: rule.label });
  }
}

/* ── Approvals ────────────────────────────────────────────────────────── */

export function openApproval(input: Pick<ApprovalRequest, "kind" | "title" | "detail" | "amount" | "targetId" | "reason">): ApprovalRequest {
  const request: ApprovalRequest = { ...input, id: nextId("ap"), requestedBy: currentUser(), requestedAt: financeNow(), status: "pending", decidedBy: null, decidedAt: null };
  db().approvals.push(request);
  touch();
  writeAudit({ action: "requested", area: "approvals", item: `${input.title} · ${input.detail}`, after: "Pending approval" });
  const types = { refund: "refund-requested", void: "void-requested", discount: "discount-requested", waiver: "discount-requested", expense: "expense-requested" } as const;
  emitNotification(types[request.kind], { id: request.id, data: { person: request.detail, number: db().receiptById.get(request.targetId)?.number ?? "", amount: formatMoney(request.amount), reason: request.reason, what: request.title } });
  return request;
}

export const needsApproval = (kind: ApprovalKind, amount: Paisa) => requiresApproval(db().settings.approvals, kind, amount);
export const approvalThreshold = (kind: ApprovalKind) => ruleFor(db().settings.approvals, kind)?.threshold ?? 0;

/* ── Facts for other modules ──────────────────────────────────────────── */

function feeStatusOf(studentId: string): StudentFinanceSummary["status"] {
  const lines = duesOf(studentId);
  if (!lines.length) return "paid";
  const late = addDays(financeToday(), -db().settings.lateFee.afterDays);
  return lines.some((l) => l.dueDate < late) ? "overdue" : "due";
}

function studentSummary(studentId: string): StudentFinanceSummary {
  const s = db();
  const { voided, adjustByLine } = derived();
  const invoices = s.invoices.filter((i) => i.studentId === studentId);
  const receipts = s.receipts.filter((r) => r.studentId === studentId && !voided.has(r.id));
  const net = (i: Invoice) => sumMoney(i.lines.map((l) => l.amount - l.concession + (adjustByLine.get(l.id) ?? 0)));
  const open = openLinesOf(studentId);
  return {
    billed: sumMoney(invoices.map(net)),
    paid: sumMoney(receipts.map((r) => r.amount)),
    due: dueOf(studentId),
    nextDueDate: open.map((l) => l.dueDate).sort()[0] ?? null,
    status: feeStatusOf(studentId),
    ledger: [
      ...invoices.map((i) => ({ id: i.id, date: i.issueDate, description: `${monthLabel(i.month)} · ${i.lines.map((l) => l.label.replace(/ Fee\b/g, "")).join(", ")}`, type: "invoice" as const, amount: net(i) })),
      ...receipts.map((r) => ({ id: r.id, date: dayOf(r.paidAt), description: "Payment", type: "payment" as const, amount: r.amount, method: r.method, receiptNo: r.number })),
    ].sort((a, b) => a.date.localeCompare(b.date) || a.type.localeCompare(b.type)),
  };
}

/** Read-only finance facts (Dashboard, Students, Exams, AI). */
export function getFinanceFacts() {
  return {
    today: financeToday(),
    feeCategories: () => db().categories.map((c) => ({ ...c })),
    /** Money past its due date (results can be held for it). */
    hasDues: (studentId: string) => derived().defaulters.has(studentId),
    knows: (studentId: string) => db().students.has(studentId),
    status: feeStatusOf,
    student: studentSummary,
    months: monthFigures,
    outstanding: outstandingTotal,
    dueStudents: () => derived().duesByStudent.size,
    receipts: () => [...liveReceipts()].sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
    defaulters: () =>
      [...derived().duesByStudent.entries()]
        .map(([id, lines]) => ({ student: db().students.get(id)!, due: sumMoney(lines.map((l) => l.open)) }))
        .sort((a, b) => b.due - a.due),
    /** Still owed on bills that have been paid in part. */
    partlyPaidOpen: () => {
      const { dues, paidByLine } = derived();
      const started = new Set(dues.filter((l) => paidByLine.has(l.lineId)).map((l) => l.invoiceId));
      return sumMoney(dues.filter((l) => started.has(l.invoiceId)).map((l) => l.open));
    },
    /** The same days of last month. */
    priorPeriodCollected: PRIOR_PERIOD.collected,
    remindedToday: (studentId: string) => db().reminders.some((r) => r.studentId === studentId && r.source === "manual" && r.at.startsWith(financeToday())),
  };
}

/** Read-only money records for Reports (amounts in paisa). Not for UI use. */
export function getFinanceReportFacts() {
  const s = db();
  const { open, dues, voided } = derived();
  return {
    today: financeToday(),
    month: FINANCE_MONTH,
    students: () => [...s.students.values()],
    student: (id: string) => s.students.get(id) ?? null,
    invoices: s.invoices,
    receipts: liveReceipts(),
    allReceipts: s.receipts,
    voided,
    openLines: open,
    /** Open lines that are outstanding (this month or earlier). */
    dues,
    expenses: s.expenses.filter((e) => e.status === "approved"),
    closings: s.closings,
    scholarships: s.scholarships,
    grants: (studentId: string) => grantsFor(studentId),
    months: monthFigures(),
    outstanding: outstandingTotal(),
  };
}

export type FinanceReportFacts = ReturnType<typeof getFinanceReportFacts>;

/** What the read-only insights are built from. */
export function getFinanceAiFacts() {
  const s = db();
  const month = (r: Receipt) => monthOf(r.paidAt) === FINANCE_MONTH;
  const classes = new Map<string, { name: string; collected: Paisa; due: Paisa }>();
  const of = (studentId: string) => {
    const x = s.students.get(studentId)!;
    let entry = classes.get(x.classId);
    if (!entry) {
      entry = { name: x.className, collected: 0, due: 0 };
      classes.set(x.classId, entry);
    }
    return entry;
  };
  liveReceipts().filter(month).forEach((r) => (of(r.studentId).collected += r.amount));
  derived().dues.forEach((l) => (of(l.studentId).due += l.open));
  const rates = [...classes.values()].map((c) => ({ name: c.name, rate: c.collected + c.due ? Math.round((c.collected / (c.collected + c.due)) * 100) : 100 })).sort((a, b) => a.rate - b.rate);
  const overBudget = EXPENSE_CATEGORIES.map((c) => {
    const spent = sumMoney(s.expenses.filter((e) => e.status === "approved" && e.categoryId === c.id && monthOf(e.date) === FINANCE_MONTH).map((e) => e.amount));
    const budget = s.budgets.get(c.id) ?? 0;
    return { name: c.name, over: budget ? Math.round((spent / budget) * 100) - 100 : 0 };
  }).filter((c) => c.over > 0);
  const total = outstandingTotal();
  const old = sumMoney(derived().dues.filter((l) => l.dueDate < addDays(financeToday(), -WARNING_RULES.overdueDays)).map((l) => l.open));
  return { lowestClass: rates[0] ?? null, average: rates.length ? Math.round(rates.reduce((a, r) => a + r.rate, 0) / rates.length) : 0, overBudget, oldShare: total ? Math.round((old / total) * 100) : 0 };
}

/** Backup and restore (Settings › Data & Backup). */
export const financeSnapshot = {
  read: () => db(),
  write(data: unknown) {
    const restored = data as FinanceState;
    // The audit log is append only: it stays, and is read through the same view.
    Object.defineProperty(restored, "audit", { enumerable: true, configurable: true, get: () => auditService.entries({ modules: ["fees"] }) });
    bindCounters(restored, currentSchoolId());
    restored.invoices.forEach(freezeDeep);
    restored.receipts.forEach(freezeDeep);
    restored.voids.forEach(freezeDeep);
    restored.version = (store?.version ?? restored.version) + 1;
    store = restored;
    cache = null;
  },
};
