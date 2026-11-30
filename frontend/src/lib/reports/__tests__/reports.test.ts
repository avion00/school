import { describe, expect, it } from "vitest";

import { paginate, sortRows, totalsRow } from "@/lib/reports/aggregate";
import { ask } from "@/lib/reports/askParser";
import { applyRules, columnsOf, fieldsFor, normaliseSpec, specProblems, specToDefinition, toggleTopic } from "@/lib/reports/builder";
import { fillTemplate, fiscalYearOf, nextSerials, qrPayload } from "@/lib/reports/certificates";
import { fileNameOf, toExportTable } from "@/lib/reports/exporting";
import { classScore, delta, movers } from "@/lib/reports/compare";
import { evaluateStudent, flagStudents, WARNING_RULES } from "@/lib/reports/earlyWarning";
import { describeFilters, filtersFromParams, filtersToParams, reportPath, resolveFilters } from "@/lib/reports/filters";
import { monthsBetween, sessionName, termRange } from "@/lib/reports/periods";
import type { BuilderRecord, BuilderSpec, FilterDef, ReportColumn, ReportMeta, ReportReference, ReportResult, ReportRow } from "@/types/reports";

const reference: ReportReference = {
  session: "2025–26",
  classes: [{ value: "c9", label: "Class 9" }, { value: "c10", label: "Class 10" }],
  sections: { c9: [{ value: "A", label: "A" }, { value: "B", label: "B" }], c10: [{ value: "A", label: "A" }] },
  exams: [{ value: "ex-t1", label: "First Terminal Exam", published: true }],
  departments: [{ value: "science", label: "Science" }],
  months: {
    attendance: [{ value: "2025-11", label: "Nov 2025" }, { value: "2025-10", label: "Oct 2025" }],
    staff: [{ value: "2025-11", label: "Nov 2025" }],
    fees: [{ value: "2025-11", label: "Nov 2025" }],
    exams: [{ value: "2025-11", label: "Nov 2025" }],
  },
  today: { attendance: "2025-11-27", staff: "2025-11-27", fees: "2025-11-26", exams: "2025-11-25" },
  defaultExam: "ex-t1",
  students: [],
};

const defs: FilterDef[] = [
  { key: "classId", kind: "class", label: "Class", required: true, default: "c10" },
  { key: "sectionId", kind: "section", label: "Section", required: true },
  { key: "month", kind: "month", label: "Month", required: true, clock: "attendance" },
  { key: "date", kind: "date", label: "Date", required: true, clock: "fees" },
  { key: "threshold", kind: "threshold", label: "Below", default: "75", min: 40, max: 100 },
];

describe("report filters", () => {
  it("fills defaults and keeps a section that belongs to the class", () => {
    expect(resolveFilters(defs, {}, reference)).toEqual({ classId: "c10", sectionId: "A", month: "2025-11", date: "2025-11-26", threshold: "75" });
    expect(resolveFilters(defs, { classId: "c9", sectionId: "B" }, reference).sectionId).toBe("B");
    expect(resolveFilters(defs, { classId: "c10", sectionId: "B", threshold: "500" }, reference)).toMatchObject({ sectionId: "A", threshold: "75" });
  });

  it("round-trips through the address bar", () => {
    const values = resolveFilters(defs, { classId: "c9", sectionId: "B", month: "2025-10", date: "2025-11-03", threshold: "80" }, reference);
    const params = filtersToParams(defs, values, reference);
    expect(resolveFilters(defs, filtersFromParams(defs, new URLSearchParams(params.toString())), reference)).toEqual(values);
  });

  it("leaves defaults out of links and drops junk", () => {
    expect(filtersToParams(defs, resolveFilters(defs, {}, reference), reference).toString()).toBe("");
    expect(filtersFromParams(defs, new URLSearchParams("month=13&classId=zz&x=1&threshold=60"))).toEqual({ threshold: "60" });
    expect(reportPath("mark-ledger", { classId: "c10", sectionId: "A" })).toBe("/reports/run/mark-ledger?classId=c10&sectionId=A");
  });

  it("describes filters in words", () => {
    expect(describeFilters(defs.slice(0, 3), resolveFilters(defs, {}, reference), reference)).toBe("Class 10 · Section A · November 2025");
  });
});

const columns: ReportColumn[] = [
  { key: "name", label: "Name", type: "text", total: "label" },
  { key: "due", label: "Due", type: "money", total: "sum" },
  { key: "pct", label: "%", type: "percent", total: "avg" },
];
const rows: ReportRow[] = [
  { id: "1", cells: { name: "B", due: 100, pct: 90 } },
  { id: "2", cells: { name: "A", due: 250, pct: 81 } },
  { id: "3", cells: { name: "C", due: 0, pct: null } },
];

describe("aggregation", () => {
  it("totals sums and averages, skipping empty cells", () => {
    expect(totalsRow(columns, rows)).toEqual({ name: "Total", due: 350, pct: 85.5 });
    expect(totalsRow(columns, [])).toBeNull();
    expect(totalsRow([columns[0], columns[2]], rows)?.name).toBe("Class average");
  });

  it("sorts with empty cells last and pages rows", () => {
    expect(sortRows(rows, "pct", "desc").map((r) => r.id)).toEqual(["1", "2", "3"]);
    expect(sortRows(rows, "name").map((r) => r.id)).toEqual(["2", "1", "3"]);
    expect(paginate([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(paginate([], 2)).toEqual([[]]);
  });
});

describe("period comparison", () => {
  it("states the change and whether it is good", () => {
    expect(delta(92.4, 91.1, { unit: "%" })).toMatchObject({ label: "1.3%", direction: "up", good: true });
    expect(delta(40, 30, { higherIsBetter: false })).toMatchObject({ direction: "up", good: false });
    expect(delta(90, null)).toBeUndefined();
  });

  it("finds the biggest movers", () => {
    const { improved, dropped } = movers([5, -9, 12, 0, -2], (n) => n, 2);
    expect(improved).toEqual([12, 5]);
    expect(dropped).toEqual([-9, -2]);
  });

  it("weights the class score and shares a missing part", () => {
    expect(classScore({ results: 100, attendance: 90, fees: 80 })).toBe(93);
    expect(classScore({ results: null, attendance: 90, fees: 90 })).toBe(90);
    expect(classScore({ results: null, attendance: null, fees: null })).toBeNull();
  });

  it("resolves terms against a module's own today", () => {
    expect(sessionName("2026-02-01")).toBe("2025–26");
    expect(termRange("t2", "2025-11-26")).toEqual({ from: "2025-08-01", to: "2025-11-26" });
    expect(termRange("t1", "2025-11-26")).toEqual({ from: "2025-04-01", to: "2025-07-31" });
    expect(termRange("t2", "2026-02-10").to).toBe("2025-11-30");
    expect(monthsBetween("2025-11-01", "2026-01-05")).toEqual(["2025-11", "2025-12", "2026-01"]);
  });
});

describe("early warning rules", () => {
  it("uses the four thresholds", () => {
    expect(evaluateStudent({ attendancePct: 75, previousAverage: 80, currentAverage: 65, overdueDays: 59, lateThisWeek: 2 })).toEqual([]);
    expect(evaluateStudent({ attendancePct: 74.9, previousAverage: 80, currentAverage: 64.9, overdueDays: 60, lateThisWeek: 3 }).map((w) => w.reason)).toEqual(["attendance", "marks", "fees", "late"]);
    expect(evaluateStudent({ attendancePct: null })).toEqual([]);
  });

  it("follows a school's own attendance line and ranks by warnings", () => {
    const list = [{ id: "a", pct: 80, due: 0 }, { id: "b", pct: 70, due: 90 }, { id: "c", pct: 99, due: 0 }];
    const flagged = flagStudents(list, (s) => ({ attendancePct: s.pct, overdueDays: s.due }), { ...WARNING_RULES, minAttendance: 85 });
    expect(flagged.map((f) => f.student.id)).toEqual(["b", "a"]);
  });
});

const spec: BuilderSpec = {
  title: "",
  topics: ["students", "attendance"],
  fields: ["name", "classSection", "attendancePct", "feeDue"],
  rules: [{ id: "r1", field: "attendancePct", op: "lt", value: "80" }],
  layout: "both",
  chartField: null,
};
const record = (id: string, attendancePct: number | null): BuilderRecord => ({ id, to: `/students/${id}`, values: { name: id, classSection: "10A", attendancePct, feeDue: 0 } });

describe("custom report builder", () => {
  it("keeps only the fields its topics offer", () => {
    const clean = normaliseSpec(spec);
    expect(clean.fields).toEqual(["name", "classSection", "attendancePct"]);
    expect(clean.chartField).toBe("attendancePct");
    expect(columnsOf(clean).map((c) => c.label)).toEqual(["Name", "Class & section", "Attendance % this term"]);
    expect(toggleTopic(["students"], "staff")).toEqual(["staff"]);
    expect(toggleTopic(["staff"], "fees")).toEqual(["fees"]);
    expect(fieldsFor(["fees"]).map((f) => f.id)).toContain("parentPhone");
  });

  it("filters with its rules, weakest first", () => {
    expect(applyRules([record("a", 90), record("b", 70), record("c", null)], spec.rules).map((r) => r.id)).toEqual(["b"]);
    const def = specToDefinition("custom-1", spec, () => [record("a", 79), record("b", 60), record("c", 95)]);
    expect(def.name).toBe("Students where attendance is below 80%");
    expect(def.run({}).map((r) => r.id)).toEqual(["b", "a"]);
    expect(def.chart?.(def.run({}), {})?.points).toHaveLength(2);
  });

  it("explains what is missing", () => {
    expect(specProblems({ ...spec, topics: [], fields: [] })).toHaveLength(3);
    expect(specProblems(normaliseSpec(spec))).toEqual([]);
  });
});

const catalogue: ReportMeta[] = [
  { id: "mark-ledger", name: "Mark Ledger", description: "Marks by subject", occasion: "term-end", area: "exams", icon: "ledger", permissions: [], keywords: ["ledger", "marks"], filters: defs.slice(0, 2) },
  { id: "absentees", name: "Absentees List", description: "Who was away", occasion: "daily", area: "attendance", icon: "people", permissions: [], keywords: ["absent today"], filters: [] },
  { id: "dues-aging", name: "Dues & Aging", description: "What is owed", occasion: "monthly", area: "fees", icon: "money", permissions: [], keywords: ["students with fee dues", "fee dues"], filters: [] },
];

describe("asking in plain words", () => {
  it("finds a report and shows the filters it used", () => {
    expect(ask("mark ledger Class 10", catalogue)).toMatchObject({ kind: "reports", filters: { classId: "c10" }, understood: [{ label: "Class 10" }] });
    expect(ask("absent today", catalogue)).toMatchObject({ kind: "reports", reportIds: ["absentees"] });
    expect(ask("students with fee dues", catalogue)).toMatchObject({ kind: "reports", reportIds: ["dues-aging"] });
  });

  it("builds a custom report from conditions", () => {
    const result = ask("students below 80% attendance with parent phone numbers", catalogue);
    expect(result.kind).toBe("builder");
    if (result.kind !== "builder") return;
    expect(result.spec.rules).toMatchObject([{ field: "attendancePct", op: "lt", value: "80" }]);
    expect(result.spec.fields).toContain("parentPhone");
  });

  it("says when it found nothing", () => {
    expect(ask("zzz", catalogue).kind).toBe("none");
  });
});

describe("exports", () => {
  it("names files from the report and its choices, with money in rupees", () => {
    const result = { title: "Mark Ledger — First Terminal Exam", filterLine: "Class 10 · Section A · First Terminal Exam", source: "Marks", columns, rows, totals: totalsRow(columns, rows) } as unknown as ReportResult;
    expect(fileNameOf(result, "excel")).toBe("mark-ledger-class-10-section-a-first-terminal-exam.xlsx");
    const table = toExportTable(result);
    expect(table.headers).toEqual(["Name", "Due (Rs)", "%"]);
    expect(table.rows[0]).toEqual(["B", 1, 90]);
    expect(table.totals).toEqual(["Total", 3.5, 85.5]);
  });
});

describe("certificates", () => {
  const issued = [
    { type: "transfer" as const, fiscalYear: 2082, serial: "TC-2082-0024" },
    { type: "transfer" as const, fiscalYear: 2081, serial: "TC-2081-0090" },
    { type: "bonafide" as const, fiscalYear: 2082, serial: "BL-2082-0003" },
  ];

  it("numbers each type in order within its fiscal year", () => {
    expect(fiscalYearOf("2025-11-27")).toBe(2082);
    expect(fiscalYearOf("2026-07-01")).toBe(2082);
    expect(nextSerials(issued, "transfer", "2025-11-27", 2)).toEqual(["TC-2082-0025", "TC-2082-0026"]);
    expect(nextSerials(issued, "transfer", "2026-08-01", 1)).toEqual(["TC-2083-0001"]);
    expect(nextSerials(issued, "bonafide", "2025-11-27", 1)).toEqual(["BL-2082-0004"]);
  });

  it("fills templates and builds the QR address", () => {
    expect(fillTemplate("I certify {name} ({roll})", { name: "Aarav" })).toEqual([{ text: "I certify " }, { text: "Aarav", field: "name" }, { text: " (" }, { text: "—", field: "roll" }, { text: ")" }]);
    expect(qrPayload("www.sunrise.edu.np", { serial: "TC-2082-0025", personName: "Aarav Thapa", issuedOn: "2025-11-27" })).toBe("https://www.sunrise.edu.np/verify/TC-2082-0025?name=Aarav+Thapa&date=2025-11-27");
  });
});
