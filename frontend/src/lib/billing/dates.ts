/** Calendar arithmetic on yyyy-mm-dd days, in UTC so time zones never shift a day. Pure. */
import type { BillingCycle } from "@/types/billing";

const DAY = 86_400_000;
const parse = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const format = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const dayOf = (stamp: string) => stamp.slice(0, 10);
export const addDays = (iso: string, days: number) => format(parse(iso) + days * DAY);
/** Whole days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string) => Math.round((parse(to) - parse(from)) / DAY);

/** Same day `count` months later; the 31st becomes the month's last day. */
export function addMonths(iso: string, count: number): string {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7)) - 1 + count;
  const d = Number(iso.slice(8, 10));
  const year = y + Math.floor(m / 12);
  const month = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return format(Date.UTC(year, month, Math.min(d, last)));
}

/** The last day of a period that starts on `start`. */
export const periodEndFor = (start: string, cycle: BillingCycle) => addDays(addMonths(start, cycle === "yearly" ? 12 : 1), -1);

/** Days in a period, both ends included. */
export const periodDays = (start: string, end: string) => daysBetween(start, end) + 1;
