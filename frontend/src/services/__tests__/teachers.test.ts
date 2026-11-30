import { beforeEach, describe, expect, it, vi } from "vitest";

import { isoDay } from "@/lib/dates";
import { MOCK_SUBJECTS, mockSections } from "@/mocks/teachers";
import { aiService } from "@/services/aiService";
import {
  autoAssign,
  autoBalanceWorkload,
  calculatePerformance,
  detectConflicts,
  generateEmployeeId,
  generateLogin,
  workloads,
  type AutomationTeacher,
} from "@/services/automationService";
import { resetTeacherStore, teacherService } from "@/services/teacherService";
import { getTimetableFacts } from "@/services/timetableService";
import type { ClassAssignment, TeacherListQuery } from "@/types/teacher";

vi.mock("@/services/source", async (orig) => {
  const actual = await orig<typeof import("@/services/source")>();
  return { ...actual, mockRequest: async <T,>(build: () => T) => build() };
});

const QUERY: TeacherListQuery = {
  q: "",
  tab: "all",
  department: "",
  subject: "",
  employment: "",
  status: "",
  freePeriod: null,
  sort: "",
  dir: "asc",
  page: 1,
  pageSize: 100,
};

const T = (id: string, department: AutomationTeacher["department"], dutyPeriods = 0, maxPeriods = 30): AutomationTeacher => ({
  id,
  name: id.toUpperCase(),
  department,
  dutyPeriods,
  maxPeriods,
});

const cell = (id: string, teacherId: string | null, slots: ClassAssignment["slots"], subjectId = "math", sectionId = "c8-A"): ClassAssignment => ({
  id,
  sectionId,
  subjectId,
  teacherId,
  periodsPerWeek: slots.length,
  slots,
});

describe("automationService", () => {
  it("detects a teacher booked in two classes at once", () => {
    const cells = [cell("a", "t1", [{ day: 0, period: 3 }]), cell("b", "t1", [{ day: 0, period: 3 }], "math", "c9-A"), cell("c", "t1", [{ day: 1, period: 3 }])];
    const conflicts = detectConflicts(cells);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].cellIds.sort()).toEqual(["a", "b"]);
  });

  it("auto-assigns empty cells within the limit and without clashes", () => {
    const teachers = [T("t1", "mathematics", 29), T("t2", "mathematics", 10), T("t3", "science", 0)];
    const cells = [cell("busy", "t2", [{ day: 0, period: 1 }]), cell("open1", null, [{ day: 0, period: 1 }, { day: 1, period: 1 }]), cell("open2", null, [{ day: 2, period: 2 }])];
    const { cells: next, filled } = autoAssign(cells, teachers, MOCK_SUBJECTS);
    // t1 would exceed 30; t2 is busy at Mon P1 → open1 stays empty; open2 goes to t2.
    expect(next.find((c) => c.id === "open1")?.teacherId).toBeNull();
    expect(next.find((c) => c.id === "open2")?.teacherId).toBe("t2");
    expect(filled).toEqual(["open2"]);
  });

  it("suggests moving work from overloaded to free colleagues", () => {
    const teachers = [T("t1", "mathematics", 28), T("t2", "mathematics", 4)];
    const cells = [cell("x", "t1", [{ day: 0, period: 1 }, { day: 0, period: 2 }, { day: 0, period: 3 }, { day: 0, period: 4 }])];
    const [suggestion] = autoBalanceWorkload(cells, teachers, mockSections(), MOCK_SUBJECTS);
    expect(suggestion).toMatchObject({ cellId: "x", fromTeacherId: "t1", toTeacherId: "t2", periods: 4 });
    expect(workloads(cells, teachers).get("t1")).toEqual({ used: 32, limit: 30 });
  });

  it("weights performance 40/20/20/20 on a 0–5 scale", () => {
    const { overall, grade } = calculatePerformance({ results: 100, attendance: 100, syllabus: 100, feedback: 5, punctuality: 0, activities: 0 });
    expect(overall).toBe(5);
    expect(grade).toBe("A+");
    expect(calculatePerformance({ results: 50, attendance: 50, syllabus: 50, feedback: 2.5, punctuality: 0, activities: 0 }).overall).toBe(2.5);
  });

  it("generates ids and unique logins", () => {
    expect(generateEmployeeId(["T-2021-002", "T-2024-068"], 2025)).toBe("T-2025-069");
    const login = generateLogin({ firstName: "Bikash", lastName: "Rai" }, ["bikash.rai@sunrise.edu.np"]);
    expect(login.email).toBe("bikash.rai2@sunrise.edu.np");
    expect(login.tempPassword).toHaveLength(10);
  });
});

describe("teacherService store", () => {
  beforeEach(() => resetTeacherStore());

  it("seeds 68 teachers in 7 departments with 18–34 period workloads", async () => {
    const page = await teacherService.getTeachers(QUERY);
    expect(page.total).toBe(68);
    const active = page.rows.filter((r) => r.status === "active");
    for (const r of active) {
      expect(r.workload.used).toBeGreaterThanOrEqual(18);
      expect(r.workload.used).toBeLessThanOrEqual(34);
    }
    expect(page.counts.overloaded).toBeGreaterThan(0);
    const overview = await teacherService.getTeacherOverview();
    // The published timetable is clash-free.
    expect(overview.pending.timetableConflicts).toBe(0);
    expect(overview.newThisTerm).toBeGreaterThan(0);
  });

  it("approving leave creates substitutions in the timetable's adjustments", async () => {
    const pending = await teacherService.getLeaveRequests({ status: "pending" });
    const leave = pending[0];
    const result = await teacherService.approveLeave(leave.id);
    expect(result.leave.status).toBe("approved");
    expect(result.covered + result.open).toBeGreaterThan(0);
    const subs = getTimetableFacts().substitutions().filter((s) => s.leaveId === leave.id);
    expect(subs).toHaveLength(result.covered + result.open);
    // The Teacher module's substitutions are the same records.
    const day = subs[0].date;
    expect((await teacherService.getSubstitutions(day)).map((s) => s.id)).toEqual(expect.arrayContaining(subs.filter((s) => s.date === day).map((s) => s.id)));
    await expect(teacherService.approveLeave(leave.id)).rejects.toThrow();
  });

  it("saving assignments updates workloads in the list", async () => {
    const board = await teacherService.getAssignments();
    const target = board.cells.find((c) => c.teacherId);
    expect(target).toBeDefined();
    const before = (await teacherService.getTeachers(QUERY)).rows.find((r) => r.id === target?.teacherId);
    await teacherService.saveAssignments(board.cells.map((c) => (c.id === target?.id ? { ...c, teacherId: null } : c)));
    const after = (await teacherService.getTeachers(QUERY)).rows.find((r) => r.id === target?.teacherId);
    expect(after?.workload.used).toBe((before?.workload.used ?? 0) - (target?.periodsPerWeek ?? 0));
  });

  it("created teachers appear in the list and stats", async () => {
    const statsBefore = await teacherService.getTeacherStats();
    const created = await teacherService.createTeacher({
      title: "Ms.",
      firstName: "Asha",
      lastName: "Pun",
      gender: "female",
      dateOfBirth: "1994-05-01",
      phone: "+977 9800000000",
      email: "asha@example.com",
      address: "Pokhara",
      citizenshipNo: "1-2-3",
      bloodGroup: "O+",
      photoUrl: null,
      department: "english",
      designation: "Teacher",
      subjects: ["English"],
      qualifications: [],
      experience: [],
      experienceYears: 3,
      sectionIds: [],
      classTeacherOf: null,
      employmentType: "full-time",
      joinedOn: isoDay(new Date()),
      contractEnd: null,
      basicSalary: 40000,
      allowances: 3000,
      bankName: "",
      accountNo: "",
      panNo: "",
      loginEmail: "",
      sendLoginDetails: true,
    });
    const page = await teacherService.getTeachers({ ...QUERY, q: "Asha Pun" });
    expect(page.rows[0]?.id).toBe(created.id);
    expect((await teacherService.getTeacherStats())?.total).toBe((statsBefore?.total ?? 0) + 1);
  });
});

describe("aiService.parseSmartFilter", () => {
  it("understands free periods, departments and tabs", async () => {
    expect((await aiService.parseSmartFilter("free teachers in period 3")).query).toEqual({ freePeriod: 3 });
    expect((await aiService.parseSmartFilter("overloaded science teachers")).query).toEqual({ tab: "overloaded", department: "science" });
    expect((await aiService.parseSmartFilter("part-time maths")).query).toEqual({ department: "mathematics", employment: "part-time" });
    expect((await aiService.parseSmartFilter("hello")).summary).toBe("");
  });
});
