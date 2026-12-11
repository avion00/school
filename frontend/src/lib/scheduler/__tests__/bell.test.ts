import { describe, expect, it } from "vitest";

import { dayTotals, effectiveOn, impactOfChange, scheduleForDate, shiftFollowing, validateSlots } from "@/lib/scheduler/bell";
import { EXAM_SCHEDULE, FRIDAY_SCHEDULE, REGULAR_SCHEDULE, WINTER_SCHEDULE } from "@/lib/timetable/bellDefaults";
import type { BellSchedule, Lesson, Slot } from "@/types/timetable";

const regular = () => structuredClone(REGULAR_SCHEDULE);
const winter: BellSchedule = { ...structuredClone(WINTER_SCHEDULE), dateRange: { from: "2025-11-16", to: "2026-02-12" } };
const all = [regular(), structuredClone(FRIDAY_SCHEDULE), structuredClone(EXAM_SCHEDULE), winter];
const lesson = (slotId: string, sectionId: string, day: 0 | 1 = 0): Pick<Lesson, "slotId" | "sectionId" | "day"> => ({ slotId, sectionId, day });

describe("validateSlots", () => {
  it("accepts the regular day", () => {
    expect(validateSlots(regular().slots)).toEqual([]);
  });

  it("flags the exact row that overlaps, ends before it starts, or is too short", () => {
    const slots = regular().slots;
    slots[2] = { ...slots[2], start: "09:50" };
    expect(validateSlots(slots)).toEqual([{ index: 2, message: "Overlaps Period 1" }]);
    const back = regular().slots;
    back[1] = { ...back[1], end: "09:10" };
    expect(validateSlots(back)[0]).toEqual({ index: 1, message: "Ends before it starts" });
    const short = regular().slots;
    short[1] = { ...short[1], end: "09:30" };
    expect(validateSlots(short, { minPeriod: 30 })[0].message).toMatch(/at least 30 minutes/);
  });

  it("needs at least one period and stays inside school hours", () => {
    expect(validateSlots([]).at(-1)?.message).toMatch(/at least one period/);
    const late: Slot[] = [{ id: "p1", name: "Period 1", start: "17:30", end: "18:30", type: "class", order: 1 }];
    expect(validateSlots(late)[0].message).toBe("Outside school hours");
  });
});

describe("shiftFollowing / dayTotals", () => {
  it("moves every later row by the change", () => {
    const slots = regular().slots;
    const p3 = slots.findIndex((s) => s.id === "p3");
    // P3 ends five minutes earlier (11:45 → 11:40); later rows follow.
    const edited = shiftFollowing(slots.map((s, i) => (i === p3 ? { ...s, end: "11:40" } : s)), p3, -5);
    expect(edited.find((s) => s.id === "p4")).toMatchObject({ start: "11:40", end: "12:25" });
    expect(edited.at(-1)?.end).toBe("15:40");
    expect(edited.find((s) => s.id === "p2")?.end).toBe("10:45");
  });

  it("sums periods, teaching minutes and the school day", () => {
    const t = dayTotals(regular().slots);
    expect(t).toMatchObject({ periods: 8, start: "09:00", end: "15:45" });
    expect(t.teachingMinutes).toBe(45 * 7 + 30);
  });
});

describe("scheduleForDate", () => {
  const input = { schedules: all, specialDays: [] };

  it("uses the weekday's schedule, Friday's short day, and the regular day by default", () => {
    const sunday = scheduleForDate("2026-03-01", 0, input);
    expect(!sunday.closed && sunday.schedule.id).toBe("bell-regular");
    const friday = scheduleForDate("2026-03-06", 5, input);
    expect(!friday.closed && friday.schedule.id).toBe("bell-friday");
  });

  it("uses winter timing inside its date range only", () => {
    const res = scheduleForDate("2025-12-14", 0, input);
    expect(!res.closed && res.schedule.id).toBe("bell-winter");
    expect(!res.closed && res.schedule.slots[0].start).toBe("10:00");
    // Friday is not part of winter timing here.
    const fri = scheduleForDate("2025-12-12", 5, input);
    expect(!fri.closed && fri.schedule.id).toBe("bell-friday");
  });

  it("lets a special day win, and closes holidays and Closed days", () => {
    const exam = scheduleForDate("2025-12-14", 0, { ...input, specialDays: [{ date: "2025-12-14", scheduleId: "bell-exam", reason: "Terminal exam", source: "exam" }] });
    expect(!exam.closed && exam.schedule.id).toBe("bell-exam");
    expect(scheduleForDate("2026-03-01", 0, { ...input, holiday: "Holi" })).toMatchObject({ closed: true, reason: "Holi" });
    expect(scheduleForDate("2026-03-01", 0, { ...input, specialDays: [{ date: "2026-03-01", scheduleId: "closed", reason: "Strike" }] })).toMatchObject({ closed: true, reason: "Strike" });
  });

  it("skips archived schedules and applies a saved change from its start date", () => {
    const fri = { ...structuredClone(FRIDAY_SCHEDULE), status: "archived" as const };
    const res = scheduleForDate("2026-03-06", 5, { schedules: [regular(), fri], specialDays: [] });
    expect(!res.closed && res.schedule.id).toBe("bell-regular");

    const pending: BellSchedule = { ...regular(), pending: { slots: shiftFollowing(regular().slots, -1, 60), appliesToDays: [0, 1, 2, 3, 4], effectiveFrom: "2026-03-10" } };
    expect(effectiveOn(pending, "2026-03-09").slots[0].start).toBe("09:00");
    expect(effectiveOn(pending, "2026-03-10").slots[0].start).toBe("10:00");
  });
});

describe("impactOfChange", () => {
  it("counts sections and lessons touched by removed or retimed periods", () => {
    const before = regular();
    const after: BellSchedule = { ...regular(), slots: regular().slots.filter((s) => s.id !== "p8") };
    after.slots = after.slots.map((s) => (s.id === "p7" ? { ...s, end: "15:10" } : s));
    const lessons = [lesson("p8", "8A"), lesson("p8", "8B"), lesson("p7", "9A"), lesson("p1", "10A")];
    const impact = impactOfChange(before, after, lessons);
    expect(impact.removedSlots.map((s) => s.id)).toEqual(["p8"]);
    expect(impact.retimedSlots.map((s) => s.id)).toEqual(["p7"]);
    expect(impact.lessonsInRemoved).toBe(2);
    expect(impact.sectionsAffected).toBe(3);
    expect(impact.changed).toBe(true);
  });

  it("reports nothing for an unchanged schedule", () => {
    expect(impactOfChange(regular(), regular(), [lesson("p1", "8A")])).toMatchObject({ changed: false, sectionsAffected: 0, lessonsInRemoved: 0 });
  });
});
