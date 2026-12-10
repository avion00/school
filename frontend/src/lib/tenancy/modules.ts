/** Which module a screen belongs to, and what a school's plan includes. Pure. */
import type { ModuleKey, PlanFeature, School, SchoolLimits } from "@/types/tenancy";

export const MODULE_LABEL: Record<ModuleKey, string> = {
  dashboard: "Dashboard", students: "Students", teachers: "Teachers", attendance: "Attendance", timetable: "Timetable",
  exams: "Examinations", finance: "Fees & Finance", communication: "Communication", reports: "Reports & Analytics",
  users: "Users & Access", settings: "Settings",
};

export const FEATURE_LABEL: Record<PlanFeature, string> = {
  "communication.campaigns": "Communication campaigns",
  "reports.builder": "Report builder",
};

export const NOT_IN_PLAN_MESSAGE = "Not included in your school's plan — contact your administrator";

/** Route prefix → module. Longer prefixes first. Unlisted routes are utilities (always on). */
const ROUTE_MODULES: [prefix: string, module: ModuleKey][] = [
  ["/dashboard", "dashboard"],
  ["/students", "students"], ["/parents", "students"], ["/classes", "students"], ["/subjects", "students"], ["/academics", "students"],
  ["/teachers", "teachers"],
  ["/attendance", "attendance"],
  ["/timetable", "timetable"], ["/class-routine", "timetable"],
  ["/exams", "exams"], ["/exam-schedule", "exams"], ["/marks-entry", "exams"],
  ["/finance", "finance"], ["/billing", "finance"], ["/fees", "finance"],
  ["/communication", "communication"], ["/messages", "communication"], ["/notices", "communication"],
  ["/reports", "reports"],
  ["/users", "users"],
  ["/settings/messaging", "communication"],
  ["/settings", "settings"],
];

const FEATURE_ROUTES: [prefix: string, feature: PlanFeature][] = [
  ["/communication/campaigns", "communication.campaigns"],
  ["/reports/builder", "reports.builder"],
];

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`);

export const moduleOfPath = (path: string): ModuleKey | null => ROUTE_MODULES.find(([p]) => under(path, p))?.[1] ?? null;
export const featureOfPath = (path: string): PlanFeature | null => FEATURE_ROUTES.find(([p]) => under(path, p))?.[1] ?? null;

type PlanScope = Pick<School, "enabledModules" | "excludedFeatures">;

/** The dashboard, settings and users are how a school runs: portals and sign-in need them. */
export const moduleEnabled = (school: PlanScope, key: ModuleKey) => key === "dashboard" || key === "users" || school.enabledModules.includes(key);

export const featureIncluded = (school: PlanScope, feature: PlanFeature) =>
  !school.excludedFeatures.includes(feature) && moduleEnabled(school, feature.split(".")[0] as ModuleKey);

/** May this school open the screen at `path`? */
export function pathInPlan(school: PlanScope, path: string): boolean {
  const feature = featureOfPath(path);
  if (feature && !featureIncluded(school, feature)) return false;
  const module = moduleOfPath(path);
  return !module || moduleEnabled(school, module);
}

/* ── Limits ───────────────────────────────────────────────────────────── */

export type LimitKey = keyof SchoolLimits;
export type LimitState = "ok" | "near" | "reached";

export const NEAR_LIMIT = 0.9;

export const limitState = (used: number, limit: number): LimitState => (used >= limit ? "reached" : used >= limit * NEAR_LIMIT ? "near" : "ok");

const LIMIT_WORDS: Record<LimitKey, string> = { students: "students", staff: "staff", smsPerMonth: "SMS this month", storageMb: "MB of storage" };

export function limitMessage(key: LimitKey, used: number, limit: number): string | null {
  const state = limitState(used, limit);
  if (state === "ok") return null;
  const what = LIMIT_WORDS[key];
  return state === "reached"
    ? `Your plan's limit of ${limit.toLocaleString("en-IN")} ${what} is reached. Contact your administrator to raise it.`
    : `${used.toLocaleString("en-IN")} of ${limit.toLocaleString("en-IN")} ${what} used. Your school is close to its plan limit.`;
}

/** Refuses an addition that would pass the hard limit. */
export function assertWithinLimit(key: LimitKey, used: number, adding: number, limit: number) {
  if (used + adding > limit) {
    throw new Error(`This would pass your plan's limit of ${limit.toLocaleString("en-IN")} ${LIMIT_WORDS[key]} (${used.toLocaleString("en-IN")} used). Contact your administrator.`);
  }
}
