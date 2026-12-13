/** Student lists, official returns and the monthly school pack. */
import { formatCount, formatDate, formatPercent, formatMoney } from "@/lib/format";
import { averageOf, groupBy, numbersOf, percent, sumOf } from "@/lib/reports/aggregate";
import { reportPath } from "@/lib/reports/filters";
import { longMonth, monthRange, shortMonth, sessionStart } from "@/lib/reports/periods";
import { getStaffReportFacts } from "@/services/teacherService";
import type { FilterValues, ReportDefinition, ReportProfile, ReportRow } from "@/types/reports";

import { attendanceFacts, CAN, classAndSection, classFilter, col, directory, examFacts, feeFacts, monthFilter, oneSection, studentLink, studentsIn, studentsNeedingHelp } from "./shared";

const ageOn = (born: string, on: string) => Number(on.slice(0, 4)) - Number(born.slice(0, 4)) - (on.slice(5) < born.slice(5) ? 1 : 0);

/** The school's headline figures for a month, one line per area. */
export function schoolFigures(month: string) {
  const att = attendanceFacts();
  const exam = examFacts();
  const fin = feeFacts();
  const staff = getStaffReportFacts();
  const { from, to } = monthRange(month);
  const days = att.schoolDays(from, to);
  const stats = [...att.periodStats(from, to).values()];
  const latest = exam.latestPublished();
  const results = latest ? exam.stats(latest.id) : null;
  const collected = sumOf(fin.months.map((m) => m.collected));
  const billed = sumOf(fin.months.map((m) => m.billed));
  const staffRows = staff.attendance().filter((r) => r.date >= from && r.date <= to && r.status !== "leave" && r.status !== "holiday");
  const help = studentsNeedingHelp();
  return {
    students: directory().length,
    teachers: staff.teachers().length,
    attendance: days.length ? (averageOf(stats.map((s) => s.pct)) ?? 0) : null,
    passRate: results?.passRate ?? null,
    avgGpa: results?.avgGpa ?? null,
    examName: latest?.name ?? null,
    collectionRate: percent(collected, billed),
    outstanding: fin.outstanding,
    staffAttendance: staffRows.length ? percent(staffRows.filter((r) => r.status !== "absent").length, staffRows.length) : null,
    needHelp: help.length,
  };
}

const person = [col("roll", "Roll", "number"), col("name", "Student", "text", "label")];

/** One student's page: details, this year's attendance, the latest published exam and fee dues. */
function studentProfile(id: string): ReportProfile | null {
  const s = directory().find((x) => x.id === id);
  if (!s) return null;
  const att = attendanceFacts();
  const exam = examFacts();
  const fin = feeFacts();
  const link = s.hasProfile ? `/students/${s.id}` : undefined;
  const year = att.periodStats(sessionStart(att.today), att.today).get(s.id);
  const latest = exam.latestPublished();
  const all = latest ? exam.results(latest.id, s.sectionId) : [];
  const result = all.find((r) => r.studentId === s.id);
  const dues = fin.dues.filter((l) => l.studentId === s.id && l.open > 0);
  return {
    name: s.name,
    photoUrl: s.photoUrl,
    line: `${s.className} ${s.section} · Roll ${s.roll}`,
    idLine: `Admission no. ${s.admissionNo}`,
    link,
    details: [
      { label: "Class and roll", value: `${s.className} ${s.section} · Roll ${s.roll}` },
      { label: "Admission number", value: s.admissionNo },
      { label: "Date of birth", value: formatDate(s.dateOfBirth, { fallback: s.dateOfBirth }) },
      { label: "Gender", value: s.gender },
      { label: "Father", value: s.fatherName || "—" },
      { label: "Mother", value: s.motherName || "—" },
      { label: "Parent's phone", value: s.guardianPhone || "—" },
      { label: "Address", value: s.address || "—" },
    ],
    attendance: year ? { period: "this school year", pct: year.pct, present: year.present, late: year.late, absent: year.absent, excused: year.excused, link: `/attendance/students/${s.classId}/${s.sectionId}` } : null,
    exam:
      latest && result
        ? {
            name: latest.name,
            percentage: result.percentage,
            gpa: result.gpa,
            grade: result.grade,
            rank: result.rank,
            classSize: all.length,
            result: result.result,
            total: result.total,
            full: result.full,
            subjects: result.subjects.map((x) => ({ name: exam.subjects.find((v) => v.id === x.subjectId)?.name ?? x.subjectId, marks: x.total, full: x.full, percentage: x.percentage, grade: x.grade, passed: x.passed, absent: x.absent })),
            link: `/exams/${latest.id}/results`,
          }
        : null,
    fees: { due: sumOf(dues.map((l) => l.open)), lines: dues.length, link: "/finance/dues" },
  };
}

export const schoolReports: ReportDefinition[] = [
  {
    id: "monthly-school-pack",
    name: "Monthly School Pack",
    description: "Attendance, exams, fees and staff on one page, with what needs attention.",
    occasion: "monthly",
    area: "official",
    icon: "file",
    permissions: CAN.school,
    filters: [monthFilter("attendance")],
    layout: "portrait",
    source: "Attendance, exam, fee and staff records",
    keywords: ["monthly pack", "school pack", "monthly report", "management report", "summary"],
    title: (f) => `Monthly School Report — ${longMonth(f.month)}`,
    columns: () => [col("area", "Area"), col("item", "What", "text", "label"), col("value", "Figure")],
    run: (f) => {
      const x = schoolFigures(f.month);
      const row = (id: string, area: string, item: string, value: string, to: string): ReportRow => ({ id, to, cells: { area, item, value } });
      return [
        row("students", "Students", "Students on the roll", formatCount(x.students), "/students/list"),
        row("attendance", "Attendance", `Average attendance, ${shortMonth(f.month)}`, x.attendance === null ? "—" : formatPercent(x.attendance), reportPath("attendance-defaulters", { month: f.month })),
        row("pass", "Exams", `Pass rate (${x.examName ?? "no published exam"})`, x.passRate === null ? "—" : formatPercent(x.passRate), reportPath("class-result-sheet")),
        row("gpa", "Exams", "Average GPA", x.avgGpa === null ? "—" : x.avgGpa.toFixed(2), reportPath("subject-analysis")),
        row("collection", "Fees", "Fees collected this school year", formatPercent(x.collectionRate), reportPath("income-expense")),
        row("outstanding", "Fees", "Fees outstanding", formatMoney(x.outstanding), reportPath("dues-aging")),
        row("teachers", "Staff", "Teachers", formatCount(x.teachers), "/teachers/list"),
        row("staff", "Staff", `Staff attendance, ${shortMonth(f.month)}`, x.staffAttendance === null ? "—" : formatPercent(x.staffAttendance), reportPath("staff-attendance", { month: f.month })),
        row("help", "Needs attention", "Students who may need help", formatCount(x.needHelp), "/reports?tab=students"),
      ];
    },
    summary: (_rows, f) => {
      const x = schoolFigures(f.month);
      return [
        { label: "Students", value: formatCount(x.students) },
        { label: "Attendance", value: x.attendance === null ? "—" : formatPercent(x.attendance) },
        { label: "Pass rate", value: x.passRate === null ? "—" : formatPercent(x.passRate) },
        { label: "Fees collected", value: formatPercent(x.collectionRate) },
      ];
    },
    signatures: ["Principal", "Management"],
  },
  {
    id: "annual-school-return",
    name: "Annual School Return",
    description: "The yearly figures the education office asks for.",
    occasion: "official",
    area: "official",
    icon: "shield",
    permissions: CAN.school,
    filters: [],
    layout: "portrait",
    source: "School records as of today",
    keywords: ["annual return", "government", "education office", "school return", "flash report"],
    columns: () => [col("section", "Section"), col("item", "Item", "text", "label"), col("value", "Figure")],
    run: () => {
      const all = directory();
      const teachers = getStaffReportFacts().teachers();
      const x = schoolFigures(attendanceFacts().today.slice(0, 7));
      const scholars = new Set(feeFacts().scholarships.flatMap((s) => s.awards.map((a) => a.studentId)));
      const line = (section: string, item: string, value: string | number): ReportRow => ({ id: `${section}-${item}`, cells: { section, item, value: typeof value === "number" ? formatCount(value) : value } });
      return [
        line("Enrollment", "Total students", all.length),
        line("Enrollment", "Girls", all.filter((s) => s.gender === "Female").length),
        line("Enrollment", "Boys", all.filter((s) => s.gender === "Male").length),
        line("Enrollment", "Classes", new Set(all.map((s) => s.classId)).size),
        line("Enrollment", "Sections", new Set(all.map((s) => s.sectionId)).size),
        line("Enrollment", "Students with scholarships", scholars.size),
        line("Teachers", "Total teachers", teachers.length),
        line("Teachers", "Women", teachers.filter((t) => t.gender === "female").length),
        line("Teachers", "Men", teachers.filter((t) => t.gender === "male").length),
        line("Results", "Pass rate", x.passRate === null ? "—" : formatPercent(x.passRate)),
        line("Results", "Average GPA", x.avgGpa === null ? "—" : x.avgGpa.toFixed(2)),
        line("Attendance", "This month", x.attendance === null ? "—" : formatPercent(x.attendance)),
        line("Fees", "Collected this school year", formatPercent(x.collectionRate)),
      ];
    },
    summary: () => {
      const all = directory();
      return [
        { label: "Students", value: formatCount(all.length) },
        { label: "Girls", value: formatPercent(percent(all.filter((s) => s.gender === "Female").length, all.length)) },
        { label: "Teachers", value: formatCount(getStaffReportFacts().teachers().length) },
      ];
    },
    signatures: ["Principal", "School Management Committee"],
  },
  {
    id: "enrollment-grade-gender",
    name: "Enrollment by Grade & Gender",
    description: "How many girls and boys are in each class.",
    occasion: "official",
    area: "official",
    icon: "chart",
    permissions: CAN.students,
    filters: [],
    layout: "portrait",
    source: "Student records",
    keywords: ["enrollment", "enrolment", "gender", "boys and girls", "students per class"],
    columns: () => [col("class", "Class", "text", "label"), col("girls", "Girls", "number", "sum"), col("boys", "Boys", "number", "sum"), col("other", "Other", "number", "sum", true), col("total", "Total", "number", "sum")],
    run: () =>
      [...groupBy(directory(), (s) => s.classId).entries()]
        .sort((a, b) => Number(a[0].slice(1)) - Number(b[0].slice(1)))
        .map(([classId, list]) => ({
          id: classId,
          to: `/students/list?class=${classId}`,
          cells: {
            class: list[0].className,
            girls: list.filter((s) => s.gender === "Female").length,
            boys: list.filter((s) => s.gender === "Male").length,
            other: list.filter((s) => s.gender === "Other").length,
            total: list.length,
          },
        })),
    summary: (rows) => [
      { label: "Students", value: formatCount(sumOf(numbersOf(rows, "total"))) },
      { label: "Girls", value: formatCount(sumOf(numbersOf(rows, "girls"))) },
      { label: "Boys", value: formatCount(sumOf(numbersOf(rows, "boys"))) },
    ],
    chart: (rows) => ({ kind: "bars", title: "Students by class", unit: "number", points: rows.map((r) => ({ label: String(r.cells.class), value: Number(r.cells.total) })) }),
    signatures: ["Principal"],
  },
  {
    id: "exam-registration",
    name: "Exam Registration List",
    description: "Names, dates of birth and parents of a class, for exam registration.",
    occasion: "official",
    area: "official",
    icon: "list",
    permissions: CAN.exams,
    filters: classAndSection("c10"),
    layout: "landscape",
    source: "Student records",
    keywords: ["registration", "exam registration", "see registration"],
    columns: () => [col("roll", "Roll", "number"), col("name", "Student", "text", "label"), col("admission", "Admission no."), col("class", "Class"), col("gender", "Gender"), col("born", "Date of birth", "date"), col("father", "Father", "text", "none", true), col("mother", "Mother", "text", "none", true)],
    run: (f) =>
      studentsIn(f).map((s) => ({ id: s.id, to: studentLink(s.id), cells: { roll: s.roll, name: s.name, admission: s.admissionNo, class: s.label, gender: s.gender, born: s.dateOfBirth, father: s.fatherName, mother: s.motherName } })),
    summary: (rows) => [{ label: "Students", value: formatCount(rows.length) }],
    signatures: ["Exam Coordinator", "Principal"],
  },
  {
    id: "scholarship-list",
    name: "Scholarship Beneficiaries",
    description: "Students receiving a scholarship and how much.",
    occasion: "official",
    area: "official",
    icon: "star",
    permissions: CAN.fees,
    filters: [classFilter()],
    layout: "portrait",
    source: "Scholarship awards in Fees & Finance",
    keywords: ["scholarship", "beneficiaries", "free students"],
    columns: () => [col("name", "Student", "text", "label"), col("class", "Class"), col("scholarship", "Scholarship"), col("percent", "Discount %", "percent", "avg"), col("parent", "Parent", "text", "none", true), col("phone", "Phone")],
    run: (f) => {
      const awards = feeFacts().scholarships.flatMap((s) => s.awards.map((a) => ({ ...a, scholarship: s.name })));
      const people = new Map(studentsIn(f).map((s) => [s.id, s]));
      return awards.flatMap((a) => {
        const s = people.get(a.studentId);
        if (!s) return [];
        return [{ id: `${a.studentId}-${a.scholarship}`, to: studentLink(s.id), cells: { name: s.name, class: s.label, scholarship: a.scholarship, percent: a.percent, parent: s.guardianName, phone: s.guardianPhone } }];
      }).sort((a, b) => String(a.cells.class).localeCompare(String(b.cells.class), "en", { numeric: true }));
    },
    summary: (rows) => [
      { label: "Students", value: formatCount(new Set(rows.map((r) => `${r.cells.name}|${r.cells.class}`)).size) },
      { label: "Awards", value: formatCount(rows.length) },
    ],
    signatures: ["Accountant", "Principal"],
  },
  {
    id: "class-list-contacts",
    name: "Class List with Contacts",
    description: "A class's students with their parent's phone number.",
    occasion: "anytime",
    area: "students",
    icon: "people",
    permissions: CAN.students,
    filters: oneSection(),
    layout: "portrait",
    source: "Student records",
    keywords: ["class list", "contacts", "phone numbers", "class contacts"],
    columns: () => [...person, col("gender", "Gender", "text", "none", true), col("parent", "Parent"), col("relation", "Relation", "text", "none", true), col("phone", "Phone")],
    run: (f) => studentsIn(f).map((s) => ({ id: s.id, to: studentLink(s.id), cells: { roll: s.roll, name: s.name, gender: s.gender, parent: s.guardianName, relation: s.guardianRelation, phone: s.guardianPhone } })),
    summary: (rows) => [{ label: "Students", value: formatCount(rows.length) }],
    signatures: ["Class Teacher"],
  },
  {
    id: "student-directory",
    name: "Student Directory",
    description: "Every student with class, birth date and address.",
    occasion: "anytime",
    area: "students",
    icon: "list",
    permissions: CAN.students,
    filters: classAndSection(),
    layout: "landscape",
    source: "Student records",
    keywords: ["directory", "all students", "student list", "addresses"],
    columns: () => [col("admission", "Admission no."), col("name", "Student", "text", "label"), col("class", "Class"), col("roll", "Roll", "number", "none", true), col("gender", "Gender"), col("born", "Date of birth", "date", "none", true), col("address", "Address")],
    run: (f) => studentsIn(f).map((s) => ({ id: s.id, to: studentLink(s.id), cells: { admission: s.admissionNo, name: s.name, class: s.label, roll: s.roll, gender: s.gender, born: s.dateOfBirth, address: s.address } })),
    summary: (rows) => [{ label: "Students", value: formatCount(rows.length) }],
  },
  {
    id: "parent-contacts",
    name: "Parent Contact List",
    description: "Parents and their phone numbers, by class.",
    occasion: "anytime",
    area: "students",
    icon: "people",
    permissions: CAN.students,
    filters: classAndSection(),
    layout: "portrait",
    source: "Student records",
    keywords: ["parent phone", "parent contacts", "guardian numbers", "parents"],
    columns: () => [col("parent", "Parent", "text", "label"), col("relation", "Relation", "text", "none", true), col("name", "Student"), col("class", "Class"), col("phone", "Phone")],
    run: (f) => studentsIn(f).map((s) => ({ id: s.id, to: studentLink(s.id), cells: { parent: s.guardianName, relation: s.guardianRelation, name: s.name, class: s.label, phone: s.guardianPhone } })),
    summary: (rows) => [{ label: "Parents", value: formatCount(rows.length) }],
  },
  {
    id: "student-360",
    name: "Student Profile",
    description: "Everything about one student on one page: details, attendance, exam results and fees.",
    occasion: "anytime",
    area: "students",
    icon: "file",
    permissions: CAN.students,
    filters: [...oneSection(), { key: "student", kind: "student", label: "Student", required: true }],
    layout: "portrait",
    source: "Student, attendance, exam and fee records",
    keywords: ["student profile", "360", "student report", "one student"],
    title: () => "Student Profile",
    // The spreadsheet copy: one fact per line, grouped by area.
    columns: () => [col("section", "Area"), col("item", "What", "text", "label"), col("value", "Value")],
    run: (f) => {
      const p = studentProfile(f.student);
      if (!p) return [];
      const line = (section: string, item: string, value: string, link = p.link): ReportRow => ({ id: `${section}-${item}`, to: link, cells: { section, item, value } });
      return [
        ...p.details.map((d) => line("Details", d.label, d.value)),
        line("Attendance", `Attendance, ${p.attendance?.period ?? "this school year"}`, p.attendance ? `${formatPercent(p.attendance.pct)} · ${p.attendance.absent} days absent` : "—", p.attendance?.link),
        ...(p.exam
          ? [
              line("Results", `${p.exam.name} overall`, `${formatPercent(p.exam.percentage)} · GPA ${p.exam.gpa?.toFixed(2) ?? "—"} · Rank ${p.exam.rank ?? "—"}`, p.exam.link),
              ...p.exam.subjects.map((x) => line("Results", x.name, x.absent ? "Absent" : `${x.marks} / ${x.full} (${x.grade})`, p.exam!.link)),
            ]
          : [line("Results", "Latest exam", "No published result")]),
        line("Fees", "Amount due", formatMoney(p.fees.due), p.fees.link),
      ];
    },
    profile: (f) => studentProfile(f.student),
    summary: (_rows, f) => {
      const p = studentProfile(f.student);
      if (!p) return [];
      const passed = p.exam ? p.exam.subjects.filter((x) => x.passed && !x.absent).length : 0;
      return [
        { label: "Attendance", value: p.attendance ? formatPercent(p.attendance.pct) : "—", hint: p.attendance ? `${p.attendance.absent} days absent this year` : "No register yet", tone: p.attendance && p.attendance.pct < 75 ? "warning" : undefined, to: p.attendance?.link },
        { label: "Latest exam", value: p.exam ? formatPercent(p.exam.percentage) : "—", hint: p.exam ? `${p.exam.name} · Grade ${p.exam.grade}` : "No published result", to: p.exam?.link },
        { label: "Class rank", value: p.exam?.rank ? `${p.exam.rank}` : "—", hint: p.exam ? `out of ${p.exam.classSize} in the section` : undefined },
        { label: "Subjects passed", value: p.exam ? `${passed} / ${p.exam.subjects.length}` : "—", hint: p.exam ? (passed === p.exam.subjects.length ? "Passed every subject" : `${p.exam.subjects.length - passed} to improve`) : undefined, tone: p.exam && passed < p.exam.subjects.length ? "danger" : undefined },
        { label: "Fees due", value: formatMoney(p.fees.due), hint: p.fees.due ? "Outstanding" : "All fees cleared", tone: p.fees.due ? "danger" : undefined, to: p.fees.link },
      ];
    },
    signatures: ["Class Teacher", "Principal"],
  },
  {
    id: "birthday-list",
    name: "Birthday List",
    description: "Students with a birthday in the chosen month.",
    occasion: "anytime",
    area: "students",
    icon: "cake",
    permissions: CAN.students,
    filters: [monthFilter("attendance"), classFilter()],
    layout: "portrait",
    source: "Student records",
    keywords: ["birthday", "birthdays", "born this month"],
    title: (f) => `Birthdays — ${longMonth(f.month)}`,
    columns: () => [col("day", "Date"), col("name", "Student", "text", "label"), col("class", "Class"), col("age", "Turns", "number")],
    run: (f: FilterValues) => {
      const month = f.month.slice(5);
      return studentsIn(f)
        .filter((s) => s.dateOfBirth.slice(5, 7) === month)
        .sort((a, b) => a.dateOfBirth.slice(8).localeCompare(b.dateOfBirth.slice(8)))
        .map((s) => ({
          id: s.id,
          to: studentLink(s.id),
          cells: { day: `${Number(s.dateOfBirth.slice(8))} ${shortMonth(f.month)}`, name: s.name, class: s.label, age: ageOn(s.dateOfBirth, `${f.month.slice(0, 4)}-${s.dateOfBirth.slice(5)}`) },
        }));
    },
    summary: (rows) => [{ label: "Birthdays", value: formatCount(rows.length) }],
  },
];
