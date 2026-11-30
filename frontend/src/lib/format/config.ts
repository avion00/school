/**
 * The active display settings every formatter reads. The settings store sets
 * them (school → role → user); components that must re-render on a change use
 * `useFormat()`, which subscribes here.
 */
import type { CalendarMode, CurrencySymbol, DateFormatId, DecimalsMode, LanguageId, NumberGrouping, TimeFormatId } from "@/types/settings";

export interface FormatConfig {
  calendar: CalendarMode;
  dateFormat: DateFormatId;
  timeFormat: TimeFormatId;
  timeZone: string;
  /** 0 = Sunday, 1 = Monday. */
  weekStartsOn: 0 | 1;
  currency: CurrencySymbol;
  grouping: NumberGrouping;
  decimals: DecimalsMode;
  /** Language of month and weekday names. */
  language: LanguageId;
  /** Digits written by the formatters (screens use English; printouts are converted separately). */
  digits: LanguageId;
  /** Digits on printed documents. */
  printDigits: LanguageId;
}

export const DEFAULT_FORMAT_CONFIG: FormatConfig = {
  calendar: "ad",
  dateFormat: "d-mmm-yyyy",
  timeFormat: "12h",
  timeZone: "Asia/Kathmandu",
  weekStartsOn: 0,
  currency: "Rs",
  grouping: "lakh",
  decimals: "auto",
  language: "en",
  digits: "en",
  printDigits: "en",
};

let active: FormatConfig = DEFAULT_FORMAT_CONFIG;
let version = JSON.stringify(active);
const listeners = new Set<() => void>();

export const getFormatConfig = () => active;
/**
 * A key for anything that must re-render when the formats change. It names the
 * settings themselves: looking into another school's data and back again leaves
 * it as it was, so screens are not redrawn for it.
 */
export const getFormatVersion = () => version;

export function setFormatConfig(next: Partial<FormatConfig>) {
  const merged = { ...active, ...next };
  if ((Object.keys(merged) as (keyof FormatConfig)[]).every((k) => merged[k] === active[k])) return;
  active = merged;
  version = JSON.stringify(merged);
  listeners.forEach((l) => l());
}

export function subscribeFormat(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
