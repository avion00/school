import { describe, expect, it } from "vitest";

import type { SchedulerContext } from "@/lib/scheduler/context";
import { DEFAULT_TIMETABLE_RULES } from "@/lib/timetable/rulesDefaults";

import { readinessOf } from "../readiness";

const teacher = (id: string, maxPerWeek = 30) => ({ id, name: `T ${id}`, department: "x", maxPerWeek, active: true, unavailable: new Set<string>(), preferred: new Set<string>() });
const ctx: SchedulerContext = {
  days: [0, 1, 2],
  slotsByDay: { 0: ["p1", "p2"], 1: ["p1", "p2"], 2: ["p1"], 3: [], 4: [], 5: [] },
  teachers: [teacher("t1"), teacher("t2", 3)],
  sections: [
    { id: "7A", classId: "c7", name: "Class 7A", grade: 7, homeRoomId: null },
    { id: "8A", classId: "c8", name: "Class 8A", grade: 8, homeRoomId: null },
  ],
  subjects: [
    { id: "math", name: "Math", department: "x", core: true, specialRoom: null },
    { id: "art", name: "Art", department: "x", core: false, specialRoom: null },
  ],
  rooms: [],
  assignments: [
    { sectionId: "7A", subjectId: "math", teacherId: "t1", periodsPerWeek: 3 },
    { sectionId: "7A", subjectId: "art", teacherId: null, periodsPerWeek: 1 },
    { sectionId: "8A", subjectId: "math", teacherId: "t2", periodsPerWeek: 4 },
    { sectionId: "8A", subjectId: "art", teacherId: "t1", periodsPerWeek: 2 },
  ],
  rules: DEFAULT_TIMETABLE_RULES,
};

describe("readinessOf", () => {
  it("flags missing teachers, teachers over their limit and classes that don't fit", () => {
    const r = readinessOf(ctx, [], [0, 1, 2]);
    const a = r.sections.find((s) => s.sectionId === "7A");
    const b = r.sections.find((s) => s.sectionId === "8A");
    expect(a).toMatchObject({ required: 4, available: 5, missing: ["Art"], overLimit: [] });
    expect(b).toMatchObject({ required: 6, available: 5, missing: [], overLimit: ["T t2"] });
    expect(r.overLimit).toEqual([{ teacherId: "t2", name: "T t2", load: 4, limit: 3 }]);
    expect(r).toMatchObject({ missing: 1, overfull: 1, ready: false, teachers: 2, periods: 10 });
  });

  it("only counts the classes and days picked", () => {
    const r = readinessOf(ctx, ["7A"], [0, 1]);
    expect(r.sections.map((s) => s.sectionId)).toEqual(["7A"]);
    expect(r.sections[0].available).toBe(4);
    expect(r.ready).toBe(true);
  });
});
