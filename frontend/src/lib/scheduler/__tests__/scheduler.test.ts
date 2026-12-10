import { describe, expect, it } from "vitest";

import { DEFAULT_PREFERENCES, DEFAULT_TIMETABLE_RULES } from "@/lib/timetable/rulesDefaults";
import type { GenerationConfig, Lesson, Room, SchoolDay } from "@/types/timetable";

import { detectConflicts, validateMove, validateSwap } from "../conflicts";
import { cellKey, indexLessons, type SchedulerContext } from "../context";
import { generateTimetable, GenerationCancelled } from "../generate";
import { findSubstitutes } from "../substitutes";

/** 3 classes, 6 teachers, 2 shared rooms (+ home rooms), 5 days × 6 slots. */
const DAYS: SchoolDay[] = [0, 1, 2, 3, 4];
const SLOTS = ["p1", "p2", "p3", "p4", "p5", "p6"];
const rooms: Room[] = [
  { id: "lab", name: "Lab 1", type: "lab", capacity: 30, features: [], requiredFor: ["science"] },
  { id: "comp", name: "Computer Lab", type: "computer-lab", capacity: 30, features: [], requiredFor: ["computer"] },
  ...["7A", "7B", "8A"].map((s) => ({ id: `r-${s}`, name: `Room ${s}`, type: "classroom" as const, capacity: 40, features: [], requiredFor: [], homeSectionId: s })),
];

function fixture(over: Partial<SchedulerContext> = {}): SchedulerContext {
  const teacher = (id: string, department: string, unavailable: string[] = []) => ({ id, name: `T ${id}`, department, maxPerWeek: 30, active: true, unavailable: new Set(unavailable), preferred: new Set<string>() });
  return {
    days: DAYS,
    slotsByDay: Object.fromEntries(DAYS.map((d) => [d, SLOTS])) as SchedulerContext["slotsByDay"],
    teachers: [teacher("math1", "mathematics"), teacher("sci1", "science"), teacher("eng1", "english"), teacher("nep1", "nepali", [cellKey(0, "p1"), cellKey(0, "p2")]), teacher("comp1", "computer"), teacher("math2", "mathematics")],
    sections: ["7A", "7B", "8A"].map((id) => ({ id, classId: `c${id[0]}`, name: `Class ${id}`, grade: Number(id[0]), homeRoomId: `r-${id}` })),
    subjects: [
      { id: "math", name: "Math", department: "mathematics", core: true, specialRoom: null },
      { id: "science", name: "Science", department: "science", core: true, specialRoom: { type: "lab", periods: 2, double: true } },
      { id: "english", name: "English", department: "english", core: true, specialRoom: null },
      { id: "nepali", name: "Nepali", department: "nepali", core: false, specialRoom: null },
      { id: "computer", name: "Computer", department: "computer", core: false, specialRoom: { type: "computer-lab", periods: 1, double: false } },
    ],
    rooms,
    assignments: ["7A", "7B", "8A"].flatMap((s, i) => [
      { sectionId: s, subjectId: "math", teacherId: i === 2 ? "math2" : "math1", periodsPerWeek: 6 },
      { sectionId: s, subjectId: "science", teacherId: "sci1", periodsPerWeek: 5 },
      { sectionId: s, subjectId: "english", teacherId: "eng1", periodsPerWeek: 5 },
      { sectionId: s, subjectId: "nepali", teacherId: "nep1", periodsPerWeek: 4 },
      { sectionId: s, subjectId: "computer", teacherId: "comp1", periodsPerWeek: 3 },
    ]),
    rules: DEFAULT_TIMETABLE_RULES,
    ...over,
  };
}

const config = (over: Partial<GenerationConfig> = {}): GenerationConfig => ({
  sectionIds: [],
  keepLocked: true,
  scheduleId: "bell-regular",
  days: DAYS,
  preferences: DEFAULT_PREFERENCES,
  timeBudgetMs: 60,
  seed: 7,
  ...over,
});

const lesson = (over: Partial<Lesson>): Lesson => ({ id: "x", versionId: "v", classId: "c7", sectionId: "7A", day: 0, slotId: "p1", subjectId: "math", teacherId: "math1", roomId: "r-7A", ...over });
const hard = (lessons: Lesson[], ctx: SchedulerContext) => detectConflicts(lessons, ctx).filter((c) => c.severity === "error");

describe("detectConflicts", () => {
  it("finds teacher, room and class clashes and unavailable teachers", () => {
    const ctx = fixture();
    const lessons = [
      lesson({ id: "a", sectionId: "7A" }),
      lesson({ id: "b", sectionId: "7B", roomId: "r-7B" }),
      lesson({ id: "c", sectionId: "8A", subjectId: "science", teacherId: "sci1", roomId: "lab", day: 1 }),
      lesson({ id: "d", sectionId: "7A", subjectId: "science", teacherId: "sci1", roomId: "lab", day: 1, slotId: "p1" }),
      lesson({ id: "e", sectionId: "7A", subjectId: "nepali", teacherId: "nep1", day: 0, slotId: "p2", roomId: "r-7A" }),
    ];
    const types = detectConflicts(lessons, ctx).map((c) => c.type);
    expect(types).toContain("teacher-clash");
    expect(types).toContain("room-clash");
    expect(types).toContain("unavailable");
    const clash = detectConflicts(lessons, ctx).find((c) => c.type === "teacher-clash");
    expect(clash?.message).toMatch(/T math1 teaches Class 7A and Class 7B/);
  });

  it("reports missing periods and subject twice a day as warnings", () => {
    const ctx = fixture();
    const lessons = [lesson({ id: "a", slotId: "p1" }), lesson({ id: "b", slotId: "p3" })];
    const c = detectConflicts(lessons, ctx, ["7A"]);
    expect(c.find((x) => x.type === "missing-periods")?.severity).toBe("warning");
    expect(c.find((x) => x.type === "rule-violation" && /twice/.test(x.message))?.severity).toBe("warning");
  });
});

describe("validateMove / validateSwap", () => {
  it("blocks a move onto a busy teacher with the reason, allows a free slot, and is fast", () => {
    const ctx = fixture();
    const lessons = [lesson({ id: "a", sectionId: "7A", slotId: "p1" }), lesson({ id: "b", sectionId: "7B", slotId: "p2", roomId: "r-7B" })];
    const idx = indexLessons(lessons);
    const blocked = validateMove(lessons[0], { day: 0, slotId: "p2" }, ctx, idx);
    expect(blocked.verdict).toBe("blocked");
    expect(blocked.reason).toBe("T math1 already teaches Class 7B at this time");
    expect(validateMove(lessons[0], { day: 0, slotId: "p3" }, ctx, idx).verdict).toBe("ok");
    expect(validateMove(lesson({ id: "n", sectionId: "8A", roomId: "r-8A", teacherId: "nep1", subjectId: "nepali", slotId: "p4" }), { day: 0, slotId: "p1" }, ctx, idx).verdict).toBe("blocked");
    const t0 = performance.now();
    for (let i = 0; i < 1000; i++) validateMove(lessons[0], { day: (i % 5) as SchoolDay, slotId: SLOTS[i % 6] }, ctx, idx);
    expect((performance.now() - t0) / 1000).toBeLessThan(5);
  });

  it("checks both sides of a swap", () => {
    const ctx = fixture();
    const a = lesson({ id: "a", sectionId: "7A", slotId: "p1" });
    const b = lesson({ id: "b", sectionId: "7A", slotId: "p2", subjectId: "english", teacherId: "eng1" });
    const other = lesson({ id: "o", sectionId: "7B", slotId: "p2", roomId: "r-7B" });
    expect(validateSwap(a, b, ctx, indexLessons([a, b, other])).verdict).toBe("blocked");
    expect(validateSwap(a, b, ctx, indexLessons([a, b])).verdict).toBe("ok");
  });
});

describe("findSubstitutes", () => {
  it("ranks free teachers: same subject first, skips absent, busy and unavailable", () => {
    const ctx = fixture();
    const lessons = [lesson({ id: "a", sectionId: "7A", slotId: "p1", teacherId: "math1" }), lesson({ id: "b", sectionId: "7B", slotId: "p1", teacherId: "eng1", subjectId: "english", roomId: "r-7B" })];
    const ranked = findSubstitutes({ day: 0, slotId: "p1", sectionId: "7A", subjectId: "math" }, ctx, { lessons, absent: new Set(["math1"]), covering: new Map() });
    const ids = ranked.map((r) => r.teacherId);
    expect(ids[0]).toBe("math2");
    expect(ids).not.toContain("math1");
    expect(ids).not.toContain("eng1");
    expect(ids).not.toContain("nep1");
  });

  it("treats co-teachers of a parallel block as busy", () => {
    const ctx = fixture();
    const block = { ...lesson({ id: "b", sectionId: "7B", slotId: "p1", teacherId: "eng1", subjectId: "english", roomId: "r-7B" }), parallel: [{ subjectId: "math", teacherId: "math2" }] };
    const ranked = findSubstitutes({ day: 0, slotId: "p1", sectionId: "7A", subjectId: "math" }, ctx, { lessons: [lesson({ id: "a", sectionId: "7A", slotId: "p1", teacherId: "math1" }), block], absent: new Set(["math1"]), covering: new Map() });
    expect(ranked.map((r) => r.teacherId)).not.toContain("math2");
  });
});

describe("generateTimetable", () => {
  it("places every required lesson with zero hard-constraint violations", () => {
    const ctx = fixture();
    const progress: number[] = [];
    const r = generateTimetable(config(), ctx, [], { onProgress: (p) => progress.push(p.pct) });
    expect(hard(r.lessons, ctx)).toEqual([]);
    expect(r.metrics.placed).toBe(r.metrics.required);
    expect(r.metrics.conflicts).toBe(0);
    expect(progress.at(-1)).toBe(100);
    expect(progress.every((p, i) => i === 0 || p >= progress[i - 1])).toBe(true);
    // Science practical is a double period in the lab.
    const doubles = r.lessons.filter((l) => l.subjectId === "science" && l.isDouble);
    expect(doubles.length).toBe(6);
    expect(doubles.every((l) => l.roomId === "lab")).toBe(true);
  });

  it("keeps locked lessons in place and only rebuilds the scope", () => {
    const ctx = fixture();
    const first = generateTimetable(config({ timeBudgetMs: 0 }), ctx, []);
    const locked = first.lessons.find((l) => l.sectionId === "7A" && l.subjectId === "english");
    if (!locked) throw new Error("no english lesson");
    locked.locked = true;
    const other = first.lessons.filter((l) => l.sectionId === "8A").map((l) => `${l.id}@${l.day}${l.slotId}`);
    const again = generateTimetable(config({ sectionIds: ["7A"], seed: 99 }), ctx, first.lessons);
    expect(again.lessons.find((l) => l.id === locked.id)).toMatchObject({ day: locked.day, slotId: locked.slotId });
    expect(again.lessons.filter((l) => l.sectionId === "8A").map((l) => `${l.id}@${l.day}${l.slotId}`)).toEqual(other);
    expect(hard(again.lessons, ctx)).toEqual([]);
  });

  it("places an optional group as one parallel block: both subjects, both teachers free", () => {
    const base = fixture();
    const ctx = fixture({
      subjects: [...base.subjects, { id: "optmath", name: "Optional Math", department: "mathematics", core: false, specialRoom: null }],
      assignments: base.assignments.map((a) => (a.sectionId === "8A" && a.subjectId === "computer" ? { ...a, alongside: [{ subjectId: "optmath", teacherId: "math1" }] } : a)),
    });
    const r = generateTimetable(config(), ctx, []);
    const block = r.lessons.filter((l) => l.sectionId === "8A" && l.subjectId === "computer");
    expect(block).toHaveLength(3);
    expect(block.every((l) => l.parallel?.[0]?.subjectId === "optmath" && l.parallel[0].teacherId === "math1")).toBe(true);
    // math1 also teaches 7A and 7B maths; never at the same time as the block.
    for (const l of block) expect(r.lessons.some((o) => o.id !== l.id && o.teacherId === "math1" && o.day === l.day && o.slotId === l.slotId)).toBe(false);
    expect(hard(r.lessons, ctx)).toEqual([]);
  });

  it("starting from the current version keeps most lessons where they were", () => {
    const ctx = fixture();
    const first = generateTimetable(config({ timeBudgetMs: 0 }), ctx, []);
    const at = (ls: Lesson[]) => new Set(ls.map((l) => `${l.sectionId}|${l.subjectId}|${l.day}|${l.slotId}`));
    const before = at(first.lessons);
    const same = (ls: Lesson[]) => [...at(ls)].filter((k) => before.has(k)).length;
    const kept = generateTimetable(config({ timeBudgetMs: 0, seed: 42, startFrom: "current" }), ctx, first.lessons);
    const fresh = generateTimetable(config({ timeBudgetMs: 0, seed: 42 }), ctx, first.lessons);
    expect(same(kept.lessons)).toBeGreaterThan(same(fresh.lessons));
    expect(hard(kept.lessons, ctx)).toEqual([]);
  });

  it("can be cancelled", () => {
    expect(() => generateTimetable(config(), fixture(), [], { shouldCancel: () => true })).toThrow(GenerationCancelled);
  });

  it("is deterministic for a seed", () => {
    const ctx = fixture();
    const a = generateTimetable(config({ timeBudgetMs: 0 }), ctx, []);
    const b = generateTimetable(config({ timeBudgetMs: 0 }), ctx, []);
    expect(a.lessons.map((l) => `${l.sectionId}${l.subjectId}${l.day}${l.slotId}`)).toEqual(b.lessons.map((l) => `${l.sectionId}${l.subjectId}${l.day}${l.slotId}`));
  });
});
