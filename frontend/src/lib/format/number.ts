/**
 * Numbers and money in the school's grouping (lakh "4,85,000" or
 * international "485,000"), currency symbol and decimals.
 */
import { toNepaliDigits } from "@/lib/settings/calendar";

import { getFormatConfig, type FormatConfig } from "./config";

const trim = (n: number) => n.toFixed(2).replace(/\.?0+$/, "");

/** Groups the digits of a whole number given as text. */
export function groupDigits(whole: string, grouping: FormatConfig["grouping"]): string {
  if (grouping === "international") return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (whole.length <= 3) return whole;
  return `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${whole.slice(-3)}`;
}

const digits = (text: string, config: FormatConfig) => (config.digits === "ne" ? toNepaliDigits(text) : text);

export interface NumberOptions {
  /** Decimal places to show at most (default 0). */
  decimals?: number;
  config?: FormatConfig;
}

/** "1,245" · "4,85,000" or "485,000" */
export function formatNumber(value: number, { decimals = 0, config = getFormatConfig() }: NumberOptions = {}): string {
  if (!Number.isFinite(value)) return "—";
  const [whole, fraction = ""] = Math.abs(value).toFixed(decimals).split(".");
  const rest = fraction.replace(/0+$/, "");
  const sign = value < 0 && Number(`${whole}.${rest || 0}`) !== 0 ? "−" : "";
  return digits(`${sign}${groupDigits(whole, config.grouping)}${rest ? `.${rest}` : ""}`, config);
}

/** "92.4%" (drops a trailing .0: "94%") */
export function formatPercent(value: number, decimals = 1, config: FormatConfig = getFormatConfig()): string {
  return digits(`${Number(value.toFixed(decimals))}%`, config);
}

/** "4.85L" / "1.2Cr" with lakh grouping, "485K" / "1.2M" with international. */
function compactAmount(value: number, config: FormatConfig): string {
  const steps: [number, string][] =
    config.grouping === "lakh"
      ? [[1e7, "Cr"], [1e5, "L"], [1e3, "K"]]
      : [[1e9, "B"], [1e6, "M"], [1e3, "K"]];
  const step = steps.find(([size]) => value >= size);
  return step ? `${trim(value / step[0])}${step[1]}` : trim(value);
}

export interface MoneyOptions {
  /** "Rs 18.46L" (chart axes and tight chips). */
  compact?: boolean;
  /** Include "Rs" / "NPR" (default true). */
  symbol?: boolean;
  config?: FormatConfig;
}

/**
 * The one money formatter. Amounts are whole paisa: "Rs 4,85,000", paisa shown
 * according to the decimals setting, "−Rs 450" for negatives.
 */
export function formatMoney(paisa: number, { compact = false, symbol = true, config = getFormatConfig() }: MoneyOptions = {}): string {
  const value = Math.round(paisa);
  const abs = Math.abs(value);
  const prefix = symbol ? `${config.currency} ` : "";
  if (compact) return digits(`${value < 0 ? "−" : ""}${prefix}${compactAmount(abs / 100, config)}`, config);
  const rounded = config.decimals === "none" ? Math.round(abs / 100) * 100 : abs;
  const rest = rounded % 100;
  const showDecimals = config.decimals === "two" || (config.decimals === "auto" && rest !== 0);
  const body = `${groupDigits(String(Math.floor(rounded / 100)), config.grouping)}${showDecimals ? `.${String(rest).padStart(2, "0")}` : ""}`;
  const sign = value < 0 && rounded !== 0 ? "−" : "";
  return digits(`${sign}${prefix}${body}`, config);
}

/** Whole rupees (not paisa): "Rs 4,85,000". */
export const formatRupees = (rupees: number, options: MoneyOptions = {}) => formatMoney(Math.round(rupees) * 100, options);

/** "248 KB", "1.2 MB" */
export function formatBytes(n: number): string {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** "Rs" or "NPR", as chosen in Settings. For column headings and field labels. */
export const currencySymbol = (config: FormatConfig = getFormatConfig()) => config.currency;
