/**
 * The five Overview tabs. Every figure comes from the module facts the report
 * catalogue uses; this file only picks and arranges them.
 */
import { formatCount, formatPercent, formatMoney } from "@/lib/format";
import { AGING_BUCKETS, bucketOf, daysOverdue } from "@/lib/finance/aging";
import { averageOf, groupBy, percent, sumOf } from "@/lib/reports/aggregate";
import { attendanceFacts, directory, examFacts, feeFacts, studentLink, studentsNeedingHelp } from "@/lib/reports/catalogue/shared";
import { classScore, delta, movers } from "@/lib/reports/compare";
import { REASON_LABEL, WARNING_RULES } from "@/lib/reports/earlyWarning";
import { reportPath } from "@/lib/reports/filters";
import { monthRange, monthsBetween, previousTerm, sessionName, shortMonth, termLabel, termOf, termRange } from "@/lib/reports/periods";
import { findReport } from "@/lib/reports/registry";
import { departmentName, DEPARTMENTS } from "@/lib/teachers";
import { parseIsoDay } from "@/lib/dates";
import { getStaffReportFacts } from "@/services/teacherService";
import { TERM_HISTORY } from "@/mocks/reports";
import type { StudentResult } from "@/types/exam";
import type { FilterValues, MatrixCell, OverviewBlock, OverviewData, OverviewKpi, OverviewQuery, PeopleBlock, ReportColumn, TermId, TrendBlock } from "@/types/reports";

const ALL = "all";
const round1 = (n: number) => Math.round(n * 10) / 10;
const inClass = (classId: string, q: OverviewQuery) => q.classId === ALL || classId === q.classId;
const classIdOf = (sectionId: string) => sectionId.split("-")[0];
const shortOf = (sectionId: string) => sectionId.slice(1).replace("-", "");
const band = (v: number, good: number, watch: number): MatrixCell["band"] => (v >= good ? "good" : v >= watch ? "watch" : "low");
const col = (key: string, label: string, type: ReportColumn["type"] = "text"): ReportColumn => ({ key, label, type });

interface Period {
  term: TermId;
  previous: TermId | null;
  label: string;
  compareLabel: string;
}

function periodOf(q: OverviewQuery): Period {
  const session = sessionName(examFacts().today);
  const previous = previousTerm(q.term);
  return {
    term: q.term,
    previous: q.compare ? previous : null,
    label: termLabel(q.term, session),
    compareLabel: previous ? termOf(previous).label : "last session",
  };
}

/* ── Attendance helpers ───────────────────────────────────────────────── */

const scopedStudents = (q: OverviewQuery) => directory().filter((s) => inClass(s.classId, q));

/** Average attendance of the scoped students between two dates (null = no school days). */
function attendanceBetween(from: string, to: string, ids: string[]): number | null {
  const att = attendanceFacts();
  if (!att.schoolDays(from, to).length) return null;
  const stats = att.periodStats(from, to);
  return averageOf(ids.map((id) => stats.get(id)?.pct).filter((v): v is number => v !== undefined));
}

/** One value per month of a term. */
function monthly<T>(term: TermId, today: string, value: (month: string) => T): { month: string; value: T | null }[] {
  const t = termOf(term);
  const { from } = termRange(term, today);
  const end = `${from.slice(0, 4)}-${String(t.endMonth).padStart(2, "0")}-28`;
  return monthsBetween(from, end).map((month) => ({ month, value: month <= today.slice(0, 7) ? value(month) : null }));
}

const monthAttendance = (term: TermId, ids: string[]) => {
  const att = attendanceFacts();
  return monthly(term, att.today, (m) => {
    const { from, to } = monthRange(m);
    return attendanceBetween(from, to, ids);
  });
};

/** Fee collection % per month, school wide or for one class (individual bills exist from November). */
const monthCollection = (term: TermId) => {
  const fin = feeFacts();
  return monthly(term, fin.today, (m) => {
    const row = fin.months.find((x) => x.month === m);
    return row && row.billed ? percent(row.collected, row.billed) : null;
  });
};

function termCollection(term: TermId): number | null {
  const fin = feeFacts();
  const { from, to } = termRange(term, fin.today);
  const months = fin.months.filter((m) => m.month >= from.slice(0, 7) && m.month <= to.slice(0, 7));
  const billed = sumOf(months.map((m) => m.billed));
  return billed ? percent(sumOf(months.map((m) => m.collected)), billed) : null;
}

/** Share of each class's bills (this month plus anything owed) that has been paid. */
function collectionByClass(): Map<string, number> {
  const fin = feeFacts();
  const collected = new Map<string, number>();
  const due = new Map<string, number>();
  const classOf = (id: string) => fin.student(id)?.classId ?? "";
  for (const r of fin.receipts) if (r.paidAt.startsWith(fin.month)) collected.set(classOf(r.studentId), (collected.get(classOf(r.studentId)) ?? 0) + r.amount);
  for (const l of fin.dues) due.set(classOf(l.studentId), (due.get(classOf(l.studentId)) ?? 0) + l.open);
  const out = new Map<string, number>();
  for (const id of new Set([...collected.keys(), ...due.keys()])) {
    const c = collected.get(id) ?? 0;
    out.set(id, percent(c, c + (due.get(id) ?? 0)));
  }
  return out;
}

function overdueFamilies(days: number, q: OverviewQuery) {
  const fin = feeFacts();
  return new Set(fin.dues.filter((l) => daysOverdue(l.dueDate, fin.today) >= days && inClass(fin.student(l.studentId)?.classId ?? "", q)).map((l) => l.studentId));
}

/* ── Exam helpers ─────────────────────────────────────────────────────── */

function examData(q: OverviewQuery) {
  const exam = examFacts();
  const latest = exam.latestPublished();
  const results = latest ? exam.results(latest.id).filter((r) => inClass(classIdOf(r.sectionId), q)) : [];
  const previousOf = (r: StudentResult) => averageOf(r.subjects.map((s) => exam.previousPercent(r.studentId, s.subjectId)).filter((v): v is number => v !== null));
  const passRate = results.length ? percent(results.filter((r) => r.result === "pass").length, results.length) : null;
  const gpas = results.map((r) => r.gpa).filter((g): g is number => g !== null);
  const bands = [...exam.bands()].sort((a, b) => b.min - a.min);
  const pointFor = (pct: number) => bands.find((b) => pct >= b.min)?.gradePoint ?? 0;
  const previousGpas = results
    .filter((r) => r.gpa !== null)
    .flatMap((r) => {
      const marks = r.subjects.map((s) => exam.previousPercent(r.studentId, s.subjectId)).filter((v): v is number => v !== null);
      return marks.length ? [sumOf(marks.map(pointFor)) / marks.length] : [];
    });
  const subjects = exam.subjects.map((subject) => {
    const now = results.flatMap((r) => r.subjects.filter((s) => s.subjectId === subject.id && !s.absent).map((s) => s.percentage));
    const before = results.map((r) => exam.previousPercent(r.studentId, subject.id)).filter((v): v is number => v !== null);
    return { subject, now: averageOf(now), before: averageOf(before) };
  });
  return {
    exam,
    latest,
    results,
    previousOf,
    passRate,
    previousPassRate: results.length ? exam.previousPassRate(results) : null,
    avgGpa: averageOf(gpas, 2),
    previousGpa: averageOf(previousGpas, 2),
    subjects,
  };
}

/* ── Shared KPI builders ──────────────────────────────────────────────── */

function studentsKpi(q: OverviewQuery, p: Period): OverviewKpi {
  const students = scopedStudents(q);
  const att = attendanceFacts();
  const { from } = termRange(q.term, att.today);
  const joined = students.filter((s) => s.admissionDate >= from).length;
  const history = q.classId === ALL ? students.length - TERM_HISTORY.students : joined;
  return {
    id: "students",
    label: "Students",
    value: students.length,
    format: "number",
    delta: p.previous ? delta(students.length, students.length - history, { digits: 0, suffix: `since ${p.compareLabel}` }) : undefined,
    explain: "Every student currently on a class register.",
    to: q.classId === ALL ? "/students/list" : `/students/list?class=${q.classId}`,
  };
}

function attendanceKpi(q: OverviewQuery, p: Period): OverviewKpi {
  const att = attendanceFacts();
  const day = att.latestSchoolDay();
  const ids = scopedStudents(q).map((s) => s.id);
  const today = q.classId === ALL ? att.counts(day).pct : (attendanceBetween(day, day, ids) ?? 0);
  const prev = p.previous ? termRange(p.previous, att.today) : null;
  return {
    id: "attendance",
    label: "Attendance",
    value: today,
    format: "percent",
    delta: prev ? delta(today, attendanceBetween(prev.from, prev.to, ids), { unit: "%", suffix: `from ${p.compareLabel}` }) : undefined,
    explain: "Students who came to school on the latest school day (present or late), out of all students. The change compares it with the average of the earlier term.",
    to: reportPath("attendance-summary", { date: day, ...(q.classId !== ALL ? { classId: q.classId } : {}) }),
  };
}

function passKpi(data: ReturnType<typeof examData>, q: OverviewQuery): OverviewKpi {
  return {
    id: "pass",
    label: "Pass Rate",
    value: data.passRate ?? 0,
    format: "percent",
    delta: q.compare ? delta(data.passRate, data.previousPassRate, { unit: "%", suffix: "from last final" }) : undefined,
    explain: `Students who passed every subject in the ${data.latest?.name ?? "latest published exam"}, out of those who sat it. Compared with the same students in last session's final.`,
    to: data.latest ? reportPath("class-result-sheet", { exam: data.latest.id, ...(q.classId !== ALL ? { classId: q.classId } : {}) }) : "/exams/results",
  };
}

function collectionKpi(q: OverviewQuery, p: Period): OverviewKpi {
  const fin = feeFacts();
  const billed = sumOf(fin.months.map((m) => m.billed));
  const value = q.classId === ALL ? percent(sumOf(fin.months.map((m) => m.collected)), billed) : (collectionByClass().get(q.classId) ?? 0);
  const previous = p.previous && q.classId === ALL ? termCollection(p.previous) : null;
  return {
    id: "fees",
    label: "Fees Collected",
    value,
    format: "percent",
    delta: delta(value, previous, { unit: "%", suffix: `from ${p.compareLabel}` }),
    explain:
      q.classId === ALL
        ? "Money received this school year out of everything billed this school year."
        : "Money received from this class this month, out of that plus what it still owes.",
    to: reportPath("income-expense"),
  };
}

function staffKpi(): OverviewKpi {
  const staff = getStaffReportFacts();
  const day = attendanceFacts().latestSchoolDay();
  const summary = staff.daySummary(day);
  return {
    id: "staff",
    label: "Staff Present Today",
    value: summary.present,
    of: summary.total,
    format: "number",
    explain: "Teachers who have checked in on the latest school day, out of all active teachers.",
    to: "/attendance/teachers",
  };
}

/* ── Overview ─────────────────────────────────────────────────────────── */

function glanceTrend(q: OverviewQuery, p: Period): TrendBlock {
  const ids = scopedStudents(q).map((s) => s.id);
  const now = monthAttendance(q.term, ids);
  const fees = monthCollection(q.term);
  const before = p.previous ? monthAttendance(p.previous, ids) : [];
  const feesBefore = p.previous ? monthCollection(p.previous) : [];
  return {
    kind: "trend",
    title: "This Term at a Glance",
    explain: "Average attendance and the share of fees collected, month by month. Dashed lines show the earlier term.",
    unit: "percent",
    points: now.map((m, i) => ({
      label: shortMonth(m.month),
      values: {
        attendance: m.value,
        fees: fees[i]?.value ?? null,
        ...(p.previous ? { attendancePrev: before[i]?.value ?? null, feesPrev: feesBefore[i]?.value ?? null } : {}),
      },
    })),
    series: [
      { key: "attendance", label: "Attendance %" },
      { key: "fees", label: "Fee collection %" },
      ...(p.previous
        ? [
            { key: "attendancePrev", label: `Attendance, ${p.compareLabel}`, previous: true },
            { key: "feesPrev", label: `Fees, ${p.compareLabel}`, previous: true },
          ]
        : []),
    ],
  };
}

function attention(q: OverviewQuery): OverviewBlock {
  const att = attendanceFacts();
  const help = studentsNeedingHelp(q.classId);
  const days = att.recentDays(25);
  const week = days.slice(-5);
  const earlier = days.slice(0, -5);
  const nowStats = att.periodStats(week[0], week[week.length - 1]);
  const beforeStats = att.periodStats(earlier[0], earlier[earlier.length - 1]);
  const drops = att.sections
    .filter((s) => inClass(s.classId, q))
    .map((s) => {
      const ids = att.rosterOf(s.sectionId).map((x) => x.id);
      const avg = (m: typeof nowStats) => averageOf(ids.map((id) => m.get(id)?.pct ?? 100)) ?? 0;
      return { section: s, drop: round1(avg(beforeStats) - avg(nowStats)) };
    })
    .sort((a, b) => b.drop - a.drop);
  const data = examData(q);
  const weakest = data.subjects.filter((s) => s.now !== null).sort((a, b) => (a.now ?? 0) - (b.now ?? 0))[0];
  const families = overdueFamilies(30, q).size;
  const items: Extract<OverviewBlock, { kind: "attention" }>["items"] = [
    { id: "help", icon: "people", tone: "info", text: `${help.length} students may need help (attendance, marks or fees)`, chip: formatCount(help.length), chipTone: "danger", to: `/reports?tab=students${q.classId !== ALL ? `&class=${q.classId}` : ""}` },
  ];
  if (drops[0] && drops[0].drop > 0) {
    const s = drops[0].section;
    items.push({ id: "drop", icon: "calendar", tone: "orange", text: `Class ${s.label} attendance dropped this week`, chip: `−${Math.round(drops[0].drop)}%`, chipTone: "warning", to: `/attendance/students/${s.classId}/${s.section}` });
  }
  if (weakest) items.push({ id: "subject", icon: "ledger", tone: "violet", text: `${weakest.subject.name} results are lowest this term`, chip: formatPercent(weakest.now ?? 0, 0), chipTone: "warning", to: "/reports?tab=academics" });
  items.push({ id: "fees", icon: "wallet", tone: "success", text: `${families} families have fees overdue by 30+ days`, chip: formatCount(families), chipTone: "warning", to: reportPath("dues-aging", q.classId !== ALL ? { classId: q.classId } : {}) });
  return { kind: "attention", title: "Needs Your Attention", explain: `Students are flagged for attendance below ${att.rules.atRiskThreshold}%, marks down more than ${WARNING_RULES.maxDrop} points, fees ${WARNING_RULES.overdueDays}+ days overdue, or ${WARNING_RULES.lateInWeek} late arrivals in a week.`, items };
}

function classesCompared(q: OverviewQuery): OverviewBlock {
  const att = attendanceFacts();
  const { from, to } = termRange(q.term, att.today);
  const stats = att.periodStats(from, to);
  const data = examData({ ...q, classId: ALL });
  const fees = collectionByClass();
  const byClass = groupBy(data.results, (r) => classIdOf(r.sectionId));
  const items = [...groupBy(directory(), (s) => s.classId).entries()]
    .filter(([classId]) => inClass(classId, q))
    .map(([classId, students]) => {
      const results = byClass.get(classId) ?? [];
      const score = classScore({
        results: results.length ? percent(results.filter((r) => r.result === "pass").length, results.length) : null,
        attendance: averageOf(students.map((s) => stats.get(s.id)?.pct ?? 100)),
        fees: fees.get(classId) ?? null,
      });
      return { id: classId, label: students[0].className, value: score ?? 0, to: reportPath("class-result-sheet", { classId }) };
    })
    .sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  return { kind: "bars", title: "Classes Compared", explain: "Each class's score: exam pass rate counts for half, attendance this term for 30%, and fees paid for 20%.", unit: "percent", style: "single", items };
}

function mostUsed(recent: Record<string, string>): OverviewBlock {
  const ids = ["attendance-summary", "fee-day-book", "mark-ledger", "class-list-contacts"];
  return {
    kind: "reports",
    title: "Your Most Used Reports",
    explain: "The reports you run most often.",
    items: ids.map((id) => {
      const r = findReport(id)!;
      return { id, name: r.name, icon: r.icon, area: r.area, lastRunAt: recent[id] ?? null, to: reportPath(id) };
    }),
  };
}

function overviewTab(q: OverviewQuery, p: Period, recent: Record<string, string>) {
  const data = examData(q);
  return {
    kpis: [studentsKpi(q, p), attendanceKpi(q, p), passKpi(data, q), collectionKpi(q, p), staffKpi()],
    rows: [
      [glanceTrend(q, p), attention(q)],
      [classesCompared(q), mostUsed(recent)],
    ] as [OverviewBlock, OverviewBlock][],
  };
}

/* ── Students ─────────────────────────────────────────────────────────── */

function studentsTab(q: OverviewQuery, p: Period) {
  const att = attendanceFacts();
  const students = scopedStudents(q);
  const ids = students.map((s) => s.id);
  const { from, to } = termRange(q.term, att.today);
  const stats = att.periodStats(from, to);
  const help = studentsNeedingHelp(q.classId);
  const joined = students.filter((s) => s.admissionDate >= from && s.admissionDate <= to);
  const now = monthAttendance(q.term, ids);
  const before = p.previous ? monthAttendance(p.previous, ids) : [];
  const previousStats = p.previous ? att.periodStats(termRange(p.previous, att.today).from, termRange(p.previous, att.today).to) : null;
  const groups = q.classId === ALL ? groupBy(students, (s) => s.classId) : groupBy(students, (s) => s.sectionId);
  const ordered = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], "en", { numeric: true }));
  const months = now.filter((m) => m.value !== null).map((m) => m.month);
  const sections = att.sections.filter((s) => inClass(s.classId, q) && (q.classId !== ALL || s.grade >= 6));

  const ranked = students.map((s) => ({ s, x: stats.get(s.id) })).filter((r) => r.x);
  const person = (r: (typeof ranked)[number], value: string, caption: string) => ({ id: r.s.id, name: r.s.name, photoUrl: r.s.photoUrl, subtitle: `Class ${r.s.label}`, value, caption, to: studentLink(r.s.id) });
  const improvement = previousStats ? movers(ranked, (r) => (r.x!.pct - (previousStats.get(r.s.id)?.pct ?? r.x!.pct))) : null;
  const best: PeopleBlock = improvement
    ? { kind: "people", title: "Attendance Up the Most", explain: `The biggest rise in attendance since ${p.compareLabel}.`, tone: "good", items: improvement.improved.map((r) => person(r, `+${Math.round(r.x!.pct - previousStats!.get(r.s.id)!.pct)}%`, "Attendance")), viewAll: { label: "View all", to: reportPath("term-attendance", { term: q.term, classId: q.classId }) } }
    : { kind: "people", title: "Best Attendance", explain: "The highest attendance this term.", tone: "good", items: [...ranked].sort((a, b) => b.x!.pct - a.x!.pct).slice(0, 3).map((r) => person(r, formatPercent(r.x!.pct, 0), "Attendance")), viewAll: { label: "View all", to: reportPath("term-attendance", { term: q.term, classId: q.classId }) } };
  const absent: PeopleBlock = {
    kind: "people",
    title: "Absent the Most",
    explain: "The most days missed this term.",
    tone: "bad",
    items: [...ranked].sort((a, b) => b.x!.absent - a.x!.absent).slice(0, 3).map((r) => person(r, `${r.x!.absent} days`, "Absent")),
    action: { label: "Inform class teacher", message: "The class teachers have been informed." },
  };

  return {
    kpis: [
      studentsKpi(q, p),
      attendanceKpi(q, p),
      { id: "help", label: "May Need Help", value: help.length, format: "number" as const, explain: `Students with low attendance (below ${att.rules.atRiskThreshold}%), marks down more than ${WARNING_RULES.maxDrop} points, fees ${WARNING_RULES.overdueDays}+ days overdue, or ${WARNING_RULES.lateInWeek} late arrivals this week.`, to: reportPath("attendance-defaulters", q.classId !== ALL ? { classId: q.classId } : {}), action: { label: "View list", to: reportPath("attendance-defaulters", q.classId !== ALL ? { classId: q.classId } : {}) } },
      { id: "new", label: "New This Term", value: joined.length, format: "number" as const, explain: "Students whose admission date falls in this term.", to: "/students/list?tab=new" },
    ],
    rows: [
      [
        {
          kind: "trend",
          title: "Attendance by Month",
          explain: "Average attendance of these students, month by month.",
          unit: "percent",
          points: now.map((m, i) => ({ label: shortMonth(m.month), values: { attendance: m.value, ...(p.previous ? { previous: before[i]?.value ?? null } : {}) } })),
          series: [{ key: "attendance", label: "This term" }, ...(p.previous ? [{ key: "previous", label: p.compareLabel, previous: true }] : [])],
        },
        {
          kind: "bars",
          title: q.classId === ALL ? "Students by Class" : "Students by Section",
          explain: "How many students are on each register.",
          unit: "number",
          style: "single",
          items: ordered.map(([id, list]) => ({ id, label: q.classId === ALL ? list[0].grade.toString() : list[0].label, value: list.length, to: `/students/list?class=${list[0].classId}` })),
        },
      ],
      [
        {
          kind: "matrix",
          title: "Class × Month Attendance",
          explain: "Average attendance of each section in each month. Choose a square to open the register.",
          rowHeader: "Class",
          columns: months.map((m) => ({ id: m, label: shortMonth(m) })),
          rows: sections.map((s) => {
            const own = att.rosterOf(s.sectionId).map((x) => x.id);
            return {
              id: s.sectionId,
              label: s.label,
              cells: Object.fromEntries(
                months.map((m) => {
                  const r = monthRange(m);
                  const v = attendanceBetween(r.from, r.to, own);
                  const cell: MatrixCell = { value: v, display: v === null ? "—" : formatPercent(v, 0), band: v === null ? "none" : band(v, 92, 88), tooltip: `${s.label} · ${shortMonth(m)} · ${v === null ? "no data" : formatPercent(v)}`, to: reportPath("attendance-register", { month: m, classId: s.classId, sectionId: s.section }) };
                  return [m, cell];
                }),
              ),
            };
          }),
        },
        {
          kind: "table",
          title: "Students Who May Need Help",
          explain: "Those with the most warning signs first.",
          columns: [col("name", "Student"), col("class", "Class"), col("reasons", "Why"), col("count", "Signs", "number")],
          rows: help.slice(0, 7).map(({ student, warnings }) => ({
            id: student.id,
            to: studentLink(student.id),
            photoUrl: student.photoUrl,
            cells: { name: student.name, class: student.label, reasons: warnings.map((w) => REASON_LABEL[w.reason]).join(", "), count: warnings.length },
          })),
          viewAll: { label: "View all", to: reportPath("attendance-defaulters", q.classId !== ALL ? { classId: q.classId } : {}) },
        },
      ],
      [best, absent],
    ] as [OverviewBlock, OverviewBlock][],
  };
}

/* ── Academics ────────────────────────────────────────────────────────── */

function academicsTab(q: OverviewQuery) {
  const data = examData(q);
  const { exam, latest, results } = data;
  const examId = latest?.id ?? "";
  const scope: FilterValues = q.classId !== ALL ? { classId: q.classId } : {};
  const ledger = (extra: Record<string, string> = {}) => reportPath("mark-ledger", { exam: examId, ...scope, ...extra });
  const failed = results.filter((r) => r.result === "fail").length;
  const aPlus = results.filter((r) => r.grade === "A+").length;
  const lowest = data.subjects.filter((s) => s.now !== null).sort((a, b) => (a.now ?? 0) - (b.now ?? 0))[0]?.subject.id;
  const bands = exam.bands();
  const graded = results.filter((r) => r.gpa !== null);
  const sections = exam.sections.filter((s) => results.some((r) => r.sectionId === s.id) && (q.classId !== ALL || (s.grade >= 6 && s.grade <= 10))).sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section));

  const teacherRows = exam.teachers
    .flatMap((t) => {
      const own = exam.assignments.filter((a) => a.teacherId === t.id && exam.subjects.some((s) => s.id === a.subjectId));
      if (!own.length) return [];
      const subjectId = own[0].subjectId;
      const sectionIds = new Set(own.filter((a) => a.subjectId === subjectId).map((a) => a.sectionId));
      const mine = results.filter((r) => sectionIds.has(r.sectionId));
      const now = averageOf(mine.flatMap((r) => r.subjects.filter((s) => s.subjectId === subjectId && !s.absent).map((s) => s.percentage)));
      if (now === null) return [];
      const before = averageOf(mine.map((r) => exam.previousPercent(r.studentId, subjectId)).filter((v): v is number => v !== null));
      const grades = [...sectionIds].map((id) => Number(classIdOf(id).slice(1)));
      const lo = Math.min(...grades);
      const hi = Math.max(...grades);
      return [{
        id: t.id,
        to: `/teachers/${t.id}`,
        photoUrl: t.photoUrl,
        change: before === null ? undefined : round1(now - before),
        trend: before === null ? undefined : [before, round1((before + now) / 2), now],
        cells: { name: t.name, subject: exam.subjects.find((s) => s.id === subjectId)?.name ?? subjectId, classes: lo === hi ? String(lo) : `${lo}–${hi}`, average: now, change: before === null ? null : round1(now - before) },
      }];
    })
    .sort((a, b) => Number(b.cells.average) - Number(a.cells.average));

  const moved = movers(results, (r) => {
    const before = data.previousOf(r);
    return before === null ? null : r.percentage - before;
  });
  const names = new Map(results.map((r) => [r.studentId, directory().find((s) => s.id === r.studentId)]));
  const tile = (r: (typeof results)[number]) => {
    const s = names.get(r.studentId);
    const diff = Math.round(r.percentage - (data.previousOf(r) ?? r.percentage));
    return { id: r.studentId, name: r.name, photoUrl: r.photoUrl, subtitle: `Class ${s?.label ?? shortOf(r.sectionId)}`, value: `${diff > 0 ? "+" : "−"}${Math.abs(diff)}%`, caption: "Average", to: studentLink(r.studentId) };
  };

  return {
    kpis: [
      { id: "gpa", label: "Average GPA", value: data.avgGpa ?? 0, format: "gpa" as const, delta: q.compare ? delta(data.avgGpa, data.previousGpa, { digits: 2 }) : undefined, explain: `The average grade point of students with letter grades in the ${latest?.name ?? "latest published exam"}.`, to: reportPath("subject-analysis", { exam: examId, ...scope }) },
      passKpi(data, q),
      { id: "aplus", label: "A+ Students", value: aPlus, format: "number" as const, explain: "Students whose overall grade is A+.", to: reportPath("toppers-reexam", { exam: examId, ...scope }) },
      { id: "failed", label: "Students Who Failed", value: failed, format: "number" as const, explain: "Students who did not pass at least one subject and need a re-exam.", to: reportPath("toppers-reexam", { exam: examId, ...scope }), action: { label: "View list", to: reportPath("toppers-reexam", { exam: examId, ...scope }) } },
    ],
    rows: [
      [
        {
          kind: "bars",
          title: q.compare ? "Subjects: This Exam vs Last Final" : "Subjects",
          explain: `Average % in each subject in the ${latest?.name ?? "latest exam"}, beside last session's final.`,
          unit: "percent",
          style: q.compare ? "grouped" : "single",
          currentLabel: latest?.name ?? "This exam",
          previousLabel: "Last final",
          items: data.subjects.filter((s) => s.now !== null).map((s) => ({
            id: s.subject.id,
            label: s.subject.name,
            value: s.now ?? 0,
            previous: q.compare ? (s.before ?? undefined) : undefined,
            tone: s.subject.id === lowest ? "warning" : undefined,
            flag: s.subject.id === lowest ? "Lowest" : undefined,
            to: reportPath("subject-analysis", { exam: examId, ...scope }),
          })),
        },
        {
          kind: "bars",
          title: "Grades",
          explain: "How many students got each overall grade.",
          unit: "number",
          style: "scale",
          items: bands.map((b) => ({ id: b.grade, label: b.grade, value: graded.filter((r) => r.grade === b.grade).length, tone: b.tone, to: ledger() })),
          viewAll: { label: "View", to: ledger() },
        },
      ],
      [
        {
          kind: "matrix",
          title: "Class × Subject Results",
          explain: "Average % of each section in each subject. Choose a square to see the students.",
          rowHeader: "Class",
          columns: exam.subjects.map((s) => ({ id: s.id, label: s.name })),
          rows: sections.map((sec) => {
            const own = results.filter((r) => r.sectionId === sec.id);
            return {
              id: sec.id,
              label: sec.short,
              cells: Object.fromEntries(
                exam.subjects.map((subject) => {
                  const now = averageOf(own.flatMap((r) => r.subjects.filter((s) => s.subjectId === subject.id && !s.absent).map((s) => s.percentage)));
                  const before = averageOf(own.map((r) => exam.previousPercent(r.studentId, subject.id)).filter((v): v is number => v !== null));
                  const diff = now !== null && before !== null ? Math.round(now - before) : null;
                  const cell: MatrixCell = {
                    value: now,
                    display: now === null ? "—" : formatPercent(now, 0),
                    band: now === null ? "none" : band(now, 75, 68),
                    tooltip: `${sec.short} · ${subject.name} · ${now === null ? "no marks" : formatPercent(now, 0)}${diff !== null ? ` · ${diff >= 0 ? "up" : "down"} ${Math.abs(diff)}%` : ""}`,
                    to: reportPath("mark-ledger", { exam: examId, classId: classIdOf(sec.id), sectionId: sec.section }),
                  };
                  return [subject.id, cell];
                }),
              ),
            };
          }),
        },
        {
          kind: "table",
          title: "Teacher-wise Results",
          explain: "The average of each teacher's own sections in their subject, and the change from last session's final.",
          note: "Compare teachers of the same subject",
          columns: [col("name", "Teacher"), col("subject", "Subject"), col("classes", "Classes"), col("average", "Avg. %", "percent"), col("change", "Change", "decimal")],
          rows: teacherRows.slice(0, 5),
          viewAll: { label: "View all", to: "/teachers/performance" },
        },
      ],
      [
        { kind: "people", title: "Most Improved", explain: "The biggest rise in average since last session's final.", tone: "good", items: moved.improved.map(tile), viewAll: { label: "View all", to: reportPath("annual-results", { exam: examId, ...scope }) } },
        { kind: "people", title: "Dropped the Most", explain: "The biggest fall in average since last session's final.", tone: "bad", items: moved.dropped.map(tile), action: { label: "Inform class teacher", message: "The class teachers have been informed." } },
      ],
    ] as [OverviewBlock, OverviewBlock][],
  };
}

/* ── Fees ─────────────────────────────────────────────────────────────── */

function feesTab(q: OverviewQuery, p: Period) {
  const fin = feeFacts();
  const dues = fin.dues.filter((l) => inClass(fin.student(l.studentId)?.classId ?? "", q));
  const outstanding = sumOf(dues.map((l) => l.open));
  const families = overdueFamilies(30, q);
  const monthReceipts = fin.receipts.filter((r) => r.paidAt.startsWith(fin.month) && inClass(fin.student(r.studentId)?.classId ?? "", q));
  const lastMonth = fin.months.at(-2);
  const collected = sumOf(monthReceipts.map((r) => r.amount));
  const { from, to } = termRange(q.term, fin.today);
  const months = fin.months.filter((m) => m.month >= from.slice(0, 7) && m.month <= to.slice(0, 7));
  const classes = [...groupBy(directory().filter((s) => inClass(s.classId, q)), (s) => s.classId).entries()].sort((a, b) => Number(a[0].slice(1)) - Number(b[0].slice(1)));
  const byClass = collectionByClass();
  const owedBy = new Map<string, number>();
  for (const l of dues) owedBy.set(l.studentId, (owedBy.get(l.studentId) ?? 0) + l.open);
  const scope: FilterValues = q.classId !== ALL ? { classId: q.classId } : {};
  const personOf = (id: string, value: string, caption: string) => {
    const s = fin.student(id)!;
    return { id, name: s.name, photoUrl: s.photoUrl, subtitle: `Class ${s.label}`, value, caption, to: studentLink(id) };
  };

  return {
    kpis: [
      collectionKpi(q, p),
      { id: "outstanding", label: "Outstanding", value: outstanding, format: "money" as const, explain: "Everything billed up to this month that has not been paid.", to: reportPath("dues-aging", scope) },
      { id: "overdue", label: "Overdue 30+ Days", value: families.size, format: "number" as const, explain: "Students with at least one bill unpaid 30 days or more after its due date.", to: "/finance/dues", action: { label: "View list", to: "/finance/dues" } },
      { id: "month", label: "Collected This Month", value: collected, format: "money" as const, delta: q.compare && q.classId === ALL && lastMonth ? delta(Math.round(collected / 100), Math.round(lastMonth.collected / 100), { digits: 0, suffix: `vs ${lastMonth.label}` }) : undefined, explain: "Receipts issued this month.", to: reportPath("fee-day-book") },
    ],
    rows: [
      [
        {
          kind: "bars",
          title: "Billed and Collected",
          explain: "Fees billed and money collected in each month of the term (whole school).",
          unit: "money",
          style: "grouped",
          currentLabel: "Collected",
          previousLabel: "Billed",
          items: months.map((m) => ({ id: m.month, label: shortMonth(m.month), value: m.collected, previous: m.billed, to: reportPath("income-expense") })),
        },
        {
          kind: "bars",
          title: "How Long Fees Are Due",
          explain: "Outstanding money by how many days it is past its due date.",
          unit: "money",
          style: "scale",
          items: AGING_BUCKETS.map((b, i) => ({ id: b.id, label: b.label.replace(" days", "d"), value: sumOf(dues.filter((l) => bucketOf(daysOverdue(l.dueDate, fin.today)) === b.id).map((l) => l.open)), tone: ["grade-a", "grade-c-plus", "grade-d", "grade-ng"][i], to: `/finance/dues?aging=${encodeURIComponent(b.id)}` })),
        },
      ],
      [
        {
          kind: "matrix",
          title: "Class × Days Overdue",
          explain: "Money owed by each class, by how long it has been due. Choose a square to open the report.",
          rowHeader: "Class",
          bandLabels: { good: "Recently due", watch: "Getting late", low: "Long overdue", none: "Nothing due" },
          columns: AGING_BUCKETS.map((b) => ({ id: b.id, label: b.label })),
          rows: classes.map(([classId, list]) => ({
            id: classId,
            label: list[0].className,
            cells: Object.fromEntries(
              AGING_BUCKETS.map((b) => {
                const v = sumOf(dues.filter((l) => fin.student(l.studentId)?.classId === classId && bucketOf(daysOverdue(l.dueDate, fin.today)) === b.id).map((l) => l.open));
                const display = v ? formatMoney(v, { compact: true, symbol: false }) : "—";
                const cell: MatrixCell = { value: v, display, band: !v ? "none" : b.id === "0-15" ? "good" : b.id === "16-30" ? "watch" : "low", tooltip: `${list[0].className} · ${b.label} · ${formatMoney(v)}`, to: reportPath("dues-aging", { classId }) };
                return [b.id, cell];
              }),
            ),
          })),
        },
        {
          kind: "table",
          title: "Class-wise Collection",
          explain: "This month's payments against what each class still owes.",
          columns: [col("class", "Class"), col("students", "Owing", "number"), col("due", "Outstanding", "money"), col("rate", "Paid %", "percent")],
          rows: classes.map(([classId, list]) => ({
            id: classId,
            to: reportPath("dues-aging", { classId }),
            cells: { class: list[0].className, students: list.filter((s) => owedBy.has(s.id)).length, due: sumOf(list.map((s) => owedBy.get(s.id) ?? 0)), rate: byClass.get(classId) ?? 0 },
          })),
          viewAll: { label: "View all", to: reportPath("dues-aging") },
        },
      ],
      [
        { kind: "people", title: "Largest Dues", explain: "The students who owe the most.", tone: "bad", items: [...owedBy.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, due]) => personOf(id, formatMoney(due), "Owes")), viewAll: { label: "View all", to: "/finance/dues" } },
        { kind: "people", title: "Latest Payments", explain: "The most recent receipts.", tone: "good", items: [...monthReceipts].sort((a, b) => b.paidAt.localeCompare(a.paidAt)).slice(0, 3).map((r) => ({ ...personOf(r.studentId, formatMoney(r.amount), r.number), id: r.id, to: `/finance/payments?id=${r.id}` })), viewAll: { label: "View all", to: "/finance/payments" } },
      ],
    ] as [OverviewBlock, OverviewBlock][],
  };
}

/* ── Staff ────────────────────────────────────────────────────────────── */

function staffTab(q: OverviewQuery) {
  const staff = getStaffReportFacts();
  const att = attendanceFacts();
  const teachers = staff.active().filter((t) => q.department === ALL || t.department === q.department);
  const ids = new Set(teachers.map((t) => t.id));
  const records = staff.attendance().filter((r) => ids.has(r.teacherId) && r.status !== "leave" && r.status !== "holiday");
  const rate = (list: typeof records) => (list.length ? percent(list.filter((r) => r.status !== "absent").length, list.length) : null);
  const days = att.recentDays(20).filter((d) => records.some((r) => r.date === d));
  const day = att.latestSchoolDay();
  const onLeave = teachers.filter((t) => staff.onLeave(t.id, day));
  const loads = teachers.map((t) => ({ t, w: staff.workload(t.id) }));
  const departments = DEPARTMENTS.filter((d) => q.department === ALL || d.id === q.department);
  const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];
  const nameOf = (t: (typeof teachers)[number]) => `${t.title} ${t.fullName}`;
  const tile = (t: (typeof teachers)[number], value: string, caption: string) => ({ id: t.id, name: nameOf(t), photoUrl: t.photoUrl, subtitle: departmentName(t.department, { short: true }), value, caption, to: `/teachers/${t.id}` });
  const leaveDays = (id: string) => staff.leaves().filter((l) => l.teacherId === id && l.status === "approved").reduce((n, l) => n + Math.max(1, Math.round((parseIsoDay(l.to).getTime() - parseIsoDay(l.from).getTime()) / 86_400_000) + 1), 0);
  const scope: FilterValues = q.department !== ALL ? { department: q.department } : {};

  return {
    kpis: [
      q.department === ALL
        ? staffKpi()
        : { ...staffKpi(), value: teachers.filter((t) => staff.attendance().some((r) => r.teacherId === t.id && r.date === day && (r.status === "present" || r.status === "late"))).length, of: teachers.length },
      { id: "rate", label: "Staff Attendance", value: rate(records) ?? 0, format: "percent" as const, delta: q.compare && q.department === ALL ? delta(rate(records), TERM_HISTORY.staffPresentPct, { unit: "%", suffix: "from Term 1" }) : undefined, explain: "Check-ins out of expected school days over the recent weeks (approved leave is not counted).", to: reportPath("staff-attendance", scope) },
      { id: "leave", label: "On Leave Today", value: onLeave.length, format: "number" as const, explain: "Teachers with approved leave covering today.", to: "/teachers/leave" },
      { id: "load", label: "Average Periods a Week", value: Math.round(averageOf(loads.map((l) => l.w.used)) ?? 0), format: "number" as const, explain: "Periods in the timetable plus duties, averaged over teachers.", to: reportPath("teacher-workload", scope), action: loads.some((l) => l.w.used > l.w.limit) ? { label: `${loads.filter((l) => l.w.used > l.w.limit).length} overloaded`, to: "/teachers/assignments" } : undefined },
    ],
    rows: [
      [
        { kind: "trend", title: "Staff Attendance", explain: "The share of teachers who came in, day by day.", unit: "percent", points: days.map((d) => ({ label: `${Number(d.slice(8))} ${shortMonth(d.slice(0, 7))}`, values: { attendance: rate(records.filter((r) => r.date === d)) } })), series: [{ key: "attendance", label: "Teachers present %" }] },
        { kind: "bars", title: "Teachers by Department", explain: "How many active teachers each department has.", unit: "number", style: "single", items: departments.map((d) => ({ id: d.id, label: d.id === "mathematics" ? "Maths" : d.short, value: staff.active().filter((t) => t.department === d.id).length, to: reportPath("teacher-workload", { department: d.id }) })) },
      ],
      [
        {
          kind: "matrix",
          title: "Department × Weekday",
          explain: "Attendance of each department on each weekday over the recent weeks.",
          rowHeader: "Department",
          columns: WEEK.map((w, i) => ({ id: String(i), label: w })),
          rows: departments.map((d) => {
            const own = new Set(teachers.filter((t) => t.department === d.id).map((t) => t.id));
            return {
              id: d.id,
              label: d.short,
              cells: Object.fromEntries(
                WEEK.map((w, i) => {
                  const v = rate(records.filter((r) => own.has(r.teacherId) && parseIsoDay(r.date).getDay() === i));
                  const cell: MatrixCell = { value: v, display: v === null ? "—" : formatPercent(v, 0), band: v === null ? "none" : band(v, 95, 90), tooltip: `${d.name} · ${w} · ${v === null ? "no data" : formatPercent(v)}`, to: reportPath("staff-attendance", { department: d.id }) };
                  return [String(i), cell];
                }),
              ),
            };
          }),
        },
        {
          kind: "table",
          title: "Teacher Workload",
          explain: "The busiest teachers first.",
          columns: [col("name", "Teacher"), col("department", "Department"), col("periods", "Periods", "number"), col("limit", "Limit", "number")],
          rows: [...loads].sort((a, b) => b.w.used - b.w.limit - (a.w.used - a.w.limit)).slice(0, 7).map(({ t, w }) => ({ id: t.id, to: `/teachers/${t.id}`, photoUrl: t.photoUrl, cells: { name: nameOf(t), department: departmentName(t.department, { short: true }), periods: w.used, limit: w.limit } })),
          viewAll: { label: "View all", to: reportPath("teacher-workload", scope) },
        },
      ],
      [
        { kind: "people", title: "Best Attendance", explain: "The highest attendance over the last 30 days.", tone: "good", items: [...teachers].sort((a, b) => staff.attendancePct(b.id) - staff.attendancePct(a.id)).slice(0, 3).map((t) => tile(t, `${staff.attendancePct(t.id)}%`, "Attendance")), viewAll: { label: "View all", to: reportPath("staff-attendance", scope) } },
        { kind: "people", title: "Most Leave Taken", explain: "The most approved leave days.", tone: "bad", items: [...teachers].map((t) => ({ t, n: leaveDays(t.id) })).sort((a, b) => b.n - a.n).slice(0, 3).map(({ t, n }) => tile(t, `${n} days`, "Leave")), viewAll: { label: "View all", to: "/teachers/leave" } },
      ],
    ] as [OverviewBlock, OverviewBlock][],
  };
}

export function buildOverview(q: OverviewQuery, recent: Record<string, string>): OverviewData {
  const p = periodOf(q);
  const tab =
    q.tab === "students" ? studentsTab(q, p)
    : q.tab === "academics" ? academicsTab(q)
    : q.tab === "fees" ? feesTab(q, p)
    : q.tab === "staff" ? staffTab(q)
    : overviewTab(q, p, recent);
  return { tab: q.tab, periodLabel: p.label, compareLabel: p.compareLabel, kpis: tab.kpis, rows: tab.rows, generatedAt: new Date().toISOString() };
}
