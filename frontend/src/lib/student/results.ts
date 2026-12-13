/**
 * Student Results selectors (pure). They work on `ResultsFacts`, which the
 * student exam service builds from the exam store: published results only,
 * the student's own marks, and section aggregates (never another student's
 * marks). Nothing here grades anything: grades, grade points, GPA, rank and
 * pass come from the grading engine's stored results.
 *
 * `ResultsVisibility` applies the school's settings and junior mode: hidden
 * figures come back as null, so a page can't show them by mistake.
 */
import { bsYearOf as bsYear } from "@/lib/communication/bs";
import { getSubjectHomeworkMarks, isOpenWork } from "@/lib/student/homework";
import type { StudentResult, SubjectRefLite } from "@/types/exam";
import type { MyHomework } from "@/types/homework";

/* ── Facts (built by the service) ─────────────────────────────────────── */

export interface ResultsExamRef {
  id: string;
  name: string;
  sessionId: string;
  startDate: string;
  endDate: string;
  published: boolean;
  routinePublished: boolean;
}

export interface PublishedResult {
  examId: string;
  /** School date the results came out. */
  publishedAt: string;
  /** Withheld results carry no marks. */
  result: StudentResult;
  remark: string | null;
  reportCard: boolean;
  /** My section: size and averages (aggregates only). */
  section: { size: number; percentage: number; bySubject: Record<string, number> } | null;
  fullMarks: Record<string, { theory: number; practical: number }>;
}

export interface ResultsClassTest {
  id: string;
  date: string;
  subjectId: string;
  subject: string;
  topic: string;
  maxMarks: number;
  kind: string;
  classAvg: number | null;
  /** My marks, once the teacher has released them. */
  marks: number | null;
}

export interface ResultsFacts {
  today: string;
  sessions: { id: string; name: string; current: boolean }[];
  exams: ResultsExamRef[];
  /** Published, oldest first. */
  results: PublishedResult[];
  subjects: SubjectRefLite[];
  teachers: Record<string, string>;
  classTeacher: string | null;
  chapters: Record<string, { number: number; title: string }[]>;
  classTests: ResultsClassTest[];
  upcomingTests: { id: string; date: string; subjectId: string; topic: string; kind: string }[];
  /** The school's report card setting (rank printed or not). */
  reportShowRank: boolean;
}

/* ── Visibility ───────────────────────────────────────────────────────── */

export interface ResultsVisibility {
  gpa: boolean;
  percentage: boolean;
  rank: boolean;
  classAverage: boolean;
}

/**
 * Junior mode: grades and remarks (percentages only when the school allows),
 * no GPA, rank or class averages. Below `scoresFrom`: no percentages, rank or
 * averages. Rank also needs the school's two rank settings.
 */
export function resultsVisibility(i: { junior: boolean; juniorScores: boolean; grade: number; scoresFrom: number; showRank: boolean; showClassAverage: boolean; reportShowRank: boolean }): ResultsVisibility {
  const percentage = (!i.junior || i.juniorScores) && i.grade >= i.scoresFrom;
  return { gpa: !i.junior, percentage, rank: percentage && !i.junior && i.showRank && i.reportShowRank, classAverage: percentage && !i.junior && i.showClassAverage };
}

export const ALL_VISIBLE: ResultsVisibility = { gpa: true, percentage: true, rank: true, classAverage: true };

/* ── Helpers ──────────────────────────────────────────────────────────── */

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** "First Terminal Exam 2083" (the exam's Bikram Sambat year). */
export const examTitle = (e: Pick<ResultsExamRef, "name" | "startDate">) => `${e.name} ${bsYear(e.startDate)}`;
/** "First Terminal", "Final 2082" for an earlier session. */
export const examShort = (e: Pick<ResultsExamRef, "name" | "startDate" | "sessionId">, sessionId?: string) => {
  const base = e.name.replace(/ Exam$/, "");
  return sessionId && e.sessionId !== sessionId ? `${base} ${bsYear(e.startDate)}` : base;
};

const subjectOf = (f: ResultsFacts, id: string) => f.subjects.find((x) => x.id === id);
export const subjectName = (f: ResultsFacts, id: string) => {
  const s = subjectOf(f, id);
  return s?.fullName ?? s?.name ?? id;
};
const examOf = (f: ResultsFacts, id: string) => f.exams.find((e) => e.id === id) ?? null;
const usable = (r: PublishedResult) => r.result.result !== "withheld";
const currentSession = (f: ResultsFacts) => f.sessions.find((s) => s.current)?.id ?? f.sessions[0]?.id ?? "";

/** The published result before this one (any session), skipping withheld ones. */
function previousOf(f: ResultsFacts, examId: string): PublishedResult | null {
  const i = f.results.findIndex((r) => r.examId === examId);
  for (let k = i - 1; k >= 0; k--) if (usable(f.results[k])) return f.results[k];
  return null;
}

/** Below this a subject "needs practice" (also any subject not passed). */
export const PRACTICE_BELOW = 70;

/** A grade's token colour (A+ … NG), for charts. */
export const gradeColor = (g: string) => `hsl(var(--color-grade-${g.toLowerCase().replace("+", "-plus")}))`;

/** Bar colour by score: strong, fine, or to practise (the number is always in the text too). */
export const scoreFill = (pct: number) => (pct >= 80 ? "bg-primary" : pct >= PRACTICE_BELOW ? "bg-primary/60" : "bg-warning");

/* ── Overview ─────────────────────────────────────────────────────────── */

export type ExamStatus = "published" | "coming-soon" | "not-started";

export interface ResultsOverview {
  sessionId: string;
  sessions: { id: string; name: string; current: boolean }[];
  latest: {
    examId: string;
    title: string;
    gpa: number | null;
    grade: string;
    percentage: number | null;
    withheld: boolean;
    change: { value: number; unit: "gpa" | "%"; against: string } | null;
    publishedAt: string;
    reportCard: boolean;
  } | null;
  /** GPA (or %) across published exams, oldest first (up to 4). */
  trend: { label: string; value: number }[];
  trendUnit: "gpa" | "%";
  exams: { id: string; name: string; startDate: string; endDate: string; status: ExamStatus; gpa: number | null; grade: string | null; withheld: boolean }[];
  classTests: ResultsClassTest[];
}

export function getResultsOverview(f: ResultsFacts, sessionId: string | null | undefined, vis: ResultsVisibility = ALL_VISIBLE): ResultsOverview {
  const sid = sessionId && f.sessions.some((s) => s.id === sessionId) ? sessionId : currentSession(f);
  const inSession = f.exams.filter((e) => e.sessionId === sid);
  const published = f.results.filter((r) => examOf(f, r.examId)?.sessionId === sid);
  const last = published[published.length - 1] ?? null;
  const lastExam = last ? examOf(f, last.examId) : null;
  const prev = last ? previousOf(f, last.examId) : null;
  const prevExam = prev ? examOf(f, prev.examId) : null;
  const unit: "gpa" | "%" = vis.gpa && last?.result.gpa != null ? "gpa" : "%";
  let change: NonNullable<ResultsOverview["latest"]>["change"] = null;
  if (last && prev && usable(last) && prevExam) {
    const against = prevExam.sessionId !== sid ? `last year's ${prevExam.name.replace(/ Exam$/, "")}` : prevExam.name.replace(/ Exam$/, "");
    if (unit === "gpa" && last.result.gpa !== null && prev.result.gpa !== null) change = { value: round2(last.result.gpa - prev.result.gpa), unit, against };
    else if (vis.percentage) change = { value: round1(last.result.percentage - prev.result.percentage), unit: "%", against };
  }
  const upTo = last ? f.results.slice(0, f.results.indexOf(last) + 1) : [];
  const trend = (unit === "gpa" || vis.percentage)
    ? upTo
        .filter(usable)
        .slice(-4)
        .map((r) => {
          const e = examOf(f, r.examId)!;
          return { label: examShort(e, sid), value: unit === "gpa" ? (r.result.gpa ?? 0) : r.result.percentage };
        })
    : [];
  return {
    sessionId: sid,
    sessions: f.sessions,
    latest:
      last && lastExam
        ? {
            examId: last.examId,
            title: examTitle(lastExam),
            gpa: vis.gpa && usable(last) ? last.result.gpa : null,
            grade: last.result.grade,
            percentage: vis.percentage && usable(last) ? last.result.percentage : null,
            withheld: !usable(last),
            change,
            publishedAt: last.publishedAt,
            reportCard: last.reportCard,
          }
        : null,
    trend,
    trendUnit: unit,
    exams: inSession.map((e) => {
      const r = f.results.find((x) => x.examId === e.id);
      const status: ExamStatus = e.published && r ? "published" : e.endDate < f.today || e.routinePublished ? "coming-soon" : "not-started";
      return {
        id: e.id,
        name: e.name,
        startDate: e.startDate,
        endDate: e.endDate,
        status,
        gpa: r && usable(r) && vis.gpa ? r.result.gpa : null,
        grade: r && usable(r) ? r.result.grade : null,
        withheld: !!r && !usable(r),
      };
    }),
    classTests: f.classTests.filter((t) => t.marks !== null).slice(0, 3),
  };
}

/* ── Subject strengths and changes ────────────────────────────────────── */

export interface SubjectStrength {
  subjectId: string;
  name: string;
  colorIndex: number;
  percentage: number;
  grade: string;
  passed: boolean;
}

/** The latest usable result, or one exam's. */
function resultFor(f: ResultsFacts, examId?: string | null): PublishedResult | null {
  if (examId) {
    const r = f.results.find((x) => x.examId === examId);
    return r && usable(r) ? r : null;
  }
  return [...f.results].reverse().find(usable) ?? null;
}

export function getSubjectStrengths(f: ResultsFacts, examId?: string | null): { examId: string; rows: SubjectStrength[]; strongest: SubjectStrength | null; needsPractice: SubjectStrength | null } | null {
  const r = resultFor(f, examId);
  if (!r) return null;
  const rows = r.result.subjects
    .filter((x) => !x.absent)
    .map((x) => ({ subjectId: x.subjectId, name: subjectName(f, x.subjectId), colorIndex: subjectOf(f, x.subjectId)?.colorIndex ?? 10, percentage: x.percentage, grade: x.grade, passed: x.passed }))
    .sort((a, b) => b.percentage - a.percentage || a.name.localeCompare(b.name));
  const lowest = rows[rows.length - 1] ?? null;
  return {
    examId: r.examId,
    rows,
    strongest: rows[0] ?? null,
    needsPractice: lowest && rows.length > 1 && (lowest.percentage < PRACTICE_BELOW || !lowest.passed) ? lowest : null,
  };
}

export interface SubjectChange {
  subjectId: string;
  name: string;
  now: number;
  before: number;
  change: number;
}

/** Per subject % change against the previous published exam; `top` = biggest two rises and biggest fall. */
export function getSubjectChanges(f: ResultsFacts, examId?: string | null): { against: string; all: SubjectChange[]; top: SubjectChange[] } | null {
  const r = resultFor(f, examId);
  const prev = r ? previousOf(f, r.examId) : null;
  if (!r || !prev) return null;
  const e = examOf(f, prev.examId);
  const all = r.result.subjects
    .map((x) => {
      const p = prev.result.subjects.find((y) => y.subjectId === x.subjectId);
      return p && !p.absent && !x.absent ? { subjectId: x.subjectId, name: subjectName(f, x.subjectId), now: x.percentage, before: p.percentage, change: round1(x.percentage - p.percentage) } : null;
    })
    .filter((x): x is SubjectChange => !!x);
  const ups = all.filter((x) => x.change > 0).sort((a, b) => b.change - a.change).slice(0, 2);
  const down = all.filter((x) => x.change < 0).sort((a, b) => a.change - b.change).slice(0, 1);
  const top = [...ups, ...down];
  return { against: e ? examShort(e, examOf(f, r.examId)?.sessionId) : "the last exam", all, top: top.length ? top : all.slice(0, 3) };
}

/* ── One exam ─────────────────────────────────────────────────────────── */

export interface ExamSubjectRow {
  subjectId: string;
  name: string;
  colorIndex: number;
  theory: number | null;
  theoryFull: number | null;
  practical: number | null;
  practicalFull: number | null;
  total: number;
  full: number;
  percentage: number;
  grade: string;
  gradePoint: number;
  passed: boolean;
  absent: boolean;
  needsPractice: boolean;
}

export interface ExamResultView {
  examId: string;
  title: string;
  name: string;
  startDate: string;
  endDate: string;
  publishedAt: string;
  withheld: boolean;
  summary: { gpa: number | null; grade: string; percentage: number | null; rank: number | null; of: number | null; result: "pass" | "re-exam" | "withheld"; reExam: string[] };
  rows: ExamSubjectRow[];
  gradeMix: { grade: string; count: number }[];
  highlights: { kind: "top" | "improved" | "focus"; text: string }[];
  compare: { against: string; rows: { subjectId: string; name: string; now: number; before: number }[] } | null;
  remark: string | null;
  reportCard: boolean;
}

/** Grade order for the mix (best first), from the grades present. */
const GRADE_ORDER = ["A+", "A", "B+", "B", "C+", "C", "D", "NG"];

export function getExamResult(f: ResultsFacts, examId: string, vis: ResultsVisibility = ALL_VISIBLE): ExamResultView | null {
  const r = f.results.find((x) => x.examId === examId);
  const e = examOf(f, examId);
  if (!r || !e || !e.published) return null;
  const withheld = !usable(r);
  const strengths = withheld ? null : getSubjectStrengths(f, examId);
  const practice = strengths?.needsPractice?.subjectId ?? null;
  const rows: ExamSubjectRow[] = withheld
    ? []
    : r.result.subjects.map((x) => {
        const fm = r.fullMarks[x.subjectId];
        return {
          subjectId: x.subjectId,
          name: subjectName(f, x.subjectId),
          colorIndex: subjectOf(f, x.subjectId)?.colorIndex ?? 10,
          theory: x.theory,
          theoryFull: fm?.theory ?? null,
          practical: x.practical,
          practicalFull: fm?.practical || null,
          total: x.total,
          full: x.full,
          percentage: x.percentage,
          grade: x.grade,
          gradePoint: x.gradePoint,
          passed: x.passed,
          absent: x.absent,
          needsPractice: x.subjectId === practice || (!x.passed && !x.absent),
        };
      });
  const counts = new Map<string, number>();
  for (const x of rows) if (!x.absent) counts.set(x.grade, (counts.get(x.grade) ?? 0) + 1);
  const order = (g: string) => (GRADE_ORDER.includes(g) ? GRADE_ORDER.indexOf(g) : GRADE_ORDER.length);
  const gradeMix = [...counts.entries()].map(([grade, count]) => ({ grade, count })).sort((a, b) => order(a.grade) - order(b.grade));

  const changes = withheld ? null : getSubjectChanges(f, examId);
  const highlights: ExamResultView["highlights"] = [];
  if (strengths?.strongest) highlights.push({ kind: "top", text: vis.percentage ? `Top score: ${strengths.strongest.name} (${Math.round(strengths.strongest.percentage)})` : `Best grade: ${strengths.strongest.name} (${strengths.strongest.grade})` });
  const improved = changes?.all.filter((c) => c.change > 0).sort((a, b) => b.change - a.change)[0];
  if (improved) highlights.push({ kind: "improved", text: vis.percentage ? `Most improved: ${improved.name} +${Math.round(improved.change)}%` : `Most improved: ${improved.name}` });
  if (strengths?.needsPractice) {
    const weak = getChapterPerformance(f, strengths.needsPractice.subjectId)?.sort((a, b) => a.percentage - b.percentage)[0];
    highlights.push({ kind: "focus", text: `Focus next: ${strengths.needsPractice.name}${weak ? ` (${weak.title})` : ""}` });
  }

  const prev = withheld ? null : previousOf(f, examId);
  const prevExam = prev ? examOf(f, prev.examId) : null;
  const compare =
    prev && prevExam && vis.percentage
      ? {
          against: examShort(prevExam, e.sessionId),
          rows: rows
            .map((x) => {
              const p = prev.result.subjects.find((y) => y.subjectId === x.subjectId);
              return p && !p.absent && !x.absent ? { subjectId: x.subjectId, name: x.name, now: Math.round(x.percentage), before: Math.round(p.percentage) } : null;
            })
            .filter((x): x is NonNullable<typeof x> => !!x),
        }
      : null;

  return {
    examId,
    title: examTitle(e),
    name: e.name,
    startDate: e.startDate,
    endDate: e.endDate,
    publishedAt: r.publishedAt,
    withheld,
    summary: {
      gpa: vis.gpa && !withheld ? r.result.gpa : null,
      grade: r.result.grade,
      percentage: vis.percentage && !withheld ? r.result.percentage : null,
      rank: vis.rank && !withheld ? r.result.rank : null,
      of: vis.rank && !withheld && r.result.rank !== null ? (r.section?.size ?? null) : null,
      result: withheld ? "withheld" : r.result.result === "pass" ? "pass" : "re-exam",
      reExam: r.result.failedSubjects.map((id) => subjectName(f, id)),
    },
    rows,
    gradeMix,
    highlights,
    compare: compare && compare.rows.length ? compare : null,
    remark: r.remark,
    reportCard: r.reportCard && !withheld,
  };
}

/* ── One subject ──────────────────────────────────────────────────────── */

/** Chapter-wise % from my class tests whose topic names a syllabus chapter; null when none do. */
export function getChapterPerformance(f: ResultsFacts, subjectId: string): { title: string; number: number; percentage: number; tests: number }[] | null {
  const chapters = f.chapters[subjectId] ?? [];
  const out: { title: string; number: number; percentage: number; tests: number }[] = [];
  for (const c of chapters) {
    const key = c.title.toLowerCase();
    const tests = f.classTests.filter((t) => t.subjectId === subjectId && t.marks !== null && t.topic.toLowerCase().startsWith(key));
    if (!tests.length) continue;
    out.push({ title: c.title, number: c.number, percentage: Math.round(tests.reduce((n, t) => n + (t.marks! / t.maxMarks) * 100, 0) / tests.length), tests: tests.length });
  }
  return out.length ? out.sort((a, b) => a.number - b.number) : null;
}

export interface PracticePlanItem {
  id: string;
  title: string;
  detail: string | null;
  /** School date the task is for. */
  due: string;
  to: string | null;
}

export interface SubjectResultView {
  examId: string;
  examTitle: string;
  examName: string;
  subjectId: string;
  name: string;
  colorIndex: number;
  teacher: string | null;
  row: ExamSubjectRow;
  classAverage: number | null;
  /** Exams and class tests in date order (my % and the class average). */
  timeline: { id: string; label: string; date: string; kind: "exam" | "test"; you: number; average: number | null; current: boolean }[];
  chapters: { title: string; number: number; percentage: number; tests: number }[] | null;
  classTests: ResultsClassTest[];
  homework: { total: number; submitted: number; average: number | null; points: { id: string; label: string; title: string; value: number }[] } | null;
  practice: PracticePlanItem[];
}

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function getSubjectResult(f: ResultsFacts, examId: string, subjectId: string, vis: ResultsVisibility = ALL_VISIBLE, homework?: MyHomework[] | null): SubjectResultView | null {
  const exam = getExamResult(f, examId, vis);
  const row = exam?.rows.find((x) => x.subjectId === subjectId);
  const e = examOf(f, examId);
  if (!exam || !row || !e) return null;
  const r = f.results.find((x) => x.examId === examId)!;
  const avg = vis.classAverage ? (r.section?.bySubject[subjectId] ?? null) : null;

  const timeline: SubjectResultView["timeline"] = [];
  if (vis.percentage) {
    for (const x of f.results.filter(usable)) {
      const xe = examOf(f, x.examId);
      const s = x.result.subjects.find((y) => y.subjectId === subjectId);
      if (!xe || !s || s.absent) continue;
      timeline.push({ id: x.examId, label: examShort(xe, e.sessionId), date: xe.endDate, kind: "exam", you: Math.round(s.percentage), average: vis.classAverage ? (x.section?.bySubject[subjectId] ?? null) : null, current: x.examId === examId });
    }
    // Class tests: one point per month (the mean), so each label is unique ("Tests (Sep)").
    const byMonth = new Map<string, ResultsClassTest[]>();
    for (const t of f.classTests.filter((t) => t.subjectId === subjectId && t.marks !== null)) byMonth.set(t.date.slice(0, 7), [...(byMonth.get(t.date.slice(0, 7)) ?? []), t]);
    for (const [month, tests] of byMonth) {
      const mean = (xs: number[]) => Math.round(xs.reduce((n, x) => n + x, 0) / xs.length);
      const avgs = tests.filter((t) => t.classAvg !== null).map((t) => t.classAvg as number);
      timeline.push({
        id: `tests-${month}`,
        label: `${tests.length > 1 ? "Tests" : "Test"} (${MONTH[Number(month.slice(5, 7)) - 1]})`,
        date: [...tests].sort((a, b) => b.date.localeCompare(a.date))[0].date,
        kind: "test",
        you: mean(tests.map((t) => (t.marks! / t.maxMarks) * 100)),
        average: vis.classAverage && avgs.length ? mean(avgs) : null,
        current: false,
      });
    }
    timeline.sort((a, b) => a.date.localeCompare(b.date));
  }

  const chapters = vis.percentage ? getChapterPerformance(f, subjectId) : null;
  const tests = f.classTests.filter((t) => t.subjectId === subjectId && t.marks !== null);

  let hw: SubjectResultView["homework"] = null;
  if (homework) {
    const mine = homework.filter((x) => x.subject.id === subjectId && x.homework.dueAt.slice(0, 10) <= f.today);
    const handed = mine.filter((x) => x.submission && (x.submission.status === "submitted" || x.submission.status === "late" || x.submission.status === "checked"));
    const marks = getSubjectHomeworkMarks(homework, subjectId);
    if (mine.length) hw = { total: mine.length, submitted: handed.length, average: marks.average, points: marks.points };
  }

  // Practice plan: the weakest chapters, the next homework, the next test.
  const practice: PracticePlanItem[] = [];
  for (const c of (chapters ?? []).filter((c) => c.percentage < 60).sort((a, b) => a.percentage - b.percentage).slice(0, 2))
    practice.push({ id: `chapter:${subjectId}:${c.number}`, title: `Practise Chapter ${c.number}: ${c.title}`, detail: vis.percentage ? `${c.percentage}% in class tests` : null, due: f.today, to: `/student/search?q=${encodeURIComponent(c.title)}` });
  const next = (homework ?? []).filter((x) => x.subject.id === subjectId && isOpenWork(x)).sort((a, b) => a.homework.dueAt.localeCompare(b.homework.dueAt))[0];
  if (next) practice.push({ id: `homework:${next.homework.id}`, title: next.homework.title, detail: "Homework", due: next.homework.dueAt.slice(0, 10), to: `/student/homework/${next.homework.id}` });
  const test = f.upcomingTests.find((t) => t.subjectId === subjectId);
  if (test) practice.push({ id: `test:${test.id}`, title: `${test.kind === "monthly" ? "Monthly" : "Weekly"} test: ${test.topic.replace(/ test$/i, "")}`, detail: "Revise for it", due: test.date, to: null });

  return {
    examId,
    examTitle: exam.title,
    examName: exam.name,
    subjectId,
    name: row.name,
    colorIndex: row.colorIndex,
    teacher: f.teachers[subjectId] ?? null,
    row,
    classAverage: avg,
    timeline,
    chapters,
    classTests: tests,
    homework: hw,
    practice,
  };
}

/* ── Report cards and goal ────────────────────────────────────────────── */

export function getReportCards(f: ResultsFacts, vis: ResultsVisibility = ALL_VISIBLE): { examId: string; title: string; gpa: number | null; grade: string; publishedAt: string }[] {
  return f.results
    .filter((r) => r.reportCard && usable(r))
    .map((r) => {
      const e = examOf(f, r.examId)!;
      return { examId: r.examId, title: examTitle(e), gpa: vis.gpa ? r.result.gpa : null, grade: r.result.grade, publishedAt: r.publishedAt };
    })
    .reverse();
}

export interface NextGoal {
  title: string;
  /** Where the bar starts and ends, and where I am (GPA). Null for a goal without a bar. */
  bar: { from: number; to: number; value: number } | null;
  examName: string | null;
  subjectId: string | null;
}

/** A small next step: +0.2 GPA (max 4.0) in the next exam; without GPA, a grade up in the subject to practise. */
export function getNextGoal(f: ResultsFacts, vis: ResultsVisibility = ALL_VISIBLE): NextGoal | null {
  const last = [...f.results].reverse().find(usable);
  if (!last) return null;
  const e = examOf(f, last.examId);
  const next = f.exams.find((x) => x.sessionId === e?.sessionId && !x.published && x.startDate > (e?.endDate ?? f.today)) ?? null;
  const nextName = next ? next.name.replace(/ Exam$/, "") : null;
  const strengths = getSubjectStrengths(f, last.examId);
  if (vis.gpa && last.result.gpa !== null) {
    if (last.result.gpa >= 3.95) return { title: `Keep your GPA at 4.0${nextName ? ` in the ${nextName}` : ""}`, bar: null, examName: nextName, subjectId: null };
    const target = Math.min(4, round1(last.result.gpa + 0.2));
    const prev = previousOf(f, last.examId)?.result.gpa ?? null;
    const from = prev !== null && prev < last.result.gpa ? prev : round1(Math.max(0, last.result.gpa - 0.2));
    return { title: `Reach GPA ${target.toFixed(1)}${nextName ? ` in the ${nextName}` : ""}`, bar: { from, to: target, value: last.result.gpa }, examName: nextName, subjectId: strengths?.needsPractice?.subjectId ?? null };
  }
  const weak = strengths?.needsPractice;
  if (!weak) return { title: `Keep up your grades${nextName ? ` in the ${nextName}` : ""}`, bar: null, examName: nextName, subjectId: null };
  const up = GRADE_ORDER[Math.max(0, GRADE_ORDER.indexOf(weak.grade) - 1)];
  return { title: `Move ${weak.name} up to ${up}${nextName ? ` in the ${nextName}` : ""}`, bar: null, examName: nextName, subjectId: weak.subjectId };
}
