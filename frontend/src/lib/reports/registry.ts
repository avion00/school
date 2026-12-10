/**
 * Every report in the library, one config object each (see `ReportDefinition`).
 * The entries live by area in ./catalogue; their `run` functions read the
 * existing module services, so a figure is calculated in one place only.
 */
import type { ReportDefinition, ReportMeta, ReportOccasion } from "@/types/reports";

import { academicReports } from "./catalogue/academics";
import { attendanceReports } from "./catalogue/attendance";
import { examReports } from "./catalogue/exams";
import { feeReports } from "./catalogue/fees";
import { parentReports } from "./catalogue/parents";
import { schoolReports } from "./catalogue/school";
import { staffReports } from "./catalogue/staff";

/** The order reports appear in within an occasion. */
const ORDER: Record<ReportOccasion, string[]> = {
  daily: ["attendance-summary", "absentees", "fee-day-book", "cashier-closing", "late-arrivals", "visitor-log"],
  monthly: ["attendance-register", "attendance-defaulters", "dues-aging", "income-expense", "staff-attendance", "monthly-school-pack", "appointments-summary"],
  "term-end": ["mark-ledger", "class-result-sheet", "subject-analysis", "toppers-reexam", "term-attendance", "term-fee-statement"],
  "year-end": ["promotion-list", "annual-attendance", "annual-results", "annual-fee-statement", "staff-annual", "volunteer-hours", "aid-decisions"],
  official: ["annual-school-return", "enrollment-grade-gender", "teacher-qualification", "exam-registration", "scholarship-list"],
  anytime: ["class-list-contacts", "student-directory", "parent-contacts", "contact-verification", "student-360", "teacher-workload", "birthday-list", "class-strength", "subject-choices", "curriculum-summary", "syllabus-progress", "house-members", "house-standings"],
};

const all = [...attendanceReports, ...feeReports, ...examReports, ...staffReports, ...schoolReports, ...academicReports, ...parentReports];
const byId = new Map(all.map((r) => [r.id, r]));

export const REPORTS: ReportDefinition[] = Object.values(ORDER).flat().map((id) => byId.get(id)!);

export const findReport = (id: string): ReportDefinition | null => byId.get(id) ?? null;

export function reportMeta(r: ReportDefinition): ReportMeta {
  const { id, name, description, occasion, area, icon, permissions, keywords, filters } = r;
  return { id, name, description, occasion, area, icon, permissions, keywords, filters };
}
