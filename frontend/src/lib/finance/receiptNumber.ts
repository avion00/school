/**
 * Receipt (and invoice) numbers: one gap-free sequence per fiscal year, in the
 * configured format, e.g. "RCP-{FY}-{000000}" → "RCP-2082-004812".
 */
import { fiscalYearLabel, fiscalYearOf, getFiscalStart } from "@/lib/settings/fiscal";

// The fiscal year comes from Settings › Regional.
export { fiscalYearLabel, fiscalYearOf };

const SEQ = /\{(0+)\}/;

/** Why a format can't be used, or null. */
export function formatProblem(format: string): string | null {
  if (!SEQ.test(format)) return "Add the sequence, e.g. {000000}.";
  if (!format.includes("{FY}")) return "Add {FY} so numbers stay unique across fiscal years.";
  if (/[{}]/.test(format.replace("{FY}", "").replace(SEQ, ""))) return "Only {FY} and one {000…} are allowed in braces.";
  return null;
}

export function formatNumber(format: string, fy: number, seq: number): string {
  return format.replace("{FY}", String(fy)).replace(SEQ, (_, zeros: string) => String(seq).padStart(zeros.length, "0"));
}

/** Last number used in each fiscal year. */
export type Counters = Readonly<Record<number, number>>;

export interface Issued {
  number: string;
  fiscalYear: number;
  seq: number;
  counters: Counters;
}

/** The next number for a date. Pure: keep `counters` only when the document is actually saved. */
export function nextNumber(counters: Counters, isoDate: string, format: string, start: number = getFiscalStart()): Issued {
  const fiscalYear = fiscalYearOf(isoDate, start);
  const seq = (counters[fiscalYear] ?? 0) + 1;
  return { number: formatNumber(format, fiscalYear, seq), fiscalYear, seq, counters: { ...counters, [fiscalYear]: seq } };
}

/** Numbers missing between the lowest and highest sequence given. */
export function missingSequences(seqs: number[]): number[] {
  const seen = new Set(seqs);
  if (!seen.size) return [];
  const low = Math.min(...seqs);
  const high = Math.max(...seqs);
  const out: number[] = [];
  for (let n = low; n <= high; n++) if (!seen.has(n)) out.push(n);
  return out;
}
