/**
 * Seeded mock data for Fees & Finance, November 2025. Deterministic: the same
 * students in give the same records out. Headline figures follow the designs:
 * collected Rs 18,45,600 (1,184 receipts, 3 void), outstanding Rs 5,14,400
 * across 312 students, expenses Rs 9,82,300, today Rs 1,24,500 in 38
 * receipts. Only services/financeStore.ts imports this file.
 */
import { stampTenant } from "@/lib/tenancy/guard";
import { seedProfile } from "@/mocks/schools";
import { addDays, monthShort } from "@/lib/finance/calendar";
import { rs, sumMoney } from "@/lib/finance/money";
import { formatNumber } from "@/lib/finance/receiptNumber";
import { between, pick, rngFor } from "@/mocks/students";
import type {
  ApprovalRequest,
  AuditEntry,
  BankStatementSummary,
  CashClosing,
  ConcessionRule,
  Expense,
  ExpenseCategoryId,
  FeeCategory,
  FeeStructure,
  FinanceRole,
  FinanceSettings,
  FinanceStudent,
  FinanceUser,
  GatewayTransaction,
  Invoice,
  InvoiceLine,
  MonthFigures,
  Paisa,
  PaymentMethodId,
  PaymentPlan,
  PaymentPromise,
  Receipt,
  ReceiptItem,
  RecurringExpense,
  ReminderLog,
  Scholarship,
  StudentConcession,
  Void,
} from "@/types/finance";

/* ── Calendar & people ────────────────────────────────────────────────── */

export const FINANCE_TODAY = "2025-11-26";
export const FINANCE_MONTH = "2025-11";
export const ACADEMIC_YEAR = "2025–26";
export const ACADEMIC_START_YEAR = 2025;

const financeUser = (who: "principal" | "accountant" | "cashier"): FinanceUser => ({ id: seedProfile()[who].id, name: seedProfile()[who].name, role: who });

/** The current school's finance staff. */
export const FINANCE_USERS: Record<FinanceRole, FinanceUser> = {
  get principal() { return financeUser("principal"); },
  get accountant() { return financeUser("accountant"); },
  get cashier() { return financeUser("cashier"); },
};

/* Smaller schools have the same shape of finances, in proportion to their size. */
const ratio = () => seedProfile().students / 1245;
const count = (sunrise: number, min = 1) => (seedProfile().pinned ? sunrise : Math.max(min, Math.round(sunrise * ratio())));
const money = (rupees: number) => (seedProfile().pinned ? rupees : Math.max(100, Math.round((rupees * ratio()) / 100) * 100));

export const SYSTEM_CASHIER = { id: "system", name: "Auto-matched" };

export const DEVICES: Record<FinanceRole | "system", { ip: string; os: string }> = {
  principal: { ip: "192.168.1.45", os: "Windows" },
  accountant: { ip: "192.168.1.62", os: "Windows" },
  cashier: { ip: "192.168.1.78", os: "Windows" },
  system: { ip: "—", os: "Server" },
};

/** Students named in the designs (the profile students of Class 8 · A). */
export const FEATURED = {
  aarav: "stu-0001",
  anita: "stu-0005",
  diya: "stu-0003",
  rohan: "stu-0004",
  vivek: "stu-0006",
  sita: "stu-0007",
  kunal: "stu-0008",
} as const;

/* ── Fee structure ────────────────────────────────────────────────────── */

export const FEE_CATEGORIES: FeeCategory[] = [
  { id: "tuition", name: "Tuition Fee", frequency: "monthly", optional: false, icon: "tuition" },
  { id: "admission", name: "Admission Fee", frequency: "one-time", optional: false, icon: "admission" },
  { id: "exam", name: "Exam Fee", frequency: "term", optional: false, icon: "exam" },
  { id: "transport", name: "Transport Fee", frequency: "monthly", optional: true, icon: "transport" },
  { id: "computer", name: "Computer Lab Fee", frequency: "monthly", optional: false, icon: "computer" },
  { id: "library", name: "Library Fee", frequency: "yearly", optional: false, icon: "library" },
  { id: "sports", name: "Sports & Activities", frequency: "yearly", optional: true, icon: "sports" },
  { id: "hostel", name: "Hostel Fee", frequency: "monthly", optional: true, icon: "hostel" },
];

/** Class 1–10: [tuition, exam, computer, library, sports, admission] in rupees. */
const CLASS_AMOUNTS: number[][] = [
  [3500, 1000, 500, 400, 300, 5000],
  [3800, 1000, 500, 400, 300, 5000],
  [4000, 1200, 500, 400, 300, 5500],
  [4000, 1200, 500, 400, 300, 5500],
  [4200, 1200, 600, 500, 300, 6000],
  [4500, 1400, 600, 500, 300, 6500],
  [4500, 1400, 600, 500, 300, 6500],
  [4500, 1400, 600, 500, 300, 7000],
  [5000, 1500, 700, 500, 400, 7500],
  [5500, 1600, 700, 600, 400, 8000],
];
const FLAT_AMOUNTS: Record<string, number> = { transport: 1500, hostel: 6000 };
const COLUMN_IDS = ["tuition", "exam", "computer", "library", "sports", "admission"];

export function buildStructures(year = ACADEMIC_YEAR, effectiveFrom = `${ACADEMIC_START_YEAR}-04`, factor = 1): FeeStructure[] {
  return CLASS_AMOUNTS.flatMap((row, i) => {
    const classId = `c${i + 1}`;
    const amounts: [string, number][] = [...COLUMN_IDS.map((id, j): [string, number] => [id, row[j]]), ...Object.entries(FLAT_AMOUNTS)];
    return amounts.map(([categoryId, amount]) => ({
      id: `fs-${year}-${classId}-${categoryId}`,
      academicYear: year,
      classId,
      categoryId,
      amount: rs(factor === 1 ? amount : Math.round((amount * factor) / 100) * 100),
      effectiveFrom,
    }));
  });
}

export const CONCESSION_RULES: ConcessionRule[] = [
  { id: "rule-sibling", kind: "sibling", name: "Sibling discount 10% for 2nd child, 15% for 3rd", enabled: true, percent: 10, scope: "tuition", tiers: [{ child: 2, percent: 10 }, { child: 3, percent: 15 }] },
  { id: "rule-staff", kind: "staff", name: "Staff child 100% tuition", enabled: true, percent: 100, scope: "tuition" },
  { id: "rule-early", kind: "early", name: "Early payment 2% if paid by 5th", enabled: false, percent: 2, scope: "tuition", payByDay: 5 },
];

export const DEFAULT_SETTINGS: FinanceSettings = {
  general: { counterName: "Counter 1", billingDay: 1, dueDay: 5, autoSendReceipt: true },
  paymentMethods: { cash: true, esewa: true, khalti: true, fonepay: true, connectips: true, bank: true, cheque: true },
  lateFee: { enabled: true, percent: 5, afterDays: 15, applyDay: 1 },
  reminders: [
    { id: "rem-before", offsetDays: -3, label: "3 days before due", channels: ["app", "sms"], note: "App + SMS", enabled: true },
    { id: "rem-due", offsetDays: 0, label: "On due date", channels: ["sms"], note: "SMS", enabled: true },
    { id: "rem-week", offsetDays: 7, label: "7 days after", channels: ["sms", "call"], note: "SMS + Call list", enabled: true },
    { id: "rem-late", offsetDays: 15, label: "15 days after", channels: ["app"], note: "Late fee + notice", enabled: true },
  ],
  approvals: [
    { kind: "refund", enabled: true, threshold: 0, approver: "principal" },
    { kind: "discount", enabled: true, threshold: rs(2000), approver: "accountant" },
    { kind: "void", enabled: true, threshold: 0, approver: "principal" },
    { kind: "expense", enabled: true, threshold: rs(50_000), approver: "accountant" },
  ],
  receiptFormat: "RCP-{FY}-{000000}",
  invoiceFormat: "INV-{FY}-{000000}",
};

/* ── History ──────────────────────────────────────────────────────────── */

/** April–October (November comes from the records). Rupees: billed, collected, expenses. */
const HISTORY: [string, number, number, number][] = [
  ["2025-04", 2_000_000, 1_920_000, 1_350_000],
  ["2025-05", 2_200_000, 2_150_000, 1_420_000],
  ["2025-06", 2_100_000, 2_070_000, 1_410_000],
  ["2025-07", 1_590_000, 1_440_000, 1_120_000],
  ["2025-08", 1_602_000, 1_450_000, 1_130_000],
  ["2025-09", 1_630_000, 1_470_000, 1_127_700],
  ["2025-10", 2_120_000, 1_914_400, 1_100_000],
];
export const monthHistory = (): MonthFigures[] => {
  // A new school has the months, with nothing in them yet.
  const amount = (rupees: number) => rs(seedProfile().empty ? 0 : money(rupees));
  return HISTORY.map(([month, billed, collected, expenses]) => ({
    month, label: monthShort(month), billed: amount(billed), collected: amount(collected), expenses: amount(expenses),
  }));
};
/** The same days of last month (1–26 October), for "vs last month". */
export const PRIOR_PERIOD = {
  get receipts() { return seedProfile().empty ? 0 : count(1057); },
  get collected() { return seedProfile().empty ? 0 : rs(money(1_619_000)); },
};

/* ── Expense reference ────────────────────────────────────────────────── */

export const EXPENSE_CATEGORIES: { id: ExpenseCategoryId; name: string; budget: Paisa }[] = [
  { id: "salaries", name: "Salaries", get budget() { return rs(money(682_000)); } },
  { id: "utilities", name: "Utilities", get budget() { return rs(money(90_000)); } },
  { id: "maintenance", name: "Maintenance", get budget() { return rs(money(100_000)); } },
  { id: "stationery", name: "Stationery", get budget() { return rs(money(90_000)); } },
  { id: "transport", name: "Transport", get budget() { return rs(money(90_000)); } },
  { id: "events", name: "Events", get budget() { return rs(money(50_000)); } },
  { id: "equipment", name: "Equipment", get budget() { return rs(money(433_000)); } },
];

/** The students the design names; other schools use their own first students. */
let named: Record<keyof typeof FEATURED, string> = FEATURED;
function nameStudents(students: FinanceStudent[]) {
  if (seedProfile().pinned) named = FEATURED;
  else named = Object.fromEntries(Object.keys(FEATURED).map((k, i) => [k, students[i]?.id ?? `none-${i}`])) as Record<keyof typeof FEATURED, string>;
}

/* ── Seed shape ───────────────────────────────────────────────────────── */

export interface FinanceSeed {
  optional: Map<string, string[]>;
  childNumber: Map<string, number>;
  staffChildren: Set<string>;
  scholarships: Scholarship[];
  concessions: StudentConcession[];
  invoices: Invoice[];
  receipts: Receipt[];
  voids: Void[];
  approvals: ApprovalRequest[];
  lateFeeHandled: Set<string>;
  reminders: ReminderLog[];
  promises: PaymentPromise[];
  plans: PaymentPlan[];
  /** Gateway money already matched when the day started: transaction → receipt. */
  autoMatched: { txn: GatewayTransaction; receiptId: string }[];
  /** Still to be matched by the engine. */
  unmatchedTxns: GatewayTransaction[];
  statement: BankStatementSummary;
  closings: CashClosing[];
  expenses: Expense[];
  recurring: RecurringExpense[];
  audit: AuditEntry[];
  receiptCounter: number;
  invoiceCounter: number;
}

const FY = 2082;
/** The design school is mid-year; other schools number from the start. */
const firstReceipt = () => (seedProfile().pinned ? 3633 : 1);
const firstInvoice = () => (seedProfile().pinned ? 8001 : 1);

const pad = (n: number) => String(n).padStart(2, "0");
/** Local timestamp ("2025-11-26T09:42:00"), so its date prefix is the school's date. */
const stamp = (date: string, minutes: number) => `${date}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}:00`;

function shuffle<T>(rand: () => number, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** `count` amounts in multiples of `step` that add up to exactly `total` (itself a multiple of `step`). */
export function splitAround(rand: () => number, total: Paisa, count: number, step: Paisa = rs(50), spread = 0.6): Paisa[] {
  if (count < 1) return [];
  const weights = Array.from({ length: count }, () => 1 - spread / 2 + rand() * spread);
  const weight = weights.reduce((a, b) => a + b, 0);
  const out = weights.map((w) => Math.max(step, Math.round((total * w) / weight / step) * step));
  let diff = total - sumMoney(out);
  for (let i = 0; diff !== 0; i = (i + 1) % count) {
    if (diff > 0) {
      out[i] += step;
      diff -= step;
    } else if (out[i] > step) {
      out[i] -= step;
      diff += step;
    }
  }
  return out;
}

/* ── Who gets what ────────────────────────────────────────────────────── */

function buildEnrolment(students: FinanceStudent[], childNumberOf: (studentId: string) => number) {
  const rand = rngFor("fin-enrolment");
  const optional = new Map<string, string[]>();
  const childNumber = new Map<string, number>();
  const staffChildren = new Set<string>();
  for (const s of students) {
    const list: string[] = [];
    if (rand() < 0.18) list.push("transport");
    if (rand() < 0.04) list.push("hostel");
    if (rand() < 0.22) list.push("sports");
    if (list.length) optional.set(s.id, list);
    rand(); // kept so the other draws don't move
    // Sibling discounts follow the family: the second child at the school is child 2 (parents store).
    childNumber.set(s.id, Math.min(3, childNumberOf(s.id)));
    if (rand() < 0.006) staffChildren.add(s.id);
  }
  const fixed: [string, string[], number, boolean][] = [
    [named.aarav, ["transport"], 2, false],
    [named.diya, ["transport", "hostel"], 1, false],
    [named.rohan, [], 1, false],
    [named.sita, ["hostel"], 1, true],
    [named.kunal, ["transport"], 1, false],
  ];
  for (const [id, list, child, staff] of fixed) {
    optional.set(id, list);
    childNumber.set(id, child);
    if (staff) staffChildren.add(id);
    else staffChildren.delete(id);
  }
  return { optional, childNumber, staffChildren };
}

function buildScholarships(students: FinanceStudent[], staff: Set<string>): Scholarship[] {
  const rand = rngFor("fin-scholarships");
  const reserved = new Set<string>(Object.values(named));
  const pool = shuffle(rand, students.filter((s) => s.grade >= 4 && !staff.has(s.id) && !reserved.has(s.id))).map((s) => s.id);
  const needPercents = [25, 50, 75, 50, 25, 50, 75, 50];
  return [
    { id: "merit", name: "Merit Scholarship", awards: [named.diya, ...pool.slice(0, 11)].map((studentId) => ({ studentId, percent: 50 })) },
    { id: "need", name: "Need-based", awards: pool.slice(11, 19).map((studentId, i) => ({ studentId, percent: needPercents[i] })) },
    { id: "sports", name: "Sports Quota", awards: pool.slice(19, 24).map((studentId) => ({ studentId, percent: 30 })) },
  ];
}

/* ── Dues ─────────────────────────────────────────────────────────────── */

interface InvoiceSpec {
  key: string;
  studentId: string;
  month: string;
  issueDate: string;
  dueDate: string;
  lines: Omit<InvoiceLine, "id">[];
}

const feeLine = (categoryId: string, amount: Paisa, concession = 0, concessionLabel: string | null = null): Omit<InvoiceLine, "id"> => ({
  categoryId, label: FEE_CATEGORIES.find((c) => c.id === categoryId)?.name ?? categoryId, amount, concession, concessionLabel, kind: "fee",
});

function dueInvoice(key: string, studentId: string, daysAgo: number, lines: Omit<InvoiceLine, "id">[], month?: string): InvoiceSpec {
  const dueDate = addDays(FINANCE_TODAY, -daysAgo);
  const m = month ?? dueDate.slice(0, 7);
  // A later month billed early is dated this month, never in the future.
  const first = `${m}-01` > FINANCE_TODAY ? `${FINANCE_MONTH}-25` : `${m}-01`;
  return { key, studentId, month: m, issueDate: dueDate < first ? dueDate : first, dueDate, lines };
}

/** Rupees outstanding per age bucket (they add up to 5,14,400). */
const BUCKET_TARGET = { b0: 210_400, b16: 118_000, b31: 102_000, b60: 84_000 };
const PROMISE_TOTAL = 112_000;

function buildDues(students: FinanceStudent[]) {
  const rand = rngFor("fin-dues");
  const specs: InvoiceSpec[] = [
    dueInvoice("aarav-mangsir", named.aarav, 21, [feeLine("tuition", rs(4500))], "2025-11"),
    dueInvoice("aarav-poush", named.aarav, -9, [feeLine("tuition", rs(4500), rs(450), "Sibling 10%"), feeLine("transport", rs(1500)), feeLine("exam", rs(1200))], "2025-12"),
    dueInvoice("diya", named.diya, 28, [feeLine("tuition", rs(4500))]),
    dueInvoice("rohan", named.rohan, 18, [feeLine("tuition", rs(4500)), feeLine("computer", rs(600)), feeLine("exam", rs(1100))]),
    dueInvoice("sita", named.sita, 12, [feeLine("hostel", rs(3800))]),
    dueInvoice("kunal", named.kunal, 5, [feeLine("tuition", rs(6000)), feeLine("transport", rs(1500))]),
    dueInvoice("vivek", named.vivek, 42, [feeLine("tuition", rs(4000))]),
    dueInvoice("anita", named.anita, 77, [feeLine("tuition", rs(4500)), feeLine("transport", rs(1100))]),
  ];
  const featured = new Set<string>(Object.values(named));
  const pool = shuffle(rand, students.filter((s) => !featured.has(s.id)));
  let next = 0;
  const take = () => pool[next++].id;

  const featuredIn = (min: number, max: number) =>
    sumMoney(
      specs
        // A month billed early isn't owed yet, so it isn't part of the outstanding total.
        .filter((s) => s.month <= FINANCE_MONTH)
        .filter((s) => {
          const days = Math.round((Date.parse(FINANCE_TODAY) - Date.parse(s.dueDate)) / 86_400_000);
          return days >= min && days <= max;
        })
        .flatMap((s) => s.lines.map((l) => l.amount - l.concession)),
    );

  const billed = { b0: featuredIn(-31, 15), b16: featuredIn(16, 30), b31: featuredIn(31, 60), b60: featuredIn(61, 999) };
  // What is left to share out, never less than the smallest split allows.
  const share = (total: Paisa, parts: number) => Math.max(total, rs(50) * parts);

  const lateFeeHandled: string[] = [];
  const promiseStudents: { studentId: string; amount: Paisa }[] = [];
  const pair: string[] = [];
  const oldStudents: { studentId: string; amount: Paisa }[] = [];

  const add = (studentId: string, amount: Paisa, daysAgo: number) => {
    const key = `due-${studentId}`;
    const split = amount > rs(2000) ? Math.round(amount / rs(100) / 4) * rs(100) : 0;
    const lines = split ? [feeLine("tuition", amount - split), feeLine("transport", split)] : [feeLine("tuition", amount)];
    specs.push(dueInvoice(key, studentId, daysAgo, lines, daysAgo < 0 ? FINANCE_MONTH : undefined));
    return key;
  };

  // Not yet due or up to 15 days: 21 families who promised to pay, two with the
  // same amount (the ambiguous bank deposit) and the rest.
  const families = count(21, 2);
  const promised = share(rs(money(PROMISE_TOTAL)) - rs(4500 + 6200 + 7500), families);
  for (const amount of splitAround(rand, promised, families, rs(50), 0.3)) {
    const id = take();
    add(id, amount, between(rand, -8, 15));
    promiseStudents.push({ studentId: id, amount });
  }
  for (let i = 0; i < 2; i++) {
    const id = take();
    pair.push(id);
    specs.push(dueInvoice(`pair-${id}`, id, 6, [feeLine("tuition", rs(5500)), feeLine("transport", rs(2200))]));
  }
  const others = count(117, 5);
  const rest0 = share(rs(money(BUCKET_TARGET.b0)) - billed.b0 - promised - 2 * rs(7700), others);
  for (const amount of splitAround(rand, rest0, others)) add(take(), amount, between(rand, -8, 15));

  // 16–30 days: the first 38 have not had a late fee yet (41 with the featured three).
  const mid = count(68, 4);
  const unhandled = count(38, 2);
  splitAround(rand, share(rs(money(BUCKET_TARGET.b16)) - billed.b16, mid), mid).forEach((amount, i) => {
    const key = add(take(), amount, between(rand, 16, 30));
    if (i >= unhandled) lateFeeHandled.push(key);
  });
  const older = count(57, 3);
  for (const amount of splitAround(rand, share(rs(money(BUCKET_TARGET.b31)) - billed.b31, older), older)) {
    const id = take();
    lateFeeHandled.push(add(id, amount, between(rand, 31, 60)));
    oldStudents.push({ studentId: id, amount });
  }
  const oldest = count(40, 3);
  for (const amount of splitAround(rand, share(rs(money(BUCKET_TARGET.b60)) - billed.b60, oldest), oldest)) {
    const id = take();
    lateFeeHandled.push(add(id, amount, between(rand, 61, 90)));
    oldStudents.push({ studentId: id, amount });
  }
  lateFeeHandled.push("vivek", "anita");
  return { specs, lateFeeHandled, promiseStudents, pair, oldStudents, spare: pool.slice(next) };
}

/* ── Receipts ─────────────────────────────────────────────────────────── */

/** [method, today's count, today's rupees, earlier count, earlier rupees] */
const METHOD_PLAN: [PaymentMethodId, number, number, number, number][] = [
  ["cash", 14, 42_000, 315, 474_800],
  ["esewa", 10, 35_500, 393, 592_000],
  ["khalti", 6, 18_200, 209, 314_000],
  ["fonepay", 4, 12_800, 90, 134_800],
  ["connectips", 2, 8_000, 19, 28_900],
  ["bank", 2, 8_000, 117, 176_600],
];

export const ONLINE_METHODS: PaymentMethodId[] = ["esewa", "khalti", "fonepay", "connectips"];

export function referenceFor(method: PaymentMethodId, n: number): string | null {
  switch (method) {
    case "cash": return null;
    case "esewa": return `0E7K${(100_000 + n).toString(36).toUpperCase()}`;
    case "khalti": return `KHL-${923_000 + n}`;
    case "fonepay": return `FP-${563_000 + n}`;
    case "connectips": return `CIPS-${774_000 + n}`;
    case "bank": return `DEP-${48_000 + n}`;
    case "cheque": return `CHQ-${10_000 + n}`;
  }
}

/** Plausible fee items that add up to a receipt's amount. */
function itemsFor(rand: () => number, amount: Paisa): [string, Paisa][] {
  if (amount >= rs(2600)) {
    const second = pick(rand, ["transport", "exam", "computer"]);
    const part = Math.round(amount / rs(100) / 4) * rs(100);
    return [["tuition", amount - part], [second, part]];
  }
  if (amount >= rs(1500)) return [["tuition", amount]];
  if (amount >= rs(800)) return [[pick(rand, ["transport", "exam", "tuition"]), amount]];
  return [[pick(rand, ["library", "sports", "computer"]), amount]];
}

const WORKDAYS = Array.from({ length: 25 }, (_, i) => `2025-11-${pad(i + 1)}`).filter((d) => new Date(`${d}T00:00`).getDay() !== 6);

function buildReceipts(students: FinanceStudent[]) {
  const rand = rngFor("fin-receipts");
  interface Draft { key: string; student: FinanceStudent; method: PaymentMethodId; amount: Paisa; date: string; minutes: number; items: [string, Paisa][]; auto: boolean; voidOf?: string }
  const drafts: Draft[] = [];
  // Every student with a full profile has at least one earlier receipt to show.
  const profiles = students.filter((s) => s.admissionNo.startsWith("A"));
  let n = 0;
  let shown = 0;
  for (const [method, todayCount, todayRs, earlierCount, earlierRs] of METHOD_PLAN) {
    const parts: [Paisa, boolean][] = [
      ...splitAround(rand, rs(money(todayRs)), count(todayCount)).map((a): [Paisa, boolean] => [a, true]),
      ...splitAround(rand, rs(money(earlierRs)), count(earlierCount), rs(50), 1.2).map((a): [Paisa, boolean] => [a, false]),
    ];
    for (const [amount, today] of parts) {
      drafts.push({
        key: `r${n++}`,
        student: !today && shown < profiles.length ? profiles[shown++] : pick(rand, students),
        method,
        amount,
        // Today's counter has been open since 8:30; it is about 11:00 now.
        date: today ? FINANCE_TODAY : pick(rand, WORKDAYS),
        minutes: today ? between(rand, 8 * 60 + 30, 10 * 60 + 55) : between(rand, 9 * 60, 16 * 60),
        items: itemsFor(rand, amount),
        auto: ONLINE_METHODS.includes(method) && rand() < 0.65,
      });
    }
  }
  // Three duplicate entries, voided the same day.
  const duplicates = shuffle(rand, drafts.filter((d) => d.method === "cash" && d.date < FINANCE_TODAY && d.date !== "2025-11-25")).slice(0, 3);
  for (const d of duplicates) drafts.push({ ...d, key: `v-${d.key}`, minutes: d.minutes + 2, voidOf: d.key });

  drafts.sort((a, b) => a.date.localeCompare(b.date) || a.minutes - b.minutes || a.key.localeCompare(b.key));

  const specs: InvoiceSpec[] = drafts
    .filter((d) => !d.voidOf)
    .map((d) => ({
      key: d.key,
      studentId: d.student.id,
      month: FINANCE_MONTH,
      issueDate: `${FINANCE_MONTH}-01`,
      dueDate: addDays(FINANCE_MONTH + "-01", 4),
      lines: d.items.map(([c, a]) => feeLine(c, a)),
    }));
  return { drafts, specs };
}

function numberInvoices(specs: InvoiceSpec[]) {
  const ordered = [...specs].sort((a, b) => a.issueDate.localeCompare(b.issueDate) || a.dueDate.localeCompare(b.dueDate));
  const byKey = new Map<string, Invoice>();
  const invoices = ordered.map((spec, i) => {
    const seq = firstInvoice() + i;
    const id = `inv-${seedProfile().tag}${seq}`;
    const invoice: Invoice = {
      id,
      number: formatNumber(DEFAULT_SETTINGS.invoiceFormat, FY, seq),
      studentId: spec.studentId,
      month: spec.month,
      issueDate: spec.issueDate,
      dueDate: spec.dueDate,
      lines: spec.lines.map((l, j) => ({ ...l, id: `${id}-${j + 1}` })),
      source: "auto",
    };
    byKey.set(spec.key, invoice);
    return invoice;
  });
  return { invoices, byKey, counter: firstInvoice() + ordered.length - 1 };
}

/* ── The seed ─────────────────────────────────────────────────────────── */

/** A new school: nothing billed or paid yet; numbering starts at 1. */
function emptyFinanceSeed(): FinanceSeed {
  return {
    optional: new Map(), childNumber: new Map(), staffChildren: new Set(), scholarships: [], concessions: [], invoices: [], receipts: [], voids: [], approvals: [],
    lateFeeHandled: new Set(), reminders: [], promises: [], plans: [], autoMatched: [], unmatchedTxns: [],
    statement: { fileName: "", rows: 0, matched: 0, review: 0, unmatched: 0, uploadedAt: "" }, closings: [], expenses: [], recurring: [], audit: [],
    receiptCounter: 0, invoiceCounter: 0,
  };
}

/** `childNumberOf`: a student's place among the family's children at the school (parents store), for sibling discounts. */
export function createFinanceSeed(students: FinanceStudent[], childNumberOf: (studentId: string) => number = () => 1): FinanceSeed {
  if (seedProfile().empty || !students.length) return emptyFinanceSeed();
  nameStudents(students);
  const rand = rngFor("fin-seed");
  const byId = new Map(students.map((s) => [s.id, s]));
  const { optional, childNumber, staffChildren } = buildEnrolment(students, childNumberOf);
  const scholarships = buildScholarships(students, staffChildren);
  const dues = buildDues(students);
  const paid = buildReceipts(students);
  const { invoices, byKey, counter: invoiceCounter } = numberInvoices([...dues.specs, ...paid.specs]);

  const receiptByKey = new Map<string, Receipt>();
  const receipts: Receipt[] = paid.drafts.map((d, i) => {
    const invoice = byKey.get(d.voidOf ?? d.key)!;
    const counterCashier = d.method === "bank" ? FINANCE_USERS.accountant : FINANCE_USERS.cashier;
    const cashier = d.auto ? SYSTEM_CASHIER : counterCashier;
    const items: ReceiptItem[] = invoice.lines.map((l) => ({ label: l.label, qty: 1, amount: l.amount }));
    const receipt: Receipt = {
      id: `rcp-${seedProfile().tag}${firstReceipt() + i}`,
      number: formatNumber(DEFAULT_SETTINGS.receiptFormat, FY, firstReceipt() + i),
      fiscalYear: FY,
      studentId: d.student.id,
      studentName: d.student.name,
      classLabel: d.student.label,
      method: d.method,
      reference: referenceFor(d.method, i),
      amount: d.amount,
      cashierId: cashier.id,
      cashierName: cashier.name,
      idempotencyKey: `seed-${d.key}`,
      paidAt: stamp(d.date, d.minutes),
      allocations: invoice.lines.map((l) => ({ invoiceId: invoice.id, lineId: l.id, amount: l.amount })),
      advance: 0,
      items,
      concession: 0,
      partial: false,
      remarks: "",
      received: null,
      change: null,
      source: d.auto ? "auto" : "counter",
    };
    receiptByKey.set(d.key, receipt);
    return receipt;
  });
  const receiptCounter = firstReceipt() + receipts.length - 1;

  const approvals: ApprovalRequest[] = [];
  const audit: AuditEntry[] = [];
  const log = (at: string, role: FinanceRole | "system", entry: Pick<AuditEntry, "action" | "area" | "item"> & Partial<AuditEntry>) =>
    audit.push({
      id: `au-seed-${audit.length + 1}`,
      at,
      module: "fees",
      actor: role === "system" ? { id: "system", name: "Automation", role } : { id: FINANCE_USERS[role].id, name: FINANCE_USERS[role].name, role },
      before: null,
      after: null,
      device: DEVICES[role],
      source: role === "system" ? "auto" : "user",
      rule: null,
      targets: [],
      ...entry,
    });

  /* Voids already decided. */
  const voids: Void[] = paid.drafts
    .filter((d) => d.voidOf)
    .map((d, i) => {
      const receipt = receiptByKey.get(d.key)!;
      const at = stamp(d.date, d.minutes + 45);
      const approvalId = `ap-void-seed-${i + 1}`;
      approvals.push({
        id: approvalId, kind: "void", title: `Void ${receipt.number}`, detail: `${receipt.studentName} · ${receipt.classLabel}`, amount: receipt.amount,
        targetId: receipt.id, reason: "Duplicate entry", requestedBy: FINANCE_USERS.cashier, requestedAt: stamp(d.date, d.minutes + 10),
        status: "approved", decidedBy: FINANCE_USERS.principal, decidedAt: at,
      });
      log(at, "principal", { action: "voided", area: "payments", item: `Receipt ${receipt.number} voided — reason: duplicate entry`, before: "Paid", after: "Void" });
      return { id: `void-${i + 1}`, receiptId: receipt.id, reason: "Duplicate entry", approvalId, requestedBy: FINANCE_USERS.cashier.name, approvedBy: FINANCE_USERS.principal.name, at };
    });

  /* Waiting for approval: 2 refunds, 3 discounts, 1 void, 3 expenses. */
  const pending = (a: Omit<ApprovalRequest, "status" | "decidedBy" | "decidedAt">) => approvals.push({ ...a, status: "pending", decidedBy: null, decidedAt: null });
  const live = receipts.filter((r) => !voids.some((v) => v.receiptId === r.id));
  const refundTargets = live.filter((r) => r.source === "counter" && r.paidAt.startsWith("2025-11-1") && r.amount >= rs(1500)).slice(0, 2);
  refundTargets.forEach((r, i) => {
    pending({
      id: `ap-refund-${i + 1}`, kind: "refund", title: `Refund ${r.number}`, detail: `${r.studentName} · ${r.classLabel}`, amount: i ? r.amount : rs(1000),
      targetId: r.id, reason: i ? "Paid twice by mistake" : "Transport stopped mid-month", requestedBy: FINANCE_USERS.cashier, requestedAt: stamp(addDays(FINANCE_TODAY, -2 + i), 11 * 60 + 5),
    });
  });
  const voidTarget = [...live].reverse().find((r) => r.paidAt < stamp(FINANCE_TODAY, 0) && r.method === "bank")!;
  pending({
    id: "ap-void-1", kind: "void", title: `Void ${voidTarget.number}`, detail: `${voidTarget.studentName} · ${voidTarget.classLabel}`, amount: voidTarget.amount,
    targetId: voidTarget.id, reason: "Wrong student selected", requestedBy: FINANCE_USERS.accountant, requestedAt: stamp(addDays(FINANCE_TODAY, -1), 15 * 60 + 40),
  });
  const scholars = new Set(scholarships.flatMap((s) => s.awards.map((a) => a.studentId)));
  const concessions: StudentConcession[] = dues.spare
    .filter((s) => s.grade >= 6 && !scholars.has(s.id) && !staffChildren.has(s.id))
    .slice(0, 3)
    .map((s, i) => {
      const reason = ["Family hardship", "Parent lost job", "Orphaned child support"][i];
      const monthly = rs([2250, 2700, 3375][i]);
      const percent = [50, 60, 75][i];
      const approvalId = `ap-discount-${i + 1}`;
      pending({
        id: approvalId, kind: "discount", title: `${percent}% tuition discount`, detail: `${s.name} · ${s.label}`, amount: monthly,
        targetId: `sc-${i + 1}`, reason, requestedBy: FINANCE_USERS.cashier, requestedAt: stamp(addDays(FINANCE_TODAY, -3 + i), 10 * 60 + 20),
      });
      return { id: `sc-${i + 1}`, studentId: s.id, label: `Hardship ${percent}%`, percent, scope: "tuition", status: "pending", approvalId };
    });

  /* Expenses. */
  const expense = (
    id: string, day: number, categoryId: ExpenseCategoryId, description: string, vendor: string, rupees: number, method: PaymentMethodId,
    extra: Partial<Expense> = {},
  ): Expense => ({
    id, date: `2025-11-${pad(day)}`, categoryId, description, vendor: seedProfile().pinned ? vendor : vendor.replace("Everest Events", "City Events"), amount: rs(money(rupees)), method,
    attachment: { name: `${id}-bill.pdf`, size: between(rand, 60, 420) * 1024, url: null },
    status: "approved", createdBy: FINANCE_USERS.accountant, approvalId: null, recurringId: null, ...extra,
  });
  const expenses: Expense[] = [
    expense("ex-1", 2, "salaries", "Teaching staff salary (Oct)", "Staff payroll", 520_000, "bank"),
    expense("ex-2", 2, "salaries", "Support staff salary (Oct)", "Staff payroll", 148_000, "bank"),
    expense("ex-3", 20, "utilities", "Electricity bill", "NEA", 42_300, "bank", { recurringId: "re-electricity" }),
    expense("ex-4", 10, "utilities", "Internet", "WorldLink", 14_500, "connectips", { recurringId: "re-internet" }),
    expense("ex-5", 8, "utilities", "Drinking water", "Himal Water", 8_000, "cash", { attachment: null, createdBy: FINANCE_USERS.cashier, recurringId: "re-water" }),
    expense("ex-6", 14, "maintenance", "Roof repair (Block B)", "Sagarmatha Builders", 62_000, "cheque"),
    expense("ex-7", 6, "maintenance", "Plumbing works", "CoolTek Pvt. Ltd.", 48_000, "esewa"),
    expense("ex-8", 18, "stationery", "Exercise books", "ABC Stationers", 27_800, "cash", { createdBy: FINANCE_USERS.cashier }),
    expense("ex-9", 5, "stationery", "Printer toner", "ABC Stationers", 12_700, "khalti"),
    expense("ex-10", 15, "transport", "Bus fuel", "Gaurav Fuel Co.", 52_900, "cash", { createdBy: FINANCE_USERS.cashier, recurringId: "re-fuel" }),
    expense("ex-11", 21, "transport", "Bus servicing", "Valley Motors", 20_000, "bank"),
    expense("ex-12", 12, "events", "Sports day arrangements", "Everest Events", 15_000, "fonepay"),
    expense("ex-13", 19, "equipment", "Computer lab cables", "IT Mart", 11_100, "esewa"),
    expense("ex-p1", 23, "maintenance", "AC repair (Main Building)", "CoolTek Pvt. Ltd.", 62_000, "esewa", { status: "pending", approvalId: "ap-expense-1", createdBy: FINANCE_USERS.cashier }),
    expense("ex-p2", 24, "equipment", "Classroom projector", "IT Mart", 52_000, "bank", { status: "pending", approvalId: "ap-expense-2", createdBy: FINANCE_USERS.cashier }),
    expense("ex-p3", 25, "events", "Prize purchase", "Everest Events", 10_000, "cash", { status: "pending", approvalId: "ap-expense-3", createdBy: FINANCE_USERS.cashier, attachment: null }),
    expense("ex-d1", 26, "salaries", "Staff salary (Nov)", "Staff payroll", 668_000, "bank", { status: "draft", recurringId: "re-salaries", attachment: null }),
  ];
  for (const e of expenses.filter((x) => x.status === "pending")) {
    pending({
      id: e.approvalId!, kind: "expense", title: e.description, detail: e.vendor, amount: e.amount, targetId: e.id,
      reason: e.attachment ? "Above the approval limit" : "No bill attached", requestedBy: e.createdBy, requestedAt: stamp(e.date, 14 * 60),
    });
  }
  const recurring: RecurringExpense[] = (
    [
      ["re-salaries", "Staff Salaries", "salaries", "Staff payroll", 668_000, "bank", "2025-12-01", "ex-d1"],
      ["re-electricity", "Electricity (NEA)", "utilities", "NEA", 42_300, "bank", "2025-12-05", null],
      ["re-rent", "Rent", "maintenance", "Shrestha Properties", 45_000, "cheque", "2025-12-05", null],
      ["re-water", "Drinking water", "utilities", "Himal Water", 8_000, "cash", "2025-12-08", null],
      ["re-internet", "Internet", "utilities", "WorldLink", 14_500, "connectips", "2025-12-10", null],
      ["re-fuel", "Bus Fuel", "transport", "Gaurav Fuel Co.", 52_900, "cash", "2025-12-12", null],
    ] as const
  ).map(([id, name, categoryId, vendor, rupees, method, nextDate, draftId]) => ({ id, name, categoryId, vendor, amount: rs(money(rupees)), method, nextDate, active: true, draftId }));

  /* Reminders: 184 this month, 167 delivered. */
  const quiet = new Set<string>(Object.values(named));
  const remindable = [...new Set(dues.specs.map((s) => s.studentId))].filter((id) => !quiet.has(id));
  const reminders: ReminderLog[] = (
    [[named.aarav, 2], [named.diya, 1], [named.sita, 2], [named.kunal, 3]] as const
  ).map(([studentId, ago], i) => ({ id: `rl-f${i}`, studentId, at: stamp(addDays(FINANCE_TODAY, -ago), 10 * 60), channel: "sms", status: "delivered", source: "auto" }));
  const failed = count(17);
  for (let i = 0; i < count(180, 10) && remindable.length; i++) {
    reminders.push({
      id: `rl-${i}`,
      studentId: remindable[i % remindable.length],
      at: stamp(addDays(FINANCE_TODAY, -between(rand, 0, 24)), between(rand, 9 * 60, 10 * 60 + 50)),
      channel: i % 4 === 0 ? "app" : "sms",
      status: i < failed ? "failed" : "delivered",
      source: "auto",
    });
  }

  const promises: PaymentPromise[] = [
    { id: "pp-a", studentId: named.aarav, date: "2025-11-30", amount: rs(4500), note: "Will pay after salary" },
    { id: "pp-r", studentId: named.rohan, date: "2025-11-28", amount: rs(6200), note: "" },
    { id: "pp-k", studentId: named.kunal, date: "2025-11-30", amount: rs(7500), note: "" },
    ...dues.promiseStudents.map((p, i) => ({ id: `pp-${i}`, studentId: p.studentId, date: addDays(FINANCE_TODAY, between(rand, 1, 12)), amount: p.amount, note: "" })),
  ];
  const plans: PaymentPlan[] = dues.oldStudents.slice(0, 9).map((p, i) => {
    const part = Math.floor(p.amount / 3);
    return {
      id: `plan-${i + 1}`,
      studentId: p.studentId,
      total: p.amount,
      instalments: [0, 1, 2].map((k) => ({ dueDate: addDays("2025-12-05", k * 30), amount: k === 2 ? p.amount - part * 2 : part })),
      createdAt: stamp(addDays(FINANCE_TODAY, -between(rand, 3, 20)), 12 * 60),
      createdBy: FINANCE_USERS.accountant.name,
    };
  });

  /* Gateway money. 56 matched by their references, 4 to review, 2 unknown. */
  const autoMatched = [...live]
    .reverse()
    .filter((r) => r.source === "auto")
    .slice(0, 56)
    .map((r, i) => ({
      receiptId: r.id,
      txn: {
        id: `tx-a${i}`, method: r.method, at: r.paidAt, payerName: byId.get(r.studentId)?.guardianName ?? r.studentName,
        reference: r.reference!, amount: r.amount, phone: byId.get(r.studentId)?.guardianPhone ?? "",
      } satisfies GatewayTransaction,
    }));
  const aaravInvoice = byKey.get("aarav-poush")!;
  const phoneOf = (id: string) => byId.get(id)?.guardianPhone ?? "";
  const guardianOf = (id: string) => byId.get(id)?.guardianName ?? "Parent";
  const txn = (id: string, method: PaymentMethodId, date: string, minutes: number, payerName: string, reference: string, rupees: number, phone: string): GatewayTransaction => ({
    id, method, at: stamp(date, minutes), payerName, reference, amount: rs(rupees), phone,
  });
  const unmatchedTxns: GatewayTransaction[] = [
    txn("tx-r1", "esewa", FINANCE_TODAY, 9 * 60 + 42, guardianOf(named.aarav), aaravInvoice.number, 7250, phoneOf(named.aarav)),
    txn("tx-r2", "khalti", FINANCE_TODAY, 9 * 60 + 40, byId.get(dues.pair[0])?.guardianName ?? "Parent", "KHL-923881", 7700, ""),
    txn("tx-r3", "bank", "2025-11-25", 17 * 60 + 18, "Cash deposit", "DEP-48291", 6200, ""),
    txn("tx-r4", "fonepay", "2025-11-25", 16 * 60 + 12, guardianOf(named.kunal), "FP-77441", 5200, phoneOf(named.kunal)),
    txn("tx-u1", "connectips", "2025-11-25", 13 * 60 + 5, seedProfile().pinned ? "B. Maharjan" : "Unnamed payer", "CIPS-990213", 1111, "+977 9800000011"),
    txn("tx-u2", "bank", "2025-11-24", 11 * 60 + 30, "Unknown depositor", "DEP-48122", 2345, ""),
  ];
  const statement: BankStatementSummary = { fileName: "nabil_bank_nov.xlsx", rows: 142, matched: 138, review: 4, unmatched: 0, uploadedAt: stamp("2025-11-24", 16 * 60) };

  /* The last three days were counted and closed. */
  const closings: CashClosing[] = ["2025-11-23", "2025-11-24", "2025-11-25"].map((date) => {
    const expected = sumMoney(live.filter((r) => r.method === "cash" && r.paidAt >= stamp(date, 0) && r.paidAt <= stamp(date, 23 * 60 + 59)).map((r) => r.amount));
    return { id: `cl-${date}`, date, expected, counted: expected, difference: 0, closedBy: FINANCE_USERS.cashier.name, closedAt: stamp(date, 16 * 60 + 32), note: "" };
  });

  /* History worth reading. */
  const created = live[live.length - 30];
  log(stamp("2025-11-01", 6 * 60), "system", { action: "generated", area: "billing", item: `Invoices for Mangsir 2082 generated`, rule: "Invoices generated on the 1st of each month" });
  const waived = byId.get(named.vivek);
  log(stamp("2025-11-15", 13 * 60 + 25), "accountant", { action: "waived", area: "payments", item: `Late fee – ${waived ? `${waived.name} (${waived.label})` : "a student"}`, before: "Rs 200", after: "Rs 0" });
  log(stamp("2025-11-18", 9 * 60 + 10), "cashier", { action: "created", area: "payments", item: `Receipt ${created.number}`, after: "Paid" });
  log(stamp("2025-11-20", 14 * 60 + 15), "accountant", { action: "rule-changed", area: "rules", item: "Late fee rule", before: "4% after 15 days", after: "5% after 15 days" });
  log(stamp("2025-11-23", 11 * 60 + 20), "principal", { action: "approved", area: "approvals", item: "Expense Rs 62,000 (Roof repair)", before: "Pending", after: "Approved" });
  log(stamp("2025-11-25", 16 * 60 + 32), "cashier", { action: "closed", area: "payments", item: "Day closed – 25 Nov", after: "No difference" });
  log(stamp(FINANCE_TODAY, 8 * 60 + 5), "system", { action: "matched", area: "payments", item: "Online payments matched by reference and receipted", after: "56 matched", rule: "Reference = invoice or gateway reference" });
  for (const a of approvals.filter((x) => x.status === "pending")) {
    log(a.requestedAt, a.requestedBy.role, { action: "requested", area: "approvals", item: `${a.title} · ${a.detail}`, after: "Pending approval" });
  }
  audit.sort((a, b) => a.at.localeCompare(b.at));

  const { schoolId } = seedProfile();
  for (const rows of [concessions, invoices, receipts, voids, approvals, reminders, promises, plans, unmatchedTxns, autoMatched.map((m) => m.txn), closings, expenses, recurring, audit]) stampTenant<object>(rows, schoolId);
  return {
    optional, childNumber, staffChildren, scholarships, concessions, invoices, receipts, voids, approvals,
    lateFeeHandled: new Set(dues.lateFeeHandled.flatMap((key) => byKey.get(key)?.lines.map((l) => l.id) ?? [])),
    reminders, promises, plans, autoMatched, unmatchedTxns, statement, closings, expenses, recurring, audit,
    receiptCounter, invoiceCounter,
  };
}
