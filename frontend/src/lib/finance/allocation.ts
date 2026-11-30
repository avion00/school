import { sumMoney } from "@/lib/finance/money";
import type { Allocation, OpenLine, Paisa } from "@/types/finance";

export interface AllocationResult {
  allocations: Allocation[];
  /** Money left over after everything given was paid: the student's advance. */
  advance: Paisa;
  /** Still owed on the given lines. */
  remaining: Paisa;
}

/** Oldest due first; on the same due date, the invoice line order decides. */
export const byOldestDue = (a: OpenLine, b: OpenLine) => a.dueDate.localeCompare(b.dueDate) || a.lineId.localeCompare(b.lineId, undefined, { numeric: true });

export function allocatePayment(lines: OpenLine[], amount: Paisa): AllocationResult {
  if (!Number.isInteger(amount) || amount < 0) throw new Error("A payment is a whole number of paisa, zero or more.");
  let left = amount;
  const allocations: Allocation[] = [];
  for (const line of [...lines].sort(byOldestDue)) {
    if (left <= 0) break;
    const take = Math.min(left, line.open);
    if (take <= 0) continue;
    allocations.push({ invoiceId: line.invoiceId, lineId: line.lineId, amount: take });
    left -= take;
  }
  return { allocations, advance: left, remaining: sumMoney(lines.map((l) => l.open)) - (amount - left) };
}
