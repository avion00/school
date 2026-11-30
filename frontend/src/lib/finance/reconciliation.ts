/**
 * Matching money received online or at the bank to what students owe:
 *  1. the reference is an open invoice number → matched (review if the amount
 *     is more than that invoice owes);
 *  2. otherwise the amount and the parent's phone both match one invoice →
 *     matched;
 *  3. anything ambiguous goes to review, and nothing that fits stays unmatched.
 * An invoice is matched at most once per batch.
 */
import type { GatewayTransaction, Match, MatchCandidate, Paisa } from "@/types/finance";

export interface MatchableInvoice {
  invoiceId: string;
  invoiceNumber: string;
  studentId: string;
  phone: string;
  open: Paisa;
}

export const normalizeRef = (ref: string) => ref.toUpperCase().replace(/[^A-Z0-9]/g, "");
/** The last ten digits: "+977 98-41" and "9841" forms compare equal. */
export const normalizePhone = (phone: string) => phone.replace(/\D/g, "").slice(-10);

const candidate = (i: MatchableInvoice): MatchCandidate => ({ studentId: i.studentId, invoiceId: i.invoiceId, invoiceNumber: i.invoiceNumber, open: i.open });

export function matchTransaction(txn: Pick<GatewayTransaction, "id" | "reference" | "amount" | "phone">, invoices: MatchableInvoice[]): Match {
  const base = { txnId: txn.id, studentId: null, invoiceId: null, candidates: [] as MatchCandidate[], receiptId: null };
  const matched = (i: MatchableInvoice, status: Match["status"], reason: Match["reason"]): Match => ({
    ...base, status, reason, studentId: i.studentId, invoiceId: i.invoiceId, candidates: [candidate(i)],
  });
  const review = (list: MatchableInvoice[], reason: Match["reason"]): Match => ({ ...base, status: "review", reason, candidates: list.slice(0, 5).map(candidate) });

  const ref = normalizeRef(txn.reference);
  const byRef = ref ? invoices.find((i) => normalizeRef(i.invoiceNumber) === ref) : undefined;
  if (byRef) return txn.amount <= byRef.open ? matched(byRef, "auto", "reference") : matched(byRef, "review", "amount-differs");

  const phone = normalizePhone(txn.phone);
  const samePhone = phone ? invoices.filter((i) => normalizePhone(i.phone) === phone) : [];
  const both = samePhone.filter((i) => i.open === txn.amount);
  if (both.length === 1) return matched(both[0], "auto", "amount-phone");
  if (both.length > 1) return review(both, "multiple");
  if (samePhone.length) return review(samePhone, "phone-only");

  const sameAmount = invoices.filter((i) => i.open === txn.amount);
  if (sameAmount.length === 1) return review(sameAmount, "amount-only");
  // A handful of candidates can be told apart by a person; dozens cannot.
  if (sameAmount.length > 1 && sameAmount.length <= 5) return review(sameAmount, "multiple");
  return { ...base, status: "unmatched", reason: "none" };
}

export function matchBatch(txns: Parameters<typeof matchTransaction>[0][], invoices: MatchableInvoice[]): Match[] {
  let open = invoices;
  return txns.map((t) => {
    const match = matchTransaction(t, open);
    if (match.status === "auto") open = open.filter((i) => i.invoiceId !== match.invoiceId);
    return match;
  });
}
