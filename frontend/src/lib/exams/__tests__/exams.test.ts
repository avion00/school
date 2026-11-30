import { describe, expect, it } from "vitest";

import { calculateStudentResult, calculateSubjectResult, calculateWeightedResult, gradeFor, NEB_BANDS, rankStudents, validateScheme } from "@/lib/exams/grading";
import { assignInvigilators, dutyConflicts, suggestInvigilators, type InvigilatorCandidate } from "@/lib/exams/invigilation";
import { detectAnomalies, validateEntry } from "@/lib/exams/marksValidation";
import { checkPaper } from "@/lib/exams/paperCheck";
import { generateRoutine, hardGaps, routineClashes, validateRoutineMove } from "@/lib/exams/routine";
import { generateSeating, sameClassNeighbours, validateSeatSwap, type SeatStudent } from "@/lib/exams/seating";
import type { ExamSubjectSetup, GradingScheme, PassRules, PaperContent } from "@/types/exam";

const SCHEME: GradingScheme = { id: "neb", name: "Letter grade", type: "letter-gpa", bands: NEB_BANDS, appliesTo: [] };
const PASS: PassRules = { separate: true, failIfAnySubjectFails: true, absentIsFail: true, graceMarks: 0 };
const setup = (subjectId: string, theoryFM = 75, practicalFM = 25): ExamSubjectSetup => ({
  examId: "e1", classId: "c10", subjectId, theoryFM, practicalFM, passTheory: Math.round(theoryFM * 0.35), passPractical: Math.round(practicalFM * 0.35), duration: 180, included: true,
});

describe("grading", () => {
  it("grades on band boundaries (34.5 / 35 / 89.9 / 90)", () => {
    expect(gradeFor(34.5, SCHEME).grade).toBe("NG");
    expect(gradeFor(35, SCHEME).grade).toBe("D");
    expect(gradeFor(89.9, SCHEME).grade).toBe("A");
    expect(gradeFor(90, SCHEME).grade).toBe("A+");
    expect(gradeFor(100, SCHEME).grade).toBe("A+");
    expect(gradeFor(0, SCHEME).grade).toBe("NG");
  });

  it("validates schemes: the default is clean; gaps, overlaps and coverage are reported", () => {
    expect(validateScheme(SCHEME)).toEqual([]);
    const gap = SCHEME.bands.map((b) => (b.grade === "A" ? { ...b, min: 82 } : b));
    expect(validateScheme({ ...SCHEME, bands: gap }).map((i) => i.kind)).toContain("gap");
    const overlap = SCHEME.bands.map((b) => (b.grade === "A" ? { ...b, max: 92 } : b));
    expect(validateScheme({ ...SCHEME, bands: overlap }).map((i) => i.kind)).toContain("overlap");
    const short = SCHEME.bands.map((b) => (b.grade === "A+" ? { ...b, max: 98 } : b));
    expect(validateScheme({ ...SCHEME, bands: short }).map((i) => i.kind)).toContain("end");
  });

  it("passes theory and practical separately; absent fails; grace lifts a borderline", () => {
    const s = setup("science");
    expect(calculateSubjectResult({ theory: 20, practical: 25, absent: false }, s, SCHEME, PASS).passed).toBe(false);
    expect(calculateSubjectResult({ theory: 20, practical: 25, absent: false }, s, SCHEME, PASS).grade).toBe("NG");
    expect(calculateSubjectResult({ theory: 30, practical: 20, absent: false }, s, SCHEME, PASS)).toMatchObject({ passed: true, total: 50, percentage: 50, grade: "C+" });
    expect(calculateSubjectResult({ theory: null, practical: null, absent: true }, s, SCHEME, PASS)).toMatchObject({ passed: false, absent: true });
    expect(calculateSubjectResult({ theory: 25, practical: 20, absent: false }, s, SCHEME, { ...PASS, graceMarks: 2 })).toMatchObject({ passed: true, graced: true });
  });

  it("student result: GPA from grade points, one failed subject fails the exam", () => {
    const setups = [setup("english"), setup("math", 100, 0)];
    const ok = calculateStudentResult({ studentId: "s1", examId: "e1", sectionId: "c10-A", attendance: 95 }, new Map([["english", { theory: 70, practical: 22, absent: false }], ["math", { theory: 81, practical: null, absent: false }]]), setups, SCHEME, PASS);
    expect(ok).toMatchObject({ result: "pass", gpa: 3.8, percentage: 86.5 });
    const fail = calculateStudentResult({ studentId: "s2", examId: "e1", sectionId: "c10-A", attendance: 90 }, new Map([["english", { theory: 70, practical: 22, absent: false }], ["math", { theory: 20, practical: null, absent: false }]]), setups, SCHEME, PASS);
    expect(fail).toMatchObject({ result: "fail", failedSubjects: ["math"], grade: "NG" });
  });

  it("weighted result rescales missing parts", () => {
    expect(calculateWeightedResult([{ weight: 20, percentage: 80 }, { weight: 30, percentage: 90 }, { weight: 40, percentage: null }, { weight: 10, percentage: 70 }])).toEqual({ percentage: 83.3, covered: 60 });
  });

  it("ranks with shared ties and skips; failed students unranked", () => {
    const r = (id: string, gpa: number, percentage: number, result: "pass" | "fail" = "pass") => ({ studentId: id, gpa, percentage, result });
    const ranks = rankStudents([r("a", 4, 95), r("b", 3.8, 90), r("c", 3.8, 90), r("d", 3.6, 85), r("e", 0, 20, "fail")], { by: "gpa", rankFailed: false });
    expect([...ranks.entries()]).toEqual([["a", 1], ["b", 2], ["c", 2], ["d", 4], ["e", null]]);
  });
});

describe("routine", () => {
  const days = ["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"];
  const subjects = ["math", "science", "english", "nepali", "social", "computer"].map((subjectId) => ({ subjectId }));
  const rules = { gapDays: 2, hardSubjects: ["math", "science", "english"] };
  const routine = generateRoutine({ examId: "e2", days, classes: ["c6", "c7", "c8", "c9", "c10"].map((classId) => ({ classId, subjects })), rules, start: "10:00", end: "13:00" });

  it("one paper per class per day, every paper placed, hard subjects apart", () => {
    expect(routine).toHaveLength(30);
    expect(routineClashes(routine, days)).toEqual([]);
    for (const c of ["c6", "c7", "c8", "c9", "c10"]) for (const g of hardGaps(routine, c, days, rules)) expect(g.days).toBeGreaterThanOrEqual(2);
  });

  it("neighbouring classes don't all write the same subject on the first day", () => {
    const first = routine.filter((e) => e.date === days[0]).map((e) => e.subjectId);
    expect(new Set(first).size).toBeGreaterThan(1);
  });

  it("blocks holidays, swaps taken days and warns on close hard subjects", () => {
    const math = routine.find((e) => e.classId === "c8" && e.subjectId === "math");
    expect(math).toBeDefined();
    if (!math) return;
    expect(validateRoutineMove(math, "2026-12-12", routine, days, rules).verdict).toBe("blocked");
    const other = routine.find((e) => e.classId === "c8" && e.id !== math.id);
    const check = validateRoutineMove(math, other?.date ?? "", routine, days, rules);
    expect(check.verdict).toBe("warning");
    expect(check.swapWith ?? check.reason).toBeTruthy();
  });
});

describe("seating", () => {
  const students: SeatStudent[] = [
    ...Array.from({ length: 40 }, (_, i) => ({ id: `a${i}`, classId: "c8", siblingKey: i === 0 ? "fam1" : undefined })),
    ...Array.from({ length: 40 }, (_, i) => ({ id: `b${i}`, classId: "c9", siblingKey: i === 0 ? "fam1" : undefined, specialNeeds: i === 5 })),
  ];
  const rooms = [
    { id: "r2", name: "Room 201", rows: 6, cols: 6, floor: 2 },
    { id: "r1", name: "Room 101", rows: 6, cols: 6, floor: 1 },
    { id: "r3", name: "Room 202", rows: 6, cols: 6, floor: 2 },
  ];
  const rules = { mixClasses: true, gapSeat: false, separateSiblings: true, groundFloorSpecialNeeds: true };

  it("seats everyone with no classmates side by side, siblings apart, special needs downstairs", () => {
    const plan = generateSeating(students, rooms, rules, 7);
    expect(plan.unseated).toEqual([]);
    expect(sameClassNeighbours(plan.seats)).toEqual([]);
    const sib = plan.seats.filter((s) => s.studentId === "a0" || s.studentId === "b0");
    expect(sib[0].roomId).not.toBe(sib[1].roomId);
    expect(plan.seats.find((s) => s.studentId === "b5")?.roomId).toBe("r1");
    expect(generateSeating(students, rooms, rules, 7)).toEqual(plan);
  });

  it("refuses a swap that seats classmates together", () => {
    const plan = generateSeating(students, rooms, rules, 7);
    const s = plan.seats[0];
    const neighbour = plan.seats.find((x) => x.roomId === s.roomId && x.row === s.row && x.col === s.col + 1);
    const sameClassElsewhere = plan.seats.find((x) => x.classId === neighbour?.classId && x.roomId === s.roomId && x.studentId !== neighbour?.studentId);
    expect(validateSeatSwap(plan.seats, s.studentId, sameClassElsewhere?.studentId ?? "").ok).toBe(false);
  });
});

describe("invigilation", () => {
  const teachers: InvigilatorCandidate[] = [
    { id: "t1", name: "Math teacher", subjectIds: ["math"], unavailable: () => false },
    { id: "t2", name: "Science teacher", subjectIds: ["science"], unavailable: () => false },
    { id: "t3", name: "English teacher", subjectIds: ["english"], unavailable: (d) => d === "2026-12-09" },
    { id: "t4", name: "Nepali teacher", subjectIds: ["nepali"], unavailable: () => false },
  ];
  const slots = [
    { date: "2026-12-08", roomId: "r1", subjectIds: ["math"] },
    { date: "2026-12-08", roomId: "r2", subjectIds: ["science"] },
    { date: "2026-12-09", roomId: "r1", subjectIds: ["nepali"] },
    { date: "2026-12-09", roomId: "r2", subjectIds: ["english"] },
  ];

  it("never their own subject, not when unavailable, not twice a day, balanced", () => {
    const duties = assignInvigilators(slots, teachers);
    expect(duties.every((d) => d.teacherId)).toBe(true);
    expect(dutyConflicts(duties, teachers)).toEqual([]);
    const counts = new Map<string, number>();
    for (const d of duties) counts.set(d.teacherId ?? "", (counts.get(d.teacherId ?? "") ?? 0) + 1);
    expect(Math.max(...counts.values())).toBe(1);
  });

  it("suggests free teachers for an open room", () => {
    const duties = assignInvigilators(slots, teachers, (_s, i) => i === 3);
    const open = duties[3];
    const s = suggestInvigilators(open, teachers, duties);
    expect(s.map((x) => x.teacherId)).not.toContain("t3");
    expect(s.length).toBeGreaterThan(0);
  });
});

describe("marks checks", () => {
  it("validates entries against full marks", () => {
    expect(validateEntry({ theory: 80, practical: 20, absent: false }, { theoryFM: 75, practicalFM: 25 })).toEqual(["Theory is above full marks (75)"]);
    expect(validateEntry({ theory: 70, practical: 20, absent: false }, { theoryFM: 75, practicalFM: 25 })).toEqual([]);
  });

  it("flags jumps, typos, above-full and whole classes", () => {
    const setups = new Map([["math", { theoryFM: 100, practicalFM: 0 }], ["science", { theoryFM: 75, practicalFM: 25 }]]);
    const entries = [
      { studentId: "s1", sectionId: "9B", subjectId: "math", theory: 98, practical: null, absent: false },
      { studentId: "s2", sectionId: "9B", subjectId: "math", theory: 98, practical: null, absent: false },
      { studentId: "s3", sectionId: "10A", subjectId: "science", theory: 60, practical: 30, absent: false },
    ];
    const previous = new Map([["s1|math", 41], ["s2|math", 88]]);
    const flags = detectAnomalies({ entries, setups, previous });
    expect(flags.find((f) => f.studentId === "s1")?.type).toBe("sudden-jump");
    expect(flags.find((f) => f.studentId === "s2")).toMatchObject({ type: "possible-typo", suggested: 89 });
    expect(flags.find((f) => f.studentId === "s3")?.type).toBe("above-full-marks");
    const whole = Array.from({ length: 6 }, (_, i) => ({ studentId: `w${i}`, sectionId: "8A", subjectId: "math", theory: 97, practical: null, absent: false }));
    expect(detectAnomalies({ entries: whole, setups, previous: new Map() }).some((f) => f.type === "class-outlier")).toBe(true);
  });
});

describe("paper checks", () => {
  const content: PaperContent = {
    header: { school: "Sunrise Academy", exam: "Second Terminal", classLabel: "Class 10", subject: "Mathematics", fullMarks: 100, passMarks: 35, time: "3 hrs" },
    sections: [
      { id: "A", title: "Group A", marksEach: 1, questions: [{ id: "q1", number: 1, text: "Find the value of x squared minus three x plus two if x equals one", marks: 1, chapterId: "alg", difficulty: "easy", type: "short" }] },
      { id: "B", title: "Group B", marksEach: 2, questions: [{ id: "q2", number: 2, text: "Prove that the sum of interior angles of a triangle is 180 degrees", marks: 3, chapterId: "geo", difficulty: "medium", type: "proof" }, { id: "q3", number: 3, text: "Explain limits", marks: 2, chapterId: "calc", difficulty: "hard", type: "long" }] },
    ],
  };
  it("totals, mismatches, coverage, similarity and out-of-syllabus", () => {
    const res = checkPaper(content, {
      fullMarks: 100,
      time: "3 hrs",
      answerKey: true,
      chapters: [
        { id: "alg", subjectId: "math", grade: 10, name: "Algebra", target: 50 },
        { id: "geo", subjectId: "math", grade: 10, name: "Geometry", target: 50 },
      ],
      pastQuestions: [{ source: "2024 Final Q9", text: "Prove that the sum of the interior angles of any triangle is 180 degrees" }],
    });
    expect(res.total).toBe(6);
    expect(res.items.find((i) => i.id === "total")?.ok).toBe(false);
    expect(res.items.find((i) => i.questionId === "q2")?.label).toBe("Q2 marks mismatch");
    expect(res.similar.map((s) => s.number)).toEqual([2]);
    expect(res.outOfSyllabus.map((s) => s.number)).toEqual([3]);
    expect(res.blueprint.find((b) => b.chapterId === "geo")?.actual).toBe(50);
  });
});
