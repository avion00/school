import { daysOverdue } from "@/lib/finance/aging";
import { percentOf, sumMoney } from "@/lib/finance/money";
import type { LateFeeRule, OpenLine, Paisa } from "@/types/finance";

export interface LateFeeLine {
  studentId: string;
  lineId: string;
  /** The overdue amount the fee is calculated on. */
  base: Paisa;
  fee: Paisa;
  days: number;
}

export const lateFeeText = (rule: LateFeeRule) => `Late fee ${rule.percent}% after ${rule.afterDays} days`;

/**
 * Fees the rule would add today: `percent` of each fee line more than
 * `afterDays` days overdue. A line is charged once (`handled` holds the lines
 * already charged or waived), and late fees never earn late fees.
 */
export function lateFeeLines(lines: OpenLine[], rule: LateFeeRule, today: string, handled: ReadonlySet<string> = new Set()): LateFeeLine[] {
  if (!rule.enabled) return [];
  const out: LateFeeLine[] = [];
  for (const line of lines) {
    if (line.kind === "late-fee" || line.open <= 0 || handled.has(line.lineId)) continue;
    const days = daysOverdue(line.dueDate, today);
    if (days <= rule.afterDays) continue;
    const fee = percentOf(line.open, rule.percent);
    if (fee > 0) out.push({ studentId: line.studentId, lineId: line.lineId, base: line.open, fee, days });
  }
  return out;
}

/** The preview list: one row per student. */
export function lateFeeByStudent(charges: LateFeeLine[]) {
  const rows = new Map<string, { studentId: string; base: Paisa; fee: Paisa; lineIds: string[] }>();
  for (const c of charges) {
    const row = rows.get(c.studentId) ?? { studentId: c.studentId, base: 0, fee: 0, lineIds: [] };
    row.base += c.base;
    row.fee += c.fee;
    row.lineIds.push(c.lineId);
    rows.set(c.studentId, row);
  }
  const list = [...rows.values()];
  return { rows: list, students: list.length, total: sumMoney(list.map((r) => r.fee)) };
}
