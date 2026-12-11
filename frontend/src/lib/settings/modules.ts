/**
 * Rule pages that other modules own. Settings links to them; it never edits
 * them a second time.
 */
import type { AuditModule } from "@/types/access";

export interface ModuleSettingsLink {
  id: string;
  title: string;
  description: string;
  /** Who looks after these rules. */
  owner: string;
  to: string;
  /** Where its changes appear in the audit log. */
  audit?: { module: AuditModule; area?: string };
  keywords: string[];
}

export const MODULE_SETTINGS: ModuleSettingsLink[] = [
  { id: "attendance", title: "Attendance Rules", description: "Working days, school hours, late and absent rules, check-in methods.", owner: "Principal", to: "/settings/attendance", keywords: ["working days", "school hours", "late", "holiday"] },
  { id: "timetable", title: "Timetable Rules", description: "How timetables are generated: teacher load, breaks and constraints.", owner: "Exam Coordinator", to: "/settings/timetable", keywords: ["periods", "workload"] },
  { id: "bell", title: "Bell Schedules", description: "Period and break times for regular, Friday and exam days.", owner: "Principal", to: "/timetable/bell-schedule", keywords: ["bell", "periods"] },
  { id: "grading", title: "Grading System", description: "Grade bands, GPA and pass marks.", owner: "Exam Coordinator", to: "/exams/grading", keywords: ["grades", "gpa", "pass marks"] },
  { id: "exam-policy", title: "Exam Policies", description: "Rules chosen when an exam is created: marks, weights and publishing.", owner: "Exam Coordinator", to: "/exams/new", keywords: ["exam", "weight"] },
  { id: "class-tests", title: "Class Test Policy", description: "How often class tests run and what they count for.", owner: "Exam Coordinator", to: "/exams/class-tests", keywords: ["unit test"] },
  { id: "finance", title: "Finance Settings", description: "Payment methods, late fees, reminders, approvals and receipt numbers.", owner: "Accountant", to: "/finance/settings", audit: { module: "fees" }, keywords: ["fee", "receipt", "late fee"] },
  { id: "automations", title: "Message Automations", description: "Which messages send themselves, and when.", owner: "Principal", to: "/communication/automations", keywords: ["templates", "sms"] },
  { id: "templates", title: "Message Templates", description: "The wording of notices and SMS.", owner: "Principal", to: "/communication/compose", keywords: ["templates"] },
  { id: "security", title: "Security Rules", description: "Passwords, lockout, session timeout and two-step requirements.", owner: "School Admin", to: "/users/security", audit: { module: "security" }, keywords: ["password", "lockout", "2-step"] },
  { id: "roles", title: "Roles & Permissions", description: "What each role can see and do.", owner: "School Admin", to: "/users/roles", audit: { module: "roles" }, keywords: ["access", "permission"] },
  { id: "reports", title: "Reports & Letterhead", description: "Report library, schedules and who may run each report.", owner: "Principal", to: "/reports/library", keywords: ["report", "permissions"] },
];
