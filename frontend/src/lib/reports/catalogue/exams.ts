/** Exam reports, from the exam store's own results (approved marks, grading rules). */
import { formatCount, formatPercent } from "@/lib/format";
import { averageOf, numbersOf, percent } from "@/lib/reports/aggregate";
import { reportPath } from "@/lib/reports/filters";
import type { ResultRow } from "@/types/exam";
import type { FilterDef, FilterValues, ReportDefinition, ReportRow, ReportStat } from "@/types/reports";

import { CAN, classAndSection, classFilter, col, examFacts, examFilter, inScope, oneSection, studentsById } from "./shared";

const SIGN = ["Class Teacher", "Exam Coordinator", "Principal"];
const SOURCE = "Approved exam marks";

const showFilter: FilterDef = {
  key: "show",
  kind: "select",
  label: "Show",
  required: true,
  options: [
    { value: "both", label: "Marks & Grades" },
    { value: "marks", label: "Marks only" },
    { value: "grades", label: "Grades only" },
  ],
};

const examName = (id: string) => examFacts().exam(id)?.name ?? "Exam";

/** Results of the students in scope, by section and rank. */
function resultsIn(examId: string, f: FilterValues): ResultRow[] {
  const exam = examFacts();
  if (!exam.exam(examId)) return [];
  return exam
    .results(examId)
    .filter((r) => inScope({ classId: r.sectionId.split("-")[0], sectionId: r.sectionId }, f))
    .sort((a, b) => a.sectionId.localeCompare(b.sectionId, "en", { numeric: true }) || (a.rank ?? 9999) - (b.rank ?? 9999) || b.percentage - a.percentage);
}

const RESULT_LABEL = { pass: "Pass", fail: "Re-exam", withheld: "Withheld" } as const;
const resultTone = (r: ResultRow["result"]) => (r === "pass" ? ("success" as const) : r === "fail" ? ("danger" as const) : ("warning" as const));

const examResultLink = (r: ResultRow, examId: string) => {
  const s = studentsById().get(r.studentId);
  return s?.hasProfile ? `/students/${r.studentId}?tab=results` : `/exams/${examId}/results?section=${r.sectionId}`;
};

/** Students, passed, GPA, highest, re-exam. */
function resultSummary(rows: ReportRow[]): ReportStat[] {
  const passed = rows.filter((r) => r.cells.result === "Pass").length;
  const re = rows.filter((r) => r.cells.result === "Re-exam").length;
  const gpa = averageOf(numbersOf(rows, "gpa"), 2);
  const best = [...rows].filter((r) => r.cells.result === "Pass").sort((a, b) => Number(b.cells.percent) - Number(a.cells.percent))[0];
  return [
    { label: "Students", value: formatCount(rows.length) },
    { label: "Passed", value: `${formatCount(passed)} (${formatPercent(percent(passed, rows.length))})`, tone: "success" },
    { label: "Average GPA", value: gpa === null ? "—" : gpa.toFixed(2) },
    { label: "Highest", value: best ? formatPercent(Number(best.cells.percent)) : "—", hint: best ? String(best.cells.name) : undefined, to: best?.to },
    { label: "Needs re-exam", value: formatCount(re), tone: re ? "danger" : undefined },
  ];
}

const resultCells = (r: ResultRow) => ({
  total: r.total,
  percent: r.percentage,
  gpa: r.gpa,
  grade: r.grade,
  rank: r.rank,
  result: RESULT_LABEL[r.result],
});

const resultColumns = [
  col("total", "Total", "number", "avg"),
  col("percent", "%", "percent", "avg"),
  col("gpa", "GPA", "decimal", "avg"),
  col("grade", "Grade"),
  col("rank", "Rank", "number"),
  col("result", "Result", "status"),
];

/** "2 students need re-exam in Mathematics; class average up 4% from last term." */
function resultInsight(f: FilterValues): string | null {
  const exam = examFacts();
  const results = resultsIn(f.exam, f);
  if (!results.length) return null;
  const failures = new Map<string, number>();
  for (const r of results) for (const id of r.failedSubjects) failures.set(id, (failures.get(id) ?? 0) + 1);
  const worst = [...failures.entries()].sort((a, b) => b[1] - a[1])[0];
  const now = averageOf(results.map((r) => r.percentage)) ?? 0;
  const before = averageOf(
    results.flatMap((r) => r.subjects.map((s) => exam.previousPercent(r.studentId, s.subjectId)).filter((v): v is number => v !== null)),
  );
  const first = worst
    ? `${worst[1]} ${worst[1] === 1 ? "student needs" : "students need"} a re-exam in ${exam.subjects.find((s) => s.id === worst[0])?.name ?? worst[0]}`
    : "No one needs a re-exam";
  if (before === null) return `${first}.`;
  const diff = Math.round((now - before) * 10) / 10;
  return `${first}; average ${diff >= 0 ? "up" : "down"} ${Math.abs(diff)}% from last session's final.`;
}

export const examReports: ReportDefinition[] = [
  {
    id: "mark-ledger",
    name: "Mark Ledger",
    description: "All students' marks by subject with total, GPA and rank.",
    occasion: "term-end",
    area: "exams",
    icon: "ledger",
    permissions: CAN.exams,
    filters: [...oneSection(), examFilter, showFilter],
    layout: "landscape",
    source: SOURCE,
    keywords: ["ledger", "mark ledger", "marks", "tabulation", "all marks"],
    title: (f) => `Mark Ledger — ${examName(f.exam)}`,
    columns: (f) => [
      col("roll", "Roll", "number"),
      col("name", "Student Name", "text", "label"),
      ...examFacts().subjects.map((s) => (f.show === "grades" ? col(s.id, s.name) : col(s.id, s.name, "number", "avg"))),
      ...resultColumns.filter((c) => f.show !== "marks" || c.key !== "grade"),
    ],
    run: (f) => {
      const exam = examFacts();
      return resultsIn(f.exam, f).map((r) => {
        const cells: ReportRow["cells"] = { roll: r.roll, name: r.name, ...resultCells(r) };
        const tones: ReportRow["tones"] = { result: resultTone(r.result) };
        for (const subject of exam.subjects) {
          const x = r.subjects.find((s) => s.subjectId === subject.id);
          cells[subject.id] = !x ? null : x.absent ? "Ab" : f.show === "grades" ? x.grade : x.total;
          if (x && !x.passed) tones[subject.id] = "danger";
        }
        return { id: r.studentId, to: examResultLink(r, f.exam), cells, tones, flagged: r.result === "fail" };
      }).sort((a, b) => Number(a.cells.roll) - Number(b.cells.roll));
    },
    summary: resultSummary,
    insight: (_rows, f) => resultInsight(f),
    signatures: SIGN,
  },
  {
    id: "class-result-sheet",
    name: "Class Result Sheet",
    description: "Pass or fail, grade and rank for one class.",
    occasion: "term-end",
    area: "exams",
    icon: "trophy",
    permissions: CAN.exams,
    filters: [...oneSection(), examFilter],
    layout: "portrait",
    source: SOURCE,
    keywords: ["result sheet", "results", "rank list", "class result", "pass fail"],
    title: (f) => `Result Sheet — ${examName(f.exam)}`,
    columns: () => [col("roll", "Roll", "number"), col("name", "Student Name", "text", "label"), ...resultColumns],
    run: (f) =>
      resultsIn(f.exam, f).map((r) => ({
        id: r.studentId,
        to: examResultLink(r, f.exam),
        flagged: r.result === "fail",
        tones: { result: resultTone(r.result) },
        cells: { roll: r.roll, name: r.name, ...resultCells(r) },
      })),
    summary: resultSummary,
    insight: (_rows, f) => resultInsight(f),
    signatures: SIGN,
  },
  {
    id: "subject-analysis",
    name: "Subject Analysis",
    description: "Average, highest and lowest by subject.",
    occasion: "term-end",
    area: "exams",
    icon: "chart",
    permissions: CAN.exams,
    filters: [examFilter, ...classAndSection()],
    layout: "portrait",
    source: SOURCE,
    keywords: ["subject analysis", "subject average", "weak subject", "lowest subject"],
    title: (f) => `Subject Analysis — ${examName(f.exam)}`,
    columns: () => [
      col("subject", "Subject", "text", "label"),
      col("average", "Average %", "percent", "avg"),
      col("highest", "Highest %", "percent"),
      col("lowest", "Lowest %", "percent"),
      col("passed", "Passed", "number", "sum", true),
      col("failed", "Need re-exam", "number", "sum"),
      col("passRate", "Pass %", "percent", "avg"),
    ],
    run: (f) => {
      const results = resultsIn(f.exam, f);
      return examFacts().subjects.flatMap((subject) => {
        const marks = results.flatMap((r) => r.subjects.filter((s) => s.subjectId === subject.id && !s.absent));
        if (!marks.length) return [];
        const scores = marks.map((m) => m.percentage);
        const passed = marks.filter((m) => m.passed).length;
        return [{
          id: subject.id,
          to: reportPath("mark-ledger", { exam: f.exam, ...(f.classId !== "all" ? { classId: f.classId } : {}) }),
          cells: { subject: subject.name, average: averageOf(scores), highest: Math.max(...scores), lowest: Math.min(...scores), passed, failed: marks.length - passed, passRate: percent(passed, marks.length) },
        }];
      });
    },
    summary: (rows) => {
      const sorted = [...rows].sort((a, b) => Number(b.cells.average) - Number(a.cells.average));
      const best = sorted[0];
      const weak = sorted.at(-1);
      return [
        { label: "Subjects", value: String(rows.length) },
        { label: "Strongest", value: best ? String(best.cells.subject) : "—", hint: best ? formatPercent(Number(best.cells.average)) : undefined, tone: "success" },
        { label: "Needs attention", value: weak ? String(weak.cells.subject) : "—", hint: weak ? formatPercent(Number(weak.cells.average)) : undefined, tone: "warning" },
        { label: "Average", value: formatPercent(averageOf(numbersOf(rows, "average")) ?? 0) },
      ];
    },
    chart: (rows) => ({ kind: "bars", title: "Average by subject", unit: "percent", points: rows.map((r) => ({ label: String(r.cells.subject), value: Number(r.cells.average) })) }),
    signatures: ["Exam Coordinator", "Principal"],
  },
  {
    id: "toppers-reexam",
    name: "Toppers & Re-exam List",
    description: "Top students, and students who need a re-exam.",
    occasion: "term-end",
    area: "exams",
    icon: "star",
    permissions: CAN.exams,
    filters: [examFilter, classFilter()],
    layout: "portrait",
    source: SOURCE,
    keywords: ["toppers", "failures", "failed students", "re-exam", "top students", "a+ students"],
    title: (f) => `Toppers & Re-exam List — ${examName(f.exam)}`,
    columns: () => [col("group", "List", "status"), col("name", "Student", "text", "label"), col("class", "Class"), col("percent", "%", "percent"), col("gpa", "GPA", "decimal"), col("subjects", "Re-exam in")],
    run: (f) => {
      const exam = examFacts();
      const results = resultsIn(f.exam, f);
      const row = (r: ResultRow, group: "Topper" | "Re-exam"): ReportRow => ({
        id: `${group}-${r.studentId}`,
        to: examResultLink(r, f.exam),
        tones: { group: group === "Topper" ? "success" : "danger" },
        flagged: group === "Re-exam",
        cells: {
          group,
          name: r.name,
          class: r.sectionId.slice(1).replace("-", ""),
          percent: r.percentage,
          gpa: r.gpa,
          subjects: r.failedSubjects.map((id) => exam.subjects.find((s) => s.id === id)?.name ?? id).join(", ") || "—",
        },
      });
      const top = results.filter((r) => r.result === "pass").sort((a, b) => b.percentage - a.percentage).slice(0, 10);
      const failed = results.filter((r) => r.result === "fail");
      return [...top.map((r) => row(r, "Topper")), ...failed.map((r) => row(r, "Re-exam"))];
    },
    summary: (rows) => [
      { label: "Toppers", value: formatCount(rows.filter((r) => r.cells.group === "Topper").length), tone: "success" },
      { label: "Need re-exam", value: formatCount(rows.filter((r) => r.cells.group === "Re-exam").length), tone: "danger" },
    ],
    signatures: ["Exam Coordinator", "Principal"],
  },
  {
    id: "promotion-list",
    name: "Promotion List",
    description: "Who moves up a class and who needs a re-exam first.",
    occasion: "year-end",
    area: "exams",
    icon: "cap",
    permissions: CAN.exams,
    filters: [...classAndSection("c8"), examFilter],
    layout: "portrait",
    source: SOURCE,
    keywords: ["promotion", "promote", "next class"],
    columns: () => [col("roll", "Roll", "number"), col("name", "Student", "text", "label"), col("class", "Class"), col("percent", "%", "percent", "avg"), col("gpa", "GPA", "decimal", "avg"), col("decision", "Decision", "status")],
    run: (f) =>
      resultsIn(f.exam, f).map((r) => {
        const ready = r.result === "pass";
        return {
          id: r.studentId,
          to: examResultLink(r, f.exam),
          flagged: !ready,
          tones: { decision: ready ? ("success" as const) : ("warning" as const) },
          cells: { roll: r.roll, name: r.name, class: r.sectionId.slice(1).replace("-", ""), percent: r.percentage, gpa: r.gpa, decision: ready ? "Promote" : "Review" },
        };
      }),
    summary: (rows) => [
      { label: "Students", value: formatCount(rows.length) },
      { label: "Ready to promote", value: formatCount(rows.filter((r) => !r.flagged).length), tone: "success", to: "/students/promotion" },
      { label: "To review", value: formatCount(rows.filter((r) => r.flagged).length), tone: "warning" },
    ],
    signatures: SIGN,
  },
  {
    id: "annual-results",
    name: "Annual Results Comparison",
    description: "This year's results beside last year's final, student by student.",
    occasion: "year-end",
    area: "exams",
    icon: "chart",
    permissions: CAN.exams,
    filters: [examFilter, ...classAndSection("c10")],
    layout: "portrait",
    source: "Approved exam marks and last session's final results",
    keywords: ["annual results", "compare results", "last year", "improvement"],
    columns: () => [col("name", "Student", "text", "label"), col("class", "Class"), col("previous", "Last final %", "percent", "avg"), col("current", "This exam %", "percent", "avg"), col("change", "Change", "decimal", "avg")],
    run: (f) => {
      const exam = examFacts();
      return resultsIn(f.exam, f).map((r) => {
        const previous = averageOf(r.subjects.map((s) => exam.previousPercent(r.studentId, s.subjectId)).filter((v): v is number => v !== null));
        const diff = previous === null ? null : Math.round((r.percentage - previous) * 10) / 10;
        return {
          id: r.studentId,
          to: examResultLink(r, f.exam),
          tones: diff === null ? undefined : { change: diff < 0 ? ("danger" as const) : ("success" as const) },
          cells: { name: r.name, class: r.sectionId.slice(1).replace("-", ""), previous, current: r.percentage, change: diff },
        };
      });
    },
    summary: (rows) => [
      { label: "Students", value: formatCount(rows.length) },
      { label: "Improved", value: formatCount(rows.filter((r) => Number(r.cells.change) > 0).length), tone: "success" },
      { label: "Went down", value: formatCount(rows.filter((r) => Number(r.cells.change) < 0).length), tone: "danger" },
      { label: "Average change", value: `${averageOf(numbersOf(rows, "change")) ?? 0}` },
    ],
    signatures: ["Exam Coordinator", "Principal"],
  },
];
