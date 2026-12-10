/** Class strength, subject choices, curriculum, syllabus and houses, from the Academics records. */
import { formatCount, formatPercent } from "@/lib/format";
import { standings } from "@/lib/academics/houses";
import { SYLLABUS_STATE_LABEL } from "@/lib/academics/syllabus";
import { averageOf, numbersOf, sumOf } from "@/lib/reports/aggregate";
import { houseData, sectionViews } from "@/services/academicsFacts";
import { academicData, activeClasses, choiceOf, curriculumOf } from "@/services/academicsStore";
import { allSyllabus } from "@/services/syllabusStore";
import type { FilterDef, FilterValues, ReportDefinition, ReportRow } from "@/types/reports";

import { CAN, classAndSection, classFilter, col, studentLink, studentsIn } from "./shared";

const wanted = (classId: string, f: FilterValues) => !f.classId || f.classId === "all" || f.classId === classId;
const classes = (f: FilterValues) => activeClasses().filter((c) => wanted(c.id, f));
const subjectName = (id: string) => academicData().subjects.find((s) => s.id === id)?.name ?? id;
const base = { occasion: "anytime" as const, permissions: CAN.students, source: "Academics records" };
/** The choices are the current school's houses, read when the filter is shown. */
const houseFilter: FilterDef = {
  key: "houseId",
  kind: "select",
  label: "House",
  default: "all",
  get options() {
    return [{ value: "all", label: "All houses" }, ...houseData().houses.map((h) => ({ value: h.id, label: h.name }))];
  },
};

export const academicReports: ReportDefinition[] = [
  {
    ...base,
    id: "class-strength",
    name: "Class Strength",
    description: "Students, seats and class teacher of every section.",
    area: "students",
    icon: "people",
    filters: [classFilter()],
    layout: "portrait",
    keywords: ["class strength", "section strength", "seats", "capacity", "class teacher"],
    columns: () => [col("section", "Section", "text", "label"), col("teacher", "Class teacher"), col("boys", "Boys", "number", "sum"), col("girls", "Girls", "number", "sum"), col("students", "Students", "number", "sum"), col("seats", "Seats", "number", "sum")],
    run: (f) =>
      sectionViews()
        .filter((s) => wanted(s.classId, f))
        .map((s): ReportRow => ({ id: s.id, to: `/academics/classes/${s.classId}/sections/${s.id}`, cells: { section: s.title, teacher: s.classTeacher?.name ?? "Not assigned", boys: s.boys, girls: s.girls, students: s.students, seats: s.capacity } })),
    summary: (rows) => [
      { label: "Sections", value: formatCount(rows.length) },
      { label: "Students", value: formatCount(sumOf(numbersOf(rows, "students"))) },
      { label: "Seats", value: formatCount(sumOf(numbersOf(rows, "seats"))) },
    ],
  },
  {
    ...base,
    id: "subject-choices",
    name: "Subject Choice List",
    description: "Who studies which optional subject.",
    area: "students",
    icon: "list",
    filters: classAndSection(),
    layout: "portrait",
    keywords: ["optional subject", "choice", "optional math", "computer students"],
    columns: () => [col("section", "Section"), col("roll", "Roll", "number"), col("name", "Student", "text", "label"), col("group", "Group"), col("subject", "Subject")],
    run: (f) => {
      const groups = academicData().groups;
      return studentsIn(f).flatMap((s) =>
        groups
          .filter((g) => g.classId === s.classId)
          .map((g): ReportRow => {
            const chosen = choiceOf(s.id, g);
            return { id: `${s.id}-${g.id}`, to: studentLink(s.id), cells: { section: `${s.grade}${s.section}`, roll: s.roll, name: s.name, group: g.name, subject: chosen ? subjectName(chosen) : "Not chosen" } };
          }),
      );
    },
    summary: (rows) => {
      const counts = new Map<string, number>();
      for (const r of rows) counts.set(String(r.cells.subject), (counts.get(String(r.cells.subject)) ?? 0) + 1);
      return [...counts].map(([label, n]) => ({ label, value: formatCount(n) }));
    },
  },
  {
    ...base,
    id: "curriculum-summary",
    name: "Curriculum Summary",
    description: "Periods a week and full marks of every class and subject.",
    area: "exams",
    icon: "ledger",
    filters: [classFilter()],
    layout: "portrait",
    keywords: ["curriculum", "periods per week", "full marks", "pass marks", "subjects"],
    columns: () => [col("class", "Class"), col("subject", "Subject", "text", "label"), col("periods", "Periods / week", "number"), col("theory", "Theory", "number"), col("practical", "Practical", "number"), col("total", "Full marks", "number")],
    run: (f) =>
      classes(f).flatMap((c) =>
        curriculumOf(c.id).map((e): ReportRow => ({ id: e.id, to: `/academics/classes/${c.id}?tab=curriculum`, cells: { class: c.name, subject: subjectName(e.subjectId), periods: e.periodsPerWeek, theory: e.theoryFM, practical: e.practicalFM, total: e.theoryFM + e.practicalFM } })),
      ),
    summary: (rows) => [
      { label: "Classes", value: formatCount(new Set(rows.map((r) => r.cells.class)).size) },
      { label: "Subjects", value: formatCount(new Set(rows.map((r) => r.cells.subject)).size) },
    ],
  },
  {
    ...base,
    id: "syllabus-progress",
    name: "Syllabus Progress",
    description: "How far each section has got, against the plan.",
    area: "exams",
    icon: "chart",
    filters: [classFilter()],
    layout: "portrait",
    keywords: ["syllabus", "chapters", "behind", "course completion"],
    columns: () => [col("section", "Section"), col("subject", "Subject", "text", "label"), col("chapters", "Chapters done"), col("actual", "Covered", "percent", "avg"), col("expected", "Expected", "percent", "avg"), col("state", "Status", "status")],
    run: (f) => {
      const sections = new Map(sectionViews().map((s) => [s.id, s]));
      return allSyllabus().flatMap((r): ReportRow[] => {
        const s = sections.get(r.sectionId);
        if (!s || !wanted(s.classId, f)) return [];
        return [{ id: `${r.sectionId}-${r.subjectId}`, to: `/academics/syllabus?class=${s.classId}&subject=${r.subjectId}&tab=progress`, cells: { section: s.short, subject: subjectName(r.subjectId), chapters: `${r.done} of ${r.total}`, actual: r.actual, expected: r.expected, state: SYLLABUS_STATE_LABEL[r.state] } }];
      });
    },
    summary: (rows) => {
      const average = averageOf(numbersOf(rows, "actual"));
      return [
        { label: "Average covered", value: average === null ? "—" : formatPercent(average) },
        { label: "Behind", value: formatCount(rows.filter((r) => r.cells.state === SYLLABUS_STATE_LABEL.behind).length) },
      ];
    },
  },
  {
    ...base,
    id: "house-members",
    name: "House Members",
    description: "Every student with their house.",
    area: "students",
    icon: "shield",
    filters: [...classAndSection(), houseFilter],
    layout: "portrait",
    keywords: ["house", "house list", "members"],
    columns: () => [col("house", "House"), col("section", "Section"), col("roll", "Roll", "number"), col("name", "Student", "text", "label")],
    run: (f) => {
      const data = houseData();
      const names = new Map(data.houses.map((h) => [h.id, h.name]));
      const member = new Map(data.members.map((m) => [m.studentId, m.houseId]));
      const only = f.houseId && f.houseId !== "all" ? f.houseId : null;
      return studentsIn(f)
        .flatMap((s): ReportRow[] => {
          if (only && member.get(s.id) !== only) return [];
          const house = names.get(member.get(s.id) ?? "");
          return house ? [{ id: s.id, to: studentLink(s.id), cells: { house, section: `${s.grade}${s.section}`, roll: s.roll, name: s.name } }] : [];
        })
        .sort((a, b) => String(a.cells.house).localeCompare(String(b.cells.house)));
    },
    summary: (rows) => [...new Set(rows.map((r) => String(r.cells.house)))].map((house) => ({ label: house, value: formatCount(rows.filter((r) => r.cells.house === house).length) })),
  },
  {
    ...base,
    id: "house-standings",
    name: "House Points Standings",
    description: "Points of each house this year.",
    area: "students",
    icon: "trophy",
    filters: [],
    layout: "portrait",
    keywords: ["house points", "standings", "leaderboard"],
    columns: () => [col("rank", "Rank", "number"), col("house", "House", "text", "label"), col("entries", "Entries", "number", "sum"), col("points", "Points", "number", "sum")],
    run: () => {
      const data = houseData();
      return standings(data.houses.map((h) => h.id), data.points).map((row): ReportRow => ({
        id: row.houseId,
        to: `/academics/houses?tab=points&house=${row.houseId}`,
        cells: { rank: row.rank, house: data.houses.find((h) => h.id === row.houseId)?.name ?? "", entries: data.points.filter((p) => p.houseId === row.houseId).length, points: row.points },
      }));
    },
    summary: (rows) => [{ label: "Leading", value: rows.length ? String(rows[0].cells.house) : "—" }],
  },
];
