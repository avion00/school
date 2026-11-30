import { averageOf, percent, sumOf, numbersOf } from "@/lib/reports/aggregate";
import { reportPath } from "@/lib/reports/filters";
import { longMonth, monthRange, termRange, sessionStart } from "@/lib/reports/periods";
import { formatCount, formatPercent } from "@/lib/format";
import type { ReportDefinition, ReportRow, TermId } from "@/types/reports";

import {
  attendanceFacts, CAN, classAndSection, classFilter, col, dateFilter, inScope, monthFilter, oneSection, studentLink,
  studentsById, studentsIn, termFilter, thresholdFilter,
} from "./shared";

const SIGN = ["Class Teacher", "Principal"];

const studentColumns = [col("roll", "Roll", "number", "none", true), col("name", "Student", "text", "label"), col("class", "Class")];

/** Present / late / absent / % for each student over a date range. */
function periodRows(from: string, to: string, filters: Record<string, string>): ReportRow[] {
  const att = attendanceFacts();
  const stats = att.periodStats(from, to);
  return studentsIn(filters).map((s) => {
    const x = stats.get(s.id) ?? { present: 0, late: 0, absent: 0, excused: 0, pct: 100 };
    const low = x.pct < att.rules.atRiskThreshold;
    return {
      id: s.id,
      to: studentLink(s.id),
      flagged: low,
      tones: low ? { pct: "danger" } : undefined,
      cells: { roll: s.roll, name: s.name, class: s.label, present: x.present + x.late, late: x.late, absent: x.absent, excused: x.excused, pct: x.pct },
    };
  });
}

const periodColumns = [
  ...studentColumns,
  col("present", "Present", "number", "avg"),
  col("late", "Late", "number", "avg", true),
  col("absent", "Absent", "number", "avg"),
  col("excused", "Excused", "number", "avg", true),
  col("pct", "Attendance %", "percent", "avg"),
];

const periodSummary = (rows: ReportRow[]) => {
  const low = rows.filter((r) => r.flagged).length;
  return [
    { label: "Students", value: formatCount(rows.length) },
    { label: "Average attendance", value: formatPercent(averageOf(numbersOf(rows, "pct")) ?? 0) },
    { label: "Full attendance", value: formatCount(rows.filter((r) => r.cells.absent === 0).length) },
    { label: `Below ${attendanceFacts().rules.atRiskThreshold}%`, value: formatCount(low), tone: low ? ("danger" as const) : undefined },
  ];
};

export const attendanceReports: ReportDefinition[] = [
  {
    id: "attendance-summary",
    name: "Daily Attendance Summary",
    description: "Present, late and absent counts for every class on one day.",
    occasion: "daily",
    area: "attendance",
    icon: "calendar",
    permissions: CAN.attendance,
    filters: [dateFilter("attendance"), classFilter()],
    layout: "portrait",
    source: "Daily attendance registers",
    keywords: ["attendance today", "present today", "class attendance", "attendance summary"],
    columns: () => [
      col("class", "Class", "text", "label"),
      col("enrolled", "Students", "number", "sum"),
      col("present", "Present", "number", "sum"),
      col("late", "Late", "number", "sum", true),
      col("absent", "Absent", "number", "sum"),
      col("excused", "Excused", "number", "sum", true),
      col("unmarked", "Not marked", "number", "sum", true),
      col("pct", "Attendance %", "percent", "avg"),
    ],
    run: (f) => {
      const att = attendanceFacts();
      return att.sections
        .filter((s) => inScope(s, f))
        .map((s) => {
          const c = att.counts(f.date, s.sectionId);
          return {
            id: s.sectionId,
            to: `/attendance/students/${s.classId}/${s.sectionId}?date=${f.date}`,
            tones: c.pct < 85 && !c.unmarked ? { pct: "warning" as const } : undefined,
            cells: { class: s.label, enrolled: c.enrolled, present: c.present + c.late, late: c.late, absent: c.absent, excused: c.excused, unmarked: c.unmarked, pct: c.pct },
          };
        });
    },
    summary: (rows, f) => {
      const total = (key: string) => sumOf(numbersOf(rows, key));
      const school = attendanceFacts().counts(f.date, undefined);
      const one = f.classId && f.classId !== "all";
      return [
        { label: "Students", value: formatCount(total("enrolled")) },
        { label: "Present", value: formatCount(total("present")), hint: `${formatCount(total("late"))} came late` },
        { label: "Absent", value: formatCount(total("absent")), tone: "danger", to: reportPath("absentees", { date: f.date }) },
        { label: "Attendance", value: formatPercent(one ? percent(total("present"), total("enrolled")) : school.pct) },
      ];
    },
    chart: (rows) => ({ kind: "bars", title: "Attendance by class", unit: "percent", points: rows.map((r) => ({ label: String(r.cells.class), value: Number(r.cells.pct) })) }),
    signatures: ["Attendance In-charge", "Principal"],
  },
  {
    id: "absentees",
    name: "Absentees List",
    description: "Who was away on a day, with the parent to call.",
    occasion: "daily",
    area: "attendance",
    icon: "people",
    permissions: CAN.attendance,
    filters: [dateFilter("attendance"), ...classAndSection()],
    layout: "portrait",
    source: "Daily attendance registers",
    keywords: ["absent today", "absent students", "who is absent", "missing students"],
    columns: () => [col("class", "Class"), col("roll", "Roll", "number"), col("name", "Student", "text", "label"), col("status", "Status", "status"), col("parent", "Parent", "text", "none", true), col("phone", "Phone")],
    run: (f) => {
      const att = attendanceFacts();
      return studentsIn(f).flatMap((s) => {
        const status = att.record(f.date, s.id)?.status;
        if (status !== "absent" && status !== "excused") return [];
        return [{
          id: s.id,
          to: studentLink(s.id),
          tones: { status: status === "absent" ? ("danger" as const) : ("info" as const) },
          cells: { class: s.label, roll: s.roll, name: s.name, status: status === "absent" ? "Absent" : "On leave", parent: s.guardianName, phone: s.guardianPhone },
        }];
      });
    },
    summary: (rows) => [
      { label: "Away", value: formatCount(rows.length) },
      { label: "Absent", value: formatCount(rows.filter((r) => r.cells.status === "Absent").length), tone: "danger" },
      { label: "On leave", value: formatCount(rows.filter((r) => r.cells.status === "On leave").length) },
    ],
  },
  {
    id: "late-arrivals",
    name: "Late Arrivals",
    description: "Students who came late on a day and the time they arrived.",
    occasion: "daily",
    area: "attendance",
    icon: "clock",
    permissions: CAN.attendance,
    filters: [dateFilter("attendance"), ...classAndSection()],
    layout: "portrait",
    source: "Check-in times",
    keywords: ["late today", "late comers", "late students", "tardy"],
    columns: () => [col("class", "Class"), col("roll", "Roll", "number"), col("name", "Student", "text", "label"), col("time", "Arrived"), col("week", "Late this week", "number"), col("phone", "Parent phone", "text", "none", true)],
    run: (f) => {
      const att = attendanceFacts();
      const days = att.recentDays(6).filter((d) => d <= f.date);
      const week = att.periodStats(days[0] ?? f.date, f.date);
      return studentsIn(f).flatMap((s) => {
        const record = att.record(f.date, s.id);
        if (record?.status !== "late") return [];
        const times = week.get(s.id)?.late ?? 1;
        return [{
          id: s.id,
          to: studentLink(s.id),
          tones: times >= 3 ? { week: "warning" as const } : undefined,
          flagged: times >= 3,
          cells: { class: s.label, roll: s.roll, name: s.name, time: record.checkInAt ?? "—", week: times, phone: s.guardianPhone },
        }];
      });
    },
    summary: (rows) => [
      { label: "Late", value: formatCount(rows.length) },
      { label: "Late 3 or more times this week", value: formatCount(rows.filter((r) => r.flagged).length), tone: "warning" },
    ],
  },
  {
    id: "attendance-register",
    name: "Attendance Register",
    description: "The monthly register of one class, day by day.",
    occasion: "monthly",
    area: "attendance",
    icon: "ledger",
    permissions: CAN.attendance,
    filters: [monthFilter("attendance"), ...oneSection()],
    layout: "landscape",
    source: "Daily attendance registers",
    keywords: ["register", "monthly register", "attendance register", "monthly attendance"],
    title: (f) => `Attendance Register — ${longMonth(f.month)}`,
    columns: (f) => {
      const { from, to } = monthRange(f.month);
      return [
        col("roll", "Roll", "number"),
        col("name", "Student", "text", "label"),
        ...attendanceFacts().schoolDays(from, to).map((d) => col(d, String(Number(d.slice(8))), "status")),
        col("present", "Present", "number", "avg"),
        col("pct", "%", "percent", "avg"),
      ];
    },
    run: (f) => {
      const att = attendanceFacts();
      const { from, to } = monthRange(f.month);
      const days = att.schoolDays(from, to);
      const stats = att.periodStats(from, to);
      const mark = { present: "P", late: "L", absent: "A", excused: "E" } as const;
      return studentsIn(f).map((s) => {
        const x = stats.get(s.id);
        const tones: ReportRow["tones"] = {};
        const cells: ReportRow["cells"] = { roll: s.roll, name: s.name, present: (x?.present ?? 0) + (x?.late ?? 0), pct: x?.pct ?? null };
        for (const d of days) {
          const status = att.record(d, s.id)?.status;
          cells[d] = status ? mark[status] : "–";
          if (status === "absent") tones[d] = "danger";
          if (status === "late") tones[d] = "warning";
        }
        return { id: s.id, to: studentLink(s.id), cells, tones };
      });
    },
    summary: (rows, f) => {
      const { from, to } = monthRange(f.month);
      return [
        { label: "Students", value: formatCount(rows.length) },
        { label: "School days", value: String(attendanceFacts().schoolDays(from, to).length) },
        { label: "Average attendance", value: formatPercent(averageOf(numbersOf(rows, "pct")) ?? 0) },
      ];
    },
    signatures: SIGN,
  },
  {
    id: "attendance-defaulters",
    name: "Attendance Defaulters",
    description: "Students below the attendance line this month.",
    occasion: "monthly",
    area: "attendance",
    icon: "list",
    permissions: CAN.attendance,
    filters: [monthFilter("attendance"), classFilter(), thresholdFilter],
    layout: "portrait",
    source: "Daily attendance registers",
    keywords: ["defaulters", "low attendance", "below attendance", "poor attendance"],
    columns: () => [col("class", "Class"), col("name", "Student", "text", "label"), col("pct", "Attendance %", "percent", "avg"), col("absent", "Days absent", "number", "sum"), col("parent", "Parent", "text", "none", true), col("phone", "Phone")],
    run: (f) => {
      const { from, to } = monthRange(f.month);
      const people = studentsById();
      return periodRows(from, to, f)
        .filter((r) => Number(r.cells.pct) < Number(f.threshold))
        .sort((a, b) => Number(a.cells.pct) - Number(b.cells.pct))
        .map((r) => ({ ...r, flagged: true, tones: { pct: "danger" as const }, cells: { ...r.cells, parent: people.get(r.id)?.guardianName ?? "", phone: people.get(r.id)?.guardianPhone ?? "" } }));
    },
    summary: (rows, f) => [
      { label: `Below ${f.threshold}%`, value: formatCount(rows.length), tone: rows.length ? "danger" : undefined },
      { label: "Average of these students", value: formatPercent(averageOf(numbersOf(rows, "pct")) ?? 0) },
    ],
  },
  {
    id: "term-attendance",
    name: "Term Attendance Summary",
    description: "Attendance % of each student this term.",
    occasion: "term-end",
    area: "attendance",
    icon: "people",
    permissions: CAN.attendance,
    filters: [termFilter, ...classAndSection("c10")],
    layout: "portrait",
    source: "Daily attendance registers",
    keywords: ["term attendance", "attendance percentage", "attendance this term"],
    columns: () => periodColumns,
    run: (f) => {
      const { from, to } = termRange(f.term as TermId, attendanceFacts().today);
      return periodRows(from, to, f);
    },
    summary: periodSummary,
    signatures: SIGN,
  },
  {
    id: "annual-attendance",
    name: "Annual Attendance",
    description: "Each student's attendance for the whole school year.",
    occasion: "year-end",
    area: "attendance",
    icon: "calendar",
    permissions: CAN.attendance,
    filters: classAndSection("c10"),
    layout: "portrait",
    source: "Daily attendance registers",
    keywords: ["annual attendance", "yearly attendance", "year attendance"],
    columns: () => periodColumns,
    run: (f) => {
      const { today } = attendanceFacts();
      return periodRows(sessionStart(today), today, f);
    },
    summary: periodSummary,
    signatures: SIGN,
  },
];
