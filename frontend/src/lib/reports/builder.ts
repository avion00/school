/**
 * The custom report builder: topics and fields in plain names, simple rules and
 * a layout → a runnable report. Pure; the people come from a `records` provider.
 */
import { totalsRow } from "@/lib/reports/aggregate";
import type { BuilderField, BuilderRecord, BuilderRule, BuilderSpec, ReportCell, ReportChart, ReportColumn, ReportDefinition, ReportRow, ReportStat, RuleOp, TopicId } from "@/types/reports";
import { formatNumber, currencySymbol } from "@/lib/format";

export const TOPICS: { id: TopicId; label: string; description: string }[] = [
  { id: "students", label: "Students", description: "Names, classes, parents and contacts" },
  { id: "attendance", label: "Attendance", description: "Who comes to school, absences and late arrivals" },
  { id: "exams", label: "Exams", description: "Marks, GPA and results" },
  { id: "fees", label: "Fees", description: "What is owed and for how long" },
  { id: "staff", label: "Staff", description: "Teachers, workload and leave" },
];

const f = (id: string, label: string, topic: TopicId, type: BuilderField["type"] = "text"): BuilderField => ({ id, label, topic, type });

export const FIELDS: BuilderField[] = [
  f("name", "Name", "students"),
  f("classSection", "Class & section", "students"),
  f("roll", "Roll number", "students", "number"),
  f("gender", "Gender", "students"),
  f("birthDate", "Date of birth", "students", "date"),
  f("parentName", "Parent name", "students"),
  f("parentPhone", "Parent phone", "students"),
  f("attendancePct", "Attendance % this term", "attendance", "percent"),
  f("daysAbsent", "Days absent", "attendance", "number"),
  f("daysLate", "Days late", "attendance", "number"),
  f("lastGpa", "Last exam GPA", "exams", "decimal"),
  f("lastPercent", "Last exam %", "exams", "percent"),
  f("lastResult", "Last exam result", "exams"),
  f("feeDue", "Fee due amount", "fees", "money"),
  f("overdueDays", "Days overdue", "fees", "number"),
  f("staffName", "Name", "staff"),
  f("department", "Department", "staff"),
  f("designation", "Position", "staff"),
  f("staffPhone", "Phone", "staff"),
  f("qualification", "Highest qualification", "staff"),
  f("periods", "Periods per week", "staff", "number"),
  f("staffAttendance", "Attendance %", "staff", "percent"),
  f("leaveDays", "Leave days", "staff", "number"),
];

export const fieldOf = (id: string) => FIELDS.find((x) => x.id === id);
export const isNumeric = (field: BuilderField) => field.type === "number" || field.type === "percent" || field.type === "money" || field.type === "decimal";

/** A report is about staff or about students; the two don't mix. */
export const subjectOf = (spec: Pick<BuilderSpec, "topics">): "students" | "staff" => (spec.topics.includes("staff") ? "staff" : "students");

export function toggleTopic(topics: TopicId[], topic: TopicId): TopicId[] {
  if (topics.includes(topic)) return topics.filter((t) => t !== topic);
  if (topic === "staff") return ["staff"];
  return [...topics.filter((t) => t !== "staff"), topic];
}

/** Fields the picked topics offer. Student details come with every student report. */
export function fieldsFor(topics: TopicId[]): BuilderField[] {
  if (!topics.length) return [];
  if (topics.includes("staff")) return FIELDS.filter((x) => x.topic === "staff");
  return FIELDS.filter((x) => x.topic === "students" || topics.includes(x.topic));
}

export const emptySpec = (): BuilderSpec => ({ title: "", topics: [], fields: [], rules: [], layout: "table", chartField: null });

/** Drops fields and rules the topics no longer offer, and keeps the chart field valid. */
export function normaliseSpec(spec: BuilderSpec): BuilderSpec {
  const offered = new Set(fieldsFor(spec.topics).map((x) => x.id));
  const fields = spec.fields.filter((id) => offered.has(id));
  const numeric = fields.filter((id) => isNumeric(fieldOf(id)!));
  return {
    ...spec,
    fields,
    rules: spec.rules.filter((r) => offered.has(r.field)),
    chartField: spec.chartField && numeric.includes(spec.chartField) ? spec.chartField : (numeric.at(-1) ?? null),
  };
}

export const OPERATORS: Record<RuleOp, string> = { lt: "is below", gt: "is above", eq: "is", contains: "contains" };
export const operatorsFor = (field: BuilderField): RuleOp[] => (isNumeric(field) ? ["lt", "gt", "eq"] : ["eq", "contains"]);

export function describeRule(rule: BuilderRule): string {
  const field = fieldOf(rule.field);
  if (!field) return "";
  const value = field.type === "percent" ? `${rule.value}%` : field.type === "money" ? `${currencySymbol()} ${rule.value}` : rule.value;
  return `${field.label.replace(/ %.*$/, "")} ${OPERATORS[rule.op]} ${value}`;
}

export function matchesRule(record: BuilderRecord, rule: BuilderRule): boolean {
  const field = fieldOf(rule.field);
  if (!field || rule.value.trim() === "") return true;
  const cell = record.values[rule.field];
  if (cell === null || cell === undefined) return false;
  if (isNumeric(field)) {
    // Money is typed in rupees and stored in paisa.
    const target = Number(rule.value) * (field.type === "money" ? 100 : 1);
    const value = Number(cell);
    if (!Number.isFinite(target)) return true;
    return rule.op === "lt" ? value < target : rule.op === "gt" ? value > target : value === target;
  }
  const a = String(cell).toLowerCase();
  const b = rule.value.trim().toLowerCase();
  return rule.op === "contains" ? a.includes(b) : a === b;
}

export const applyRules = (records: BuilderRecord[], rules: BuilderRule[]) => records.filter((r) => rules.every((rule) => matchesRule(r, rule)));

export function suggestTitle(spec: BuilderSpec): string {
  const who = subjectOf(spec) === "staff" ? "Staff" : "Students";
  if (spec.rules.length) return `${who} where ${spec.rules.map(describeRule).filter(Boolean).join(" and ").toLowerCase()}`;
  const about = TOPICS.filter((t) => spec.topics.includes(t.id) && t.id !== "students" && t.id !== "staff").map((t) => t.label.toLowerCase());
  return about.length ? `${who}: ${about.join(" and ")}` : `${who} list`;
}

export const columnsOf = (spec: BuilderSpec): ReportColumn[] =>
  spec.fields.map((id, i) => {
    const field = fieldOf(id)!;
    return { key: id, label: field.label, type: field.type, total: i === 0 ? "label" : field.type === "money" ? "sum" : field.type === "percent" || field.type === "decimal" ? "avg" : "none" };
  });

export function rowsOf(spec: BuilderSpec, records: BuilderRecord[]): ReportRow[] {
  const matched = applyRules(records, spec.rules);
  // Weakest first when a "below" rule asks for it, otherwise as listed.
  const first = spec.rules.find((r) => r.op === "lt" || r.op === "gt");
  if (first) matched.sort((a, b) => (first.op === "lt" ? 1 : -1) * (Number(a.values[first.field] ?? 0) - Number(b.values[first.field] ?? 0)));
  return matched.map((r) => ({
    id: r.id,
    to: r.to,
    cells: Object.fromEntries(spec.fields.map((id) => [id, r.values[id] ?? null])) as Record<string, ReportCell>,
  }));
}

export function chartOf(spec: BuilderSpec, rows: ReportRow[]): ReportChart | null {
  const field = spec.layout !== "table" && spec.chartField ? fieldOf(spec.chartField) : undefined;
  if (!field || !rows.length) return null;
  const label = spec.fields.find((id) => id === "name" || id === "staffName") ?? spec.fields[0];
  return {
    kind: "bars",
    title: field.label,
    unit: field.type === "percent" ? "percent" : field.type === "money" ? "money" : "number",
    points: rows.slice(0, 12).map((r) => ({ label: String(r.cells[label] ?? r.id), value: Number(r.cells[field.id] ?? 0) })),
  };
}

/** Why a spec can't be saved yet, in plain words (empty = ready). */
export function specProblems(spec: BuilderSpec): string[] {
  const out: string[] = [];
  if (!spec.topics.length) out.push("Choose what the report is about.");
  if (!spec.fields.length) out.push("Choose at least one thing to show.");
  if (spec.layout !== "table" && !spec.chartField) out.push("A chart needs a number to show, such as attendance or fee due.");
  return out;
}

/** A spec as a report like any other, so Run Report, exports and schedules work with it. */
export function specToDefinition(id: string, spec: BuilderSpec, records: (subject: "students" | "staff") => BuilderRecord[]): ReportDefinition {
  const clean = normaliseSpec(spec);
  const title = clean.title.trim() || suggestTitle(clean);
  const staff = subjectOf(clean) === "staff";
  return {
    id,
    name: title,
    description: clean.rules.length ? clean.rules.map(describeRule).join(" and ") : `Your own ${staff ? "staff" : "student"} report.`,
    occasion: "anytime",
    area: staff ? "staff" : "students",
    icon: "list",
    permissions: staff ? ["superuser"] : clean.topics.includes("fees") ? ["fee.view"] : ["student.view.all", "attendance.report"],
    filters: [],
    layout: clean.fields.length > 5 ? "landscape" : "portrait",
    source: "School records",
    keywords: [],
    columns: () => columnsOf(clean),
    run: () => rowsOf(clean, records(subjectOf(clean))),
    summary: (rows): ReportStat[] => {
      const totals = totalsRow(columnsOf(clean), rows);
      const stats: ReportStat[] = [{ label: staff ? "Staff" : "Students", value: formatNumber(rows.length) }];
      if (totals && typeof totals.attendancePct === "number") stats.push({ label: "Average attendance", value: `${totals.attendancePct}%` });
      return stats;
    },
    chart: (rows) => chartOf(clean, rows),
  };
}
