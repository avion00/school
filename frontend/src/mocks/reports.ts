/**
 * Reports seed: every scheduled report in the school (including the ones the
 * Attendance and Finance pages show), saved and shared reports, recent
 * downloads and runs, and how many certificates were issued this year.
 */
import { isoDay, shift } from "@/lib/dates";
import { localise, seedProfile, seedScale } from "@/mocks/schools";
import type { CertificateType, DownloadRecord, MonthlyPack, ReportScheduleEntry, SavedReport, SharedReport } from "@/types/reports";

/** A moment `days` ago at the given time, as an ISO stamp. */
const ago = (days: number, hour = 9, minute = 2) => {
  const d = shift(new Date(), { days: -days });
  d.setHours(hour, minute, 0, 0);
  // "Today" never lies in the future.
  return new Date(Math.min(d.getTime(), Date.now() - 60_000)).toISOString();
};

type Seed = Omit<ReportScheduleEntry, "filters" | "lastStatus" | "enabled"> & Partial<Pick<ReportScheduleEntry, "filters" | "lastStatus" | "enabled">>;
const entry = (s: Seed): ReportScheduleEntry => ({ filters: {}, lastStatus: s.lastRunAt ? "sent" : null, enabled: true, ...s });

export function scheduleSeed(today: string = isoDay(new Date())): ReportScheduleEntry[] {
  const range = { from: `${today.slice(0, 7)}-01`, to: today, classId: "all", sectionId: "all" };
  const att = (
    localId: string,
    name: string,
    recipient: string,
    scheduleLabel: string,
    frequency: ReportScheduleEntry["frequency"],
    icon: ReportScheduleEntry["icon"],
    reportId: string,
    config: Record<string, unknown>,
    last: Partial<Pick<ReportScheduleEntry, "lastRunAt" | "lastStatus">> = {},
  ) =>
    entry({
      id: `attendance-${localId}`, name, module: "attendance", reportId, frequency, scheduleLabel, recipients: [recipient],
      formats: [config.format as "pdf" | "excel"], icon, lastRunAt: null, ...last, meta: { localId, config: { ...range, ...config } },
    });
  const fin = (localId: string, name: string, type: string, recipient: string, scheduleLabel: string, frequency: ReportScheduleEntry["frequency"], reportId: string, enabled: boolean, lastRunAt: string | null) =>
    entry({
      id: `finance-${localId}`, name, module: "finance", reportId, frequency, scheduleLabel, recipients: [recipient],
      formats: [type === "dues-aging" ? "excel" : "pdf"], icon: type === "income-expense" ? "chart" : type === "dues-aging" ? "users" : "file",
      enabled, lastRunAt, meta: { localId, type },
    });
  return [
    att("sr-daily", "Daily Summary", "Principal", "Every day 10 AM", "daily", "chart", "attendance-summary", { type: "daily", format: "pdf" }),
    att("sr-monthly", "Monthly Report", "Management", "1st of month", "monthly", "file", "attendance-register", { type: "monthly", format: "pdf" }),
    att("sr-defaulters", "Defaulters List", "Class Teachers", "Every Friday", "weekly", "users", "attendance-defaulters", { type: "defaulters", format: "excel", threshold: 75 }, { lastRunAt: ago(3, 16, 0), lastStatus: "failed" }),
    att("sr-parent-card", "Parent Monthly Card", "All parents", "1st of month", "monthly", "mail", "term-attendance", { type: "student-wise", format: "pdf" }),
    fin("sr-daily", "Daily Collection", "collection", "Principal", "every day 5 PM", "daily", "fee-day-book", true, ago(1, 17, 0)),
    fin("sr-monthly", "Monthly Finance Summary", "income-expense", "Management", "1st of month", "monthly", "income-expense", false, null),
    fin("sr-dues", "Dues List", "dues-aging", "Accounts", "every Monday", "weekly", "dues-aging", true, ago(3, 8, 0)),
    entry({ id: "reports-day-book", name: "Fee Day Book", module: "reports", reportId: "fee-day-book", frequency: "weekly", scheduleLabel: "Every Monday · 8:00 AM", recipients: ["Principal", "Accountant", "Management"], formats: ["excel"], icon: "file", lastRunAt: ago(0, 8, 0) }),
    entry({ id: "reports-staff-leave", name: "Staff Leave Summary", module: "reports", reportId: "staff-attendance", frequency: "monthly", scheduleLabel: "1st of month", recipients: ["Principal"], formats: ["pdf"], icon: "users", lastRunAt: ago(26, 7, 0) }),
    entry({ id: "reports-pack", name: "Monthly School Pack", module: "reports", reportId: "monthly-school-pack", frequency: "monthly", scheduleLabel: "1st of month · 7:00 AM", recipients: ["Principal", "Management"], formats: ["pdf"], icon: "file", lastRunAt: ago(26, 7, 0) }),
  ];
}

export function savedSeed(): SavedReport[] {
  return seedProfile().empty ? [] : designSaved();
}

function designSaved(): SavedReport[] {
  const saved = (id: string, name: string, reportId: string, filters: Record<string, string>, days: number, last: number | null): SavedReport => ({ id, name, reportId, filters, spec: null, createdAt: ago(days), lastRunAt: last === null ? null : ago(last) });
  return [
    saved("sv-1", "Class 10A Mark Ledger", "mark-ledger", { classId: "c10", sectionId: "A" }, 40, 0),
    saved("sv-2", "Today's absentees", "absentees", {}, 60, 0),
    saved("sv-3", "Class 9B defaulters", "attendance-defaulters", { classId: "c9" }, 21, 2),
    saved("sv-4", "Fee dues, Class 10", "dues-aging", { classId: "c10" }, 18, 5),
    saved("sv-5", "Class 10A contacts", "class-list-contacts", { classId: "c10", sectionId: "A" }, 90, 3),
    {
      id: "sv-6",
      name: "Students with low attendance",
      reportId: "custom-sv-6",
      filters: {},
      spec: { title: "Students with low attendance", topics: ["students", "attendance"], fields: ["name", "classSection", "roll", "parentPhone", "attendancePct", "daysAbsent"], rules: [{ id: "r1", field: "attendancePct", op: "lt", value: "80" }], layout: "both", chartField: "attendancePct" },
      createdAt: ago(12),
      lastRunAt: ago(1),
    },
    saved("sv-7", "Subject analysis, all classes", "subject-analysis", {}, 30, 12),
    saved("sv-8", "Teacher workload", "teacher-workload", {}, 45, null),
  ];
}

export function sharedSeed(): SharedReport[] {
  return seedProfile().empty ? [] : localise(designShared());
}

function designShared(): SharedReport[] {
  return [
    { id: "sh-1", name: "Class List with Contacts", reportId: "class-list-contacts", filters: { classId: "c9", sectionId: "A" }, sharedBy: "Anita K.", sharedByRole: "Accountant", sharedWith: ["Principal"], sharedAt: ago(2) },
    { id: "sh-2", name: "Monthly School Pack", reportId: "monthly-school-pack", filters: {}, sharedBy: "Anita K.", sharedByRole: "Accountant", sharedWith: ["Principal", "Management"], sharedAt: ago(3) },
    { id: "sh-3", name: "Dues & Aging", reportId: "dues-aging", filters: {}, sharedBy: "Suman Rai", sharedByRole: "Accountant", sharedWith: ["Principal"], sharedAt: ago(6) },
  ];
}

export function downloadSeed(): DownloadRecord[] {
  return seedProfile().empty ? [] : designDownloads();
}

function designDownloads(): DownloadRecord[] {
  const d = (id: string, fileName: string, reportId: string, filters: Record<string, string>, format: DownloadRecord["format"], kb: number, days: number): DownloadRecord => ({ id, fileName, reportId, filters, format, sizeBytes: kb * 1024, at: ago(days, 7, 20) });
  return [
    d("dl-1", "mark-ledger-class-10a-first-terminal.pdf", "mark-ledger", { classId: "c10", sectionId: "A" }, "pdf", 245, 0),
    d("dl-2", "attendance-register-class-10a.xlsx", "attendance-register", { classId: "c10", sectionId: "A" }, "excel", 312, 1),
    d("dl-3", "fee-day-book.pdf", "fee-day-book", {}, "pdf", 198, 2),
    d("dl-4", "class-result-sheet-10a.xlsx", "class-result-sheet", { classId: "c10", sectionId: "A" }, "excel", 376, 3),
  ];
}

/** Library: starred reports and when each was last run. */
export const FAVORITE_SEED = ["mark-ledger", "class-result-sheet", "attendance-summary", "term-fee-statement"];

export function recentRunSeed(): Record<string, string> {
  if (seedProfile().empty) return {};
  return {
    "attendance-summary": ago(0, 9, 2),
    "fee-day-book": ago(0, 9, 2),
    "mark-ledger": ago(0, 8, 40),
    "class-list-contacts": ago(0, 8, 15),
    "class-result-sheet": ago(2),
    "subject-analysis": ago(2),
    "toppers-reexam": ago(2),
    "term-attendance": ago(2),
    "term-fee-statement": ago(2),
    "absentees": ago(1),
    "dues-aging": ago(3),
  };
}

export function packSeed(): MonthlyPack["sections"] {
  return [
    { id: "attendance", label: "Attendance", reportId: "attendance-summary", included: true, description: "Daily attendance by class and the month's trend." },
    { id: "exams", label: "Exams", reportId: "subject-analysis", included: true, description: "Subject averages, pass rates and the weakest topics." },
    { id: "fees", label: "Fees", reportId: "dues-aging", included: true, description: "What is still owed, by how long it has been due." },
    { id: "staff", label: "Staff", reportId: "staff-attendance", included: true, description: "Teacher and staff attendance, leave and late arrivals." },
    { id: "attention", label: "Needs attention", reportId: "attendance-defaulters", included: true, description: "Students below the attendance limit." },
    { id: "enrolment", label: "Enrolment", reportId: "enrollment-grade-gender", included: false, description: "Students by class and gender, with new admissions." },
    { id: "syllabus", label: "Syllabus", reportId: "syllabus-progress", included: false, description: "How far each class is through its syllabus." },
    { id: "collection", label: "Fee collection", reportId: "income-expense", included: false, description: "Money in and out over the month." },
    { id: "workload", label: "Teacher workload", reportId: "teacher-workload", included: false, description: "Periods each teacher takes a week." },
    { id: "houses", label: "Houses", reportId: "house-standings", included: false, description: "House points and standings." },
  ];
}

/** Certificates already issued this fiscal year, per type. */
export const ISSUED_COUNTS: Record<CertificateType, number> = {
  get transfer() { return seedScale(24); },
  get character() { return seedScale(61); },
  get bonafide() { return seedScale(38); },
  get "fee-clearance"() { return seedScale(19); },
  get experience() { return seedScale(4); },
  volunteer: 0,
  get "tpl-recommendation"() { return seedScale(9); },
  get "tpl-achievement"() { return seedScale(27); },
  get "tpl-relieving"() { return seedScale(2); },
};

/** Headline figures of the previous term (history the stores don't keep). */
export const TERM_HISTORY = {
  get students() { return seedScale(1207); },
  get staffPresentPct() { return seedProfile().empty ? 0 : 92; },
};
