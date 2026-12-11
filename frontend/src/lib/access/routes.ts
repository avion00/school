/**
 * What each admin page needs. One table drives the sidebar, the route guard
 * and "where should this user land".
 */
import { can, scopeFor, type AccessSubject, type EvaluateOptions } from "./evaluate";
import { moduleOf, type Permission } from "./permissions";
import { isClassLevel } from "./scope";

export interface Requirement {
  permission: Permission;
  /** class: needs whole classes (not just one's own record) · school: needs the whole school. */
  level?: "class" | "school";
  /** Other permissions that open the page too. */
  any?: Permission[];
}

export function meets(user: AccessSubject, need: Requirement, options?: EvaluateOptions): boolean {
  const held = [need.permission, ...(need.any ?? [])].find((p) => can(user, p, undefined, options));
  if (!held) return false;
  if (!need.level) return true;
  const scope = scopeFor(user, moduleOf(held), options);
  return need.level === "school" ? scope.all : isClassLevel(scope);
}

const n = (permission: Permission, level?: Requirement["level"]): Requirement => ({ permission, level });

/** First match wins; null = open to every signed-in user. */
const ROUTES: [RegExp, Requirement | null][] = [
  [/^\/dashboard$/, n("dashboard.view")],

  [/^\/users\/new$/, n("users.create")],
  [/^\/users(\/|$)/, n("users.view")],

  [/^\/students\/(new|import|admission-form\/print)$/, n("students.create")],
  [/^\/students\/promotion$/, n("students.edit", "school")],
  [/^\/students\/id-cards$/, n("students.export")],
  [/^\/students\/[^/]+\/edit$/, n("students.edit")],
  [/^\/students$/, n("students.view", "class")],
  [/^\/students\//, n("students.view")],

  [/^\/teachers\/(new|teacher-form\/print)$/, n("teachers.create")],
  [/^\/teachers\/(assignments|[^/]+\/edit)$/, n("teachers.edit")],
  [/^\/teachers(\/|$)/, n("teachers.view", "school")],

  [/^\/parents\/visits$/, n("parents.visits.manage")],
  [/^\/parents\/volunteers$/, n("parents.volunteers.manage", "school")],
  [/^\/parents\/aid(\/[^/]+)?$/, n("parents.aid.review", "school")],
  [/^\/parents\/new$/, n("parents.create")],
  [/^\/parents\/[^/]+\/edit$/, n("parents.edit")],
  // Class teachers: the directory, profiles and meetings for their own class.
  [/^\/parents\/meetings$/, n("parents.meetings.manage", "class")],
  [/^\/parents\/links$/, n("parents.view", "school")],
  [/^\/parents\/.+$/, n("parents.view", "class")],
  [/^\/parents$/, n("parents.view", "school")],

  [/^\/academics\/(subjects|houses)(\/|$)/, n("academics.view", "school")],
  [/^\/academics(\/|$)/, n("academics.view", "class")],
  [/^\/(classes|subjects)(\/|$)/, n("academics.view", "class")],

  [/^\/timetable\/generate$/, n("timetable.create")],
  [/^\/timetable\/(rules|bell-schedule|adjustments)$/, n("timetable.edit")],
  [/^\/timetable$/, n("timetable.view", "class")],
  [/^\/timetable(\/|$)/, n("timetable.view")],

  [/^\/exams\/(new|grading|[^/]+\/setup)$/, n("exams.edit", "school")],
  [/^\/exams\/[^/]+\/seating$/, n("exams.view", "school")],
  [/^\/exams(\/|$)/, n("exams.view", "class")],

  [/^\/attendance\/rules$/, n("attendance.edit", "school")],
  [/^\/attendance\/(live|teachers)$/, n("attendance.view", "school")],
  [/^\/attendance(\/|$)/, n("attendance.view", "class")],

  [/^\/finance\/(settings|structure|assign|reconciliation)$/, n("fees.edit", "school")],
  [/^\/finance\/collect$/, n("fees.create", "school")],
  [/^\/(finance|billing|fees)(\/|$)/, n("fees.view", "school")],

  [/^\/reports(\/|$)/, n("reports.view")],

  [/^\/communication\/compose$/, n("communication.create")],
  [/^\/communication(\/|$)/, n("communication.view")],
  [/^\/notices\/(new|[^/]+\/edit)$/, n("communication.create")],

  [/^\/audit(\/|$)/, n("audit.view")],

  // Everyone manages their own account; the home and the module directory show only what each person may open.
  [/^\/settings$/, null],
  [/^\/settings\/(profile|security|notifications|preferences|modules|my-profile|my-security|my-sessions)$/, null],
  [/^\/settings\/setup$/, n("settings.setup.edit")],
  [/^\/settings\/school-profile$/, n("settings.school-profile.edit")],
  [/^\/settings\/(academic|academic-year)$/, n("settings.academic.edit")],
  [/^\/settings\/regional$/, n("settings.regional.edit")],
  [/^\/settings\/appearance$/, n("settings.appearance.edit")],
  [/^\/settings\/role-preferences$/, n("settings.role-preferences.edit")],
  [/^\/settings\/messaging$/, n("settings.messaging.edit")],
  [/^\/settings\/integrations$/, { permission: "settings.integrations.edit", any: ["settings.integrations.payments"] }],
  [/^\/settings\/(data|backup)$/, n("settings.data.edit")],
  [/^\/settings\/history$/, n("settings.history.view")],
  [/^\/settings\/timetable(\/[a-z-]+)?$/, n("timetable.edit")],
  [/^\/settings\/attendance(\/[a-z-]+)?$/, n("attendance.edit", "school")],
  [/^\/settings\/system$/, { permission: "settings.system.view", any: ["settings.system.edit"] }],
  [/^\/settings\/(users|roles-permissions|access-control|audit-logs)$/, n("users.view")],
  [/^\/settings(\/|$)/, n("settings.view")],
];

export function routeRequirement(pathname: string): Requirement | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return ROUTES.find(([pattern]) => pattern.test(path))?.[1] ?? null;
}

export function canOpen(user: AccessSubject, pathname: string, options?: EvaluateOptions): boolean {
  const need = routeRequirement(pathname);
  return !need || meets(user, need, options);
}

/** Where "Go to my home" leads. */
const HOMES = ["/dashboard", "/students/list", "/timetable", "/settings/profile"];

export const homeFor = (user: AccessSubject, options?: EvaluateOptions) => HOMES.find((p) => canOpen(user, p, options)) ?? "/settings/profile";
