/**
 * Fees & Finance service: the typed API the UI uses (mock only for now;
 * replace the bodies with API calls later). Reads and writes go to the one
 * store in services/financeStore.ts. Rules that protect money (immutability,
 * maker–checker, idempotency, preview before apply, closed days) are enforced
 * here, not in the pages.
 */
import { captureSchool } from "@/lib/tenancy/context";
import { academicData, classOptions, subjectFee } from "@/services/academicsStore";
import { scopedService } from "@/services/tenantClient";
import { tenantMap } from "@/lib/tenancy/tenantStore";
import { agingSummary, bucketOf, daysOverdue } from "@/lib/finance/aging";
import { canDecide, type Decision } from "@/lib/finance/approvals";
import { academicMonths, addDays, addMonths, bsMonthName, daysBetween, formatDate, formatDayMonth, monthLabel, monthOf, monthShort } from "@/lib/finance/calendar";
import { applyConcessions, type Grant } from "@/lib/finance/concessions";
import { amountFor, annualTotal, billedKey, buildInvoiceDrafts, PER_YEAR, previewTotals, termOf, type BillableStudent } from "@/lib/finance/invoicing";
import { lateFeeText } from "@/lib/finance/lateFees";
import { amountInWords, percentOf, shareOf, splitMoney, sumMoney } from "@/lib/finance/money";
import { formatMoney, formatNumber } from "@/lib/format";
import { normalizePhone, normalizeRef } from "@/lib/finance/reconciliation";
import { fiscalYearLabel, formatProblem, nextNumber } from "@/lib/finance/receiptNumber";
import { allocatePayment } from "@/lib/finance/allocation";
import { invoiceRunDue } from "@/services/automationService";
import { buildStructures, DEFAULT_SETTINGS, EXPENSE_CATEGORIES, FINANCE_USERS, monthHistory, PRIOR_PERIOD } from "@/mocks/finance";
import {
  approvalById,
  approvedRefunds,
  chargeLateFees,
  currentUser,
  dayOf,
  db,
  derived,
  dueOf,
  FINANCE_MONTH,
  financeNow,
  financeToday,
  freezeDeep,
  grantsFor,
  isDayClosed,
  issueInvoice,
  issueReceipt,
  lateFeeCharges,
  lateFeePreviewRows,
  linesForMatch,
  liveReceipts,
  matchIncoming,
  monthFigures,
  needsApproval,
  approvalThreshold,
  nextId,
  openApproval,
  openLinesOf,
  outstandingTotal,
  pendingFor,
  receiptStatus,
  requireReceipt,
  requireStudent,
  touch,
  receiptRef,
  writeAudit,
} from "@/services/financeStore";
import { emitNotification, resolveNotification } from "@/services/notify";
import { toParents } from "@/services/outbox";
import { localIdOf, scheduleStore } from "@/services/scheduleStore";
import { mockRequest, QUICK_DELAY, ServiceError } from "@/services/source";
import type {
  ApprovalCounts,
  ApprovalKind,
  ApprovalRequest,
  AssignmentRow,
  AuditArea,
  AuditEntry,
  AutomationSummary,
  BankStatementRow,
  BankStatementSummary,
  CashDay,
  CollectRequest,
  CollectResult,
  ConcessionPreview,
  ConcessionRule,
  DefaulterRow,
  DuesSummary,
  Expense,
  ExpenseInput,
  ExpensesView,
  FeeCategory,
  FeeFrequency,
  FeeIconKey,
  FeeSheet,
  FinanceReportConfig,
  FinanceReportData,
  FinanceScheduledReport,
  FinanceReportType,
  FinanceSettings,
  FinanceStudent,
  GatewayId,
  HubSummary,
  IncomeExpense,
  Invoice,
  InvoicePreviewData,
  InvoiceRow,
  LateFeePreview,
  MethodShare,
  Paisa,
  PaymentMethodId,
  PaymentsPageData,
  PaymentsQuery,
  PaymentsStats,
  PaymentsTab,
  ReceiptDetail,
  ReconciliationSummary,
  ReminderLog,
  ScholarshipCard,
  StructureChange,
  StructurePreview,
  StructureView,
  StudentSearchHit,
  TodayCollection,
  TransactionRow,
  AgingBucketId,
} from "@/types/finance";
import type { ReportScheduleEntry } from "@/types/reports";
import { smsSignature } from "@/services/branding";
import { currentYearName, currentYearStartMonth } from "@/lib/settings/academicYear";

const read = <T>(build: () => T, empty: T) => mockRequest(build, empty, QUICK_DELAY);

/** The simulated round trip, then the change itself (applied in one step). */
async function write<T>(apply: () => T): Promise<T> {
  const here = captureSchool();
  await mockRequest(() => null, null, QUICK_DELAY);
  return here(apply);
}

const fail = (message: string): never => {
  throw new ServiceError(message);
};
const plural = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;
const matches = (term: string, ...values: (string | null | undefined)[]) => values.some((v) => v?.toLowerCase().includes(term));
const paginate = <T>(list: T[], page: number, pageSize: number) => list.slice((page - 1) * pageSize, page * pageSize);

const GATEWAYS: GatewayId[] = ["esewa", "khalti", "fonepay", "connectips"];
const ONLINE = new Set<PaymentMethodId>(GATEWAYS);
const BANKED = new Set<PaymentMethodId>(["bank", "cheque"]);

export const nextBillingMonth = () => addMonths(FINANCE_MONTH, 1);

/* ── Reference ────────────────────────────────────────────────────────── */

function reference() {
  const s = db();
  const students = [...s.students.values()];
  const sections = [...new Map(students.map((x) => [x.sectionId, { id: x.sectionId, classId: x.classId, label: x.label, grade: x.grade }])).values()].sort((a, b) => a.grade - b.grade || a.label.localeCompare(b.label));
  return {
    today: financeToday(),
    month: FINANCE_MONTH,
    academicYear: currentYearName(),
    classes: classOptions().map((c) => ({ id: c.value, name: c.label, grade: Number(c.value.slice(1)) })),
    sections,
    categories: s.categories.filter((c) => !c.archived).map((c) => ({ ...c })),
    settings: structuredClone(s.settings),
    cashiers: [...new Set(s.receipts.map((r) => r.cashierName))].sort(),
    user: currentUser(),
    totalStudents: students.length,
  };
}

export type FinanceReference = ReturnType<typeof reference>;

/* ── Overview ─────────────────────────────────────────────────────────── */

function hub(): HubSummary {
  const figures = monthFigures();
  const now = figures[figures.length - 1];
  const last = figures[figures.length - 2];
  const net = now.collected - now.expenses;
  const lastNet = last.collected - last.expenses;
  return {
    month: FINANCE_MONTH,
    billed: now.billed,
    collected: now.collected,
    collectedPct: shareOf(now.collected, now.billed),
    outstanding: outstandingTotal(),
    dueStudents: derived().duesByStudent.size,
    expenses: now.expenses,
    expenseTrend: figures.map((f) => f.expenses),
    net,
    netChangePct: lastNet ? Math.round(((net - lastNet) / Math.abs(lastNet)) * 100) : 0,
  };
}

function collectionSeries(range: "6M" | "3M" | "1M"): { label: string; billed: Paisa; collected: Paisa }[] {
  const figures = monthFigures();
  if (range !== "1M") return figures.slice(range === "6M" ? -6 : -3).map((f) => ({ label: f.label, billed: f.billed, collected: f.collected }));
  const billed = figures[figures.length - 1].billed;
  const receipts = liveReceipts().filter((r) => monthOf(r.paidAt) === FINANCE_MONTH);
  const day = Number(financeToday().slice(8));
  return [1, 7, 14, 21, day].map((end) => ({
    label: `${end} Nov`,
    billed,
    collected: sumMoney(receipts.filter((r) => Number(r.paidAt.slice(8, 10)) <= end).map((r) => r.amount)),
  }));
}

function todayCollection(): TodayCollection {
  const date = financeToday();
  const list = liveReceipts().filter((r) => dayOf(r.paidAt) === date);
  const of = (test: (m: PaymentMethodId) => boolean) => sumMoney(list.filter((r) => test(r.method)).map((r) => r.amount));
  const closings = db().closings.filter((c) => c.date < date).sort((a, b) => a.date.localeCompare(b.date));
  return {
    date,
    total: of(() => true),
    receipts: list.length,
    cash: of((m) => m === "cash"),
    online: of((m) => ONLINE.has(m)),
    bank: of((m) => BANKED.has(m)),
    closed: isDayClosed(date),
    lastClosing: closings[closings.length - 1] ?? null,
  };
}

function methodShares(month = FINANCE_MONTH): MethodShare[] {
  const list = liveReceipts().filter((r) => monthOf(r.paidAt) === month);
  const total = sumMoney(list.map((r) => r.amount));
  const by = new Map<PaymentMethodId, { amount: Paisa; count: number }>();
  for (const r of list) {
    const m = by.get(r.method) ?? { amount: 0, count: 0 };
    m.amount += r.amount;
    m.count++;
    by.set(r.method, m);
  }
  return [...by.entries()].map(([method, v]) => ({ method, ...v, percent: shareOf(v.amount, total) })).sort((a, b) => b.amount - a.amount);
}

function approvalCounts(): ApprovalCounts {
  const pending = db().approvals.filter((a) => a.status === "pending");
  return {
    refund: pending.filter((a) => a.kind === "refund").length,
    discount: pending.filter((a) => a.kind === "discount" || a.kind === "waiver").length,
    void: pending.filter((a) => a.kind === "void").length,
    expense: pending.filter((a) => a.kind === "expense" && a.amount > approvalThreshold("expense")).length,
  };
}

function automationSummary(): AutomationSummary {
  const s = db();
  const first = s.settings.reminders.find((r) => r.enabled);
  return {
    remindersSent: s.reminders.filter((r) => monthOf(r.at) === FINANCE_MONTH).length,
    reminderRule: first?.label ?? "Reminders are off",
    autoMatched: [...s.matches.values()].filter((m) => m.status === "auto").length,
    lateFeeStudents: lateFeePreviewRows().students,
    lateFeeRule: lateFeeText(s.settings.lateFee),
    invoiceRun: invoiceRunDue(financeToday(), s.settings.general.billingDay, new Set(s.invoices.map((i) => i.month))),
  };
}

/* ── Structure ────────────────────────────────────────────────────────── */

const classSizes = () => {
  const sizes = new Map<string, number>();
  for (const s of db().students.values()) sizes.set(s.classId, (sizes.get(s.classId) ?? 0) + 1);
  return sizes;
};
const priceOf = (classId: string, categoryId: string, month = nextBillingMonth()) => amountFor(db().structures, classId, categoryId, month);
const requireCategory = (id: string): FeeCategory => db().categories.find((c) => c.id === id) ?? fail("Fee category not found.");

function structure(): StructureView {
  const s = db();
  const categories = s.categories.filter((c) => !c.archived);
  const sizes = classSizes();
  const rows = classOptions().map(({ value: classId, label }) => {
    const amounts = Object.fromEntries(categories.map((c) => [c.id, priceOf(classId, c.id)]));
    return { classId, className: label, students: sizes.get(classId) ?? 0, amounts, annual: annualTotal(categories, amounts) };
  });
  const students = rows.reduce((a, r) => a + r.students, 0);
  const builtIn = ["tuition", "exam", "computer", "library", "sports"];
  const columns = [...builtIn.filter((id) => categories.some((c) => c.id === id)), ...categories.filter((c) => !builtIn.includes(c.id) && !["admission", "transport", "hostel"].includes(c.id)).map((c) => c.id)];
  return {
    academicYear: currentYearName(),
    categories: categories.map((c) => ({ ...c })),
    rows,
    columns,
    averageAnnual: students ? Math.round(sumMoney(rows.map((r) => r.annual * r.students)) / students / 100) * 100 : 0,
    schedule: academicMonths(Number(currentYearStartMonth().slice(0, 4)), currentYearStartMonth().slice(5, 7)).map((month) => ({
      month, label: monthShort(month), bsLabel: bsMonthName(month), term: termOf(month),
      status: month < FINANCE_MONTH ? "done" as const : month === FINANCE_MONTH ? "current" as const : "upcoming" as const,
    })),
    billingDay: s.settings.general.billingDay,
    nextMonth: nextBillingMonth(),
  };
}

function structurePreview(changes: StructureChange[]): StructurePreview {
  const s = db();
  const sizes = classSizes();
  const rows = changes
    .map((c) => {
      const category = requireCategory(c.categoryId);
      if (!Number.isInteger(c.amount) || c.amount < 0) fail("Amounts must be zero or more.");
      const from = priceOf(c.classId, c.categoryId);
      const students = [...s.students.values()].filter((x) => x.classId === c.classId && (!category.optional || s.optional.get(x.id)?.includes(c.categoryId)) && subjectFee(x.id, x.classId, c.categoryId) !== "not-taken").length;
      // Term, yearly and one-time fees are shown as their monthly share.
      const monthly = Math.round(((c.amount - from) * students * Math.max(PER_YEAR[category.frequency], 1)) / 12);
      return { ...c, className: `Class ${c.classId.slice(1)}`, categoryName: category.name, from, students, monthly };
    })
    .filter((r) => r.amount !== r.from);
  const classes = new Set(rows.map((r) => r.classId));
  return {
    changes: rows,
    students: [...classes].reduce((a, id) => a + (sizes.get(id) ?? 0), 0),
    monthlyDifference: sumMoney(rows.map((r) => r.monthly)),
    effectiveFrom: nextBillingMonth(),
  };
}

function applyStructure(changes: StructureChange[]) {
  const preview = structurePreview(changes);
  if (!preview.changes.length) return preview;
  const s = db();
  for (const c of preview.changes) {
    s.structures.push({ id: nextId("fs"), academicYear: currentYearName(), classId: c.classId, categoryId: c.categoryId, amount: c.amount, effectiveFrom: preview.effectiveFrom });
  }
  touch();
  const from = monthLabel(preview.effectiveFrom);
  if (preview.changes.length > 6) {
    writeAudit({ action: "rule-changed", area: "rules", item: `Fee structure: ${preview.changes.length} amounts from ${from}`, after: `${formatMoney(preview.monthlyDifference)} per month` });
  } else {
    for (const c of preview.changes) writeAudit({ action: "rule-changed", area: "rules", item: `${c.className} ${c.categoryName} from ${from}`, before: formatMoney(c.from), after: formatMoney(c.amount) });
  }
  return preview;
}

/** Last year's amounts where they differ from the ones in force. */
function lastYearChanges(): StructureChange[] {
  const last = buildStructures("2024–25", "2024-04", 0.95);
  return last
    .filter((row) => db().categories.some((c) => c.id === row.categoryId && !c.archived) && row.amount !== priceOf(row.classId, row.categoryId))
    .map((row) => ({ classId: row.classId, categoryId: row.categoryId, amount: row.amount }));
}

export interface CategoryInput {
  id?: string;
  name: string;
  frequency: FeeFrequency;
  optional: boolean;
  icon: FeeIconKey;
  /** New categories: the starting amount for every class. */
  amount?: Paisa;
}

function saveCategory(input: CategoryInput) {
  const s = db();
  const name = input.name.trim() || fail("Give the fee a name.");
  if (s.categories.some((c) => !c.archived && c.id !== input.id && c.name.toLowerCase() === name.toLowerCase())) fail("A fee with this name already exists.");
  if (input.id) {
    const category = requireCategory(input.id);
    const before = `${category.name} · ${category.frequency}${category.optional ? " · optional" : ""}`;
    Object.assign(category, { name, frequency: input.frequency, optional: input.optional, icon: input.icon });
    touch();
    writeAudit({ action: "rule-changed", area: "rules", item: `Fee category ${name}`, before, after: `${name} · ${input.frequency}${input.optional ? " · optional" : ""}` });
    return category.id;
  }
  const id = nextId("fee");
  s.categories.push({ id, name, frequency: input.frequency, optional: input.optional, icon: input.icon });
  for (const { value: classId } of classOptions()) {
    s.structures.push({ id: nextId("fs"), academicYear: currentYearName(), classId, categoryId: id, amount: input.amount ?? 0, effectiveFrom: nextBillingMonth() });
  }
  touch();
  writeAudit({ action: "created", area: "rules", item: `Fee category ${name}`, after: input.amount ? formatMoney(input.amount) : "No amount yet" });
  return id;
}

function archiveCategory(id: string) {
  const category = requireCategory(id);
  category.archived = true;
  touch();
  writeAudit({ action: "rule-changed", area: "rules", item: `Fee category ${category.name}`, before: "Billed", after: "Removed from future invoices" });
}

/* ── Assignment & concessions ─────────────────────────────────────────── */

function assignmentRow(student: FinanceStudent): AssignmentRow {
  const s = db();
  const categories = s.categories.filter((c) => !c.archived);
  const chosen = s.optional.get(student.id) ?? [];
  const fromSubject = new Map(categories.map((c) => [c.id, subjectFee(student.id, student.classId, c.id)]));
  const monthly = categories.filter((c) => c.frequency === "monthly" && fromSubject.get(c.id) !== "not-taken" && (!c.optional || chosen.includes(c.id)));
  /** Shown beside the optional fees: added by choice, or by the subject chosen. */
  const extra = (c: FeeCategory) => monthly.includes(c) ? c.optional || fromSubject.get(c.id) === "chosen" : c.optional && chosen.includes(c.id) && fromSubject.get(c.id) !== "not-taken";
  const lines = monthly.map((c) => ({ id: c.id, categoryId: c.id, amount: priceOf(student.classId, c.id) }));
  const discount = applyConcessions(lines, grantsFor(student.id));
  const grants = grantsFor(student.id).map((g) => ({ id: g.id, kind: g.kind, label: g.label, pending: false }));
  const waiting = s.concessions.filter((c) => c.studentId === student.id && c.status === "pending").map((c) => ({ id: c.id, kind: "custom" as const, label: c.label, pending: true }));
  return {
    student,
    base: sumMoney(monthly.filter((c) => !extra(c)).map((c) => priceOf(student.classId, c.id))),
    optional: categories.filter(extra).map((c) => ({ categoryId: c.id, label: c.name.replace(/ Fee$/, ""), amount: priceOf(student.classId, c.id) })),
    concessions: [...grants, ...waiting],
    net: sumMoney(lines.map((l) => l.amount)) - discount.total,
  };
}

function monthlyTuitionDiscount(studentId: string, percent: number): Paisa {
  const student = requireStudent(studentId);
  return percentOf(priceOf(student.classId, "tuition"), percent);
}

export interface ConcessionInput {
  studentIds: string[];
  percent: number;
  label: string;
  reason: string;
}

function checkConcession(input: Pick<ConcessionInput, "studentIds" | "percent">) {
  if (!input.studentIds.length) fail("Choose at least one student.");
  if (!(input.percent > 0 && input.percent <= 100)) fail("The discount must be between 1% and 100%.");
}

function concessionPreview(input: Pick<ConcessionInput, "studentIds" | "percent">): ConcessionPreview {
  checkConcession(input);
  const amounts = input.studentIds.map((id) => monthlyTuitionDiscount(id, input.percent));
  return { students: amounts.length, monthly: sumMoney(amounts), needApproval: amounts.filter((a) => needsApproval("discount", a)).length };
}

function applyConcession(input: ConcessionInput) {
  checkConcession(input);
  const s = db();
  const label = input.label.trim() || fail("Name the concession.");
  if (!input.reason.trim()) fail("Say why it is given.");
  let applied = 0;
  let pending = 0;
  for (const studentId of input.studentIds) {
    const student = requireStudent(studentId);
    if (s.concessions.some((c) => c.studentId === studentId && (c.status === "active" || c.status === "pending"))) continue;
    const monthly = monthlyTuitionDiscount(studentId, input.percent);
    const id = nextId("sc");
    if (needsApproval("discount", monthly)) {
      const request = openApproval({ kind: "discount", title: `${input.percent}% tuition discount`, detail: `${student.name} · ${student.label}`, amount: monthly, targetId: id, reason: input.reason.trim() });
      s.concessions.push({ id, studentId, label: `${label} ${input.percent}%`, percent: input.percent, scope: "tuition", status: "pending", approvalId: request.id });
      pending++;
    } else {
      s.concessions.push({ id, studentId, label: `${label} ${input.percent}%`, percent: input.percent, scope: "tuition", status: "active", approvalId: null });
      writeAudit({ action: "created", area: "billing", item: `Concession for ${student.name} (${student.label})`, after: `${label} ${input.percent}%` });
      applied++;
    }
  }
  touch();
  return { applied, pending, skipped: input.studentIds.length - applied - pending };
}

/** Yearly tuition (paisa) for a student at today's fee structure. */
export function yearlyTuition(studentId: string): Paisa {
  const student = requireStudent(studentId);
  return priceOf(student.classId, "tuition") * 12;
}

/**
 * Financial aid already approved by two people (Parents › Financial Aid):
 * becomes an active tuition concession straight away, replacing an older one.
 * Future invoices carry it; the change is audited here and in Parents.
 */
export function grantAidConcession(input: { studentIds: string[]; percent: number; label: string; approvedBy: string }): { ids: string[] } {
  checkConcession(input);
  const s = db();
  const ids: string[] = [];
  for (const studentId of input.studentIds) {
    const student = requireStudent(studentId);
    for (const c of s.concessions) if (c.studentId === studentId && (c.status === "active" || c.status === "pending")) c.status = "removed";
    const id = nextId("sc");
    s.concessions.push({ id, studentId, label: `${input.label} ${input.percent}%`, percent: input.percent, scope: "tuition", status: "active", approvalId: null });
    writeAudit({ action: "created", area: "billing", item: `Financial aid concession for ${student.name} (${student.label})`, after: `${input.label} ${input.percent}% · approved by ${input.approvedBy}` });
    ids.push(id);
  }
  touch();
  return { ids };
}

function removeConcessions(studentIds: string[]) {
  const s = db();
  let removed = 0;
  for (const c of s.concessions) {
    if (!studentIds.includes(c.studentId) || c.status !== "active") continue;
    c.status = "removed";
    removed++;
    writeAudit({ action: "updated", area: "billing", item: `Concession for ${requireStudent(c.studentId).name}`, before: c.label, after: "Removed" });
  }
  touch();
  return removed;
}

function updateOptionalFees({ studentIds, categoryId, add }: { studentIds: string[]; categoryId: string; add: boolean }) {
  const s = db();
  const category = requireCategory(categoryId);
  if (!category.optional) fail("Only optional fees can be added or removed.");
  let changed = 0;
  for (const id of studentIds) {
    requireStudent(id);
    const list = new Set(s.optional.get(id) ?? []);
    if (list.has(categoryId) === add) continue;
    if (add) list.add(categoryId);
    else list.delete(categoryId);
    s.optional.set(id, [...list]);
    changed++;
  }
  if (changed) {
    touch();
    writeAudit({ action: "updated", area: "billing", item: `${category.name} for ${plural(changed, "student")}`, after: add ? "Added" : "Removed" });
  }
  return changed;
}

/** What switching a rule on or off would change each month. */
function rulePreview(id: string, enabled: boolean): ConcessionPreview {
  const s = db();
  const next = s.rules.map((r) => (r.id === id ? { ...r, enabled } : r));
  const rule = next.find((r) => r.id === id) ?? fail("Rule not found.");
  let students = 0;
  let monthly = 0;
  for (const student of s.students.values()) {
    const line = [{ id: "tuition", categoryId: "tuition", amount: priceOf(student.classId, "tuition") }];
    // Early payment is taken at the counter by anyone who pays on time.
    const diff = rule.kind === "early" ? percentOf(line[0].amount, rule.percent) : Math.abs(applyConcessions(line, grantsFor(student.id, next)).total - applyConcessions(line, grantsFor(student.id)).total);
    if (diff > 0) {
      students++;
      monthly += diff;
    }
  }
  return { students, monthly, needApproval: 0 };
}

function setRuleEnabled(id: string, enabled: boolean) {
  const rule = db().rules.find((r) => r.id === id) ?? fail("Rule not found.");
  rule.enabled = enabled;
  touch();
  writeAudit({ action: "rule-changed", area: "rules", item: rule.name, before: enabled ? "Off" : "On", after: enabled ? "On" : "Off" });
}

function addRule(input: { name: string; percent: number; classId: string }) {
  const name = input.name.trim() || fail("Name the rule.");
  if (!(input.percent > 0 && input.percent <= 100)) fail("The discount must be between 1% and 100%.");
  const rule: ConcessionRule = { id: nextId("rule"), kind: "custom", name, enabled: false, percent: input.percent, scope: "tuition", classId: input.classId };
  db().rules.push(rule);
  touch();
  writeAudit({ action: "created", area: "rules", item: `Concession rule ${name}`, after: `${input.percent}% for Class ${input.classId.slice(1)} (off)` });
  return rule.id;
}

function scholarships(): ScholarshipCard[] {
  return db().scholarships.map((sch) => {
    const students = sch.awards.map((a) => requireStudent(a.studentId));
    const percents = sch.awards.map((a) => a.percent);
    const low = Math.min(...percents);
    const high = Math.max(...percents);
    return {
      id: sch.id,
      name: sch.name,
      students,
      percentLabel: low === high ? `${low}%` : `${low}–${high}%`,
      percent: Math.round(percents.reduce((a, b) => a + b, 0) / percents.length),
      annual: sumMoney(sch.awards.map((a) => percentOf(priceOf(requireStudent(a.studentId).classId, "tuition") * 12, a.percent))),
    };
  });
}

/* ── Invoicing ────────────────────────────────────────────────────────── */

function draftsFor(month: string) {
  const s = db();
  const billed = new Set<string>();
  for (const invoice of s.invoices) if (invoice.month === month) for (const l of invoice.lines) billed.add(billedKey(invoice.studentId, l.categoryId));
  const linked = [...new Set(academicData().subjects.flatMap((x) => (x.linkedFeeCategoryId ? [x.linkedFeeCategoryId] : [])))];
  const students: BillableStudent[] = [...s.students.values()].map((x) => ({
    id: x.id,
    classId: x.classId,
    optionalCategoryIds: s.optional.get(x.id) ?? [],
    excludedCategoryIds: linked.filter((id) => subjectFee(x.id, x.classId, id) === "not-taken"),
    grants: grantsFor(x.id),
  }));
  return buildInvoiceDrafts({ month, students, categories: s.categories, structures: s.structures, billed });
}

function invoicePreview(month = nextBillingMonth()): InvoicePreviewData {
  const s = db();
  const drafts = draftsFor(month);
  const totals = previewTotals(drafts);
  return {
    month,
    monthLabel: monthLabel(month, "bs"),
    ...totals,
    skipped: s.students.size - drafts.length,
    rows: drafts
      .map((d) => {
        const x = requireStudent(d.studentId);
        return { studentId: x.id, name: x.name, classLabel: x.label, gross: d.gross, concession: d.concession, net: d.net, items: d.lines.map((l) => l.label) };
      })
      .sort((a, b) => a.classLabel.localeCompare(b.classLabel, undefined, { numeric: true }) || a.name.localeCompare(b.name)),
  };
}

function generateInvoices(month: string) {
  const s = db();
  const drafts = draftsFor(month);
  if (!drafts.length) fail("Everyone is already billed for this month.");
  const dueDate = `${month}-${String(s.settings.general.dueDay).padStart(2, "0")}`;
  for (const d of drafts) {
    issueInvoice({ studentId: d.studentId, month, dueDate, source: "manual", lines: d.lines.map((l) => ({ ...l, kind: "fee" as const })) });
  }
  touch();
  const totals = previewTotals(drafts);
  writeAudit({ action: "generated", area: "billing", item: `${plural(totals.students, "invoice")} for ${monthLabel(month)}`, after: formatMoney(totals.net) });
  return totals;
}

/* ── Collection ───────────────────────────────────────────────────────── */

const hit = (student: FinanceStudent): StudentSearchHit => ({ student, due: dueOf(student.id), overdue: derived().defaulters.has(student.id) });

function searchStudents(query: string, limit = 8): StudentSearchHit[] {
  const s = db();
  const term = query.trim().toLowerCase();
  if (!term) {
    // Nothing typed: the counter starts with the families who owe the most.
    return [...derived().duesByStudent.keys()].map((id) => hit(requireStudent(id))).sort((a, b) => b.due - a.due || a.student.id.localeCompare(b.student.id)).slice(0, limit);
  }
  const digits = term.replace(/\D/g, "");
  const out: StudentSearchHit[] = [];
  for (const x of s.students.values()) {
    const found = matches(term, x.name, x.admissionNo, `${x.label}`) || (digits.length >= 5 && normalizePhone(x.guardianPhone).includes(digits)) || (/^\d{1,2}$/.test(term) && x.roll === Number(term));
    if (found) out.push(hit(x));
    if (out.length >= 40) break;
  }
  return out.sort((a, b) => Number(b.student.name.toLowerCase().startsWith(term)) - Number(a.student.name.toLowerCase().startsWith(term)) || b.due - a.due).slice(0, limit);
}

function recentStudents(): FinanceStudent[] {
  const ids = [...db().receipts].filter((r) => r.source === "counter").sort((a, b) => b.paidAt.localeCompare(a.paidAt)).map((r) => r.studentId);
  return [...new Set(ids)].slice(0, 5).map(requireStudent);
}

/** "Sibling discount 10%", "Merit scholarship 50%", "Staff child 100%". */
function describeGrant(g: Grant): string {
  if (g.kind === "sibling") return `Sibling discount ${g.percent}%`;
  if (g.kind === "scholarship") return g.label.replace(/ (\d+%)$/, " scholarship $1");
  return g.label;
}

function feeSheet(studentId: string): FeeSheet {
  const s = db();
  const student = requireStudent(studentId);
  const lines = [...openLinesOf(studentId)].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const charges = lateFeeCharges(studentId);
  const grant = grantsFor(studentId)[0];
  return {
    student,
    lines,
    lateFees: charges.map((c) => ({ lineId: c.lineId, base: c.base, fee: c.fee, days: c.days })),
    concessionLabel: grant ? describeGrant(grant) : null,
    advance: sumMoney(liveReceipts().filter((r) => r.studentId === studentId).map((r) => r.advance)),
    cashClosed: Boolean(isDayClosed(financeToday())),
    nextReceiptNo: nextNumber(s.receiptCounters, financeToday(), s.settings.receiptFormat).number,
    pendingWaivers: charges.filter((c) => pendingFor("waiver", c.lineId)).map((c) => c.lineId),
  };
}

/** Payments being processed, by idempotency key: a double click gets the same answer. */
const inFlight = tenantMap<string, Promise<CollectResult>>("finance-in-flight");

function takePayment(req: CollectRequest): CollectResult {
  const s = db();
  const done = s.idempotency.get(req.idempotencyKey);
  if (done) return { receipt: requireReceipt(done), duplicate: true };
  requireStudent(req.studentId);
  if (!req.idempotencyKey) fail("This payment has no key. Start it again.");
  if (isDayClosed(financeToday())) fail("Today is closed. The counter reopens tomorrow.");
  if (!s.settings.paymentMethods[req.method]) fail("That payment method is switched off.");
  if (!Number.isInteger(req.amount) || req.amount <= 0) fail("Enter an amount greater than zero.");
  if (req.method !== "cash" && !req.reference.trim()) fail("Enter the transaction reference.");
  if (req.method === "cash" && req.received !== null && req.received < req.amount) fail("Cash received is less than the amount.");
  const ref = normalizeRef(req.reference);
  if (req.method !== "cash" && s.receipts.some((r) => r.method === req.method && r.reference && normalizeRef(r.reference) === ref && !derived().voided.has(r.id))) {
    fail("This reference already has a receipt.");
  }
  const own = openLinesOf(req.studentId);
  const chosen = own.filter((l) => req.lineIds.includes(l.lineId));
  if (chosen.length !== req.lineIds.length) fail("Some of these dues have changed. Check the list and try again.");
  const fees = lateFeeCharges(req.studentId).filter((c) => req.lateFeeLineIds.includes(c.lineId));
  if (!chosen.length && !fees.length) fail("Choose what to pay.");
  // Everything is checked; from here the payment goes through.
  let lines = chosen;
  const lateInvoice = fees.length ? chargeLateFees(req.studentId, fees.map((f) => f.lineId), "manual") : null;
  if (lateInvoice) {
    lines = [...chosen, ...openLinesOf(req.studentId).filter((l) => l.invoiceId === lateInvoice.id)];
    writeAudit({ action: "created", area: "billing", item: `Late fee invoice ${lateInvoice.number}`, after: formatMoney(sumMoney(lateInvoice.lines.map((l) => l.amount))), rule: lateFeeText(s.settings.lateFee) });
  }
  const receipt = issueReceipt({
    studentId: req.studentId, lines, amount: req.amount, method: req.method, reference: req.method === "cash" ? null : req.reference.trim(),
    idempotencyKey: req.idempotencyKey, source: "counter", remarks: req.remarks.trim(), received: req.received,
  });
  return { receipt, duplicate: false };
}

function confirmPayment(req: CollectRequest): Promise<CollectResult> {
  const running = inFlight.get(req.idempotencyKey);
  if (running) return running.then((r) => ({ ...r, duplicate: true }));
  const job = write(() => takePayment(req)).finally(() => inFlight.delete(req.idempotencyKey));
  inFlight.set(req.idempotencyKey, job);
  return job;
}

function waiveLateFee(studentId: string, lineId: string, reason: string): { status: "waived" | "pending" } {
  const s = db();
  const student = requireStudent(studentId);
  const charge = lateFeeCharges(studentId).find((c) => c.lineId === lineId) ?? fail("There is no late fee to waive.");
  if (!reason.trim()) fail("Say why it is waived.");
  if (pendingFor("waiver", lineId)) fail("A waiver is already waiting for approval.");
  if (needsApproval("waiver", charge.fee)) {
    openApproval({ kind: "waiver", title: `Waive late fee ${formatMoney(charge.fee)}`, detail: `${student.name} · ${student.label}`, amount: charge.fee, targetId: lineId, reason: reason.trim() });
    return { status: "pending" };
  }
  s.lateFeeHandled.add(lineId);
  touch();
  writeAudit({ action: "waived", area: "payments", item: `Late fee – ${student.name} (${student.label}): ${reason.trim()}`, before: formatMoney(charge.fee), after: formatMoney(0) });
  return { status: "waived" };
}

/* ── Payments & receipts ──────────────────────────────────────────────── */

function paymentsStats(): PaymentsStats {
  const s = db();
  const month = s.receipts.filter((r) => monthOf(r.paidAt) === FINANCE_MONTH);
  const figures = monthFigures();
  const collected = figures[figures.length - 1].collected;
  const shares = methodShares();
  const total = sumMoney(shares.map((x) => x.amount));
  const change = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 100) : 0);
  const days = [...new Set(month.map((r) => dayOf(r.paidAt)))].sort();
  return {
    receipts: month.length,
    receiptsChangePct: change(month.length, PRIOR_PERIOD.receipts),
    collected,
    collectedChangePct: change(collected, PRIOR_PERIOD.collected),
    onlinePct: shareOf(sumMoney(shares.filter((x) => ONLINE.has(x.method)).map((x) => x.amount)), total),
    voided: s.voids.filter((v) => monthOf(v.at) === FINANCE_MONTH).length,
    receiptTrend: days.map((d) => month.filter((r) => dayOf(r.paidAt) === d).length),
    todayReceipts: month.filter((r) => dayOf(r.paidAt) === financeToday()).length,
  };
}

export function invoiceRow(invoice: Invoice): InvoiceRow {
  const x = requireStudent(invoice.studentId);
  const { adjustByLine } = derived();
  const total = sumMoney(invoice.lines.map((l) => l.amount - l.concession + (adjustByLine.get(l.id) ?? 0)));
  const open = sumMoney(openLinesOf(invoice.studentId).filter((l) => l.invoiceId === invoice.id).map((l) => l.open));
  const status = open <= 0 ? "paid" : invoice.dueDate < financeToday() ? "overdue" : open < total ? "partial" : "due";
  return { invoice, studentName: x.name, classLabel: x.label, total, open, status };
}

function paymentsPage(q: PaymentsQuery): PaymentsPageData {
  const s = db();
  const term = q.search.trim().toLowerCase();
  const inRange = (stamp: string) => (!q.from || dayOf(stamp) >= q.from) && (!q.to || dayOf(stamp) <= q.to);
  const inClass = (studentId: string) => q.classId === "all" || s.students.get(studentId)?.classId === q.classId;

  const receiptMatches = (r: (typeof s.receipts)[number]) =>
    inClass(r.studentId) &&
    (q.method === "all" || r.method === q.method) &&
    (q.cashier === "all" || r.cashierName === q.cashier) &&
    (!term || matches(term, r.number, r.studentName, r.reference));

  const receipts = s.receipts
    .filter((r) => inRange(r.paidAt) && receiptMatches(r))
    .map((receipt) => ({ receipt, status: receiptStatus(receipt) }))
    .filter((r) => q.status === "all" || q.tab !== "receipts" || r.status === q.status)
    .sort((a, b) => b.receipt.number.localeCompare(a.receipt.number));

  const openByInvoice = new Map<string, Paisa>();
  for (const l of derived().open) openByInvoice.set(l.invoiceId, (openByInvoice.get(l.invoiceId) ?? 0) + l.open);
  const quickStatus = (i: Invoice) => {
    const open = openByInvoice.get(i.id) ?? 0;
    if (!open) return "paid";
    if (i.dueDate < financeToday()) return "overdue";
    return open < sumMoney(i.lines.map((l) => l.amount - l.concession)) ? "partial" : "due";
  };
  const invoices = s.invoices
    .filter((i) => (!q.from || i.issueDate >= q.from || openByInvoice.has(i.id)) && (!q.to || i.issueDate <= q.to) && inClass(i.studentId))
    .filter((i) => !term || matches(term, i.number, s.students.get(i.studentId)?.name))
    .filter((i) => q.status === "all" || q.tab !== "invoices" || quickStatus(i) === q.status)
    .sort((a, b) => b.number.localeCompare(a.number));

  // Requests waiting for a decision are listed whatever the date range.
  const refunds = s.refunds
    .map((refund) => ({ refund, receipt: requireReceipt(refund.receiptId), approval: approvalById(refund.approvalId)! }))
    .filter((r) => (r.approval.status === "pending" || inRange(r.refund.requestedAt)) && receiptMatches(r.receipt))
    .sort((a, b) => Number(b.approval.status === "pending") - Number(a.approval.status === "pending") || b.refund.requestedAt.localeCompare(a.refund.requestedAt));
  const pendingVoids = s.approvals.filter((a) => a.kind === "void" && a.status === "pending").map((approval) => ({ receipt: requireReceipt(approval.targetId), voidRecord: null, approval }));
  const done = s.voids.map((voidRecord) => ({ receipt: requireReceipt(voidRecord.receiptId), voidRecord, approval: approvalById(voidRecord.approvalId) }));
  const voidList = [...pendingVoids, ...done.filter((v) => inRange(v.voidRecord.at)).reverse()].filter((v) => receiptMatches(v.receipt));

  const counts: Record<PaymentsTab, number> = {
    receipts: receipts.length,
    invoices: invoices.length,
    refunds: refunds.length,
    voided: voidList.length,
  };
  const pick = <T>(tab: PaymentsTab, list: T[]) => (q.tab === tab ? paginate(list, q.page, q.pageSize) : []);
  return {
    receipts: pick("receipts", receipts),
    invoices: pick("invoices", invoices).map(invoiceRow),
    refunds: pick("refunds", refunds),
    voided: pick("voided", voidList),
    total: counts[q.tab],
    counts,
  };
}

function receiptDetail(id: string): ReceiptDetail {
  const s = db();
  const receipt = requireReceipt(id);
  const voidRecord = s.voids.find((v) => v.receiptId === id) ?? null;
  const refunds = s.refunds.filter((r) => r.receiptId === id);
  const approval = pendingFor("void", id) ?? refunds.map((r) => approvalById(r.approvalId)).find((a) => a?.status === "pending") ?? null;
  return {
    receipt,
    status: receiptStatus(receipt),
    voidRecord,
    refunds,
    approval,
    amountInWords: amountInWords(receipt.amount),
    guardianName: s.students.get(receipt.studentId)?.guardianName ?? "",
  };
}

/* ── Voids, refunds & approvals ───────────────────────────────────────── */

function checkVoidable(receiptId: string) {
  const receipt = requireReceipt(receiptId);
  if (derived().voided.has(receiptId)) fail("This receipt is already void.");
  if (receipt.method === "cash" && isDayClosed(dayOf(receipt.paidAt))) fail(`The cash for ${formatDayMonth(dayOf(receipt.paidAt))} is counted and closed. Refund it instead.`);
  return receipt;
}

function recordVoid(receiptId: string, approval: ApprovalRequest) {
  const s = db();
  const receipt = requireReceipt(receiptId);
  s.voids.push(freezeDeep({ id: nextId("void"), receiptId, reason: approval.reason, approvalId: approval.id, requestedBy: approval.requestedBy.name, approvedBy: approval.decidedBy?.name ?? approval.requestedBy.name, at: approval.decidedAt ?? financeNow() }));
  touch();
  writeAudit({ action: "voided", area: "payments", item: `Receipt ${receipt.number} voided — reason: ${approval.reason}`, before: "Paid", after: "Void", reason: approval.reason, record: receiptRef(receipt), targets: [receipt.studentId], changes: [{ field: "status", label: "Status", before: "Paid", after: "Void" }, { field: "amount", label: "Amount that counts", before: formatMoney(receipt.amount), after: formatMoney(0) }] });
}

function requestVoid(receiptId: string, reason: string): { status: "voided" | "pending" } {
  const receipt = checkVoidable(receiptId);
  if (!reason.trim()) fail("A reason is required to void a receipt.");
  if (pendingFor("void", receiptId)) fail("A void is already waiting for approval.");
  if (db().refunds.some((r) => r.receiptId === receiptId && approvalById(r.approvalId)?.status !== "rejected")) fail("This receipt has a refund, so it can't be voided.");
  const input = { kind: "void" as const, title: `Void ${receipt.number}`, detail: `${receipt.studentName} · ${receipt.classLabel}`, amount: receipt.amount, targetId: receiptId, reason: reason.trim() };
  if (needsApproval("void", receipt.amount)) {
    openApproval(input);
    return { status: "pending" };
  }
  const user = currentUser();
  const request: ApprovalRequest = { ...input, id: nextId("ap"), requestedBy: user, requestedAt: financeNow(), status: "approved", decidedBy: user, decidedAt: financeNow() };
  db().approvals.push(request);
  recordVoid(receiptId, request);
  return { status: "voided" };
}

/** What can still be returned from a receipt. */
export function refundable(receiptId: string): Paisa {
  const receipt = requireReceipt(receiptId);
  if (derived().voided.has(receiptId)) return 0;
  const taken = db().refunds.filter((r) => r.receiptId === receiptId && approvalById(r.approvalId)?.status !== "rejected");
  return receipt.amount - sumMoney(taken.map((r) => r.amount));
}

function requestRefund(receiptId: string, amount: Paisa, reason: string): { status: "refunded" | "pending" } {
  const s = db();
  const receipt = requireReceipt(receiptId);
  if (!reason.trim()) fail("A reason is required for a refund.");
  if (pendingFor("void", receiptId)) fail("A void is waiting for approval on this receipt.");
  if (!Number.isInteger(amount) || amount <= 0) fail("Enter the amount to return.");
  if (amount > refundable(receiptId)) fail(`At most ${formatMoney(refundable(receiptId))} can be returned.`);
  const input = { kind: "refund" as const, title: `Refund ${receipt.number}`, detail: `${receipt.studentName} · ${receipt.classLabel}`, amount, targetId: receiptId, reason: reason.trim() };
  const waits = needsApproval("refund", amount);
  let request: ApprovalRequest;
  if (waits) request = openApproval(input);
  else {
    const user = currentUser();
    request = { ...input, id: nextId("ap"), requestedBy: user, requestedAt: financeNow(), status: "approved", decidedBy: user, decidedAt: financeNow() };
    s.approvals.push(request);
  }
  s.refunds.push(freezeDeep({ id: nextId("rf"), receiptId, amount, reason: reason.trim(), approvalId: request.id, requestedBy: request.requestedBy.name, requestedAt: request.requestedAt }));
  touch();
  if (!waits) writeAudit({ action: "refunded", area: "payments", item: `Refund on ${receipt.number}: ${reason.trim()}`, after: formatMoney(amount), reason: reason.trim(), record: receiptRef(receipt), targets: [receipt.studentId] });
  return { status: waits ? "pending" : "refunded" };
}

export interface ApprovalView {
  request: ApprovalRequest;
  decision: Decision;
}

function approvals(kinds: ApprovalKind[], status: ApprovalRequest["status"] | "all" = "pending"): ApprovalView[] {
  const s = db();
  return s.approvals
    .filter((a) => kinds.includes(a.kind) && (status === "all" || a.status === status))
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
    .map((request) => ({ request: { ...request }, decision: canDecide(request, currentUser(), s.settings.approvals) }));
}

function decide(id: string, approve: boolean): ApprovalRequest {
  const s = db();
  const request = approvalById(id) ?? fail("Request not found.");
  const user = currentUser();
  const decision = canDecide(request, user, s.settings.approvals);
  if (!decision.ok) fail(decision.reason);
  if (approve && request.kind === "void") checkVoidable(request.targetId);
  request.status = approve ? "approved" : "rejected";
  request.decidedBy = user;
  request.decidedAt = financeNow();
  touch();
  resolveNotification({ module: "finance", recordId: id, outcome: approve ? "Approved" : "Rejected" });
  const routes = { refund: "/finance/payments?tab=refunds", void: "/finance/payments?tab=voided", discount: "/finance/assign", waiver: "/finance/dues", expense: "/finance/expenses" } as const;
  emitNotification("request-decided", { id, to: { userIds: [request.requestedBy.id] }, data: { what: request.title, outcome: approve ? "approved" : "rejected", by: user.name, note: request.detail, route: routes[request.kind] } });
  const about = s.receiptById.get(request.targetId);
  writeAudit({ action: approve ? "approved" : "rejected", area: "approvals", item: `${request.title} · ${request.detail}`, before: "Pending", after: approve ? "Approved" : "Rejected", reason: request.reason, record: about ? receiptRef(about) : undefined });

  if (request.kind === "void" && approve) recordVoid(request.targetId, request);
  if (request.kind === "refund" && approve) writeAudit({ action: "refunded", area: "payments", item: `${request.title}: ${request.reason}`, after: formatMoney(request.amount), reason: request.reason, record: about ? receiptRef(about) : undefined });
  if (request.kind === "discount") {
    const concession = s.concessions.find((c) => c.id === request.targetId);
    if (concession) concession.status = approve ? "active" : "rejected";
  }
  if (request.kind === "waiver" && approve) {
    s.lateFeeHandled.add(request.targetId);
    writeAudit({ action: "waived", area: "payments", item: `Late fee – ${request.detail}`, before: formatMoney(request.amount), after: formatMoney(0) });
  }
  if (request.kind === "expense") {
    const expense = s.expenses.find((e) => e.id === request.targetId);
    if (expense) expense.status = approve ? "approved" : "rejected";
  }
  touch();
  return { ...request };
}

/* ── Dues & reminders ─────────────────────────────────────────────────── */

function defaulterRows(): DefaulterRow[] {
  const s = db();
  const today = financeToday();
  const lastReminder = new Map<string, ReminderLog>();
  for (const r of s.reminders) {
    const prev = lastReminder.get(r.studentId);
    if (!prev || r.at > prev.at) lastReminder.set(r.studentId, r);
  }
  const promises = new Map(s.promises.map((p) => [p.studentId, p]));
  const plans = new Map(s.plans.map((p) => [p.studentId, p]));
  return [...derived().duesByStudent.entries()].map(([id, lines]) => {
    const oldest = lines.reduce((a, b) => (b.dueDate < a.dueDate ? b : a));
    const days = daysOverdue(oldest.dueDate, today);
    const plan = plans.get(id) ?? null;
    return {
      student: requireStudent(id),
      due: sumMoney(lines.map((l) => l.open)),
      oldestDueDate: oldest.dueDate,
      oldestMonth: bsMonthName(oldest.month),
      days,
      bucket: bucketOf(days),
      lastReminder: lastReminder.get(id) ?? null,
      promise: promises.get(id) ?? null,
      plan,
      status: plan ? "plan" : days > s.settings.lateFee.afterDays ? "overdue" : "due",
    };
  });
}

function duesSummary(): DuesSummary {
  const s = db();
  const today = financeToday();
  const open = derived().dues;
  const over30 = open.filter((l) => daysOverdue(l.dueDate, today) > 30);
  const sent = s.reminders.filter((r) => monthOf(r.at) === FINANCE_MONTH);
  const owing = derived().duesByStudent;
  const promises = s.promises.filter((p) => owing.has(p.studentId));
  return {
    outstanding: outstandingTotal(),
    students: owing.size,
    over30: sumMoney(over30.map((l) => l.open)),
    over30Students: new Set(over30.map((l) => l.studentId)).size,
    promised: promises.length,
    promisedAmount: sumMoney(promises.map((p) => Math.min(p.amount, dueOf(p.studentId)))),
    plans: s.plans.filter((p) => owing.has(p.studentId)).length,
    trend: [...monthHistory().map((m) => m.billed - m.collected), outstandingTotal()],
    aging: agingSummary(open, today),
    remindersSent: sent.length,
    deliveredPct: shareOf(sent.filter((r) => r.status === "delivered").length, sent.length),
  };
}

export interface DefaulterQuery {
  bucket: AgingBucketId | "all";
  search: string;
  page: number;
  pageSize: number;
}

function defaulters(q: DefaulterQuery) {
  const term = q.search.trim().toLowerCase();
  const rows = defaulterRows()
    .filter((r) => (q.bucket === "all" || r.bucket === q.bucket) && (!term || matches(term, r.student.name, r.student.label, r.student.guardianName, r.student.guardianPhone)))
    .sort((a, b) => b.due - a.due || b.days - a.days || a.student.id.localeCompare(b.student.id));
  return { rows: paginate(rows, q.page, q.pageSize), total: rows.length, ids: rows.map((r) => r.student.id) };
}

function sendReminders(studentIds: string[], channel: ReminderLog["channel"] = "sms") {
  const s = db();
  const owing = studentIds.filter((id) => derived().duesByStudent.has(id));
  if (!owing.length) fail("None of these students owe anything.");
  const at = financeNow();
  for (const studentId of owing) s.reminders.push({ id: nextId("rl"), studentId, at, channel, status: "delivered", source: "manual" });
  toParents(owing, { source: "finance", trigger: "Fee reminder (manual)", channels: [channel === "sms" ? "sms" : "app"], title: "Fee reminder", body: `Dear Parent, fees are due. Please pay at the earliest to avoid a late fee. ${smsSignature()}`, kind: "reminder", label: owing.length === 1 ? "1 family" : `${owing.length} families` });
  touch();
  for (const studentId of owing.slice(0, 50)) {
    const due = sumMoney((derived().duesByStudent.get(studentId) ?? []).map((l) => l.open));
    emitNotification("fee-overdue", { id: `due:${studentId}`, to: { studentIds: [studentId] }, auto: "Fee reminder", data: { amount: formatMoney(due), person: requireStudent(studentId).name } });
  }
  writeAudit({ action: "reminded", area: "billing", item: owing.length === 1 ? `Reminder to ${requireStudent(owing[0]).guardianName}` : `Reminders to ${plural(owing.length, "family", "families")}`, after: channel === "sms" ? "SMS" : "App" });
  return owing.length;
}

function savePromise(input: { studentId: string; date: string; amount: Paisa; note: string }) {
  const s = db();
  const student = requireStudent(input.studentId);
  if (!input.date || input.date < financeToday()) fail("Choose today or a later date.");
  if (input.amount <= 0 || input.amount > dueOf(input.studentId)) fail("The promise must be between zero and what is owed.");
  s.promises = [...s.promises.filter((p) => p.studentId !== input.studentId), { id: nextId("pp"), ...input }];
  touch();
  writeAudit({ action: "updated", area: "billing", item: `Promise to pay – ${student.name} (${student.label})`, after: `${formatMoney(input.amount)} by ${formatDate(input.date)}` });
}

export const planInstalments = (total: Paisa, count: number, firstDue: string) =>
  // Whole rupees where the total allows it; the first instalments take the remainder.
  (total % 100 ? splitMoney(total, count) : splitMoney(total / 100, count).map((x) => x * 100)).map((amount, i) => ({ dueDate: addDays(firstDue, i * 30), amount }));

function createPlan(input: { studentId: string; count: number; firstDue: string }) {
  const s = db();
  const student = requireStudent(input.studentId);
  const total = dueOf(input.studentId);
  if (!total) fail("There is nothing to pay in instalments.");
  if (!Number.isInteger(input.count) || input.count < 2 || input.count > 12) fail("Choose 2 to 12 instalments.");
  if (!input.firstDue || input.firstDue < financeToday()) fail("The first instalment must be today or later.");
  s.plans = [...s.plans.filter((p) => p.studentId !== input.studentId), { id: nextId("plan"), studentId: input.studentId, total, instalments: planInstalments(total, input.count, input.firstDue), createdAt: financeNow(), createdBy: currentUser().name }];
  touch();
  writeAudit({ action: "created", area: "billing", item: `Payment plan – ${student.name} (${student.label})`, after: `${formatMoney(total)} in ${input.count} instalments` });
}

/* ── Late fees ────────────────────────────────────────────────────────── */

function lateFeePreview(): LateFeePreview {
  const s = db();
  const preview = lateFeePreviewRows();
  const featured = (id: string) => (id.startsWith("stu-") ? 0 : 1);
  return {
    rows: preview.rows
      .map((r) => ({ student: requireStudent(r.studentId), due: dueOf(r.studentId), base: r.base, fee: r.fee, lineIds: r.lineIds }))
      .sort((a, b) => featured(a.student.id) - featured(b.student.id) || a.student.id.localeCompare(b.student.id)),
    students: preview.students,
    total: preview.total,
    applyDate: `${addMonths(FINANCE_MONTH, 1)}-${String(s.settings.lateFee.applyDay).padStart(2, "0")}`,
    rule: lateFeeText(s.settings.lateFee),
    scheduled: s.lateFeeRun ? { ...s.lateFeeRun } : null,
  };
}

function scheduleLateFees(waivedStudentIds: string[]) {
  const s = db();
  const preview = lateFeePreview();
  const rows = preview.rows.filter((r) => !waivedStudentIds.includes(r.student.id));
  if (!rows.length) fail("There is nothing to apply.");
  s.lateFeeRun = {
    applyDate: preview.applyDate,
    lineIds: rows.flatMap((r) => r.lineIds),
    waivedStudentIds,
    students: rows.length,
    total: sumMoney(rows.map((r) => r.fee)),
    scheduledBy: currentUser().name,
  };
  touch();
  writeAudit({ action: "updated", area: "billing", item: `Late fees scheduled for ${formatDate(preview.applyDate)}`, after: `${plural(rows.length, "student")} · ${formatMoney(s.lateFeeRun.total)}`, rule: preview.rule });
  return s.lateFeeRun;
}

function cancelLateFeeRun() {
  const s = db();
  if (!s.lateFeeRun) return;
  s.lateFeeRun = null;
  touch();
  writeAudit({ action: "updated", area: "billing", item: "Scheduled late fees", before: "Scheduled", after: "Cancelled" });
}

/** Runs the confirmed preview (the schedule does this on its date). */
function runLateFees() {
  const s = db();
  const run = s.lateFeeRun ?? fail("Schedule the late fees first.");
  const preview = lateFeePreview();
  let charged = 0;
  let total = 0;
  for (const row of preview.rows) {
    if (run.waivedStudentIds.includes(row.student.id)) {
      row.lineIds.forEach((id) => s.lateFeeHandled.add(id));
      writeAudit({ action: "waived", area: "payments", item: `Late fee – ${row.student.name} (${row.student.label})`, before: formatMoney(row.fee), after: formatMoney(0) });
      continue;
    }
    const invoice = chargeLateFees(row.student.id, row.lineIds.filter((id) => run.lineIds.includes(id)), "auto");
    if (!invoice) continue;
    charged++;
    total += sumMoney(invoice.lines.map((l) => l.amount));
  }
  s.lateFeeRun = null;
  touch();
  writeAudit({ action: "generated", area: "billing", item: `Late fees for ${plural(charged, "student")}`, after: formatMoney(total), auto: true, rule: preview.rule });
  return { charged, total };
}

/* ── Reconciliation ───────────────────────────────────────────────────── */

function reconciliation(): ReconciliationSummary {
  const s = db();
  const all = [...s.matches.values()];
  const count = (status: string) => all.filter((m) => m.status === status).length;
  const today = liveReceipts().filter((r) => dayOf(r.paidAt) === financeToday());
  const gateways = GATEWAYS.map((id) => {
    const own = today.filter((r) => r.method === id);
    const last = own.map((r) => r.paidAt).sort();
    return { id, connected: s.settings.paymentMethods[id], today: sumMoney(own.map((r) => r.amount)), lastAt: last[last.length - 1] ?? null };
  });
  return {
    auto: count("auto"),
    review: count("review"),
    unmatched: count("unmatched"),
    matched: count("auto") + count("confirmed"),
    settledToday: sumMoney(gateways.map((g) => g.today)),
    gateways,
    statement: { ...s.statement },
  };
}

export type MatchTab = "matched" | "review" | "unmatched";

function transactions(tab: MatchTab): TransactionRow[] {
  const s = db();
  return s.txns
    .filter((t) => {
      const status = s.matches.get(t.id)?.status;
      return tab === "matched" ? status === "auto" || status === "confirmed" : status === tab;
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((txn) => {
      const match = s.matches.get(txn.id)!;
      return {
        txn,
        match,
        student: match.studentId ? requireStudent(match.studentId) : null,
        candidates: match.candidates.map((c) => ({ ...c, student: requireStudent(c.studentId) })),
      };
    });
}

function confirmOne(txnId: string, studentId?: string) {
  const s = db();
  const txn = s.txns.find((t) => t.id === txnId) ?? fail("Transaction not found.");
  const match = s.matches.get(txnId) ?? fail("This transaction has not been checked yet.");
  if (match.receiptId) fail("This transaction already has a receipt.");
  const chosen = studentId ?? match.studentId ?? (match.candidates.length === 1 ? match.candidates[0].studentId : null) ?? fail("Choose which student this is for.");
  const student = requireStudent(chosen);
  const invoiceId = match.candidates.find((c) => c.studentId === chosen)?.invoiceId ?? null;
  const receipt = issueReceipt({
    studentId: chosen, lines: linesForMatch(chosen, invoiceId), amount: txn.amount, method: txn.method,
    reference: txn.reference, idempotencyKey: `match-${txn.id}`, source: "counter",
  });
  const suggested = match.candidates.some((c) => c.studentId === chosen);
  s.matches.set(txnId, { ...match, status: "confirmed", studentId: chosen, invoiceId, receiptId: receipt.id, reason: suggested ? match.reason : "manual" });
  touch();
  writeAudit({ action: "matched", area: "payments", item: `${txn.reference} matched to ${student.name} (${student.label})`, after: receipt.number });
  return receipt;
}

function confirmMatches(txnIds: string[]) {
  const receipts = txnIds.map((id) => confirmOne(id));
  return { count: receipts.length, total: sumMoney(receipts.map((r) => r.amount)) };
}

/** Rows from an uploaded statement: matching runs, matched ones are receipted. */
function uploadStatement(fileName: string, rows: BankStatementRow[]): BankStatementSummary {
  const s = db();
  if (!rows.length) fail("No payment rows were found in that file.");
  const known = new Set([...s.txns.map((t) => normalizeRef(t.reference)), ...liveReceipts().flatMap((r) => (r.reference ? [normalizeRef(r.reference)] : []))]);
  const fresh = [];
  let already = 0;
  for (const row of rows) {
    const key = normalizeRef(row.reference);
    // A reference seen before is the same money: never receipt it twice.
    if (key && known.has(key) && !/^INV/.test(key)) {
      already++;
      continue;
    }
    if (key) known.add(key);
    fresh.push({ id: nextId("tx"), method: "bank" as const, at: `${row.date}T12:00:00`, payerName: row.description, reference: row.reference, amount: row.amount, phone: row.phone });
  }
  s.txns.push(...fresh);
  const results = matchIncoming(fresh);
  const count = (status: string) => results.filter((m) => m.status === status).length;
  s.statement = { fileName, rows: rows.length, matched: already + count("auto"), review: count("review"), unmatched: count("unmatched"), uploadedAt: financeNow() };
  touch();
  const left = s.statement.review + s.statement.unmatched;
  if (left) emitNotification("reconciliation-review", { id: "reconciliation", data: { count: left, detail: `${fileName}: ${s.statement.review} to review, ${s.statement.unmatched} unmatched` } });
  writeAudit({ action: "matched", area: "payments", item: `Bank statement ${fileName} (${plural(rows.length, "row")})`, after: `${s.statement.matched} matched · ${s.statement.review} to review · ${s.statement.unmatched} unmatched` });
  return { ...s.statement };
}

/** Cash that should be in the drawer: cash receipts less cash refunds of the day. */
export function expectedCash(date: string): Paisa {
  const received = sumMoney(liveReceipts().filter((r) => r.method === "cash" && dayOf(r.paidAt) === date).map((r) => r.amount));
  const returned = sumMoney(
    approvedRefunds().filter((f) => requireReceipt(f.receiptId).method === "cash" && dayOf(approvalById(f.approvalId)!.decidedAt!) === date).map((f) => f.amount),
  );
  return received - returned;
}

function cashDay(date = financeToday()): CashDay {
  const closing = isDayClosed(date);
  return { date, expected: closing?.expected ?? expectedCash(date), closing };
}

function closeDay(input: { counted: Paisa; note: string; expected: Paisa }) {
  const s = db();
  const date = financeToday();
  if (isDayClosed(date)) fail("Today is already closed.");
  const expected = expectedCash(date);
  if (input.expected !== expected) fail("Cash came in since you opened this. Check the expected amount and count again.");
  if (!Number.isInteger(input.counted) || input.counted < 0) fail("Enter the cash you counted.");
  const difference = input.counted - expected;
  if (difference !== 0 && !input.note.trim()) fail("Explain the difference before closing.");
  const closing = freezeDeep({ id: nextId("cl"), date, expected, counted: input.counted, difference, closedBy: currentUser().name, closedAt: financeNow(), note: input.note.trim() });
  s.closings.push(closing);
  touch();
  resolveNotification({ module: "finance", recordId: `closing:${date}`, types: ["cash-closing"], outcome: "Closed" });
  writeAudit({ action: "closed", area: "payments", item: `Day closed – ${formatDayMonth(date)}`, before: `Expected ${formatMoney(expected)}`, after: difference ? `Difference ${formatMoney(difference)}: ${input.note.trim()}` : "No difference" });
  return closing;
}

/* ── Expenses & budget ────────────────────────────────────────────────── */

function expensesView(month = FINANCE_MONTH): ExpensesView {
  const s = db();
  const rows = s.expenses.filter((e) => monthOf(e.date) === month).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const approved = rows.filter((e) => e.status === "approved");
  const figures = monthFigures();
  const spent = figures.find((f) => f.month === month)?.expenses ?? sumMoney(approved.map((e) => e.amount));
  const budgets = approved.length || month === FINANCE_MONTH
    ? EXPENSE_CATEGORIES.map((c) => {
        const used = sumMoney(approved.filter((e) => e.categoryId === c.id).map((e) => e.amount));
        const budget = s.budgets.get(c.id) ?? 0;
        return { categoryId: c.id, budget, spent: used, percent: shareOf(used, budget) };
      })
    : [];
  const largest = [...budgets].sort((a, b) => b.spent - a.spent)[0];
  const pending = s.expenses.filter((e) => e.status === "pending");
  return {
    month,
    rows: rows.map((e) => ({ ...e })),
    spent,
    budget: sumMoney([...s.budgets.values()]),
    pendingCount: pending.length,
    pendingAmount: sumMoney(pending.map((e) => e.amount)),
    drafts: s.expenses.filter((e) => e.status === "draft").length,
    recurringCount: s.recurring.filter((r) => r.active).length,
    largest: largest && spent ? { categoryId: largest.categoryId, percent: shareOf(largest.spent, spent) } : null,
    budgets,
    trend: figures.map((f) => ({ month: f.month, label: f.label, amount: f.expenses })),
    recurring: [...s.recurring].sort((a, b) => a.nextDate.localeCompare(b.nextDate)).map((r) => ({ ...r })),
    threshold: approvalThreshold("expense"),
  };
}

function checkExpense(input: Omit<ExpenseInput, "recurring">) {
  if (!input.description.trim()) fail("Describe the expense.");
  if (!input.vendor.trim()) fail("Who was paid?");
  if (!Number.isInteger(input.amount) || input.amount <= 0) fail("Enter an amount greater than zero.");
  if (!input.date || input.date > financeToday()) fail("The date can't be in the future.");
}

/** Sends an expense on its way: over the limit it waits for a second person. */
function submit(expense: Expense) {
  writeAudit({ action: "created", area: "expenses", item: `Expense: ${expense.description}`, after: formatMoney(expense.amount) });
  if (needsApproval("expense", expense.amount)) {
    const request = openApproval({ kind: "expense", title: expense.description, detail: expense.vendor, amount: expense.amount, targetId: expense.id, reason: "Above the approval limit" });
    expense.status = "pending";
    expense.approvalId = request.id;
  } else {
    expense.status = "approved";
  }
  touch();
}

function recordExpense(input: ExpenseInput) {
  checkExpense(input);
  const s = db();
  const { recurring, ...fields } = input;
  const expense: Expense = { ...fields, description: input.description.trim(), vendor: input.vendor.trim(), id: nextId("ex"), status: "draft", createdBy: currentUser(), approvalId: null, recurringId: null };
  if (recurring) {
    const id = nextId("re");
    s.recurring.push({ id, name: expense.description, categoryId: expense.categoryId, vendor: expense.vendor, amount: expense.amount, method: expense.method, nextDate: `${addMonths(monthOf(expense.date), 1)}-${String(Math.min(28, Number(expense.date.slice(8)))).padStart(2, "0")}`, active: true, draftId: null });
    expense.recurringId = id;
  }
  s.expenses.push(expense);
  submit(expense);
  return { ...expense };
}

const requireDraft = (id: string) => db().expenses.find((e) => e.id === id && e.status === "draft") ?? fail("This draft has already been handled.");

function moveOn(expense: Expense) {
  const recurring = db().recurring.find((r) => r.id === expense.recurringId && r.draftId === expense.id);
  if (!recurring) return;
  recurring.draftId = null;
  recurring.nextDate = `${addMonths(monthOf(recurring.nextDate), 1)}-${recurring.nextDate.slice(8)}`;
}

function submitDraft(id: string, patch: Omit<ExpenseInput, "recurring">) {
  const expense = requireDraft(id);
  checkExpense(patch);
  Object.assign(expense, patch, { createdBy: currentUser() });
  moveOn(expense);
  submit(expense);
  return { ...expense };
}

function discardDraft(id: string) {
  const expense = requireDraft(id);
  moveOn(expense);
  expense.status = "rejected";
  touch();
  writeAudit({ action: "rejected", area: "expenses", item: `Draft expense: ${expense.description}`, before: "Draft", after: "Skipped this time" });
}

function toggleRecurring(id: string) {
  const r = db().recurring.find((x) => x.id === id) ?? fail("Recurring expense not found.");
  r.active = !r.active;
  touch();
  writeAudit({ action: "rule-changed", area: "expenses", item: `Recurring: ${r.name}`, before: r.active ? "Paused" : "Active", after: r.active ? "Active" : "Paused" });
  return r.active;
}

/* ── Reports ──────────────────────────────────────────────────────────── */

function incomeExpense(): IncomeExpense {
  const s = db();
  const months = monthFigures();
  const income = sumMoney(months.map((m) => m.collected));
  const expenses = sumMoney(months.map((m) => m.expenses));
  const billed = sumMoney(months.map((m) => m.billed));
  return {
    fiscalYear: fiscalYearLabel(nextNumber(s.receiptCounters, financeToday(), s.settings.receiptFormat).fiscalYear),
    months,
    income,
    expenses,
    net: income - expenses,
    collectionRate: billed ? Math.round((income / billed) * 1000) / 10 : 0,
  };
}

export const REPORT_TITLES: Record<FinanceReportConfig["type"], string> = {
  collection: "Collection Summary",
  "dues-aging": "Dues & Aging",
  "class-wise": "Class-wise Fees",
  "income-expense": "Income vs Expense",
  cashier: "Cashier Report",
  concessions: "Concessions",
  "day-book": "Day Book",
  "expense-category": "Expense by Category",
};

function report(config: FinanceReportConfig): FinanceReportData {
  const s = db();
  const inRange = (date: string) => date >= config.from && date <= config.to;
  const inClass = (studentId: string) => config.classId === "all" || s.students.get(studentId)?.classId === config.classId;
  const receipts = liveReceipts().filter((r) => inRange(dayOf(r.paidAt)) && inClass(r.studentId) && (config.method === "all" || r.method === config.method));
  const total = (list: typeof receipts) => sumMoney(list.map((r) => r.amount));
  const split = (list: typeof receipts) => [total(list.filter((r) => r.method === "cash")), total(list.filter((r) => ONLINE.has(r.method))), total(list.filter((r) => BANKED.has(r.method)))];
  const money = (label: string, amount: Paisa) => ({ label, value: formatMoney(amount) });
  const base = { config, title: REPORT_TITLES[config.type] };
  const classes = classOptions().map((c) => c.value).filter((c) => config.classId === "all" || c === config.classId);

  switch (config.type) {
    case "collection": {
      const days = [...new Set(receipts.map((r) => dayOf(r.paidAt)))].sort();
      const rows = days.map((d) => {
        const list = receipts.filter((r) => dayOf(r.paidAt) === d);
        return [formatDate(d), list.length, ...split(list), total(list)];
      });
      return { ...base, headers: ["Date", "Receipts", "Cash", "Online", "Bank", "Total"], rows, moneyColumns: [2, 3, 4, 5], summary: [money("Collected", total(receipts)), { label: "Receipts", value: String(receipts.length) }] };
    }
    case "dues-aging": {
      const open = derived().dues.filter((l) => inClass(l.studentId));
      const rows = classes.map((c) => {
        const own = open.filter((l) => s.students.get(l.studentId)?.classId === c);
        const aging = agingSummary(own, financeToday());
        return [`Class ${c.slice(1)}`, new Set(own.map((l) => l.studentId)).size, ...aging.map((a) => a.amount), sumMoney(own.map((l) => l.open))];
      });
      return { ...base, headers: ["Class", "Students", "0–15 days", "16–30 days", "31–60 days", "60+ days", "Total"], rows, moneyColumns: [2, 3, 4, 5, 6], summary: [money("Outstanding", sumMoney(open.map((l) => l.open))), { label: "Students", value: String(new Set(open.map((l) => l.studentId)).size) }] };
    }
    case "class-wise": {
      const open = derived().dues;
      const rows = classes.map((c) => {
        const own = receipts.filter((r) => s.students.get(r.studentId)?.classId === c);
        const due = sumMoney(open.filter((l) => s.students.get(l.studentId)?.classId === c).map((l) => l.open));
        const collected = total(own);
        return [`Class ${c.slice(1)}`, classSizes().get(c) ?? 0, collected + due, collected, due, `${shareOf(collected, collected + due)}%`];
      });
      return { ...base, headers: ["Class", "Students", "Billed", "Collected", "Outstanding", "Rate"], rows, moneyColumns: [2, 3, 4], summary: [money("Collected", total(receipts))] };
    }
    case "income-expense": {
      const months = monthFigures().filter((m) => m.month >= monthOf(config.from) && m.month <= monthOf(config.to));
      const rows = months.map((m) => [monthLabel(m.month), m.billed, m.collected, m.expenses, m.collected - m.expenses]);
      return { ...base, headers: ["Month", "Billed", "Collected", "Expenses", "Net"], rows, moneyColumns: [1, 2, 3, 4], summary: [money("Income", sumMoney(months.map((m) => m.collected))), money("Expenses", sumMoney(months.map((m) => m.expenses)))] };
    }
    case "cashier": {
      const voided = s.voids.filter((v) => inRange(dayOf(v.at)));
      const names = [...new Set(receipts.map((r) => r.cashierName))].sort();
      const rows = names.map((n) => {
        const list = receipts.filter((r) => r.cashierName === n);
        return [n, list.length, ...split(list), total(list), voided.filter((v) => requireReceipt(v.receiptId).cashierName === n).length];
      });
      return { ...base, headers: ["Cashier", "Receipts", "Cash", "Online", "Bank", "Total", "Voids"], rows, moneyColumns: [2, 3, 4, 5], summary: [money("Collected", total(receipts))] };
    }
    case "concessions": {
      const totals = new Map<string, { students: number; monthly: Paisa }>();
      for (const x of s.students.values()) {
        if (!inClass(x.id)) continue;
        const grants = grantsFor(x.id);
        const amount = priceOf(x.classId, "tuition", FINANCE_MONTH);
        for (const g of grants) {
          const key = g.label.replace(/ \d+%$/, "");
          const entry = totals.get(key) ?? { students: 0, monthly: 0 };
          entry.students++;
          entry.monthly += percentOf(amount, g.percent);
          totals.set(key, entry);
        }
      }
      const rows = [...totals.entries()].map(([name, v]) => [name, v.students, v.monthly, v.monthly * 12]);
      return { ...base, headers: ["Concession", "Students", "Per month", "Per year"], rows, moneyColumns: [2, 3], summary: [money("Given each month", sumMoney([...totals.values()].map((v) => v.monthly)))] };
    }
    case "day-book": {
      const spent = s.expenses.filter((e) => e.status === "approved" && inRange(e.date) && config.classId === "all" && (config.method === "all" || e.method === config.method));
      const rows = [
        ...receipts.map((r) => ({ at: r.paidAt, row: [formatDate(dayOf(r.paidAt)), "Receipt", r.number, `${r.studentName} (${r.classLabel})`, r.amount, 0] })),
        ...spent.map((e) => ({ at: `${e.date}T23:00`, row: [formatDate(e.date), "Expense", e.description, e.vendor, 0, e.amount] })),
      ].sort((a, b) => a.at.localeCompare(b.at)).map((x) => x.row);
      return { ...base, headers: ["Date", "Type", "Reference", "Party", "In", "Out"], rows, moneyColumns: [4, 5], summary: [money("In", total(receipts)), money("Out", sumMoney(spent.map((e) => e.amount)))] };
    }
    case "expense-category": {
      const spent = s.expenses.filter((e) => e.status === "approved" && inRange(e.date));
      const rows = EXPENSE_CATEGORIES.map((c) => {
        const used = sumMoney(spent.filter((e) => e.categoryId === c.id).map((e) => e.amount));
        const budget = s.budgets.get(c.id) ?? 0;
        return [c.name, budget, used, `${shareOf(used, budget)}%`];
      });
      return { ...base, headers: ["Category", "Budget", "Spent", "Used"], rows, moneyColumns: [1, 2], summary: [money("Spent", sumMoney(spent.map((e) => e.amount)))] };
    }
  }
}

/** The Finance report tables, synchronously, for the shared Run Report page. */
export function financeReportData(config: FinanceReportConfig): FinanceReportData {
  return report(config);
}

/* ── Scheduled reports (the one school-wide store) ────────────────────── */

const SCHEDULE_TYPE: Record<string, FinanceReportType> = { "fee-day-book": "day-book", "cashier-closing": "cashier", "dues-aging": "dues-aging", "income-expense": "income-expense" };
/** The Reports library entry behind each finance report type. */
const REGISTRY_REPORT: Record<FinanceReportType, string> = {
  collection: "income-expense",
  "dues-aging": "dues-aging",
  "class-wise": "dues-aging",
  "income-expense": "income-expense",
  cashier: "cashier-closing",
  concessions: "scholarship-list",
  "day-book": "fee-day-book",
  "expense-category": "income-expense",
};

const financeSchedules = () => scheduleStore.forModule("finance", Object.keys(SCHEDULE_TYPE));
const requireScheduled = (id: string) => financeSchedules().find((r) => localIdOf(r) === id) ?? fail("Scheduled report not found.");
const scheduledView = (e: ReportScheduleEntry): FinanceScheduledReport => ({
  id: localIdOf(e),
  name: e.name,
  type: (e.meta?.type as FinanceReportType | undefined) ?? SCHEDULE_TYPE[e.reportId] ?? "collection",
  recipient: e.recipients.join(", "),
  scheduleLabel: e.scheduleLabel,
  enabled: e.enabled,
});
const frequencyOf = (label: string): ReportScheduleEntry["frequency"] => (/every day|daily/i.test(label) ? "daily" : /every|week/i.test(label) ? "weekly" : "monthly");

function saveSchedule(input: Omit<FinanceScheduledReport, "id"> & { id?: string }): FinanceScheduledReport {
  if (!input.name.trim() || !input.recipient.trim()) fail("Name the report and say who receives it.");
  const recipients = input.recipient.split(",").map((r) => r.trim()).filter(Boolean);
  const shared = { name: input.name, recipients, scheduleLabel: input.scheduleLabel, frequency: frequencyOf(input.scheduleLabel), enabled: input.enabled };
  if (input.id) {
    const known = requireScheduled(input.id);
    return scheduledView(scheduleStore.update(known.id, { ...shared, meta: { ...known.meta, localId: input.id, type: input.type } })!);
  }
  return scheduledView(
    scheduleStore.add({
      ...shared,
      module: "finance",
      reportId: REGISTRY_REPORT[input.type],
      filters: {},
      formats: [input.type === "dues-aging" ? "excel" : "pdf"],
      icon: "file",
      lastRunAt: null,
      lastStatus: null,
      meta: { localId: nextId("sr"), type: input.type },
    }),
  );
}

/* ── Settings & audit ─────────────────────────────────────────────────── */

const reminderText = (s: FinanceSettings) => s.reminders.filter((r) => r.enabled).map((r) => r.label).join(", ") || "Off";
const approvalText = (r: FinanceSettings["approvals"][number]) => (r.enabled ? `${r.threshold ? `above ${formatMoney(r.threshold)}` : "always"} · ${r.approver}` : "Off");

/** What changed, in words, for the audit log. */
export function settingsChanges(from: FinanceSettings, to: FinanceSettings): { item: string; before: string; after: string }[] {
  const out: { item: string; before: string; after: string }[] = [];
  const push = (item: string, before: string, after: string) => before !== after && out.push({ item, before, after });
  const late = (s: FinanceSettings) => (s.lateFee.enabled ? `${s.lateFee.percent}% after ${s.lateFee.afterDays} days (day ${s.lateFee.applyDay})` : "Off");
  push("Late Fee Rule", late(from), late(to));
  for (const rule of to.approvals) {
    const old = from.approvals.find((r) => r.kind === rule.kind);
    if (old) push(`Approval rule: ${rule.kind}`, approvalText(old), approvalText(rule));
  }
  push("Reminder schedule", reminderText(from), reminderText(to));
  push("Receipt number format", from.receiptFormat, to.receiptFormat);
  push("Invoice number format", from.invoiceFormat, to.invoiceFormat);
  const methods = (s: FinanceSettings) => Object.entries(s.paymentMethods).filter(([, on]) => on).map(([k]) => k).join(", ") || "None";
  push("Payment methods", methods(from), methods(to));
  const general = (s: FinanceSettings) => `${s.general.counterName} · bill day ${s.general.billingDay} · due day ${s.general.dueDay} · auto-send ${s.general.autoSendReceipt ? "on" : "off"}`;
  push("General", general(from), general(to));
  return out;
}

export function settingsProblem(s: FinanceSettings): string | null {
  const receipt = formatProblem(s.receiptFormat);
  if (receipt) return `Receipt format: ${receipt}`;
  const invoice = formatProblem(s.invoiceFormat);
  if (invoice) return `Invoice format: ${invoice}`;
  const day = (n: number) => Number.isInteger(n) && n >= 1 && n <= 28;
  if (!day(s.general.billingDay) || !day(s.general.dueDay) || !day(s.lateFee.applyDay)) return "Days of the month must be between 1 and 28.";
  if (!(s.lateFee.percent >= 0 && s.lateFee.percent <= 50)) return "The late fee must be between 0% and 50%.";
  if (!Number.isInteger(s.lateFee.afterDays) || s.lateFee.afterDays < 0) return "Late fee days must be zero or more.";
  if (!Object.values(s.paymentMethods).some(Boolean)) return "Keep at least one payment method on.";
  if (!s.general.counterName.trim()) return "Name the counter.";
  return null;
}

function saveSettings(next: FinanceSettings) {
  const s = db();
  const problem = settingsProblem(next);
  if (problem) fail(problem);
  const changes = settingsChanges(s.settings, next);
  s.settings = structuredClone(next);
  // A new late fee rule starts the preview again.
  if (changes.some((c) => c.item === "Late Fee Rule")) s.lateFeeRun = null;
  touch();
  for (const c of changes) writeAudit({ action: "rule-changed", area: "rules", ...c });
  return changes.length;
}

export interface AuditQuery {
  area: AuditArea | "all";
  search: string;
  page: number;
  pageSize: number;
}

function auditLog(q: AuditQuery): { rows: AuditEntry[]; total: number } {
  const term = q.search.trim().toLowerCase();
  const list = db()
    .audit.filter((a) => (q.area === "all" || a.area === q.area) && (!term || matches(term, a.item, a.actor.name, a.action, a.before, a.after)))
    .slice()
    .reverse()
    .sort((a, b) => b.at.localeCompare(a.at));
  return { rows: paginate(list, q.page, q.pageSize), total: list.length };
}

/* ── Public API ───────────────────────────────────────────────────────── */

export const financeService = scopedService({
  today: () => financeToday(),
  users: () => FINANCE_USERS,
  getReference: () => read<FinanceReference | null>(reference, null),

  // Overview
  getHub: () => read<HubSummary | null>(hub, null),
  getCollectionSeries: (range: "6M" | "3M" | "1M") => read(() => collectionSeries(range), []),
  getTodayCollection: () => read<TodayCollection | null>(todayCollection, null),
  getMethodShares: () => read(() => methodShares(), []),
  getApprovalCounts: () => read<ApprovalCounts | null>(approvalCounts, null),
  getAutomationSummary: () => read<AutomationSummary | null>(automationSummary, null),

  // Structure
  getStructure: () => read<StructureView | null>(structure, null),
  getLastYearChanges: () => write(lastYearChanges),
  previewStructureChange: (changes: StructureChange[]) => read<StructurePreview | null>(() => structurePreview(changes), null),
  applyStructureChange: (changes: StructureChange[]) => write(() => applyStructure(changes)),
  saveCategory: (input: CategoryInput) => write(() => saveCategory(input)),
  archiveCategory: (id: string) => write(() => archiveCategory(id)),

  // Assignment & concessions
  getAssignments: (sectionId: string) =>
    read(() => [...db().students.values()].filter((s) => s.sectionId === sectionId).sort((a, b) => a.roll - b.roll).map(assignmentRow), []),
  getAssignment: (studentId: string) => read<AssignmentRow | null>(() => assignmentRow(requireStudent(studentId)), null),
  updateOptionalFees: (input: { studentIds: string[]; categoryId: string; add: boolean }) => write(() => updateOptionalFees(input)),
  previewConcession: (input: Pick<ConcessionInput, "studentIds" | "percent">) => read<ConcessionPreview | null>(() => concessionPreview(input), null),
  applyConcession: (input: ConcessionInput) => write(() => applyConcession(input)),
  removeConcessions: (studentIds: string[]) => write(() => removeConcessions(studentIds)),
  getConcessionRules: () => read(() => ({ rules: db().rules.map((r) => ({ ...r })), limit: approvalThreshold("discount") }), { rules: [], limit: 0 }),
  previewRule: (id: string, enabled: boolean) => write(() => rulePreview(id, enabled)),
  setRuleEnabled: (id: string, enabled: boolean) => write(() => setRuleEnabled(id, enabled)),
  addRule: (input: { name: string; percent: number; classId: string }) => write(() => addRule(input)),
  getScholarships: () => read(scholarships, []),

  // Invoicing
  getInvoicePreview: (month?: string) => read<InvoicePreviewData | null>(() => invoicePreview(month), null),
  generateInvoices: (month: string) => write(() => generateInvoices(month)),

  // Collection
  searchStudents: (query: string, limit?: number) => read(() => searchStudents(query, limit), []),
  getRecentStudents: () => read(recentStudents, []),
  getFeeSheet: (studentId: string) => read<FeeSheet | null>(() => feeSheet(studentId), null),
  confirmPayment,
  waiveLateFee: (studentId: string, lineId: string, reason: string) => write(() => waiveLateFee(studentId, lineId, reason)),

  // Payments & receipts
  getPaymentsStats: () => read<PaymentsStats | null>(paymentsStats, null),
  getPayments: (q: PaymentsQuery) => read<PaymentsPageData>(() => paymentsPage(q), { receipts: [], invoices: [], refunds: [], voided: [], total: 0, counts: { receipts: 0, invoices: 0, refunds: 0, voided: 0 } }),
  /** Every row of a tab, for exports. */
  exportPayments: (q: PaymentsQuery) => write(() => paymentsPage({ ...q, page: 1, pageSize: Number.MAX_SAFE_INTEGER })),
  getReceipt: (id: string) => read<ReceiptDetail | null>(() => receiptDetail(id), null),
  getInvoice: (id: string) => read<InvoiceRow | null>(() => invoiceRow(db().invoiceById.get(id) ?? fail("Invoice not found.")), null),
  sendReceipt: (id: string) =>
    write(() => {
      const receipt = requireReceipt(id);
      toParents([receipt.studentId], { source: "finance", trigger: "Payment receipt", channels: ["app"], title: `Receipt ${receipt.number}`, body: `Payment of ${formatMoney(receipt.amount)} received. Thank you! Your receipt is in the app. ${smsSignature()}`, label: "Paying family" });
      return { receipt, to: db().students.get(receipt.studentId)?.guardianName ?? "the parent" };
    }),
  getRefundable: (id: string) => read(() => refundable(id), 0),

  // Voids, refunds & approvals
  requestVoid: (receiptId: string, reason: string) => write(() => requestVoid(receiptId, reason)),
  requestRefund: (receiptId: string, amount: Paisa, reason: string) => write(() => requestRefund(receiptId, amount, reason)),
  getApprovals: (kinds: ApprovalKind[], status?: ApprovalRequest["status"] | "all") => read(() => approvals(kinds, status), []),
  decideApproval: (id: string, approve: boolean) => write(() => decide(id, approve)),

  // Dues & reminders
  getDuesSummary: () => read<DuesSummary | null>(duesSummary, null),
  getDefaulters: (q: DefaulterQuery) => read(() => defaulters(q), { rows: [], total: 0, ids: [] }),
  sendReminders: (studentIds: string[], channel?: ReminderLog["channel"]) => write(() => sendReminders(studentIds, channel)),
  /** Reminders for everyone who owes (optionally one age bucket). */
  sendAllReminders: (bucket: AgingBucketId | "all") => write(() => sendReminders(defaulterRows().filter((r) => bucket === "all" || r.bucket === bucket).map((r) => r.student.id))),
  savePromise: (input: { studentId: string; date: string; amount: Paisa; note: string }) => write(() => savePromise(input)),
  createPlan: (input: { studentId: string; count: number; firstDue: string }) => write(() => createPlan(input)),

  // Late fees
  getLateFeePreview: () => read<LateFeePreview | null>(lateFeePreview, null),
  scheduleLateFees: (waivedStudentIds: string[]) => write(() => scheduleLateFees(waivedStudentIds)),
  cancelLateFeeRun: () => write(cancelLateFeeRun),
  runLateFees: () => write(runLateFees),

  // Reconciliation
  getReconciliation: () => read<ReconciliationSummary | null>(reconciliation, null),
  getTransactions: (tab: MatchTab) => read(() => transactions(tab), []),
  confirmMatch: (txnId: string, studentId?: string) => write(() => confirmOne(txnId, studentId)),
  confirmMatches: (txnIds: string[]) => write(() => confirmMatches(txnIds)),
  uploadStatement: (fileName: string, rows: BankStatementRow[]) => write(() => uploadStatement(fileName, rows)),

  // Cash closing
  getCashDay: (date?: string) => read<CashDay | null>(() => cashDay(date), null),
  closeDay: (input: { counted: Paisa; note: string; expected: Paisa }) => write(() => closeDay(input)),

  // Expenses & budget
  getExpenses: (month?: string) => read<ExpensesView | null>(() => expensesView(month), null),
  recordExpense: (input: ExpenseInput) => write(() => recordExpense(input)),
  submitDraft: (id: string, patch: Omit<ExpenseInput, "recurring">) => write(() => submitDraft(id, patch)),
  discardDraft: (id: string) => write(() => discardDraft(id)),
  toggleRecurring: (id: string) => write(() => toggleRecurring(id)),

  // Reports & scheduling
  getIncomeExpense: () => read<IncomeExpense | null>(incomeExpense, null),
  buildReport: (config: FinanceReportConfig) => read<FinanceReportData | null>(() => report(config), null),
  generateReport: (config: FinanceReportConfig) => write(() => report(config)),
  getScheduledReports: () => read(() => financeSchedules().map(scheduledView), [] as FinanceScheduledReport[]),
  toggleScheduledReport: (id: string) =>
    write(() => {
      const r = requireScheduled(id);
      return scheduledView(scheduleStore.update(r.id, { enabled: !r.enabled })!);
    }),
  runScheduledReport: (id: string) => write(() => scheduledView(scheduleStore.run(requireScheduled(id).id)!)),
  deleteScheduledReport: (id: string) =>
    write(() => {
      scheduleStore.remove(requireScheduled(id).id);
    }),
  saveScheduledReport: (input: Omit<FinanceScheduledReport, "id"> & { id?: string }) => write(() => saveSchedule(input)),

  // Settings & audit
  getSettings: () => read<FinanceSettings | null>(() => structuredClone(db().settings), null),
  /** The number the next receipt would take (for the format example). */
  nextSequence: () => {
    const { fiscalYear, seq } = nextNumber(db().receiptCounters, financeToday(), db().settings.receiptFormat);
    return { fiscalYear, seq };
  },
  saveSettings: (next: FinanceSettings) => write(() => saveSettings(next)),
  resetSettings: () => write(() => saveSettings(structuredClone(DEFAULT_SETTINGS))),
  getAudit: (q: AuditQuery) => read(() => auditLog(q), { rows: [], total: 0 }),
});

/** Used by tests: allocation preview of a payment against a student's dues. */
export const previewAllocation = (studentId: string, lineIds: string[], amount: Paisa) =>
  allocatePayment(openLinesOf(studentId).filter((l) => lineIds.includes(l.lineId)), amount);

export const daysUntil = (date: string) => daysBetween(financeToday(), date);
