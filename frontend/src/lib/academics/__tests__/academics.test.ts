import { describe, expect, it } from "vitest";

import { allocate } from "../allocate";
import { balanceSections, type BalanceStudent } from "../balance";
import { autoAssignHouses, standings } from "../houses";
import { archiveSectionImpact, archiveSubjectImpact, curriculumImpact } from "../impact";
import { classIdFor, levelGroupOf, levelOfClassId, sectionShort } from "../levels";
import { renumber } from "../roll";
import { actualPercent, coverageByTerm, expectedPercent, syllabusState, teachingDays, unitsOf } from "../syllabus";
import { CURRICULUM_TEMPLATES, passMarks, templateFor } from "../templates";
import { sectionPeriods, validateAcademics, type ValidationInput } from "../validate";
import type { CurriculumEntry, OptionalGroup } from "@/types/academics";

const entry = (over: Partial<CurriculumEntry> = {}): CurriculumEntry => ({
  id: "e1", classId: "c9", streamId: null, subjectId: "math", required: true, optionalGroupId: null, periodsPerWeek: 6,
  theoryFM: 100, practicalFM: 0, theoryPM: 35, practicalPM: 0, order: 1, ...over,
});

const students = (n: number): BalanceStudent[] =>
  Array.from({ length: n }, (_, i) => ({ id: `s${i}`, gender: i % 2 ? "Female" : "Male", band: i % 3, siblingKey: i < 2 ? "fam" : null, sectionId: i % 2 ? "A" : "B" }));

describe("levels", () => {
  it("maps ids and levels both ways", () => {
    expect([classIdFor(-2), classIdFor(8)]).toEqual(["cnur", "c8"]);
    expect([levelOfClassId("cukg"), levelOfClassId("c11")]).toEqual([0, 11]);
    expect(sectionShort("c8", "A")).toBe("8A");
    expect(sectionShort("cnur", "B")).toBe("NurB");
    expect([levelGroupOf(0), levelGroupOf(5), levelGroupOf(8), levelGroupOf(10), levelGroupOf(12)]).toEqual(["pre-primary", "basic-lower", "basic-upper", "secondary", "higher-secondary"]);
  });
});

describe("balancing", () => {
  const rules = { byGender: true, byResult: true, keepSiblings: true, seed: 3 };
  it("makes even sections, keeps siblings together and is deterministic", () => {
    const a = balanceSections(students(41), ["A", "B", "C", "D"], rules);
    const sizes = a.counts.map((c) => c.total);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(a.assignment.get("s0")).toBe(a.assignment.get("s1"));
    for (const c of a.counts) expect(Math.abs(c.boys - c.girls)).toBeLessThanOrEqual(3);
    expect([...balanceSections(students(41), ["A", "B", "C", "D"], rules).assignment]).toEqual([...a.assignment]);
    expect(a.moves.every((m) => m.from !== m.to)).toBe(true);
  });
});

describe("roll numbers", () => {
  const list = [
    { id: "1", name: "Zed", roll: 1, admissionDate: "2020-01-01", rank: 2 },
    { id: "2", name: "Asha", roll: 2, admissionDate: "2022-01-01", rank: null },
    { id: "3", name: "Mina", roll: 3, admissionDate: "2021-01-01", rank: 1 },
  ];
  it("orders by name, admission date or rank", () => {
    expect(renumber(list, "name").map((c) => c.studentId)).toEqual(["2", "3", "1"]);
    expect(renumber(list, "admission").map((c) => c.studentId)).toEqual(["1", "3", "2"]);
    expect(renumber(list, "rank").map((c) => c.studentId)).toEqual(["3", "1", "2"]);
  });
});

describe("optional subject allocation", () => {
  const req = (id: string, score: number, at: string, preferences = ["computer", "optmath"]) => ({ studentId: id, score, requestedAt: at, preferences });
  const list = [req("a", 60, "1"), req("b", 90, "2"), req("c", 75, "3")];
  it("waitlists past capacity for student choice", () => {
    const out = allocate(list, ["computer", "optmath"], 2, "student-choice");
    expect(out.filter((x) => x.status === "waitlisted").map((x) => x.studentId)).toEqual(["c"]);
  });
  it("gives the best marks the first preference under merit", () => {
    const out = allocate(list, ["computer", "optmath"], 1, "merit");
    expect(out.find((x) => x.studentId === "b")?.subjectId).toBe("computer");
    expect(out.find((x) => x.studentId === "c")).toMatchObject({ subjectId: "optmath", rank: 2 });
    expect(out.find((x) => x.studentId === "a")?.status).toBe("waitlisted");
  });
  it("follows arrival under first come", () => {
    expect(allocate(list, ["computer", "optmath"], 1, "first-come")[0]).toMatchObject({ studentId: "a", subjectId: "computer" });
  });
});

describe("syllabus", () => {
  const chapters = [
    { id: "1", periodsPlanned: 10, targetMonth: "2025-04", status: "active" as const, term: 0, weightagePercent: 40, unit: "Algebra", unitKey: "math-algebra", unitNo: 1 },
    { id: "2", periodsPlanned: 10, targetMonth: "2025-05", status: "active" as const, term: 0, weightagePercent: 60, unit: "Geometry", unitKey: "math-geometry", unitNo: 2 },
    { id: "3", periodsPlanned: 99, targetMonth: "2025-04", status: "removed" as const, term: 0, weightagePercent: 0, unit: "Old", unitKey: "math-old", unitNo: 3 },
  ];
  it("counts teaching days without Saturdays and holidays", () => {
    expect(teachingDays("2025-05-01", "2025-05-07")).toBe(6);
    expect(teachingDays("2025-05-01", "2025-05-07", [{ from: "2025-05-01", to: "2025-05-02" }])).toBe(4);
  });
  it("expects more as teaching days pass, and less across holidays", () => {
    expect(expectedPercent(chapters, "2025-04-30")).toBe(50);
    const mid = expectedPercent(chapters, "2025-05-15");
    expect(mid).toBeGreaterThan(70);
    expect(mid).toBeLessThan(80);
    expect(expectedPercent(chapters, "2025-05-15", [{ from: "2025-05-01", to: "2025-05-14" }])).toBeLessThan(mid);
  });
  it("weighs progress by periods and names the state", () => {
    expect(actualPercent(chapters, (id) => (id === "1" ? "completed" : "in-progress"))).toBe(75);
    expect([syllabusState(40, 60), syllabusState(55, 60), syllabusState(80, 60)]).toEqual(["behind", "on-track", "ahead"]);
  });
  it("groups coverage by term and blueprint by unit", () => {
    expect(coverageByTerm(chapters)).toEqual([{ term: 0, chapters: 2, weightage: 100 }]);
    expect(unitsOf(chapters).map((u) => [u.id, u.target])).toEqual([["math-algebra", 40], ["math-geometry", 60]]);
  });
});

describe("houses", () => {
  const pupils = Array.from({ length: 82 }, (_, i) => ({ id: `s${i}`, classId: `c${i % 3}`, gender: i % 2 ? "Female" : "Male", siblingKey: i < 3 ? "f1" : null }));
  it("balances houses and keeps siblings together", () => {
    const out = autoAssignHouses(pupils, ["a", "b", "c", "d"]);
    const sizes = ["a", "b", "c", "d"].map((h) => [...out.values()].filter((v) => v === h).length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(3);
    expect(new Set(["s0", "s1", "s2"].map((id) => out.get(id))).size).toBe(1);
  });
  it("ranks standings from the ledger, corrections included", () => {
    const table = standings(["a", "b"], [{ houseId: "a", points: 10 }, { houseId: "b", points: 15 }, { houseId: "b", points: -10 }]);
    expect(table.map((s) => [s.houseId, s.points, s.rank])).toEqual([["a", 10, 1], ["b", 5, 2]]);
  });
});

describe("impact", () => {
  const ctx = { subjectName: "Math", timetableSections: ["9A", "9B"], exams: [{ name: "First Terminal", locked: true }, { name: "Final", locked: false }] };
  it("names the timetables a period change affects", () => {
    expect(curriculumImpact(entry(), entry({ periodsPerWeek: 7 }), ctx).lines[0]).toContain("9A, 9B");
  });
  it("keeps locked exams and blocks removing an examined subject", () => {
    expect(curriculumImpact(entry(), entry({ theoryFM: 75 }), ctx).lines.join(" ")).toContain("First Terminal already has marks");
    expect(curriculumImpact(entry(), null, ctx).blocked).toBe(true);
  });
  it("blocks archiving what is in use", () => {
    expect(archiveSectionImpact("8A", 3, 36).blocked).toBe(true);
    expect(archiveSectionImpact("8D", 0, 0)).toEqual({ blocked: false, lines: [] });
    expect(archiveSubjectImpact("Math", ["Class 9"]).blocked).toBe(true);
  });
});

describe("validation", () => {
  const group: OptionalGroup = { id: "g", classId: "c9", streamId: null, name: "Optional II", chooseCount: 2, subjectIds: ["computer", "optmath"], primarySubjectId: "computer", capacityPerSubject: null, allocationRule: "student-choice", choiceWindow: null, locked: false };
  const curriculum = [
    entry({ id: "m", theoryPM: 120, practicalFM: 10 }),
    entry({ id: "c", subjectId: "computer", periodsPerWeek: 4, optionalGroupId: "g" }),
    entry({ id: "o", subjectId: "optmath", periodsPerWeek: 4, optionalGroupId: "g" }),
  ];
  const section = { id: "c9-A", classId: "c9", streamId: null, name: "A", capacity: 40, roomId: "r1", shift: "day" as const, status: "active" as const, order: 1, short: "9A", students: 41, classTeacherId: null, operational: true };
  const input: ValidationInput = {
    classes: [{ id: "c9", name: "Class 9" }],
    sections: [section, { ...section, id: "c9-B", name: "B", short: "9B", students: 10, classTeacherId: "t1" }],
    subjects: ["math", "computer", "optmath"].map((id) => ({ id, name: id, components: { theory: true, practical: false } })),
    curriculum,
    groups: [{ ...group, chooseCount: 3 }],
    chapters: [{ classId: "c9", subjectId: "math", weightagePercent: 90, status: "active" }],
    assignments: [{ sectionId: "c9-A", subjectId: "math", teacherId: "t1" }],
    slotsPerWeek: 9,
    roomName: () => "R-201",
    missingChoices: [{ groupId: "g", count: 2 }],
    behind: [{ classId: "c9", subjectId: "math", section: "9B" }],
  };
  it("counts a parallel block once", () => {
    expect(sectionPeriods(curriculum, [group])).toBe(10);
  });
  it("reports every kind of problem with a link", () => {
    const issues = validateAcademics(input);
    const ids = issues.map((i) => i.id);
    for (const id of ["ct:c9-A", "cap:c9-A", "sub:c9-A", "slots:c9-A", "room:r1|day", "prac:m", "pass:m", "weight:c9|math", "grp:g", "choice:g", "behind:9B:math"]) expect(ids).toContain(id);
    expect(issues.every((i) => i.to.startsWith("/"))).toBe(true);
  });
});

describe("templates", () => {
  it("has a template per level and stream", () => {
    expect(templateFor("secondary")?.entries.filter((e) => e.optional).map((e) => e.subjectId)).toEqual(["computer", "optmath"]);
    expect(templateFor("higher-secondary", "Management")?.id).toBe("management-stream");
    expect(CURRICULUM_TEMPLATES.find((t) => t.id === "science-stream")?.entries.every((e) => e.creditHours)).toBe(true);
    expect(passMarks(75)).toBe(27);
  });
});
