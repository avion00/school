/**
 * Spreading a payment over a school's open invoices: the ones it was meant
 * for first, then the oldest. What is left over becomes credit. Pure.
 */
import type { Paisa } from "@/types/finance";
import type { Invoice, PaymentAllocation } from "@/types/billing";

export type OpenInvoice = Pick<Invoice, "id" | "balance" | "dueDate" | "issueDate">;

export interface AllocationResult {
  allocations: PaymentAllocation[];
  /** Overpayment: credit on the subscription. */
  unallocated: Paisa;
}

/** Oldest first: by due date, then issue date. */
export const oldestFirst = <T extends Pick<Invoice, "dueDate" | "issueDate">>(list: T[]) => [...list].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.issueDate.localeCompare(b.issueDate));

export function allocate(amount: Paisa, open: OpenInvoice[], preferred: string[] = []): AllocationResult {
  const owing = open.filter((i) => i.balance > 0);
  const chosen = preferred.map((id) => owing.find((i) => i.id === id)).filter((i): i is OpenInvoice => !!i);
  const rest = oldestFirst(owing.filter((i) => !preferred.includes(i.id)));
  let left = Math.max(0, amount);
  const allocations: PaymentAllocation[] = [];
  for (const inv of [...chosen, ...rest]) {
    if (!left) break;
    const take = Math.min(left, inv.balance);
    allocations.push({ invoiceId: inv.id, amount: take });
    left -= take;
  }
  return { allocations, unallocated: left };
}

/** The oldest open invoices that a given amount would settle (for "auto-suggest"). */
export function suggestInvoices(amount: Paisa, open: OpenInvoice[]): string[] {
  return allocate(amount, open).allocations.map((a) => a.invoiceId);
}

/** A payment that matches an open invoice's balance exactly (bank slip matching). */
export function matchByAmount<T extends OpenInvoice>(amount: Paisa, open: T[]): T | null {
  return oldestFirst(open.filter((i) => i.balance === amount))[0] ?? null;
}
