/** Every library report runs on the module stores and agrees with their figures. */
import { describe, expect, it } from "vitest";

import { REPORTS } from "@/lib/reports/registry";
import { runReport } from "@/lib/reports/runner";
import { buildOverview } from "@/services/reportOverview";
import { getReportReference } from "@/services/reportService";
import type { OverviewTab } from "@/types/reports";

describe("report catalogue", () => {
  it("has the full catalogue, grouped by when it is needed", () => {
    const count = (occasion: string) => REPORTS.filter((r) => r.occasion === occasion).length;
    expect(["daily", "monthly", "term-end", "year-end", "official", "anytime"].map(count)).toEqual([6, 7, 6, 7, 5, 13]); // anytime includes the six Academics reports; Parents adds five
    expect(new Set(REPORTS.map((r) => r.id)).size).toBe(REPORTS.length);
  });

  it("runs every report with its default filters", () => {
    const reference = getReportReference();
    for (const def of REPORTS) {
      const result = runReport(def, {}, reference);
      expect(result.columns.length, def.id).toBeGreaterThan(0);
      // Reports about "today" can be empty on a quiet day; the rest must have rows.
      if (def.occasion !== "daily") expect(result.rows.length, def.id).toBeGreaterThan(0);
      for (const row of result.rows.slice(0, 3)) for (const c of result.columns) expect(row.cells[c.key], `${def.id}.${c.key}`).not.toBeUndefined();
    }
  }, 120_000);

  it("shows the school's headline figures", () => {
    const overview = buildOverview({ tab: "overview", term: "t2", compare: true, classId: "all", department: "all" }, {});
    const value = (id: string) => overview.kpis.find((k) => k.id === id)?.value;
    expect(value("students")).toBe(1245);
    expect(value("pass")).toBe(94.2);
    expect(value("fees")).toBe(91.4);
    const academics = buildOverview({ tab: "academics", term: "t2", compare: true, classId: "all", department: "all" }, {});
    expect(academics.kpis[0].value).toBe(3.12);
  }, 60_000);

  it("builds every tab, with and without a scope", () => {
    for (const tab of ["overview", "students", "academics", "fees", "staff"] as OverviewTab[]) {
      for (const classId of ["all", "c9"]) {
        const data = buildOverview({ tab, term: "t2", compare: false, classId, department: tab === "staff" && classId !== "all" ? "science" : "all" }, {});
        expect(data.kpis.length, tab).toBeGreaterThanOrEqual(4);
        expect(data.rows.length, tab).toBeGreaterThanOrEqual(2);
      }
    }
  }, 120_000);
});
