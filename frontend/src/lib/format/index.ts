/**
 * The single source of display formatting for dates, times, money and numbers.
 * Everything follows Settings › Regional & Language. Pure functions read the
 * active config; React code that must update on a change uses `useFormat()`.
 */
import { DEFAULT_FORMAT_CONFIG, getFormatConfig, type FormatConfig } from "./config";
import {
  dateTileParts,
  formatDate,
  formatDateRange,
  formatDateTime,
  formatMonth,
  formatRelative,
  formatSlot,
  formatTime,
  formatTimeRange,
  type DateInputValue,
  type DateOptions,
  type TimeOptions,
} from "./date";
import { formatMoney, formatNumber, formatPercent, formatRupees, type MoneyOptions, type NumberOptions } from "./number";

export * from "./config";
export * from "./date";
export * from "./number";
export { toNepaliDigits, toAsciiDigits } from "@/lib/settings/calendar";

/* ── Short names the app already uses ─────────────────────────────────── */

/** Whole rupees: "Rs 4,85,000". */
export const formatNPR = (rupees: number) => formatRupees(rupees);
/** Whole rupees, short: "Rs 4.85L". */
export const formatNPRCompact = (rupees: number) => formatRupees(rupees, { compact: true });
/** A whole count: "1,245". */
export const formatCount = (value: number) => formatNumber(value);
export const timeAgo = (iso: string, options: { short?: boolean; now?: number } = {}) => formatRelative(iso, options);

/** The same functions bound to one config (previews of unsaved settings, `useFormat`). */
export function createFormatter(config: FormatConfig = getFormatConfig()) {
  return {
    config,
    date: (value: DateInputValue, options: DateOptions = {}) => formatDate(value, { ...options, config }),
    month: (value: string, options: DateOptions = {}) => formatMonth(value, { ...options, config }),
    dateRange: (from: string, to: string, options: DateOptions & { withYear?: boolean } = {}) => formatDateRange(from, to, { ...options, config }),
    time: (value: DateInputValue, options: TimeOptions = {}) => formatTime(value, { ...options, config }),
    slot: (value: string) => formatSlot(value, { config }),
    timeRange: (from: DateInputValue, to: DateInputValue, options: TimeOptions = {}) => formatTimeRange(from, to, { ...options, config }),
    dateTime: (value: DateInputValue, options: DateOptions & TimeOptions & { separator?: string } = {}) => formatDateTime(value, { ...options, config }),
    relative: (iso: string, options: { short?: boolean; now?: number } = {}) => formatRelative(iso, { ...options, config }),
    tile: (iso: string) => dateTileParts(iso, config),
    money: (paisa: number, options: MoneyOptions = {}) => formatMoney(paisa, { ...options, config }),
    rupees: (rupees: number, options: MoneyOptions = {}) => formatRupees(rupees, { ...options, config }),
    number: (value: number, options: NumberOptions = {}) => formatNumber(value, { ...options, config }),
    percent: (value: number, decimals?: number) => formatPercent(value, decimals, config),
  };
}

export type Formatter = ReturnType<typeof createFormatter>;

export const defaultFormatter = () => createFormatter(DEFAULT_FORMAT_CONFIG);
