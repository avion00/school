/**
 * Money is always an integer number of paisa. Nothing here (or anywhere in
 * finance) does arithmetic on rupee floats; text typed by people is parsed
 * digit by digit, and formatting happens only for display.
 */
import type { Paisa } from "@/types/finance";

export const PAISA = 100;

/** Whole rupees → paisa (mock data and fixed amounts). */
export const rs = (rupees: number): Paisa => Math.round(rupees * PAISA);

export const sumMoney = (amounts: Iterable<Paisa>): Paisa => {
  let total = 0;
  for (const a of amounts) total += a;
  return total;
};

/** Integer division rounded half away from zero. */
function divRound(numerator: number, denominator: number): number {
  const sign = numerator < 0 ? -1 : 1;
  return sign * Math.floor((Math.abs(numerator) * 2 + denominator) / (2 * denominator));
}

/** `percent` of an amount, rounded half-up to the paisa. Percent may have two decimals. */
export function percentOf(amount: Paisa, percent: number): Paisa {
  return divRound(amount * Math.round(percent * 100), 10_000);
}

/** `part` as a whole percent of `whole` (0 when there is no whole). */
export const shareOf = (part: number, whole: number): number => (whole ? Math.round((part / whole) * 100) : 0);

/** Splits an amount into `parts` instalments that add up exactly (earlier ones take the extra paisa). */
export function splitMoney(amount: Paisa, parts: number): Paisa[] {
  if (parts < 1) return [];
  const base = Math.floor(amount / parts);
  const extra = amount - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < extra ? 1 : 0));
}

/** "1,200.50" → 120050. Null for anything that isn't a non-negative amount with at most two decimals. */
export function parseMoney(text: string): Paisa | null {
  const clean = text.replace(/rs\.?/i, "").replace(/[,\s]/g, "");
  const match = /^(\d{1,12})(?:\.(\d{0,2}))?$/.exec(clean);
  if (!match) return null;
  return Number(match[1]) * PAISA + Number((match[2] ?? "").padEnd(2, "0"));
}

/** Paisa → the plain text of an input field: "1200" or "1200.50". */
export function moneyInput(amount: Paisa): string {
  const abs = Math.abs(amount);
  const rest = abs % PAISA;
  return `${amount < 0 ? "-" : ""}${Math.floor(abs / PAISA)}${rest ? `.${String(rest).padStart(2, "0")}` : ""}`;
}

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function under100(n: number): string {
  if (n < 20) return ONES[n];
  return n % 10 ? `${TENS[Math.floor(n / 10)]}-${ONES[n % 10]}` : TENS[Math.floor(n / 10)];
}

/** Whole number in English with the South Asian scale (thousand, lakh, crore). */
export function numberInWords(n: number): string {
  if (n < 100) return under100(n);
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  const lakh = Math.floor((n % 1e7) / 1e5);
  const thousand = Math.floor((n % 1e5) / 1e3);
  const hundred = Math.floor((n % 1e3) / 100);
  const rest = n % 100;
  if (crore) parts.push(`${numberInWords(crore)} crore`);
  if (lakh) parts.push(`${under100(lakh)} lakh`);
  if (thousand) parts.push(`${under100(thousand)} thousand`);
  if (hundred) parts.push(`${ONES[hundred]} hundred`);
  if (rest) parts.push(under100(rest));
  return parts.join(" ");
}

/** "Rupees six thousand two hundred only" */
export function amountInWords(amount: Paisa): string {
  const abs = Math.abs(Math.round(amount));
  const rupees = Math.floor(abs / PAISA);
  const paisa = abs % PAISA;
  return `${amount < 0 ? "Minus rupees" : "Rupees"} ${numberInWords(rupees)}${paisa ? ` and ${under100(paisa)} paisa` : ""} only`;
}
