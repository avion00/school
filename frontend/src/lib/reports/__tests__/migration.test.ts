/** The module pages and Reports read the same schedules and the same figures. */
import { beforeEach, describe, expect, it } from "vitest";

import { findReport } from "@/lib/reports/registry";
import { runReport } from "@/lib/reports/runner";
import { attendanceService, resetAttendanceStore } from "@/services/attendanceService";
import { financeService } from "@/services/financeService";
import { resetFinanceStore } from "@/services/financeStore";
import { getReportReference, reportService, resetReportStore } from "@/services/reportService";

describe("one schedule store", () => {
  beforeEach(() => {
    resetReportStore();
    resetAttendanceStore();
    resetFinanceStore();
  });

  it("shows each module its own schedules, and Reports all of them", async () => {
    const attendance = await attendanceService.getScheduledReports();
    const finance = await financeService.getScheduledReports();
    expect(attendance.map((r) => r.id)).toEqual(["sr-daily", "sr-monthly", "sr-defaulters", "sr-parent-card"]);
    expect(finance.map((r) => r.name)).toContain("Daily Collection");
    const all = await reportService.getSchedules();
    expect(all.filter((s) => s.module === "attendance")).toHaveLength(4);
    expect(all.some((s) => s.module === "communication")).toBe(true);
  }, 30_000);

  it("writes from either side are seen by the other", async () => {
    await attendanceService.toggleScheduledReport("sr-daily");
    expect((await reportService.getSchedules()).find((s) => s.id === "attendance-sr-daily")?.enabled).toBe(false);
    await reportService.saveSchedule({ name: "Dues for the board", reportId: "dues-aging", filters: {}, frequency: "monthly", recipients: ["Management"], formats: ["pdf"] });
    const finance = await financeService.getScheduledReports();
    const added = finance.find((r) => r.name === "Dues for the board");
    expect(added).toMatchObject({ type: "dues-aging", recipient: "Management" });
    await financeService.deleteScheduledReport(added!.id);
    expect((await reportService.getSchedules()).some((s) => s.name === "Dues for the board")).toBe(false);
  }, 30_000);
});

describe("module figures in the shared report", () => {
  it("matches the Attendance module's class-wise report", async () => {
    const reference = getReportReference();
    const month = reference.today.attendance.slice(0, 7);
    const module = await attendanceService.previewReport({ type: "class-wise", from: `${month}-01`, to: reference.today.attendance, classId: "c10", sectionId: "A", format: "pdf" });
    const shared = runReport(findReport("attendance-register")!, { month, classId: "c10", sectionId: "A" }, reference);
    const average = shared.rows.reduce((n, r) => n + Number(r.cells.pct), 0) / shared.rows.length;
    expect(Math.abs(average - module!.rows[0].pct)).toBeLessThan(0.6);
  }, 60_000);

  it("matches the Finance module's dues table", async () => {
    const module = await financeService.buildReport({ type: "dues-aging", from: "2025-04-01", to: "2025-11-26", classId: "all", method: "all", format: "pdf" });
    const shared = runReport(findReport("dues-aging")!, {}, getReportReference());
    expect(shared.rows.map((r) => Object.values(r.cells))).toEqual(module!.rows);
    expect(shared.totals?.c6).toBe(51_440_000);
  }, 30_000);
});
