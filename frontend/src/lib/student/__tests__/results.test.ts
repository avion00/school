/**
 * Student Results selectors on hand-made facts: published only, change against
 * the previous exam (across years), strengths, chapter-wise performance from
 * class tests, practice plan, report cards, next goal and visibility rules.
 */
import { describe, expect, it } from "vitest";

import { ALL_VISIBLE, getChapterPerformance, getExamResult, getNextGoal, getReportCards, getResultsOverview, getSubjectChanges, getSubjectResult, getSubjectStrengths, resultsVisibility, type ResultsFacts } from "@/lib/student/results";
import type { StudentResult, SubjectResult } from "@/types/exam";

const sub = (subjectId: string, percentage: number, grade: string, gradePoint: number, passed = true): SubjectResult => ({ subjectId, theory: percentage, practical: null, total: percentage, full: 100, percentage, grade, gradePoint, passed, absent: false, graced: false });
const result = (examId: string, subjects: SubjectResult[], gpa: number, grade: string, extra: Partial<StudentResult> = {}): StudentResult => ({
  studentId: "me",
  examId,
  sectionId: "c8-A",
  subjects,
  total: subjects.reduce((n, s) => n + s.total, 0),
  full: subjects.length * 100,
  percentage: Math.round((subjects.reduce((n, s) => n + s.percentage, 0) / subjects.length) * 10) / 10,
  gpa,
  grade,
  rank: 5,
  result: "pass",
  failedSubjects: [],
  attendance: 96,
  ...extra,
});

function facts(): ResultsFacts {
  return {
    today: "2026-12-14",
    sessions: [
      { id: "s26", name: "2026–27", current: true },
      { id: "s25", name: "2025–26", current: false },
    ],
    exams: [
      { id: "p3", name: "Final Exam", sessionId: "s25", startDate: "2026-04-05", endDate: "2026-04-16", published: true, routinePublished: true },
      { id: "t1", name: "First Terminal Exam", sessionId: "s26", startDate: "2026-08-02", endDate: "2026-08-14", published: true, routinePublished: true },
      { id: "t2", name: "Second Terminal Exam", sessionId: "s26", startDate: "2027-01-05", endDate: "2027-01-18", published: false, routinePublished: true },
      { id: "fin", name: "Final Exam", sessionId: "s26", startDate: "2027-04-04", endDate: "2027-04-16", published: false, routinePublished: false },
    ],
    results: [
      { examId: "p3", publishedAt: "2026-04-30", result: result("p3", [sub("science", 89, "A", 3.6), sub("math", 69, "B", 2.8), sub("english", 88, "A", 3.6)], 3.33, "B+"), remark: null, reportCard: true, section: { size: 42, percentage: 70, bySubject: { science: 70, math: 66, english: 72 } }, fullMarks: {} },
      { examId: "t1", publishedAt: "2026-08-25", result: result("t1", [sub("science", 98, "A+", 4), sub("math", 64, "B", 2.8), sub("english", 96, "A+", 4)], 3.6, "A"), remark: "Keep it up!", reportCard: true, section: { size: 42, percentage: 72, bySubject: { science: 75, math: 68, english: 74 } }, fullMarks: { math: { theory: 100, practical: 0 } } },
    ],
    subjects: [
      { id: "science", name: "Science", short: "Sci", colorIndex: 2 },
      { id: "math", name: "Math", fullName: "Mathematics", short: "Math", colorIndex: 1 },
      { id: "english", name: "English", short: "Eng", colorIndex: 3 },
    ],
    teachers: { math: "Ms. Kamala Neupane" },
    classTeacher: "Mr. Nabin Shrestha",
    chapters: { math: [{ number: 1, title: "Factorisation" }, { number: 2, title: "Linear equations" }, { number: 3, title: "Geometry" }] },
    classTests: [
      { id: "c3", date: "2026-11-06", subjectId: "math", subject: "Math", topic: "Linear equations test", maxMarks: 20, kind: "weekly", classAvg: 62, marks: 10 },
      { id: "c2", date: "2026-10-15", subjectId: "math", subject: "Math", topic: "Linear equations test", maxMarks: 50, kind: "monthly", classAvg: 66, marks: 30 },
      { id: "c1", date: "2026-09-10", subjectId: "math", subject: "Math", topic: "Factorisation test", maxMarks: 20, kind: "weekly", classAvg: 74, marks: 18 },
      { id: "c0", date: "2026-09-02", subjectId: "science", subject: "Science", topic: "Physics test", maxMarks: 20, kind: "weekly", classAvg: 70, marks: null },
    ],
    upcomingTests: [{ id: "u1", date: "2026-12-17", subjectId: "math", topic: "Geometry test", kind: "weekly" }],
    reportShowRank: true,
  };
}

describe("student results selectors", () => {
  it("overview: latest published result, change across years, exam statuses", () => {
    const o = getResultsOverview(facts(), null);
    expect(o.sessionId).toBe("s26");
    expect(o.latest).toMatchObject({ examId: "t1", gpa: 3.6, grade: "A", change: { value: 0.27, unit: "gpa", against: "last year's Final" } });
    expect(o.trend.map((p) => p.label)).toEqual(["Final 2082", "First Terminal"]);
    expect(o.exams.map((e) => e.status)).toEqual(["published", "coming-soon", "not-started"]);
    // Unpublished exams carry no figures.
    expect(o.exams.slice(1).every((e) => e.gpa === null && e.grade === null)).toBe(true);
    // Only tests with my marks released.
    expect(o.classTests.every((t) => t.marks !== null)).toBe(true);
    // Last year: its own exams only.
    expect(getResultsOverview(facts(), "s25").exams.map((e) => e.id)).toEqual(["p3"]);
  });

  it("strengths and changes", () => {
    const s = getSubjectStrengths(facts())!;
    expect(s.strongest?.name).toBe("Science");
    expect(s.needsPractice?.name).toBe("Mathematics");
    const c = getSubjectChanges(facts(), "t1")!;
    expect(c.top.map((x) => [x.name, x.change])).toEqual([
      ["Science", 9],
      ["English", 8],
      ["Mathematics", -5],
    ]);
  });

  it("exam result: never for an unpublished exam; rows, grade mix, highlights", () => {
    expect(getExamResult(facts(), "t2")).toBeNull();
    expect(getExamResult(facts(), "nope")).toBeNull();
    const d = getExamResult(facts(), "t1")!;
    expect(d.summary).toMatchObject({ gpa: 3.6, rank: 5, of: 42, result: "pass" });
    expect(d.rows.find((r) => r.subjectId === "math")).toMatchObject({ needsPractice: true, theoryFull: 100 });
    expect(d.gradeMix).toEqual([
      { grade: "A+", count: 2 },
      { grade: "B", count: 1 },
    ]);
    expect(d.highlights.map((h) => h.kind)).toEqual(["top", "improved", "focus"]);
    expect(d.highlights[2].text).toBe("Focus next: Mathematics (Linear equations)");
    expect(d.compare?.against).toBe("Final 2082");
  });

  it("subject: timeline, chapters from class tests, practice plan", () => {
    const v = getSubjectResult(facts(), "t1", "math")!;
    expect(v.teacher).toBe("Ms. Kamala Neupane");
    expect(v.classAverage).toBe(68);
    // Exams and one point per month of tests, in date order.
    expect(v.timeline.map((p) => p.label)).toEqual(["Final 2082", "First Terminal", "Test (Sep)", "Test (Oct)", "Test (Nov)"]);
    expect(getChapterPerformance(facts(), "math")).toEqual([
      { title: "Factorisation", number: 1, percentage: 90, tests: 1 },
      { title: "Linear equations", number: 2, percentage: 55, tests: 2 },
    ]);
    // No tests named after a chapter: no chapter card.
    expect(getChapterPerformance(facts(), "science")).toBeNull();
    expect(v.practice.map((p) => p.id)).toEqual(["chapter:math:2", "test:u1"]);
  });

  it("report cards, next goal", () => {
    expect(getReportCards(facts()).map((c) => c.title)).toEqual(["First Terminal Exam 2083", "Final Exam 2082"]);
    expect(getNextGoal(facts())).toMatchObject({ title: "Reach GPA 3.8 in the Second Terminal", bar: { from: 3.33, to: 3.8, value: 3.6 } });
  });

  it("visibility: junior mode and school settings hide figures", () => {
    const base = { junior: false, juniorScores: false, grade: 8, scoresFrom: 1, showRank: true, showClassAverage: true, reportShowRank: true };
    expect(resultsVisibility(base)).toEqual(ALL_VISIBLE);
    expect(resultsVisibility({ ...base, junior: true })).toEqual({ gpa: false, percentage: false, rank: false, classAverage: false });
    expect(resultsVisibility({ ...base, showRank: false }).rank).toBe(false);
    expect(resultsVisibility({ ...base, scoresFrom: 9 })).toMatchObject({ percentage: false, rank: false, classAverage: false, gpa: true });

    const junior = resultsVisibility({ ...base, junior: true });
    const d = getExamResult(facts(), "t1", junior)!;
    expect(d.summary).toMatchObject({ gpa: null, percentage: null, rank: null, of: null, grade: "A" });
    expect(d.compare).toBeNull();
    const v = getSubjectResult(facts(), "t1", "math", junior)!;
    expect(v.classAverage).toBeNull();
    expect(v.timeline).toEqual([]);
    expect(getNextGoal(facts(), junior)?.title).toBe("Move Mathematics up to B+ in the Second Terminal");
    expect(getResultsOverview(facts(), null, junior).latest?.gpa).toBeNull();
  });
});
