/**
 * Invoices are generated from the fee structure, each student's optional fees
 * and their concessions. A change to the structure only affects invoices
 * generated afterwards; existing invoices are never rewritten.
 */
import { applyConcessions, type Grant } from "@/lib/finance/concessions";
import { sumMoney } from "@/lib/finance/money";
import { currentYearStartMonth } from "@/lib/settings/academicYear";
import type { FeeCategory, FeeStructure, Paisa } from "@/types/finance";

/** Exam fees are billed with these months (Term I in Kartik ≈ October, Term II in Magh ≈ January). */
export const TERM_MONTHS: Record<string, string> = { "10": "Term I", "01": "Term II" };
/** Yearly fees are billed in the month the academic year starts (Settings › Academic Year). */
export const yearlyMonth = () => currentYearStartMonth().slice(5, 7);

export const termOf = (month: string): string | null => TERM_MONTHS[month.slice(5, 7)] ?? null;

/** Is a category billed in this month? One-time fees are billed at admission only. */
export function isBilledIn(category: FeeCategory, month: string, newAdmission = false): boolean {
  switch (category.frequency) {
    case "monthly":
      return true;
    case "term":
      return Boolean(termOf(month));
    case "yearly":
      return month.slice(5, 7) === yearlyMonth();
    case "one-time":
      return newAdmission;
  }
}

/** The amount in force for a class and category in a billing month. */
export function amountFor(structures: FeeStructure[], classId: string, categoryId: string, month: string): Paisa {
  let best: FeeStructure | null = null;
  for (const s of structures) {
    if (s.classId !== classId || s.categoryId !== categoryId || s.effectiveFrom > month) continue;
    if (!best || s.effectiveFrom >= best.effectiveFrom) best = s;
  }
  return best?.amount ?? 0;
}

export const PER_YEAR: Record<FeeCategory["frequency"], number> = { monthly: 12, term: 2, yearly: 1, "one-time": 0 };

/** A year of the regular (non-optional, recurring) fees. */
export function annualTotal(categories: FeeCategory[], amounts: Record<string, Paisa>): Paisa {
  return sumMoney(categories.filter((c) => !c.optional && !c.archived).map((c) => (amounts[c.id] ?? 0) * PER_YEAR[c.frequency]));
}

export interface BillableStudent {
  id: string;
  classId: string;
  optionalCategoryIds: string[];
  /** Fees that don't apply to this student (a subject fee for a subject they didn't choose). */
  excludedCategoryIds?: string[];
  grants: Grant[];
  newAdmission?: boolean;
}

export interface DraftLine {
  categoryId: string;
  label: string;
  amount: Paisa;
  concession: Paisa;
  concessionLabel: string | null;
}

export interface InvoiceDraft {
  studentId: string;
  month: string;
  lines: DraftLine[];
  gross: Paisa;
  concession: Paisa;
  net: Paisa;
}

export interface DraftInput {
  month: string;
  students: BillableStudent[];
  categories: FeeCategory[];
  structures: FeeStructure[];
  /** "studentId|categoryId" already billed for this month: never billed twice. */
  billed?: ReadonlySet<string>;
}

export const billedKey = (studentId: string, categoryId: string) => `${studentId}|${categoryId}`;

export function buildInvoiceDrafts({ month, students, categories, structures, billed }: DraftInput): InvoiceDraft[] {
  const active = categories.filter((c) => !c.archived);
  // One lookup per class and category, not per student.
  const cache = new Map<string, Paisa>();
  const price = (classId: string, categoryId: string) => {
    const key = `${classId}|${categoryId}`;
    let value = cache.get(key);
    if (value === undefined) {
      value = amountFor(structures, classId, categoryId, month);
      cache.set(key, value);
    }
    return value;
  };
  const drafts: InvoiceDraft[] = [];
  for (const student of students) {
    const due = active
      .filter((c) => isBilledIn(c, month, student.newAdmission))
      .filter((c) => !c.optional || student.optionalCategoryIds.includes(c.id))
      .filter((c) => !student.excludedCategoryIds?.includes(c.id))
      .filter((c) => !billed?.has(billedKey(student.id, c.id)))
      .map((c) => ({ id: c.id, categoryId: c.id, label: c.name, amount: price(student.classId, c.id) }))
      .filter((l) => l.amount > 0);
    if (!due.length) continue;
    const discounts = new Map(applyConcessions(due, student.grants).lines.map((l) => [l.id, l]));
    const lines: DraftLine[] = due.map((l) => {
      const d = discounts.get(l.id);
      return { categoryId: l.categoryId, label: l.label, amount: l.amount, concession: d?.concession ?? 0, concessionLabel: d?.labels.join(" + ") || null };
    });
    const gross = sumMoney(lines.map((l) => l.amount));
    const concession = sumMoney(lines.map((l) => l.concession));
    drafts.push({ studentId: student.id, month, lines, gross, concession, net: gross - concession });
  }
  return drafts;
}

export function previewTotals(drafts: InvoiceDraft[]) {
  return {
    students: drafts.length,
    gross: sumMoney(drafts.map((d) => d.gross)),
    concessions: sumMoney(drafts.map((d) => d.concession)),
    net: sumMoney(drafts.map((d) => d.net)),
  };
}
