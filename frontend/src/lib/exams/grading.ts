/**
 * Grading engine (pure): grade lookup, scheme validation, subject / student
 * results, weighted results across exams and ranking. No React, no stores.
 */
import type { ExamSubjectSetup, GradeBand, GradingScheme, MarksEntry, PassRules, RankingRules, StudentResult, SubjectResult } from "@/types/exam";

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Bands from the lowest to the highest minimum. */
const ascending = (scheme: Pick<GradingScheme, "bands">) => [...scheme.bands].sort((a, b) => a.min - b.min);

/**
 * The band a percentage falls in. A band runs from its `min` up to (not
 * including) the next band's `min`, so 34.5 is below 35 and 89.9 below 90.
 */
export function gradeFor(percentage: number, scheme: Pick<GradingScheme, "bands">): GradeBand {
  const bands = ascending(scheme);
  let hit = bands[0];
  for (const b of bands) if (percentage >= b.min) hit = b;
  return hit;
}

/** The lowest band (NG / "Not Graded"): what a failed subject gets. */
export const lowestBand = (scheme: Pick<GradingScheme, "bands">) => ascending(scheme)[0];

export interface SchemeIssue {
  kind: "gap" | "overlap" | "start" | "end" | "duplicate" | "order";
  message: string;
  grade?: string;
}

/** Continuous 0–100 coverage, no gaps or overlaps, unique names, grade points rising with marks. */
export function validateScheme(scheme: Pick<GradingScheme, "bands" | "type">): SchemeIssue[] {
  const issues: SchemeIssue[] = [];
  const bands = ascending(scheme);
  if (!bands.length) return [{ kind: "start", message: "Add at least one grade." }];
  if (bands[0].min !== 0) issues.push({ kind: "start", message: `The lowest grade must start at 0% (it starts at ${bands[0].min}%).`, grade: bands[0].grade });
  const top = bands[bands.length - 1];
  if (top.max < 100) issues.push({ kind: "end", message: `The highest grade must reach 100% (it stops at ${top.max}%).`, grade: top.grade });
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    if (b.max < b.min) issues.push({ kind: "order", message: `${b.grade}: the max (${b.max}%) is below the min (${b.min}%).`, grade: b.grade });
    const next = bands[i + 1];
    if (!next) continue;
    if (next.min > b.max + 1) issues.push({ kind: "gap", message: `Gap between ${b.grade} (to ${b.max}%) and ${next.grade} (from ${next.min}%).`, grade: next.grade });
    if (next.min <= b.max) issues.push({ kind: "overlap", message: `${b.grade} and ${next.grade} overlap at ${next.min}%.`, grade: next.grade });
    if (scheme.type === "letter-gpa" && next.gradePoint < b.gradePoint) issues.push({ kind: "order", message: `${next.grade} has fewer grade points than ${b.grade}.`, grade: next.grade });
  }
  const names = new Set<string>();
  for (const b of bands) {
    const key = b.grade.trim().toUpperCase();
    if (names.has(key)) issues.push({ kind: "duplicate", message: `"${b.grade}" is used twice.`, grade: b.grade });
    names.add(key);
  }
  return issues;
}

/** One subject: marks → total, %, pass (theory / practical separately), grace, grade. */
export function calculateSubjectResult(entry: Pick<MarksEntry, "theory" | "practical" | "absent"> | undefined, setup: ExamSubjectSetup, scheme: GradingScheme, pass: PassRules): SubjectResult {
  const full = setup.theoryFM + setup.practicalFM;
  const absent = !entry || entry.absent;
  if (absent) {
    const ng = lowestBand(scheme);
    return { subjectId: setup.subjectId, theory: null, practical: null, total: 0, full, percentage: 0, grade: ng.grade, gradePoint: ng.gradePoint, passed: !pass.absentIsFail, absent: true, graced: false };
  }
  const theory = entry.theory ?? 0;
  const practical = setup.practicalFM ? (entry.practical ?? 0) : 0;
  const total = theory + practical;
  const shortTheory = Math.max(0, setup.passTheory - theory);
  const shortPractical = setup.practicalFM ? Math.max(0, setup.passPractical - practical) : 0;
  const shortTotal = Math.max(0, setup.passTheory + (setup.practicalFM ? setup.passPractical : 0) - total);
  const shortfall = pass.separate ? shortTheory + shortPractical : shortTotal;
  const graced = shortfall > 0 && pass.graceMarks > 0 && shortfall <= pass.graceMarks;
  const passed = shortfall === 0 || graced;
  const percentage = full ? round1((total / full) * 100) : 0;
  const band = passed ? gradeFor(percentage, scheme) : lowestBand(scheme);
  return { subjectId: setup.subjectId, theory: entry.theory, practical: setup.practicalFM ? entry.practical : null, total, full, percentage, grade: band.grade, gradePoint: band.gradePoint, passed, absent: false, graced };
}

/** A student's exam: every included subject, total %, GPA (equal credit), grade and pass / fail. */
export function calculateStudentResult(
  input: { studentId: string; examId: string; sectionId: string; attendance: number },
  entries: Map<string, Pick<MarksEntry, "theory" | "practical" | "absent">>,
  setups: ExamSubjectSetup[],
  scheme: GradingScheme,
  pass: PassRules,
): StudentResult {
  const subjects = setups.filter((s) => s.included).map((s) => calculateSubjectResult(entries.get(s.subjectId), s, scheme, pass));
  const total = subjects.reduce((n, s) => n + s.total, 0);
  const full = subjects.reduce((n, s) => n + s.full, 0);
  const percentage = full ? round1((total / full) * 100) : 0;
  const failedSubjects = subjects.filter((s) => !s.passed).map((s) => s.subjectId);
  const failed = pass.failIfAnySubjectFails ? failedSubjects.length > 0 : percentage < (scheme.bands.find((b) => b.gradePoint > 0)?.min ?? 35);
  const gpa = scheme.type === "letter-gpa" && subjects.length ? round2(subjects.reduce((n, s) => n + s.gradePoint, 0) / subjects.length) : null;
  const grade = failed ? lowestBand(scheme).grade : gpa !== null ? gradeForGpa(gpa, scheme) : gradeFor(percentage, scheme).grade;
  return { ...input, subjects, total, full, percentage, gpa, grade, rank: null, result: failed ? "fail" : "pass", failedSubjects };
}

/** Overall letter grade from a GPA (the band whose grade point it reaches). */
export function gradeForGpa(gpa: number, scheme: Pick<GradingScheme, "bands">): string {
  const byPoint = [...scheme.bands].sort((a, b) => a.gradePoint - b.gradePoint);
  let hit = byPoint[0];
  for (const b of byPoint) if (gpa >= b.gradePoint) hit = b;
  return hit.grade;
}

/**
 * Weighted % across exams and class tests. Parts without a result yet are
 * left out and the remaining weights are scaled up, so a mid-year view is fair.
 */
export function calculateWeightedResult(parts: { weight: number; percentage: number | null }[]): { percentage: number; covered: number } {
  const present = parts.filter((p) => p.percentage !== null && p.weight > 0);
  const weight = present.reduce((n, p) => n + p.weight, 0);
  if (!weight) return { percentage: 0, covered: 0 };
  return { percentage: round1(present.reduce((n, p) => n + p.weight * (p.percentage ?? 0), 0) / weight), covered: weight };
}

/**
 * Competition ranking ("1, 2, 2, 4"): equal scores share a rank and the next
 * rank skips. Failed students are unranked unless `rankFailed`.
 */
export function rankStudents<T extends Pick<StudentResult, "studentId" | "gpa" | "percentage" | "result">>(results: T[], rules: Pick<RankingRules, "by" | "rankFailed">): Map<string, number | null> {
  const key = (r: T) => (rules.by === "gpa" && r.gpa !== null ? r.gpa * 1000 + r.percentage / 1000 : r.percentage);
  const ranks = new Map<string, number | null>();
  const eligible = results.filter((r) => rules.rankFailed || r.result === "pass").sort((a, b) => key(b) - key(a));
  let prev: number | null = null;
  let rank = 0;
  eligible.forEach((r, i) => {
    const k = Math.round(key(r) * 1000) / 1000;
    if (k !== prev) rank = i + 1;
    prev = k;
    ranks.set(r.studentId, rank);
  });
  for (const r of results) if (!ranks.has(r.studentId)) ranks.set(r.studentId, null);
  return ranks;
}

/** The NEB-style letter grade scheme (A+ 90–100 … NG 0–34). */
export const NEB_BANDS: GradeBand[] = [
  { grade: "A+", min: 90, max: 100, gradePoint: 4.0, remark: "Outstanding", tone: "grade-a-plus" },
  { grade: "A", min: 80, max: 89, gradePoint: 3.6, remark: "Excellent", tone: "grade-a" },
  { grade: "B+", min: 70, max: 79, gradePoint: 3.2, remark: "Very Good", tone: "grade-b-plus" },
  { grade: "B", min: 60, max: 69, gradePoint: 2.8, remark: "Good", tone: "grade-b" },
  { grade: "C+", min: 50, max: 59, gradePoint: 2.4, remark: "Satisfactory", tone: "grade-c-plus" },
  { grade: "C", min: 40, max: 49, gradePoint: 2.0, remark: "Acceptable", tone: "grade-c" },
  { grade: "D", min: 35, max: 39, gradePoint: 1.6, remark: "Basic", tone: "grade-d" },
  { grade: "NG", min: 0, max: 34, gradePoint: 0, remark: "Not Graded", tone: "grade-ng" },
];

/** Descriptive scheme for the early grades (no GPA). */
export const DESCRIPTIVE_BANDS: GradeBand[] = [
  { grade: "Outstanding", min: 90, max: 100, gradePoint: 4, remark: "Exceeds expectations", tone: "grade-a-plus" },
  { grade: "Very Good", min: 75, max: 89, gradePoint: 3, remark: "Meets all expectations", tone: "grade-a" },
  { grade: "Good", min: 60, max: 74, gradePoint: 2, remark: "Meets most expectations", tone: "grade-b" },
  { grade: "Developing", min: 40, max: 59, gradePoint: 1, remark: "Needs support", tone: "grade-c" },
  { grade: "Beginning", min: 0, max: 39, gradePoint: 0, remark: "Needs close support", tone: "grade-ng" },
];

export const round = { round1, round2 };
