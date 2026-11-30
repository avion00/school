/**
 * AD ↔ Bikram Sambat (BS) conversion from a table of BS month lengths.
 *
 * VERIFY BEFORE PRODUCTION: BS month lengths are published each year by the
 * Nepal Panchanga Nirnayak Samiti. BS 2070–2090 below match the widely used
 * `nepali-date-converter` (MIT) data; BS 2091–2095 are projections. Compare the
 * table with an official calendar and correct it when new years are published.
 */

export const BS_MONTH_NAMES = ["Baisakh", "Jestha", "Ashadh", "Shrawan", "Bhadra", "Ashwin", "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra"] as const;
export const BS_MONTH_NAMES_NE = ["बैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज", "कात्तिक", "मंसिर", "पुस", "माघ", "फागुन", "चैत"] as const;

export const BS_FIRST_YEAR = 2070;
/** AD date of 1 Baisakh 2070. */
const EPOCH = Date.UTC(2013, 3, 14);

const TABLE: readonly (readonly number[])[] = [
  [31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30], // 2070
  [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 2071
  [31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30], // 2072
  [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31], // 2073
  [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30], // 2074
  [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 2075
  [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30], // 2076
  [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31], // 2077
  [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30], // 2078
  [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 2079
  [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30], // 2080
  [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31], // 2081
  [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 2082
  [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 2083
  [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30], // 2084
  [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30], // 2085
  [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30], // 2086
  [31, 31, 32, 31, 31, 31, 30, 30, 29, 30, 30, 30], // 2087
  [30, 31, 32, 32, 30, 31, 30, 30, 29, 30, 30, 30], // 2088
  [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30], // 2089
  [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30], // 2090
  [31, 31, 32, 31, 31, 31, 30, 30, 29, 30, 30, 30], // 2091 (projected)
  [30, 31, 32, 32, 31, 30, 30, 30, 29, 30, 30, 30], // 2092 (projected)
  [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30], // 2093 (projected)
  [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30], // 2094 (projected)
  [31, 31, 32, 31, 31, 31, 30, 29, 30, 30, 30, 30], // 2095 (projected)
];

export const BS_LAST_YEAR = BS_FIRST_YEAR + TABLE.length - 1;

export interface BsDate {
  year: number;
  /** 0 = Baisakh */
  month: number;
  day: number;
  monthName: string;
}

const DAY_MS = 86_400_000;
const yearLength = (index: number) => TABLE[index].reduce((a, b) => a + b, 0);

/** Days from the epoch to 1 Baisakh of each table year. */
const YEAR_START: number[] = TABLE.reduce<number[]>((starts, _, i) => (i ? [...starts, starts[i - 1] + yearLength(i - 1)] : [0]), []);
const TOTAL_DAYS = YEAR_START[TABLE.length - 1] + yearLength(TABLE.length - 1);

/** "YYYY-MM-DD" → BS, or null outside the table. */
export function adToBs(iso: string): BsDate | null {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  let offset = Math.round((Date.UTC(y, m - 1, d) - EPOCH) / DAY_MS);
  if (offset < 0 || offset >= TOTAL_DAYS) return null;
  let i = TABLE.length - 1;
  while (YEAR_START[i] > offset) i--;
  offset -= YEAR_START[i];
  let month = 0;
  while (offset >= TABLE[i][month]) offset -= TABLE[i][month++];
  return { year: BS_FIRST_YEAR + i, month, day: offset + 1, monthName: BS_MONTH_NAMES[month] };
}

/** Days in a BS month (`month` 0 = Baisakh), or null outside the table. */
export function bsMonthLength(year: number, month: number): number | null {
  return TABLE[year - BS_FIRST_YEAR]?.[month] ?? null;
}

/** BS date (`month` 0 = Baisakh) → "YYYY-MM-DD", or null when there is no such day. */
export function bsToAd(year: number, month: number, day: number): string | null {
  const i = year - BS_FIRST_YEAR;
  const length = bsMonthLength(year, month);
  if (length === null || !Number.isInteger(day) || day < 1 || day > length) return null;
  const offset = YEAR_START[i] + TABLE[i].slice(0, month).reduce((a, b) => a + b, 0) + day - 1;
  return new Date(EPOCH + offset * DAY_MS).toISOString().slice(0, 10);
}

const NE_DIGITS = "०१२३४५६७८९";

/** "2082" → "२०८२" */
export const toNepaliDigits = (text: string | number) => String(text).replace(/\d/g, (d) => NE_DIGITS[Number(d)]);

/** "२०८२" → "2082" */
export const toAsciiDigits = (text: string) => text.replace(/[०-९]/g, (d) => String(NE_DIGITS.indexOf(d)));
