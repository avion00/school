/**
 * What every catalogue entry shares: filter presets, who may see a report, and
 * the people lists built from the modules' own read-only facts. Nothing here
 * recalculates a module's figures.
 */
import { flagStudents, WARNING_RULES } from "@/lib/reports/earlyWarning";
import { averageOf } from "@/lib/reports/aggregate";
import { reportPath } from "@/lib/reports/filters";
import { daysOverdue } from "@/lib/finance/aging";
import { getAttendanceReportFacts } from "@/services/attendanceService";
import { getExamReportFacts } from "@/services/examService";
import { getFinanceReportFacts } from "@/services/financeStore";
import { getStudentDirectory, type DirectoryStudent } from "@/services/student/directory";
import type { ColumnType, FilterDef, FilterValues, ReportClock, ReportColumn, TotalKind } from "@/types/reports";

/* ── Who may see what (any one code) ──────────────────────────────────── */

export const CAN = {
  attendance: ["attendance.report"],
  students: ["student.view.all", "attendance.report"],
  fees: ["fee.view"],
  exams: ["superuser", "student.view.all"],
  staff: ["superuser"],
  school: ["superuser"],
};

/* ── Filter presets ───────────────────────────────────────────────────── */

export const classFilter = (options: Partial<FilterDef> = {}): FilterDef => ({ key: "classId", kind: "class", label: "Class", ...options });
export const sectionFilter = (options: Partial<FilterDef> = {}): FilterDef => ({ key: "sectionId", kind: "section", label: "Section", ...options });
/** One class and one of its sections, as printed registers need. */
export const oneSection = (classId = "c10"): FilterDef[] => [classFilter({ required: true, default: classId }), sectionFilter({ required: true })];
export const classAndSection = (classId?: string): FilterDef[] => [classFilter(classId ? { default: classId } : {}), sectionFilter()];
export const examFilter: FilterDef = { key: "exam", kind: "exam", label: "Exam", required: true, clock: "exams" };
export const dateFilter = (clock: ReportClock): FilterDef => ({ key: "date", kind: "date", label: "Date", required: true, clock });
export const monthFilter = (clock: ReportClock): FilterDef => ({ key: "month", kind: "month", label: "Month", required: true, clock });
export const termFilter: FilterDef = { key: "term", kind: "term", label: "Term", required: true };
export const departmentFilter: FilterDef = { key: "department", kind: "department", label: "Department" };
export const thresholdFilter: FilterDef = { key: "threshold", kind: "threshold", label: "Below", default: String(WARNING_RULES.minAttendance), min: 40, max: 100, step: 5 };

export const col = (key: string, label: string, type: ColumnType = "text", total: TotalKind = "none", hideOnMobile = false): ReportColumn => ({ key, label, type, total, hideOnMobile });

/* ── People ───────────────────────────────────────────────────────────── */

export const attendanceFacts = () => getAttendanceReportFacts();
export const feeFacts = () => getFinanceReportFacts();
export const examFacts = () => getExamReportFacts();
export const directory = () => getStudentDirectory(attendanceFacts().today);

const ALL = "all";
export const inScope = (s: { classId: string; sectionId: string }, f: FilterValues) =>
  (!f.classId || f.classId === ALL || s.classId === f.classId) &&
  // Section filters hold the letter; section ids are "c10-A".
  (!f.sectionId || f.sectionId === ALL || s.sectionId.endsWith(`-${f.sectionId}`) || s.sectionId === f.sectionId);

export const studentsIn = (f: FilterValues): DirectoryStudent[] =>
  directory()
    .filter((s) => inScope(s, f))
    .sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section) || a.roll - b.roll);

/** A student's record: their profile, else their one-page summary. */
export function studentLink(id: string): string {
  const s = directory().find((x) => x.id === id);
  if (!s) return "/students/list";
  return s.hasProfile ? `/students/${id}` : reportPath("student-360", { classId: s.classId, sectionId: s.section, student: id });
}

export function studentsById(): Map<string, DirectoryStudent> {
  return new Map(directory().map((s) => [s.id, s]));
}

/** Every student with an early warning, from attendance, the latest exam and unpaid fees. */
export function studentsNeedingHelp(classId: string = ALL) {
  const att = attendanceFacts();
  const exam = examFacts();
  const fin = feeFacts();
  const latest = exam.latestPublished();
  const results = new Map((latest ? exam.results(latest.id) : []).map((r) => [r.studentId, r]));
  const recent = att.recentStats();
  const week = att.recentDays(6);
  const thisWeek = att.periodStats(week[0] ?? att.today, att.today);
  const oldest = new Map<string, string>();
  for (const line of fin.dues) {
    const known = oldest.get(line.studentId);
    if (!known || line.dueDate < known) oldest.set(line.studentId, line.dueDate);
  }
  return flagStudents(
    directory().filter((s) => classId === ALL || s.classId === classId),
    (s) => {
      const r = results.get(s.id);
      const previous = r ? r.subjects.map((x) => exam.previousPercent(s.id, x.subjectId)).filter((v): v is number => v !== null) : [];
      const due = oldest.get(s.id);
      return {
        attendancePct: recent.get(s.id)?.pct ?? null,
        currentAverage: r?.percentage ?? null,
        previousAverage: averageOf(previous),
        overdueDays: due ? daysOverdue(due, fin.today) : null,
        lateThisWeek: thisWeek.get(s.id)?.late ?? 0,
      };
    },
    // The attendance line follows the school's own rule.
    { ...WARNING_RULES, minAttendance: att.rules.atRiskThreshold },
  );
}
