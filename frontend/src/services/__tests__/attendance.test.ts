import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_RULES } from "@/mocks/attendance";
import { aiService } from "@/services/aiService";
import { attendanceService, nextLiveCheckin, resetAttendanceStore } from "@/services/attendanceService";
import {
  applyApprovedLeave,
  autoMarkAbsent,
  classifyCheckin,
  flagAtRisk,
  reclassify,
  simulateCheckins,
} from "@/services/automationService";
import type { AttendanceRecord } from "@/types/attendance";

vi.mock("@/services/source", async (orig) => {
  const actual = await orig<typeof import("@/services/source")>();
  return { ...actual, mockRequest: async <T,>(build: () => T) => build() };
});

/** Tue 24 Nov 2026, 8 PM: outside school hours, so the attendance clock sits at 9:20 AM. */
const NOW = new Date(2026, 10, 24, 20, 0);
const TODAY = "2026-11-24";

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterAll(() => vi.useRealTimers());
beforeEach(() => resetAttendanceStore());

const rec = (over: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
  studentId: "s1",
  sectionId: "c1-A",
  date: TODAY,
  status: null,
  checkInAt: null,
  method: null,
  deviceId: null,
  confidence: null,
  needsReview: false,
  note: null,
  parentNotifiedAt: null,
  leaveId: null,
  markedBy: "auto",
  ...over,
});

describe("attendance automation", () => {
  it("classifies check-ins by the late cut-off", () => {
    expect(classifyCheckin("09:10", DEFAULT_RULES)).toBe("on-time");
    expect(classifyCheckin("09:11", DEFAULT_RULES)).toBe("late");
  });

  it("re-classifies arrivals when the cut-off moves, keeping manual marks", () => {
    const rules = { hours: { ...DEFAULT_RULES.hours, lateAfter: "09:15" } };
    const [auto, manual] = reclassify([rec({ status: "late", checkInAt: "09:12" }), rec({ studentId: "s2", status: "late", checkInAt: "09:12", markedBy: "manual" })], rules);
    expect(auto.status).toBe("present");
    expect(manual.status).toBe("late");
  });

  it("auto-marks unmarked students absent only after the absent cut-off", () => {
    const records = [rec(), rec({ studentId: "s2", status: "present" })];
    expect(autoMarkAbsent(records, DEFAULT_RULES, "09:20")).toHaveLength(0);
    const changed = autoMarkAbsent(records, DEFAULT_RULES, "09:31");
    expect(changed.map((r) => r.studentId)).toEqual(["s1"]);
    expect(changed[0].status).toBe("absent");
  });

  it("approved leave excuses absent and unmarked days but not attended ones", () => {
    const out = applyApprovedLeave(
      [rec({ status: "absent" }), rec({ date: "2026-11-25" }), rec({ date: "2026-11-26", status: "present" }), rec({ date: "2026-11-30", status: "absent" })],
      { id: "l1", studentId: "s1", from: TODAY, to: "2026-11-26" },
    );
    expect(out.map((r) => r.status)).toEqual(["excused", "excused", "present", "absent"]);
  });

  it("flags students below the threshold, weakest first", () => {
    expect(flagAtRisk([{ pct: 80 }, { pct: 70 }, { pct: 60 }], 75).map((r) => r.pct)).toEqual([60, 70]);
  });

  it("simulateCheckins emits until the pool is empty, pauses and cleans up", () => {
    vi.useRealTimers();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const pool = [1, 2, 3];
    const seen: number[] = [];
    let paused = false;
    const stop = simulateCheckins({ next: () => pool.shift() ?? null, onEvent: (e) => seen.push(e), intervalMs: 1000, isPaused: () => paused });
    vi.advanceTimersByTime(1000);
    expect(seen).toEqual([1]);
    paused = true;
    vi.advanceTimersByTime(3000);
    expect(seen).toEqual([1]);
    paused = false;
    vi.advanceTimersByTime(5000);
    expect(seen).toEqual([1, 2, 3]);
    stop();
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });
});

describe("attendance store", () => {
  it("seeds today to the dashboard's numbers", async () => {
    const o = await attendanceService.getAttendanceOverview(TODAY);
    expect(o.students.enrolled).toBe(1245);
    expect(o.students.present + o.students.late).toBe(1150);
    expect(o.students.late).toBe(37);
    expect(o.absent.value).toBe(58);
    expect(o.absent.excused).toBe(12);
    expect(o.students.pct).toBe(92.4);
    expect(o.devices).toEqual({ online: 24, total: 25 });
  });

  it("has the design's Class 8 · A register", async () => {
    const reg = await attendanceService.getClassRegister("c8", "A", TODAY);
    expect(reg?.entries).toHaveLength(42);
    const counts = (s: string) => reg?.entries.filter((e) => e.record.status === s).length;
    expect([counts("present"), counts("late"), counts("absent"), counts("excused")]).toEqual([38, 2, 1, 1]);
    expect(reg?.entries.filter((e) => e.record.needsReview)).toHaveLength(3);
    // Existing mock students keep their ids (profile links work).
    expect(reg?.entries.some((e) => e.student.hasProfile)).toBe(true);
  });

  it("saving a register updates the class card, heatmap and hub", async () => {
    const before = (await attendanceService.getClassHeatmap(TODAY)).find((c) => c.sectionId === "c8-A");
    const reg = await attendanceService.getClassRegister("c8", "A", TODAY);
    const absent = reg?.entries.filter((e) => e.record.status === "absent") ?? [];
    await attendanceService.updateAttendance(absent.map((e) => ({ studentId: e.student.id, sectionId: "c8-A", date: TODAY, status: "present" })));
    const after = (await attendanceService.getClassHeatmap(TODAY)).find((c) => c.sectionId === "c8-A");
    expect(after?.pct).toBeGreaterThan(before?.pct ?? 100);
    expect(after?.state).toBe("completed");
    const o = await attendanceService.getAttendanceOverview(TODAY);
    expect(o.students.present + o.students.late).toBe(1150 + absent.length);
  });

  it("approving a student leave excuses them in the register", async () => {
    const pending = await attendanceService.getStudentLeaveRequests("pending");
    const today = pending.find((l) => l.from <= TODAY && TODAY <= l.to);
    expect(today).toBeDefined();
    if (!today) return;
    const sec = today.sectionId.split("-");
    const before = (await attendanceService.getClassRegister(sec[0], sec[1], TODAY))?.entries.find((e) => e.student.id === today.student.id);
    await attendanceService.approveStudentLeave(today.id);
    const after = (await attendanceService.getClassRegister(sec[0], sec[1], TODAY))?.entries.find((e) => e.student.id === today.student.id);
    expect(before?.record.status).toBe("absent");
    expect(after?.record.status).toBe("excused");
    const stats = await attendanceService.getLeaveStats();
    expect(stats?.counts.pending).toBe(pending.length - 1);
  });

  it("changing the late cut-off re-classifies records", async () => {
    const lateBefore = (await attendanceService.getAttendanceOverview(TODAY)).late.value;
    const rules = await attendanceService.getRules();
    if (!rules) throw new Error("no rules");
    await attendanceService.saveRules({ ...rules, hours: { ...rules.hours, lateAfter: "09:20" } });
    const lateAfter = (await attendanceService.getAttendanceOverview(TODAY)).late.value;
    expect(lateAfter).toBeLessThan(lateBefore);
  });

  it("the at-risk list follows the threshold", async () => {
    const at75 = (await attendanceService.getAtRiskStudents()).length;
    expect(at75).toBeGreaterThan(5);
    const rules = await attendanceService.getRules();
    if (!rules) throw new Error("no rules");
    await attendanceService.saveRules({ ...rules, atRiskThreshold: 65 });
    expect((await attendanceService.getAtRiskStudents()).length).toBeLessThan(at75);
  });

  it("restarting the offline camera brings it online", async () => {
    await attendanceService.restartDevice("dev-cam-west");
    const o = await attendanceService.getAttendanceOverview(TODAY);
    expect(o.devices.online).toBe(25);
  });

  it("live check-ins add arrivals and stop while auto-marking is paused", async () => {
    const before = (await attendanceService.getAttendanceOverview(TODAY)).students.checkIns;
    const ev = nextLiveCheckin();
    expect(ev?.studentId).toBeTruthy();
    expect((await attendanceService.getAttendanceOverview(TODAY)).students.checkIns).toBe(before + 1);
    expect((await attendanceService.getLiveFeed(1))[0].id).toBe(ev?.id);
    await attendanceService.toggleAutoMarking(true);
    expect(nextLiveCheckin()).toBeNull();
  });

  it("a holiday date reports the holiday", async () => {
    const holidays = await attendanceService.getHolidays();
    const o = await attendanceService.getAttendanceOverview(holidays[0].from);
    expect(o.holiday?.name).toBe(holidays[0].name);
  });

  it("reports preview class-wise rows with a lowest class", async () => {
    const p = await attendanceService.previewReport({ type: "class-wise", from: "2026-11-01", to: TODAY, classId: "all", sectionId: "all", format: "pdf" });
    expect(p?.rows).toHaveLength(30);
    expect(p?.lowest?.pct).toBeLessThanOrEqual(p?.best?.pct ?? 0);
  });
});

describe("attendance AI (mock)", () => {
  it("parses a report description into a builder config", async () => {
    const c = await aiService.parseReportQuery("students below 80% in Class 9 this term");
    expect(c.config.type).toBe("defaulters");
    expect(c.config.threshold).toBe(80);
    expect(c.config.classId).toBe("c9");
  });

  it("checks a leave request", async () => {
    const [l] = await attendanceService.getStudentLeaveRequests("pending");
    const check = await aiService.checkLeaveRequest(l);
    expect(check.text).toMatch(/Auto-check/);
  });
});
