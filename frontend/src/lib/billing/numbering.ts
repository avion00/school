/**
 * Invoice and credit note numbers: one gap-free sequence per fiscal year
 * (Shrawan 1 to Ashadh end), e.g. "SOS-2082-00041". Numbers are given when an
 * invoice is issued, never to drafts, and a void invoice keeps its number. Pure.
 */
import { fiscalYearOf, missingSequences, nextNumber, type Counters } from "@/lib/finance/receiptNumber";

/** Shrawan is BS month 4. Billing always uses it, whatever a school chose. */
export const SHRAWAN = 4;

export const billingFiscalYear = (isoDate: string) => fiscalYearOf(isoDate, SHRAWAN);

export const invoiceFormat = (prefix: string) => `${prefix}-{FY}-{00000}`;

export interface NumberedDoc {
  fiscalYear?: number;
  seq?: number;
}

/** Counters (last sequence per fiscal year) from what was issued already. */
export function countersFrom(docs: NumberedDoc[]): Counters {
  const out: Record<number, number> = {};
  for (const d of docs) if (d.fiscalYear && d.seq) out[d.fiscalYear] = Math.max(out[d.fiscalYear] ?? 0, d.seq);
  return out;
}

/** The next number for a document dated `isoDate`. */
export function nextDocNumber(docs: NumberedDoc[], isoDate: string, prefix: string) {
  return nextNumber(countersFrom(docs), isoDate, invoiceFormat(prefix), SHRAWAN);
}

/** Sequences missing in each fiscal year: should always be empty. */
export function numberingGaps(docs: NumberedDoc[]): Record<number, number[]> {
  const byYear = new Map<number, number[]>();
  for (const d of docs) if (d.fiscalYear && d.seq) byYear.set(d.fiscalYear, [...(byYear.get(d.fiscalYear) ?? []), d.seq]);
  const out: Record<number, number[]> = {};
  for (const [fy, seqs] of byYear) {
    // Every year starts at 1.
    const missing = [...(seqs.includes(1) ? [] : [1]), ...missingSequences([1, ...seqs])].sort((a, b) => a - b);
    if (missing.length) out[fy] = missing;
  }
  return out;
}
