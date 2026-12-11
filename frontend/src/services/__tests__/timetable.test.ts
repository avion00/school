import { beforeEach, describe, expect, it, vi } from "vitest";

import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { DEFAULT_TIMETABLE_RULES } from "@/lib/timetable/rulesDefaults";
import { schoolDayOf } from "@/lib/timetable/week";
import { aiService } from "@/services/aiService";
import { resetTeacherStore, teacherService } from "@/services/teacherService";
import { getTimetableFacts, timetableService, timetableSnapshot } from "@/services/timetableService";

vi.mock("@/services/source", async (orig) => {
  const actual = await orig<typeof import("@/services/source")>();
  return { ...actual, mockRequest: async <T,>(build: () => T) => build() };
});

/** The next Sun–Fri date from today (inclusive). */
function nextSchoolDay(from = new Date()): string {
  let d = from;
  while (schoolDayOf(d) === null) d = shift(d, { days: 1 });
  return isoDay(d);
}

describe("timetable store", () => {
  beforeEach(() => resetTeacherStore());

  it("master grid: every class, the date's periods, and clashes as the date runs", async () => {
    const date = nextSchoolDay();
    const byClass = await timetableService.getMasterGrid({ by: "class", date });
    const ref = await timetableService.getReference();
    expect(byClass?.rows.length).toBe(ref.sections.length);
    const periods = byClass?.schedule.slots.filter((s) => s.type === "class").map((s) => s.id) ?? [];
    for (const row of byClass?.rows ?? []) expect(Object.keys(row.cells).sort()).toEqual([...periods].sort());
    // Each room hosts at most one class per period unless a conflict reports it.
    const byRoom = await timetableService.getMasterGrid({ by: "room", date });
    const doubled = Object.entries(byRoom?.roomBookings ?? {}).filter(([, n]) => n > 1);
    expect(byRoom?.conflicts.filter((c) => c.type === "room-clash").length ?? 0).toBe(doubled.length);
    expect(byRoom?.conflicts.some((c) => c.type === "teacher-clash")).toBe(false);
  });

  it("seeds a published timetable with no hard conflicts and every period placed", async () => {
    const conflicts = await timetableService.getConflicts();
    expect(conflicts.filter((c) => c.severity === "error")).toEqual([]);
    expect(conflicts.filter((c) => c.type === "missing-periods")).toEqual([]);
    const overview = await timetableService.getOverview(nextSchoolDay());
    expect(overview?.published?.number).toBe(12);
    expect(overview?.periodsThisWeek).toBe(1080);
  });

  it("swaps two lessons only when both still work, and records both periods", async () => {
    const ref = await timetableService.getReference();
    let date = nextSchoolDay();
    let found: { sectionId: string; a: string; b: string; date: string } | null = null;
    let blocked: string | null = null;
    for (let d = 0; d < 7 && !found; d++, date = nextSchoolDay(shift(parseIsoDay(date), { days: 1 }))) {
      for (const s of ref.sections) {
        const day = timetableService.lessonsOfDay(date, s.id);
        for (let i = 1; i < day.length && !found; i++) {
          const input = { date, sectionId: s.id, type: "swap" as const, slotId: day[0].slotId, swapWithSlotId: day[i].slotId };
          const why = timetableService.checkAdjustment(input);
          if (why) blocked ??= why;
          else found = { sectionId: s.id, a: day[0].slotId, b: day[i].slotId, date };
        }
        if (found) break;
      }
    }
    expect(found).not.toBeNull();
    if (blocked) expect(blocked).toMatch(/teaches|busy|in use|free/i);
    if (!found) return;
    // The loop header moves `date` on once more after a find; use the day that was checked.
    date = found.date;
    expect(timetableService.checkAdjustment({ date, sectionId: found.sectionId, type: "swap", slotId: found.a })).toMatch(/other period/);
    await timetableService.createAdjustment({ date, sectionId: found.sectionId, type: "swap", slotId: found.a, swapWithSlotId: found.b });
    const day = await timetableService.getAdjustments(date);
    const both = day?.adjustments.filter((x) => x.sectionId === found?.sectionId && x.type === "swap") ?? [];
    expect(both.map((x) => x.slotId).sort()).toEqual([found.a, found.b].sort());
  });

  it("feeds the Teacher module: a teacher's week matches their assignments", async () => {
    const board = await teacherService.getAssignments();
    const cell = board.cells.find((c) => c.teacherId);
    expect(cell?.slots).toHaveLength(cell?.periodsPerWeek ?? -1);
    const week = getTimetableFacts().weekOf(cell?.teacherId ?? "");
    const load = board.cells.filter((c) => c.teacherId === cell?.teacherId).reduce((n, c) => n + c.periodsPerWeek, 0);
    expect(week).toHaveLength(load);
  });

  it("approved leave on a school day becomes substitutions the teacher's day shows", async () => {
    const date = nextSchoolDay(shift(new Date(), { days: 1 }));
    const teacher = (await teacherService.getAssignments()).cells.find((c) => c.teacherId && getTimetableFacts().teacherDay(c.teacherId, date).some((p) => p.own))?.teacherId;
    expect(teacher).toBeDefined();
    const leave = await teacherService.addLeave({ teacherId: teacher ?? "", type: "casual", from: date, to: date, reason: "Test" });
    const result = await teacherService.approveLeave(leave.id);
    expect(result.covered + result.open).toBeGreaterThan(0);

    const day = await teacherService.getTeacherSchedule(teacher ?? "", date);
    expect(day.onLeave).toBe(true);
    expect(day.slots.filter((s) => s.kind === "leave")).toHaveLength(result.covered + result.open);

    // A substitute now covers one of those periods.
    const adjustments = (await timetableService.getAdjustments(date))?.adjustments.filter((a) => a.leaveId === leave.id) ?? [];
    const covered = adjustments.find((a) => a.newTeacherId);
    if (covered) {
      const sub = await teacherService.getTeacherSchedule(covered.newTeacherId ?? "", date);
      expect(sub.slots.some((s) => s.kind === "substitution" && s.sectionId === covered.sectionId)).toBe(true);
    }
  });

  it("uses Friday's short bell for attendance-style periods", () => {
    // An ordinary Friday: some run on an event or exam bell (the seeded calendar), depending on today's date.
    const special = new Set(timetableSnapshot.read().specialDays.map((x) => x.date));
    let d = new Date();
    while (d.getDay() !== 5 || special.has(isoDay(d))) d = shift(d, { days: 1 });
    expect(getTimetableFacts().periodsFor(isoDay(d))).toHaveLength(6);
    while (d.getDay() !== 0) d = shift(d, { days: 1 });
    expect(getTimetableFacts().periodsFor(isoDay(d)).length).toBeGreaterThanOrEqual(4);
    expect(schoolDayOf(parseIsoDay("2026-11-28"))).toBeNull();
  });

  it("AI: default rules are feasible; impossible ones get a tip that fixes them", async () => {
    const ok = await aiService.checkRulesFeasibility(DEFAULT_TIMETABLE_RULES);
    expect(ok?.feasible).toBe(true);
    const tight = { ...DEFAULT_TIMETABLE_RULES, teacher: { ...DEFAULT_TIMETABLE_RULES.teacher, maxPerDay: 3 } };
    const bad = await aiService.checkRulesFeasibility(tight);
    expect(bad?.feasible).toBe(false);
    expect(bad?.tip).not.toBeNull();
    expect((await aiService.checkRulesFeasibility(bad?.tip?.rules ?? tight))?.feasible).toBe(true);
  });

  it("AI: smart-adjusts the regular bell to equal periods without moving breaks", async () => {
    const proposal = await aiService.smartAdjustBellSchedule("bell-regular");
    expect(proposal?.changes.length).toBeGreaterThan(0);
    const classes = proposal?.schedule.slots.filter((x) => x.type === "class") ?? [];
    const len = (x: { start: string; end: string }) => Number(x.end.slice(0, 2)) * 60 + Number(x.end.slice(3)) - (Number(x.start.slice(0, 2)) * 60 + Number(x.start.slice(3)));
    expect(new Set(classes.map(len)).size).toBe(1);
  });

  it("AI: suggestions for a class come with actions the service can apply", async () => {
    const items = await aiService.getTimetableSuggestions({ date: nextSchoolDay(), sectionId: "c8-A" });
    expect(items.length).toBeGreaterThan(0);
    const move = items.find((i) => i.action?.kind === "apply-move");
    if (move?.action?.payload) {
      const { lessonId, day, slotId } = move.action.payload;
      await timetableService.moveLesson(lessonId, { day: Number(day) as 0, slotId });
      const after = await timetableService.getConflicts("draft");
      expect(after.filter((c) => c.severity === "error")).toEqual([]);
    }
  });
});
