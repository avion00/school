/** Staff reports, from the Teacher module's records. */
import { formatCount, formatPercent } from "@/lib/format";
import { averageOf, numbersOf, percent, sumOf } from "@/lib/reports/aggregate";
import { longMonth, monthRange, sessionStart } from "@/lib/reports/periods";
import { departmentName } from "@/lib/teachers";
import { getStaffReportFacts } from "@/services/teacherService";
import type { Teacher } from "@/types/teacher";
import type { FilterValues, ReportDefinition, ReportRow } from "@/types/reports";

import { CAN, col, departmentFilter, monthFilter } from "./shared";

const staffIn = (f: FilterValues): Teacher[] =>
  getStaffReportFacts()
    .active()
    .filter((t) => !f.department || f.department === "all" || t.department === f.department)
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

const nameOf = (t: Teacher) => `${t.title} ${t.fullName}`;
const link = (t: Teacher) => `/teachers/${t.id}`;
const overlapDays = (from: string, to: string, a: string, b: string) => {
  const start = from > a ? from : a;
  const end = to < b ? to : b;
  if (start > end) return 0;
  return Math.round((new Date(`${end}T12:00`).getTime() - new Date(`${start}T12:00`).getTime()) / 86_400_000) + 1;
};

/** Present, late, absent, leave and attendance % per teacher between two dates. */
function attendanceRows(from: string, to: string, f: FilterValues): ReportRow[] {
  const staff = getStaffReportFacts();
  const records = staff.attendance().filter((r) => r.date >= from && r.date <= to);
  return staffIn(f).map((t) => {
    const own = records.filter((r) => r.teacherId === t.id);
    const present = own.filter((r) => r.status === "present" || r.status === "late").length;
    const late = own.filter((r) => r.status === "late").length;
    const absent = own.filter((r) => r.status === "absent").length;
    const leave = staff.leaves().filter((l) => l.teacherId === t.id && l.status === "approved").reduce((n, l) => n + overlapDays(from, to, l.from, l.to), 0);
    const pct = present + absent ? percent(present, present + absent) : null;
    const load = staff.workload(t.id);
    return {
      id: t.id,
      to: link(t),
      flagged: pct !== null && pct < 85,
      tones: pct !== null && pct < 85 ? { pct: "warning" as const } : undefined,
      cells: { name: nameOf(t), department: departmentName(t.department, { short: true }), present, late, absent, leave, pct, periods: load.used },
    };
  });
}

const attendanceSummary = (rows: ReportRow[]) => [
  { label: "Staff", value: formatCount(rows.length) },
  { label: "Average attendance", value: formatPercent(averageOf(numbersOf(rows, "pct")) ?? 0) },
  { label: "Leave days", value: formatCount(sumOf(numbersOf(rows, "leave"))), to: "/teachers/leave" },
];

const HIGHEST = ["PhD", "M.Phil", "Master", "M.", "Bachelor", "B."];

export const staffReports: ReportDefinition[] = [
  {
    id: "staff-attendance",
    name: "Staff Attendance & Leave",
    description: "Days present, late, absent and on leave for every teacher.",
    occasion: "monthly",
    area: "staff",
    icon: "people",
    permissions: CAN.staff,
    filters: [monthFilter("staff"), departmentFilter],
    layout: "portrait",
    source: "Staff check-ins and approved leave (check-ins are kept for recent weeks)",
    keywords: ["staff attendance", "teacher attendance", "staff leave", "teacher leave"],
    title: (f) => `Staff Attendance & Leave — ${longMonth(f.month)}`,
    columns: () => [col("name", "Teacher", "text", "label"), col("department", "Department"), col("present", "Present", "number", "avg"), col("late", "Late", "number", "sum", true), col("absent", "Absent", "number", "sum"), col("leave", "Leave", "number", "sum"), col("pct", "Attendance %", "percent", "avg")],
    run: (f) => {
      const { from, to } = monthRange(f.month);
      return attendanceRows(from, to, f);
    },
    summary: attendanceSummary,
    signatures: ["Principal"],
  },
  {
    id: "staff-annual",
    name: "Staff Annual Summary",
    description: "Attendance, leave and teaching load for the school year.",
    occasion: "year-end",
    area: "staff",
    icon: "file",
    permissions: CAN.staff,
    filters: [departmentFilter],
    layout: "portrait",
    source: "Staff check-ins, approved leave and the timetable",
    keywords: ["staff annual", "teacher summary", "yearly staff"],
    columns: () => [col("name", "Teacher", "text", "label"), col("department", "Department"), col("periods", "Periods / week", "number", "avg"), col("leave", "Leave days", "number", "sum"), col("pct", "Attendance %", "percent", "avg")],
    run: (f) => {
      const { today } = getStaffReportFacts();
      return attendanceRows(sessionStart(today), today, f);
    },
    summary: attendanceSummary,
    signatures: ["Principal"],
  },
  {
    id: "teacher-workload",
    name: "Teacher Workload",
    description: "Periods each teacher takes in a week against their limit.",
    occasion: "anytime",
    area: "staff",
    icon: "clock",
    permissions: CAN.staff,
    filters: [departmentFilter],
    layout: "portrait",
    source: "Teaching assignments in the timetable",
    keywords: ["workload", "periods", "overloaded teachers", "teaching load"],
    columns: () => [col("name", "Teacher", "text", "label"), col("department", "Department"), col("periods", "Periods / week", "number", "avg"), col("limit", "Limit", "number"), col("classes", "Classes", "number", "avg"), col("classTeacher", "Class teacher of")],
    run: (f) => {
      const staff = getStaffReportFacts();
      return staffIn(f).map((t) => {
        const load = staff.workload(t.id);
        const classes = new Set(staff.assignments().filter((a) => a.teacherId === t.id).map((a) => a.sectionId)).size;
        const over = load.used > load.limit;
        return {
          id: t.id,
          to: link(t),
          flagged: over,
          tones: over ? { periods: "danger" as const } : undefined,
          cells: { name: nameOf(t), department: departmentName(t.department, { short: true }), periods: load.used, limit: load.limit, classes, classTeacher: staff.sections.find((s) => s.id === t.classTeacherOf)?.short ?? "—" },
        };
      });
    },
    summary: (rows) => [
      { label: "Teachers", value: formatCount(rows.length) },
      { label: "Average periods", value: String(averageOf(numbersOf(rows, "periods")) ?? 0) },
      { label: "Over their limit", value: formatCount(rows.filter((r) => r.flagged).length), tone: rows.some((r) => r.flagged) ? "danger" : undefined, to: "/teachers/assignments" },
    ],
  },
  {
    id: "teacher-qualification",
    name: "Teacher Qualification List",
    description: "Every teacher's degree, institution and experience.",
    occasion: "official",
    area: "official",
    icon: "cap",
    permissions: CAN.staff,
    filters: [departmentFilter],
    layout: "landscape",
    source: "Teacher records",
    keywords: ["qualification", "degrees", "teacher list", "education office"],
    columns: () => [col("name", "Teacher", "text", "label"), col("department", "Department"), col("gender", "Gender"), col("degree", "Qualification"), col("institution", "Institution", "text", "none", true), col("year", "Year", "number"), col("experience", "Experience (years)", "number", "avg")],
    run: (f) =>
      staffIn(f).map((t) => {
        const q = [...t.qualifications].sort((a, b) => rank(a.degree) - rank(b.degree))[0];
        return {
          id: t.id,
          to: link(t),
          cells: { name: nameOf(t), department: departmentName(t.department, { short: true }), gender: t.gender === "female" ? "Female" : t.gender === "male" ? "Male" : "Other", degree: q?.degree ?? "—", institution: q?.institution ?? "—", year: q?.year ?? null, experience: t.experienceYears },
        };
      }),
    summary: (rows) => [
      { label: "Teachers", value: formatCount(rows.length) },
      { label: "Average experience", value: `${averageOf(numbersOf(rows, "experience")) ?? 0} years` },
    ],
    signatures: ["Principal"],
  },
];

function rank(degree: string): number {
  const i = HIGHEST.findIndex((h) => degree.startsWith(h));
  return i === -1 ? HIGHEST.length : i;
}
