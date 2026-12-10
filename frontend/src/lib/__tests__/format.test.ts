import { describe, expect, it } from "vitest";

import { toCsv } from "../csv";
import { isoDay, parseIsoDay, shift, weekOf } from "../dates";
import { formatCount, formatNPR, formatNPRCompact, formatPercent, formatTimeRange, timeAgo } from "../format";
import { countdownParts } from "@/hooks/useCountdown";
import { activeHref, filterNav } from "../navigation";
import { schoolAdminSidebar } from "@/config/sidebarConfig";
import type { AccessSubject } from "@/lib/access/evaluate";
import { canOpen } from "@/lib/access/routes";
import { NO_LINKS } from "@/lib/access/scope";

describe("money and numbers", () => {
  it("groups rupees in lakhs", () => {
    expect(formatNPR(485000)).toBe("Rs 4,85,000");
    expect(formatNPR(2500)).toBe("Rs 2,500");
    expect(formatCount(1245)).toBe("1,245");
  });

  it("compacts to K / L / Cr", () => {
    expect(formatNPRCompact(485000)).toBe("Rs 4.85L");
    expect(formatNPRCompact(256000)).toBe("Rs 2.56L");
    expect(formatNPRCompact(12500)).toBe("Rs 12.5K");
    expect(formatNPRCompact(12_000_000)).toBe("Rs 1.2Cr");
    expect(formatNPRCompact(950)).toBe("Rs 950");
  });

  it("formats percentages without a trailing .0", () => {
    expect(formatPercent(92.4)).toBe("92.4%");
    expect(formatPercent(94)).toBe("94%");
    expect(formatPercent(94.04, 0)).toBe("94%");
  });
});

describe("time", () => {
  const now = new Date(2026, 10, 23, 12, 0).getTime();
  const ago = (min: number) => new Date(now - min * 60_000).toISOString();

  it("says how long ago, short and long", () => {
    expect(timeAgo(ago(10), { now })).toBe("10 min ago");
    expect(timeAgo(ago(60), { now })).toBe("1 hour ago");
    expect(timeAgo(ago(120), { now })).toBe("2 hours ago");
    expect(timeAgo(ago(120), { now, short: true })).toBe("2h ago");
    expect(timeAgo(ago(0), { now })).toBe("just now");
  });

  it("shares the meridiem in a time range when both sides match", () => {
    const at = (h: number, m: number) => new Date(2026, 10, 23, h, m).toISOString();
    expect(formatTimeRange(at(10, 0), at(11, 30))).toBe("10:00 – 11:30 AM");
    expect(formatTimeRange(at(11, 0), at(12, 30))).toBe("11:00 AM – 12:30 PM");
  });

  it("splits a countdown into whole units and never goes negative", () => {
    const target = shift(new Date(now), { days: 12, hours: 8, minutes: 45 });
    expect(countdownParts(target, now)).toEqual({ days: 12, hours: 8, minutes: 45, seconds: 0, done: false });
    expect(countdownParts(now - 1000, now)).toMatchObject({ days: 0, hours: 0, minutes: 0, done: true });
  });

  it("works with local calendar days", () => {
    const d = parseIsoDay("2026-11-23");
    expect(isoDay(d)).toBe("2026-11-23");
    const week = weekOf(d).map(isoDay);
    expect(week[0]).toBe("2026-11-23"); // a Monday
    expect(week[6]).toBe("2026-11-29");
  });
});

describe("csv", () => {
  it("quotes cells that need it", () => {
    expect(toCsv(["a", "b"], [["x,y", 'say "hi"'], [1, null]])).toBe('a,b\n"x,y","say ""hi"""\n1,');
  });
});

describe("navigation", () => {
  it("hides items the user can't access and drops empty groups", () => {
    const accountant: AccessSubject = { id: "a", name: "A", status: "active", roles: [{ roleId: "accountant", source: "manual" }], twoStepEnabled: true, links: NO_LINKS };
    const groups = filterNav(schoolAdminSidebar, () => true, (to) => canOpen(accountant, to));
    const hrefs = groups.flatMap((g) => g.items.map((i) => i.to));
    expect(hrefs).toContain("/dashboard");
    expect(hrefs).toContain("/finance");
    expect(hrefs).not.toContain("/teachers");
  });

  it("marks exactly one item active: the longest matching link", () => {
    const all = filterNav(schoolAdminSidebar, () => true);
    expect(activeHref("/finance/payments/42", all)).toBe("/finance/payments");
    expect(activeHref("/settings/security", all)).toBe("/settings");
    expect(activeHref("/settings", all)).toBe("/settings");
    expect(activeHref("/students/7/edit", all)).toBe("/students/list");
    expect(activeHref("/nowhere", all)).toBeNull();
  });
});
