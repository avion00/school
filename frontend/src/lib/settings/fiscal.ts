/**
 * The fiscal year: it starts on the 1st of the BS month chosen in Settings ›
 * Regional (Shrawan by default). The settings store keeps the active month
 * here so receipt numbers, certificates and reports agree.
 */
import { adToBs, BS_MONTH_NAMES } from "./calendar";

/** BS month 1 (Baisakh) … 12 (Chaitra). */
let startMonth = 4;

export const getFiscalStart = () => startMonth;
export function setFiscalStart(month: number) {
  if (Number.isInteger(month) && month >= 1 && month <= 12) startMonth = month;
}

/** BS year the fiscal year containing a date began in: 26 Nov 2025 → 2082. */
export function fiscalYearOf(isoDate: string, start: number = startMonth): number {
  const bs = adToBs(isoDate);
  if (bs) return bs.month + 1 >= start ? bs.year : bs.year - 1;
  // Outside the calendar table: Shrawan begins about 17 July.
  const year = Number(isoDate.slice(0, 4));
  return isoDate.slice(5, 10) >= "07-17" ? year + 57 : year + 56;
}

/** "2082/83" */
export const fiscalYearLabel = (fy: number) => `${fy}/${String((fy + 1) % 100).padStart(2, "0")}`;

export const fiscalStartName = (month: number = startMonth) => `${BS_MONTH_NAMES[month - 1]} 1`;
