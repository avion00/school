/**
 * The backend's permission codes (still used by many screens) expressed in
 * this model, so one evaluator answers both.
 */
import { effectiveAccess, type AccessSubject, type EvaluateOptions } from "./evaluate";
import { ALL_PERMISSIONS, type Permission } from "./permissions";
import { meets, type Requirement } from "./routes";

const LEGACY: Record<string, Requirement> = {
  "student.view.all": { permission: "students.view", level: "school" },
  "student.create": { permission: "students.create" },
  "student.edit": { permission: "students.edit" },
  "guardian.manage": { permission: "students.edit", level: "school" },
  "attendance.report": { permission: "attendance.view", level: "class" },
  "attendance.manage.all": { permission: "attendance.edit", level: "school" },
  "staff_attendance.manage": { permission: "teachers.edit" },
  "fee.view": { permission: "fees.view", level: "school" },
  "finance.view": { permission: "fees.view", level: "school" },
  "fee.collect": { permission: "fees.create" },
  "fee.create": { permission: "fees.edit" },
  "fee.refund": { permission: "fees.edit" },
  "fee.discount.approve": { permission: "fees.approve" },
  "finance.expense.manage": { permission: "fees.edit" },
  "finance.expense.approve": { permission: "fees.approve" },
  "payroll.manage": { permission: "fees.edit" },
  "payroll.approve": { permission: "fees.approve" },
  "timetable.manage": { permission: "timetable.edit" },
  "exam.create": { permission: "exams.create", level: "school" },
  "notice.manage": { permission: "communication.edit" },
  "notice.publish": { permission: "communication.approve" },
  "user.manage": { permission: "users.create" },
  "academics.manage": { permission: "settings.edit" },
  "settings.manage": { permission: "settings.edit" },
  "helpdesk.manage": { permission: "settings.view" },
  "audit.view": { permission: "users.view" },
};

const SCHOOL_ADMINS = ["school-admin", "principal"];
const KNOWN = new Set<string>(ALL_PERMISSIONS);

/** true / false when the model can answer; null for a code it doesn't know. */
export function checkCode(user: AccessSubject, code: string, options?: EvaluateOptions): boolean | null {
  if (code === "superuser") return effectiveAccess(user, options).roleIds.some((r) => SCHOOL_ADMINS.includes(r));
  if (KNOWN.has(code) && !(code in LEGACY)) return effectiveAccess(user, options).permissions.has(code as Permission);
  const need = LEGACY[code];
  return need ? meets(user, need, options) : null;
}
