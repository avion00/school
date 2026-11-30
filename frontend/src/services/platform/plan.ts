/** What the current school's plan includes and allows, for services and non-React code. */
import { currentSchoolId } from "@/lib/tenancy/context";
import { assertWithinLimit, moduleEnabled, pathInPlan, type LimitKey } from "@/lib/tenancy/modules";
import { findSchool } from "@/services/platform/platformStore";
import { MOCK_AUTH } from "@/services/source";
import type { ReportArea } from "@/types/reports";
import type { ModuleKey } from "@/types/tenancy";

/** With a real server the server decides. */
const school = () => (MOCK_AUTH ? findSchool(currentSchoolId()) : null);

export function planAllows(path: string): boolean {
  const s = school();
  return !s || pathInPlan(s, path);
}

export function moduleAllowed(module: ModuleKey): boolean {
  const s = school();
  return !s || moduleEnabled(s, module);
}

/** Refuses to pass the plan's hard limit. */
export function assertPlanLimit(key: LimitKey, used: number, adding: number) {
  const s = school();
  if (s) assertWithinLimit(key, used, adding, s.limits[key]);
}

/** A report belongs to the module whose records it prints. */
const REPORT_MODULE: Record<ReportArea, ModuleKey> = { students: "students", attendance: "attendance", exams: "exams", fees: "finance", staff: "teachers", official: "reports" };

export const reportsInPlan = <T extends { area: ReportArea }>(reports: T[]): T[] => reports.filter((r) => moduleAllowed(REPORT_MODULE[r.area]));
