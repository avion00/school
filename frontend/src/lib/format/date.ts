/**
 * Dates and times in the school's chosen calendar (AD, BS or both), pattern,
 * language and clock. Calendar days ("2025-11-27", local Date objects) are
 * never shifted; timestamps that carry a zone ("…Z", "+05:45") are shown in
 * the school's time zone.
 */
import { isoDay, parseIsoDay } from "@/lib/dates";
import { adToBs, BS_MONTH_NAMES, BS_MONTH_NAMES_NE, toNepaliDigits, type BsDate } from "@/lib/settings/calendar";
import type { CalendarMode, DateFormatId, LanguageId } from "@/types/settings";

import { getFormatConfig, type FormatConfig } from "./config";

export type DateInputValue = string | number | Date | null | undefined;

export type DateStyle =
  /** "27 Nov 2025" (the school's pattern) */
  | "date"
  /** "27 Nov" */
  | "dayMonth"
  /** "Nov 2025" */
  | "monthYear"
  /** "November 2025" */
  | "monthYearLong"
  /** "Nov" */
  | "month"
  /** "November" */
  | "monthLong"
  /** "Thu" */
  | "weekday"
  /** "Thursday" */
  | "weekdayLong"
  /** "Thu, 27 Nov" */
  | "weekdayDay"
  /** "Thu, 27 Nov 2025" */
  | "weekdayDate"
  /** "Thursday, 27 November 2025" */
  | "full"
  /** "27 November 2025" */
  | "long"
  /** "27" */
  | "day"
  /** "2025" */
  | "year";

export interface DateOptions {
  style?: DateStyle;
  /** Overrides the school's calendar (a column that must be AD, say). */
  calendar?: CalendarMode;
  /** In "both" mode show only the AD date: chart axes and other tight places. */
  compact?: boolean;
  /** Settings to format with (previews of unsaved settings). */
  config?: FormatConfig;
  /** Shown for an empty or unreadable value. */
  fallback?: string;
}

const AD_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const AD_MONTHS_NE = ["जनवरी", "फेब्रुअरी", "मार्च", "अप्रिल", "मे", "जुन", "जुलाई", "अगस्ट", "सेप्टेम्बर", "अक्टोबर", "नोभेम्बर", "डिसेम्बर"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAYS_NE = ["आइतबार", "सोमबार", "मंगलबार", "बुधबार", "बिहीबार", "शुक्रबार", "शनिबार"];
const WEEKDAYS_NE_SHORT = ["आइत", "सोम", "मंगल", "बुध", "बिही", "शुक्र", "शनि"];

export const weekdayNames = (language: LanguageId = getFormatConfig().language, short = false) =>
  language === "ne" ? (short ? WEEKDAYS_NE_SHORT : WEEKDAYS_NE) : short ? WEEKDAYS.map((d) => d.slice(0, 3)) : WEEKDAYS;

export const adMonthName = (index: number, language: LanguageId = getFormatConfig().language, short = false) =>
  language === "ne" ? AD_MONTHS_NE[index] : short ? AD_MONTHS[index].slice(0, 3) : AD_MONTHS[index];

export const bsMonthName = (index: number, language: LanguageId = getFormatConfig().language) => (language === "ne" ? BS_MONTH_NAMES_NE : BS_MONTH_NAMES)[index];

const pad = (n: number) => String(n).padStart(2, "0");

interface Parts {
  /** "YYYY-MM-DD" */
  iso: string;
  hour: number;
  minute: number;
  second: number;
}

const ZONED = /T.*(Z|[+-]\d{2}:?\d{2})$/;
const zoneCache = new Map<string, Intl.DateTimeFormat>();

function inZone(instant: Date, timeZone: string): Parts {
  let fmt = zoneCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    zoneCache.set(timeZone, fmt);
  }
  const p = Object.fromEntries(fmt.formatToParts(instant).map((x) => [x.type, x.value]));
  return { iso: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24, minute: Number(p.minute), second: Number(p.second) };
}

/** The school-local calendar day and clock time of a value; null when it isn't a date or time. */
export function dateParts(value: DateInputValue, config: FormatConfig = getFormatConfig()): Parts | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string") {
    if (ZONED.test(value)) {
      const d = new Date(value);
      return Number.isNaN(d.getTime()) ? null : inZone(d, config.timeZone);
    }
    // "HH:MM[:SS]" on its own: a clock time without a day.
    const clock = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value);
    if (clock) return { iso: "", hour: Number(clock[1]), minute: Number(clock[2]), second: Number(clock[3] ?? 0) };
    const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(value);
    if (m) return { iso: m[1], hour: Number(m[2] ?? 0), minute: Number(m[3] ?? 0), second: Number(m[4] ?? 0) };
    if (/^\d{4}-\d{2}$/.test(value)) return { iso: `${value}-01`, hour: 0, minute: 0, second: 0 };
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return { iso: isoDay(d), hour: d.getHours(), minute: d.getMinutes(), second: d.getSeconds() };
}

interface Calendar {
  year: number;
  month: number;
  day: number;
  monthName: string;
  monthShort: string;
}

const adCalendar = (iso: string, language: LanguageId): Calendar => {
  const [y, m, d] = iso.split("-").map(Number);
  return { year: y, month: m - 1, day: d, monthName: adMonthName(m - 1, language), monthShort: adMonthName(m - 1, language, true) };
};

const bsCalendar = (bs: BsDate, language: LanguageId): Calendar => {
  const name = bsMonthName(bs.month, language);
  return { year: bs.year, month: bs.month, day: bs.day, monthName: name, monthShort: name };
};

function pattern(c: Calendar, format: DateFormatId, style: DateStyle): string {
  const numeric = format === "dd-mm-yyyy" || format === "yyyy-mm-dd";
  const full = format === "d-mmmm-yyyy" ? c.monthName : c.monthShort;
  switch (style) {
    case "day":
      return String(c.day);
    case "year":
      return String(c.year);
    case "month":
      return c.monthShort;
    case "monthLong":
      return c.monthName;
    case "monthYear":
      return numeric ? (format === "yyyy-mm-dd" ? `${c.year}-${pad(c.month + 1)}` : `${pad(c.month + 1)}/${c.year}`) : `${c.monthShort} ${c.year}`;
    case "monthYearLong":
      return `${c.monthName} ${c.year}`;
    case "dayMonth":
      if (format === "dd-mm-yyyy") return `${pad(c.day)}/${pad(c.month + 1)}`;
      if (format === "yyyy-mm-dd") return `${pad(c.month + 1)}-${pad(c.day)}`;
      return format === "mmm-d-yyyy" ? `${c.monthShort} ${c.day}` : `${c.day} ${full}`;
    case "long":
      return format === "mmm-d-yyyy" ? `${c.monthName} ${c.day}, ${c.year}` : `${c.day} ${c.monthName} ${c.year}`;
    default:
      if (format === "dd-mm-yyyy") return `${pad(c.day)}/${pad(c.month + 1)}/${c.year}`;
      if (format === "yyyy-mm-dd") return `${c.year}-${pad(c.month + 1)}-${pad(c.day)}`;
      return format === "mmm-d-yyyy" ? `${c.monthShort} ${c.day}, ${c.year}` : `${c.day} ${full} ${c.year}`;
  }
}

const digits = (text: string, config: FormatConfig) => (config.digits === "ne" ? toNepaliDigits(text) : text);

function dayText(iso: string, style: DateStyle, mode: CalendarMode, config: FormatConfig): string {
  const weekday = parseIsoDay(iso).getDay();
  if (style === "weekday" || style === "weekdayLong") return weekdayNames(config.language, style === "weekday")[weekday];
  const bs = mode === "ad" ? null : adToBs(iso);
  const inner: DateStyle = style === "weekdayDay" ? "dayMonth" : style === "weekdayDate" ? "date" : style === "full" ? "long" : style;
  const ad = () => pattern(adCalendar(iso, config.language), config.dateFormat, inner);
  const nepali = () => pattern(bsCalendar(bs!, config.language), config.dateFormat, inner);
  const body = !bs ? ad() : mode === "bs" ? nepali() : `${ad()} · ${nepali()}`;
  if (style === "weekdayDay" || style === "weekdayDate") return `${weekdayNames(config.language, true)[weekday]}, ${body}`;
  if (style === "full") return `${weekdayNames(config.language)[weekday]}, ${body}`;
  return body;
}

export function formatDate(value: DateInputValue, { style = "date", calendar, compact, config = getFormatConfig(), fallback = "—" }: DateOptions = {}): string {
  const parts = dateParts(value, config);
  if (!parts?.iso) return fallback;
  let mode = calendar ?? config.calendar;
  if (compact && mode === "both") mode = "ad";
  return digits(dayText(parts.iso, style, mode, config), config);
}

/**
 * A month key ("2025-11"), such as a billing month. In BS each English month is
 * named after the BS month that starts in it (April ≈ Baisakh).
 */
export function formatMonth(month: string, { style = "monthYear", calendar, compact, config = getFormatConfig(), fallback = "—" }: DateOptions = {}): string {
  const m = /^(\d{4})-(\d{2})/.exec(month ?? "");
  if (!m) return fallback;
  const year = Number(m[1]);
  const index = Number(m[2]) - 1;
  let mode = calendar ?? config.calendar;
  if (compact && mode === "both") mode = "ad";
  const ad = () => pattern(adCalendar(`${month.slice(0, 7)}-01`, config.language), config.dateFormat, style);
  const bs = () => {
    const bsIndex = (index + 9) % 12;
    const name = bsMonthName(bsIndex, config.language);
    return pattern({ year: year + (index >= 3 ? 57 : 56), month: bsIndex, day: 1, monthName: name, monthShort: name }, config.dateFormat, style);
  };
  return digits(mode === "ad" ? ad() : mode === "bs" ? bs() : `${ad()} · ${bs()}`, config);
}

/** "8–18 Dec", "28 Nov – 4 Dec", with the year when asked. */
export function formatDateRange(from: string, to: string, { withYear = false, ...options }: DateOptions & { withYear?: boolean } = {}): string {
  const config = options.config ?? getFormatConfig();
  const style: DateStyle = withYear ? "date" : "dayMonth";
  if (from === to) return formatDate(from, { ...options, style });
  const mode = options.calendar ?? config.calendar;
  const named = config.dateFormat === "d-mmm-yyyy" || config.dateFormat === "d-mmmm-yyyy";
  if (mode === "ad" && named && from.slice(0, 7) === to.slice(0, 7)) {
    return `${digits(String(Number(from.slice(8, 10))), config)}–${formatDate(to, { ...options, style })}`;
  }
  if (mode === "bs" && named) {
    const a = adToBs(from);
    const b = adToBs(to);
    if (a && b && a.month === b.month && a.year === b.year) return `${digits(String(a.day), config)}–${formatDate(to, { ...options, style })}`;
  }
  return `${formatDate(from, { ...options, style: "dayMonth" })} – ${formatDate(to, { ...options, style })}`;
}

export interface TimeOptions {
  /** "09:05 AM" instead of "9:05 AM" (12-hour clock). */
  pad?: boolean;
  seconds?: boolean;
  config?: FormatConfig;
  fallback?: string;
}

/** "10:24 AM" or "10:24" from "HH:MM", a timestamp or a Date. */
export function formatTime(value: DateInputValue, { pad: padded = false, seconds = false, config = getFormatConfig(), fallback = "—" }: TimeOptions = {}): string {
  const p = dateParts(value, config);
  if (!p) return fallback;
  const tail = `${pad(p.minute)}${seconds ? `:${pad(p.second)}` : ""}`;
  if (config.timeFormat === "24h") return digits(`${pad(p.hour)}:${tail}`, config);
  const h = p.hour % 12 || 12;
  return digits(`${padded ? pad(h) : h}:${tail}`, config) + (p.hour < 12 ? " AM" : " PM");
}

/** "7:30" / "8 AM" (or "07:30" / "08:00"): short axis labels. */
export function formatSlot(value: string, { config = getFormatConfig() }: { config?: FormatConfig } = {}): string {
  const p = dateParts(value, config);
  if (!p) return value;
  if (config.timeFormat === "24h") return digits(`${pad(p.hour)}:${pad(p.minute)}`, config);
  const h = p.hour % 12 || 12;
  return p.minute === 0 ? `${digits(String(h), config)} ${p.hour < 12 ? "AM" : "PM"}` : digits(`${h}:${pad(p.minute)}`, config);
}

/** "10:00 – 11:30 AM" (one AM/PM when both sides share it). */
export function formatTimeRange(from: DateInputValue, to: DateInputValue, { pad: padded = true, ...rest }: TimeOptions = {}): string {
  const options = { ...rest, pad: padded };
  const a = formatTime(from, options);
  const b = formatTime(to, options);
  const [aTime, aMer] = a.split(" ");
  const [, bMer] = b.split(" ");
  return aMer && aMer === bMer ? `${aTime} – ${b}` : `${a} – ${b}`;
}

/** "27 Nov 2025, 10:15 AM" */
export function formatDateTime(value: DateInputValue, { separator = ", ", pad: padded, seconds, ...options }: DateOptions & TimeOptions & { separator?: string } = {}): string {
  const config = options.config ?? getFormatConfig();
  const p = dateParts(value, config);
  if (!p?.iso) return options.fallback ?? "—";
  return `${formatDate(p.iso, options)}${separator}${formatTime(`${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`, { pad: padded, seconds, config })}`;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "just now", "10 min ago", "2 hours ago" (`short`: "2h ago"). */
export function formatRelative(iso: string, { short = false, now = Date.now(), config = getFormatConfig() }: { short?: boolean; now?: number; config?: FormatConfig } = {}): string {
  const diff = Math.max(0, now - new Date(iso).getTime());
  if (diff < MINUTE) return "just now";
  const say = (text: string) => digits(text, config);
  if (diff < HOUR) {
    const m = Math.floor(diff / MINUTE);
    return say(short ? `${m}m ago` : `${m} min ago`);
  }
  if (diff < DAY) {
    const h = Math.floor(diff / HOUR);
    return say(short ? `${h}h ago` : `${h} ${h === 1 ? "hour" : "hours"} ago`);
  }
  const d = Math.floor(diff / DAY);
  return say(short ? `${d}d ago` : `${d} ${d === 1 ? "day" : "days"} ago`);
}

/** { day: "27", month: "NOV" } for date tiles. */
export function dateTileParts(iso: string, config: FormatConfig = getFormatConfig()): { day: string; month: string } {
  const calendar = config.calendar === "both" ? "ad" : config.calendar;
  const options = { config, calendar };
  return { day: formatDate(iso, { ...options, style: "day" }).padStart(2, config.language === "ne" ? "०" : "0"), month: formatDate(iso, { ...options, style: "month" }).toUpperCase() };
}
