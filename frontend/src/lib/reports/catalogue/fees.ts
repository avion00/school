/** Fee reports. The Finance module's own report tables are reused as they are. */
import { formatCount, formatMoney } from "@/lib/format";
import { numbersOf, sumOf } from "@/lib/reports/aggregate";
import { reportPath } from "@/lib/reports/filters";
import { monthsBetween, termRange, sessionStart, termOf } from "@/lib/reports/periods";
import { financeReportData } from "@/services/financeService";
import type { FinanceReportConfig, FinanceReportType } from "@/types/finance";
import type { FilterDef, FilterValues, ReportColumn, ReportDefinition, ReportRow, TermId } from "@/types/reports";

import { CAN, classAndSection, classFilter, col, dateFilter, feeFacts, studentLink, studentsIn, termFilter } from "./shared";

const periodSelect: FilterDef = {
  key: "period",
  kind: "select",
  label: "Period",
  required: true,
  options: [
    { value: "year", label: "This school year" },
    { value: "t2", get label() { return termOf("t2").label; } },
    { value: "t1", get label() { return termOf("t1").label; } },
    { value: "month", label: "This month" },
  ],
};

function periodDates(period: string): { from: string; to: string } {
  const { today } = feeFacts();
  if (period === "t1" || period === "t2") return termRange(period, today);
  if (period === "month") return { from: `${today.slice(0, 7)}-01`, to: today };
  return { from: sessionStart(today), to: today };
}

const config = (type: FinanceReportType, from: string, to: string, f: FilterValues): FinanceReportConfig => ({ type, from, to, classId: f.classId || "all", method: "all", format: "pdf" });

/** A Finance report table in the shared shape. */
function finance(type: FinanceReportType, dates: (f: FilterValues) => { from: string; to: string }, link: (cells: (string | number)[], f: FilterValues) => string) {
  const data = (f: FilterValues) => {
    const { from, to } = dates(f);
    return financeReportData(config(type, from, to, f));
  };
  return {
    columns: (f: FilterValues): ReportColumn[] => {
      const d = data(f);
      return d.headers.map((header, i) => {
        const money = d.moneyColumns.includes(i);
        const numeric = d.rows.length > 0 && typeof d.rows[0][i] === "number";
        return col(`c${i}`, header, money ? "money" : numeric ? "number" : "text", i === 0 ? "label" : numeric ? "sum" : "none");
      });
    },
    run: (f: FilterValues): ReportRow[] =>
      data(f).rows.map((cells, id) => ({ id: String(id), to: link(cells, f), cells: Object.fromEntries(cells.map((c, i) => [`c${i}`, c])) })),
    summary: (rows: ReportRow[], f: FilterValues) => [...data(f).summary, { label: "Rows", value: formatCount(rows.length) }],
  };
}

/** A class's line opens its students' bills. */
const classLink = (cells: (string | number)[]) => {
  const grade = /(\d+)/.exec(String(cells[0]))?.[1];
  return grade ? reportPath("annual-fee-statement", { classId: `c${grade}` }) : "/finance/dues";
};

/** Billed, paid and due per student over a range of bill months. */
function statementRows(from: string, to: string, f: FilterValues): ReportRow[] {
  const fin = feeFacts();
  const months = new Set(monthsBetween(from, to));
  const bills = fin.invoices.filter((i) => months.has(i.month));
  const billed = new Map<string, number>();
  const lineOwner = new Set<string>();
  for (const inv of bills) {
    for (const l of inv.lines) {
      billed.set(inv.studentId, (billed.get(inv.studentId) ?? 0) + l.amount - l.concession);
      lineOwner.add(l.id);
    }
  }
  const owed = new Map<string, number>();
  for (const l of fin.dues) if (lineOwner.has(l.lineId)) owed.set(l.studentId, (owed.get(l.studentId) ?? 0) + l.open);
  return studentsIn(f).map((s) => {
    const b = billed.get(s.id) ?? 0;
    const due = owed.get(s.id) ?? 0;
    return {
      id: s.id,
      to: studentLink(s.id),
      flagged: due > 0,
      tones: due > 0 ? { due: "warning" as const } : undefined,
      cells: { roll: s.roll, name: s.name, class: s.label, billed: b, paid: Math.max(0, b - due), due, status: due > 0 ? "Due" : "Cleared" },
    };
  });
}

const statementColumns = [
  col("roll", "Roll", "number", "none", true),
  col("name", "Student", "text", "label"),
  col("class", "Class"),
  col("billed", "Billed", "money", "sum"),
  col("paid", "Paid", "money", "sum"),
  col("due", "Due", "money", "sum"),
  col("status", "Status", "status"),
];

const statementSummary = (rows: ReportRow[]) => {
  const total = (k: string) => sumOf(numbersOf(rows, k));
  return [
    { label: "Billed", value: formatMoney(total("billed")) },
    { label: "Paid", value: formatMoney(total("paid")) },
    { label: "Due", value: formatMoney(total("due")), tone: total("due") ? ("warning" as const) : undefined },
    { label: "Students with dues", value: formatCount(rows.filter((r) => r.flagged).length) },
  ];
};

const STATEMENT_SOURCE = "Fee bills and receipts (individual bills start in November 2025)";

export const feeReports: ReportDefinition[] = [
  {
    id: "fee-day-book",
    name: "Fee Day Book",
    description: "Every receipt and payment of one day.",
    occasion: "daily",
    area: "fees",
    icon: "wallet",
    permissions: CAN.fees,
    filters: [dateFilter("fees")],
    layout: "landscape",
    source: "Fee receipts and approved expenses",
    keywords: ["day book", "today collection", "receipts today", "fee day book", "daily collection"],
    ...finance("day-book", (f) => ({ from: f.date, to: f.date }), () => "/finance/payments"),
    signatures: ["Accountant", "Principal"],
  },
  {
    id: "cashier-closing",
    name: "Cashier Closing",
    description: "What each cashier collected in a day, by payment method.",
    occasion: "daily",
    area: "fees",
    icon: "money",
    permissions: CAN.fees,
    filters: [dateFilter("fees")],
    layout: "landscape",
    source: "Fee receipts",
    keywords: ["cashier", "closing", "cash count", "end of day"],
    ...finance("cashier", (f) => ({ from: f.date, to: f.date }), (cells, f) => `/finance/payments?from=${f.date}&to=${f.date}&cashier=${encodeURIComponent(String(cells[0]))}`),
    signatures: ["Cashier", "Accountant"],
  },
  {
    id: "dues-aging",
    name: "Dues & Aging",
    description: "What is owed, by class and by how long it has been due.",
    occasion: "monthly",
    area: "fees",
    icon: "money",
    permissions: CAN.fees,
    filters: [classFilter()],
    layout: "landscape",
    source: "Unpaid fee bills as of today",
    keywords: ["fee dues", "students with fee dues", "outstanding", "overdue fees", "aging", "defaulters"],
    ...finance("dues-aging", () => periodDates("year"), classLink),
    signatures: ["Accountant", "Principal"],
  },
  {
    id: "income-expense",
    name: "Income vs Expense",
    description: "Billed, collected and spent, month by month.",
    occasion: "monthly",
    area: "fees",
    icon: "chart",
    permissions: CAN.fees,
    filters: [periodSelect],
    layout: "portrait",
    source: "Monthly fee and expense figures",
    keywords: ["income", "expense", "profit", "spending", "monthly finance"],
    ...finance("income-expense", (f) => periodDates(f.period), () => "/finance/expenses"),
    chart: (rows) => ({ kind: "bars", title: "Collected by month", unit: "money", points: rows.map((r) => ({ label: String(r.cells.c0), value: Number(r.cells.c2) })) }),
    signatures: ["Accountant", "Principal"],
  },
  {
    id: "term-fee-statement",
    name: "Term Fee Statement",
    description: "Billed, paid and due per student.",
    occasion: "term-end",
    area: "fees",
    icon: "money",
    permissions: CAN.fees,
    filters: [termFilter, ...classAndSection("c10")],
    layout: "portrait",
    source: STATEMENT_SOURCE,
    keywords: ["fee statement", "term fees", "paid and due"],
    columns: () => statementColumns,
    run: (f) => {
      const { from, to } = termRange(f.term as TermId, feeFacts().today);
      return statementRows(from, to, f);
    },
    summary: statementSummary,
    signatures: ["Accountant", "Principal"],
  },
  {
    id: "annual-fee-statement",
    name: "Annual Fee Statement",
    description: "Each student's fees for the school year.",
    occasion: "year-end",
    area: "fees",
    icon: "wallet",
    permissions: CAN.fees,
    filters: classAndSection("c10"),
    layout: "portrait",
    source: STATEMENT_SOURCE,
    keywords: ["annual fees", "yearly fee statement"],
    columns: () => statementColumns,
    run: (f) => {
      const { from, to } = periodDates("year");
      return statementRows(from, to, f);
    },
    summary: statementSummary,
    signatures: ["Accountant", "Principal"],
  },
];
