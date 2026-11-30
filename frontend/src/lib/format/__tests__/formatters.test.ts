import { afterEach, describe, expect, it } from "vitest";

import {
  createFormatter,
  DEFAULT_FORMAT_CONFIG,
  formatDate,
  formatMoney,
  getFormatVersion,
  setFormatConfig,
  subscribeFormat,
  type FormatConfig,
} from "..";

const f = (patch: Partial<FormatConfig> = {}) => createFormatter({ ...DEFAULT_FORMAT_CONFIG, ...patch });
const DAY = "2025-11-27";

afterEach(() => setFormatConfig(DEFAULT_FORMAT_CONFIG));

describe("dates", () => {
  it("follows each date pattern", () => {
    expect(f().date(DAY)).toBe("27 Nov 2025");
    expect(f({ dateFormat: "mmm-d-yyyy" }).date(DAY)).toBe("Nov 27, 2025");
    expect(f({ dateFormat: "d-mmmm-yyyy" }).date(DAY)).toBe("27 November 2025");
    expect(f({ dateFormat: "dd-mm-yyyy" }).date(DAY)).toBe("27/11/2025");
    expect(f({ dateFormat: "yyyy-mm-dd" }).date(DAY)).toBe("2025-11-27");
  });

  it("has short styles", () => {
    expect(f().date(DAY, { style: "dayMonth" })).toBe("27 Nov");
    expect(f().date(DAY, { style: "monthYear" })).toBe("Nov 2025");
    expect(f().date(DAY, { style: "monthYearLong" })).toBe("November 2025");
    expect(f().date(DAY, { style: "weekday" })).toBe("Thu");
    expect(f().date(DAY, { style: "weekdayDay" })).toBe("Thu, 27 Nov");
    expect(f().date(DAY, { style: "full" })).toBe("Thursday, 27 November 2025");
    expect(f({ dateFormat: "mmm-d-yyyy" }).date(DAY, { style: "dayMonth" })).toBe("Nov 27");
  });

  it("shows BS, or both", () => {
    expect(f({ calendar: "bs" }).date(DAY)).toBe("11 Mangsir 2082");
    expect(f({ calendar: "both" }).date(DAY)).toBe("27 Nov 2025 · 11 Mangsir 2082");
    expect(f({ calendar: "both" }).date(DAY, { compact: true })).toBe("27 Nov 2025");
    expect(f({ calendar: "bs", dateFormat: "yyyy-mm-dd" }).date(DAY)).toBe("2082-08-11");
    expect(f({ calendar: "bs" }).date(DAY, { calendar: "ad" })).toBe("27 Nov 2025");
  });

  it("writes Nepali names and digits", () => {
    expect(f({ calendar: "bs", language: "ne", digits: "ne" }).date(DAY)).toBe("११ मंसिर २०८२");
    expect(f({ language: "ne" }).date(DAY, { style: "weekday" })).toBe("बिही");
  });

  it("formats ranges and months", () => {
    expect(f().dateRange("2025-12-08", "2025-12-18")).toBe("8–18 Dec");
    expect(f().dateRange("2025-11-28", "2025-12-04", { withYear: true })).toBe("28 Nov – 4 Dec 2025");
    expect(f({ calendar: "bs" }).dateRange("2025-11-28", "2025-12-04")).toBe("12–18 Mangsir");
    expect(f().month("2025-11")).toBe("Nov 2025");
    expect(f({ calendar: "bs" }).month("2025-11")).toBe("Mangsir 2082");
    expect(f({ calendar: "bs" }).month("2025-04")).toBe("Baisakh 2082");
    expect(f({ calendar: "bs" }).month("2026-02")).toBe("Falgun 2082");
  });

  it("never shifts a calendar day, but moves zoned timestamps to Nepal time", () => {
    expect(f().date(new Date(2025, 10, 27))).toBe("27 Nov 2025");
    expect(f().date("2025-11-26T20:00:00Z")).toBe("27 Nov 2025");
    expect(f().time("2025-11-26T20:00:00Z")).toBe("1:45 AM");
    expect(f().time("2025-11-26T20:00:00")).toBe("8:00 PM");
  });

  it("shows a dash for nothing", () => {
    expect(f().date("")).toBe("—");
    expect(f().date(null)).toBe("—");
    expect(f().date("not a date")).toBe("—");
  });
});

describe("time", () => {
  it("uses the 12 or 24 hour clock", () => {
    expect(f().time("09:05")).toBe("9:05 AM");
    expect(f().time("09:05", { pad: true })).toBe("09:05 AM");
    expect(f({ timeFormat: "24h" }).time("14:30")).toBe("14:30");
    expect(f().timeRange("10:00", "11:30")).toBe("10:00 – 11:30 AM");
    expect(f({ timeFormat: "24h" }).timeRange("10:00", "11:30")).toBe("10:00 – 11:30");
    expect(f().slot("08:00")).toBe("8 AM");
    expect(f().dateTime("2025-11-27T14:30:00")).toBe("27 Nov 2025, 2:30 PM");
  });

  it("says how long ago", () => {
    const now = Date.parse("2025-11-27T12:00:00Z");
    expect(f().relative("2025-11-27T10:00:00Z", { now })).toBe("2 hours ago");
  });
});

describe("money and numbers", () => {
  it("groups in lakhs or internationally", () => {
    expect(f().money(48_500_000)).toBe("Rs 4,85,000");
    expect(f({ grouping: "international" }).money(48_500_000)).toBe("Rs 485,000");
    expect(f().number(1245)).toBe("1,245");
    expect(f().number(12_345_678)).toBe("1,23,45,678");
    expect(f({ grouping: "international" }).number(12_345_678)).toBe("12,345,678");
  });

  it("uses the chosen symbol and decimals", () => {
    expect(f({ currency: "NPR" }).money(48_500_000)).toBe("NPR 4,85,000");
    expect(f().money(22_550)).toBe("Rs 225.50");
    expect(f({ decimals: "none" }).money(22_550)).toBe("Rs 226");
    expect(f({ decimals: "two" }).money(22_500)).toBe("Rs 225.00");
    expect(f().money(-45_000)).toBe("−Rs 450");
    expect(f().money(-45_000, { symbol: false })).toBe("−450");
    expect(f().rupees(2500)).toBe("Rs 2,500");
  });

  it("compacts in the same system", () => {
    expect(f().money(184_600_000, { compact: true })).toBe("Rs 18.46L");
    expect(f({ grouping: "international" }).money(184_600_000, { compact: true })).toBe("Rs 1.85M");
    expect(f().money(1_200_000_000, { compact: true })).toBe("Rs 1.2Cr");
    expect(f({ currency: "NPR" }).money(95_000, { compact: true })).toBe("NPR 950");
  });

  it("formats percentages and decimals", () => {
    expect(f().percent(92.4)).toBe("92.4%");
    expect(f().percent(94)).toBe("94%");
    expect(f().number(3.456, { decimals: 1 })).toBe("3.5");
    expect(f({ digits: "ne" }).number(1245)).toBe("१,२४५");
  });
});

describe("active settings", () => {
  it("changes what every formatter says, and tells subscribers", () => {
    let calls = 0;
    const stop = subscribeFormat(() => calls++);
    const before = getFormatVersion();
    setFormatConfig({ grouping: "international", calendar: "bs" });
    expect(formatMoney(48_500_000)).toBe("Rs 485,000");
    expect(formatDate(DAY)).toBe("11 Mangsir 2082");
    setFormatConfig({ calendar: "bs" });
    expect(calls).toBe(1);
    const changed = getFormatVersion();
    expect(changed).not.toBe(before);
    // Looking at other settings and back again leaves the key as it was: nothing redraws.
    setFormatConfig({ calendar: "ad" });
    setFormatConfig({ calendar: "bs" });
    expect(getFormatVersion()).toBe(changed);
    stop();
  });
});
