/**
 * Built-in roles. They are locked (can't be deleted or renamed) and some of
 * their permissions are fixed. Custom roles are copies that can be changed
 * freely. A user may hold several roles: permissions add up.
 */
import { ACADEMICS_PERMISSIONS, PARENTS_PERMISSIONS, ALL_PERMISSIONS, EVERYONE_PERMISSIONS, MODULES, moduleActions, type ModuleId, type Permission } from "./permissions";
import { type FieldRules, type ScopeKind } from "./scope";

export const BUILT_IN_ROLE_IDS = ["school-admin", "principal", "accountant", "exam-coordinator", "class-teacher", "teacher", "staff", "student", "parent"] as const;
export type BuiltInRoleId = (typeof BUILT_IN_ROLE_IDS)[number];

/** The seven role colours (--color-role-*). */
export type RoleColor = "school-admin" | "principal" | "accountant" | "teacher" | "staff" | "student" | "parent";

export interface Role {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  /** Plural, for sentences ("Teachers will now be able to…"). */
  plural: string;
  description: string;
  builtIn: boolean;
  color: RoleColor;
  /** The role a custom role was copied from. */
  basedOn: string | null;
  permissions: Permission[];
  /** Which records each module shows this role; missing = "all". */
  scopes: Partial<Record<ModuleId, ScopeKind>>;
  fields: FieldRules;
  /** Permissions that can't be switched (always on if in `permissions`, else always off). */
  fixed: Permission[];
}

/** Every action of a module, optionally without some. */
const full = (module: ModuleId, ...without: string[]): Permission[] => moduleActions(module).filter((a) => !without.includes(a)).map((a) => `${module}.${a}` as Permission);
const view = (...modules: ModuleId[]): Permission[] => modules.map((m) => `${m}.view` as Permission);
const every = (kind: ScopeKind, ...modules: ModuleId[]): Role["scopes"] => Object.fromEntries(modules.map((m) => [m, kind]));

const ACADEMICS_ALL: Permission[] = ACADEMICS_PERMISSIONS.map(([id]) => id);
const PARENTS_ALL: Permission[] = PARENTS_PERMISSIONS.map(([id]) => id);

const ALL_FIELDS: FieldRules = { studentPhones: true, fees: "amounts", marks: "all" };

const role = (r: Omit<Role, "builtIn" | "basedOn" | "scopes" | "fixed"> & Partial<Pick<Role, "scopes" | "fixed">>): Role => {
  const full = { builtIn: true, basedOn: null, scopes: {}, fixed: [], ...r };
  return { ...full, permissions: [...new Set([...full.permissions, ...EVERYONE_PERMISSIONS])], fixed: [...new Set([...full.fixed, ...EVERYONE_PERMISSIONS])] };
};

export const BUILT_IN_ROLES: Role[] = [
  role({
    id: "school-admin", name: "School Admin", plural: "School Admins", color: "school-admin",
    description: "Full control of the school system.",
    permissions: [...ALL_PERMISSIONS], fixed: [...ALL_PERMISSIONS], fields: ALL_FIELDS,
  }),
  role({
    id: "principal", name: "Principal", plural: "Principals", color: "principal",
    description: "Runs the school: sees everything and approves results, money and leave.",
    permissions: [
      ...view("settings"), "settings.edit",
      "settings.setup.edit", "settings.school-profile.edit", "settings.academic.edit", "settings.regional.edit", "settings.appearance.edit",
      "settings.role-preferences.edit", "settings.messaging.edit", "settings.history.view", "settings.system.view",
      "audit.view", "audit.verify", "audit.export", "access.approve",
      ...full("dashboard"), ...full("students"), ...full("teachers"), ...full("parents"), ...PARENTS_ALL, ...full("academics"), ...ACADEMICS_ALL, ...full("attendance"), ...full("timetable"),
      ...full("exams"), "exams.edit-after-lock", ...full("fees", "delete"), ...full("communication"), ...full("reports"), ...full("users", "delete"),
    ],
    fixed: ["dashboard.view", "users.view"], fields: ALL_FIELDS,
  }),
  role({
    id: "accountant", name: "Accountant", plural: "Accountants", color: "accountant",
    description: "Collects fees, keeps the books and reports on money.",
    permissions: [
      ...view("dashboard"), "students.view", "students.export", "parents.view", "parents.export", "parents.aid.review", "parents.visits.manage", ...full("fees"),
      "communication.view", "communication.create", "reports.view", "reports.create", "reports.export",
      "settings.view", "settings.integrations.payments", "audit.view", "audit.export", "access.approve",
    ],
    fixed: ["fees.view"], fields: ALL_FIELDS,
  }),
  role({
    id: "exam-coordinator", name: "Exam Coordinator", plural: "Exam Coordinators", color: "teacher",
    description: "Plans exams, question papers, marks and results.",
    permissions: [...view("dashboard", "students", "academics", "timetable", "attendance"), ...full("exams"), "reports.view", "reports.export", "audit.view", "access.approve"],
    fixed: ["exams.view"], fields: { studentPhones: false, fees: "hidden", marks: "all" },
  }),
  role({
    id: "class-teacher", name: "Class Teacher", plural: "Class Teachers", color: "teacher",
    description: "Looks after one class: attendance, marks and parents.",
    permissions: [
      ...view("dashboard", "students", "academics", "timetable"), "students.edit", "academics.syllabus.progress.update",
      "attendance.view", "attendance.create", "attendance.edit", "attendance.approve", "attendance.export",
      "exams.view", "exams.create", "exams.edit",
      // Parents of their own class: notes and meetings; full numbers stay hidden.
      "parents.view", "parents.meetings.manage",
    ],
    scopes: { ...every("own-class", "students", "parents", "attendance", "exams", "communication", "fees"), academics: "own-classes" },
    fixed: ["students.view", "attendance.view"], fields: { studentPhones: true, fees: "status", marks: "all" },
  }),
  role({
    id: "teacher", name: "Teacher", plural: "Teachers", color: "teacher",
    description: "Teaches: marks attendance and enters marks for their subjects.",
    permissions: [...view("dashboard", "students", "academics", "attendance", "timetable", "exams"), "attendance.create", "attendance.edit", "exams.create", "exams.edit", "academics.syllabus.progress.update"],
    scopes: { ...every("own-classes", "students", "academics", "attendance", "communication"), exams: "own-subjects" },
    fixed: ["timetable.view"], fields: { studentPhones: false, fees: "hidden", marks: "own-subjects" },
  }),
  role({
    id: "staff", name: "Staff", plural: "Staff", color: "staff",
    description: "Office and support staff: looks up students and the timetable, books parent visits.",
    permissions: [...view("dashboard", "students", "timetable"), "parents.visits.manage"],
    fields: { studentPhones: true, fees: "hidden", marks: "own-subjects" },
  }),
  role({
    id: "student", name: "Student", plural: "Students", color: "student",
    description: "Sees their own classes, attendance, results and fees.",
    permissions: view("students", "attendance", "timetable", "exams", "fees"),
    scopes: every("own-record", "students", "attendance", "timetable", "exams", "fees"),
    fixed: ["users.view", "settings.view"], fields: { studentPhones: true, fees: "amounts", marks: "all" },
  }),
  role({
    id: "parent", name: "Parent", plural: "Parents", color: "parent",
    description: "Sees their own children's attendance, results and fees.",
    permissions: view("students", "attendance", "timetable", "exams", "fees"),
    scopes: every("own-children", "students", "attendance", "timetable", "exams", "fees"),
    fixed: ["users.view", "settings.view"], fields: { studentPhones: true, fees: "amounts", marks: "all" },
  }),
];

export const builtInRole = (id: string) => BUILT_IN_ROLES.find((r) => r.id === id);

/** A custom role starts as a free copy: same access, nothing fixed. */
export function copyRole(source: Role, input: { id: string; name: string; description?: string }): Role {
  return {
    ...source,
    id: input.id,
    name: input.name.trim(),
    plural: input.name.trim(),
    description: input.description?.trim() || source.description,
    builtIn: false,
    basedOn: source.id,
    permissions: [...source.permissions],
    scopes: { ...source.scopes },
    fields: { ...source.fields },
    fixed: [],
  };
}

export type RoleCheck = { ok: true } | { ok: false; reason: string };

export function canDeleteRole(r: Role): RoleCheck {
  return r.builtIn ? { ok: false, reason: `${r.name} is a built-in role and can't be deleted.` } : { ok: true };
}

export function canRenameRole(r: Role): RoleCheck {
  return r.builtIn ? { ok: false, reason: "Built-in roles keep their names. Duplicate it to make your own." } : { ok: true };
}

/** Fixed permissions stay exactly as they are, whatever is asked. */
export function applyPermissionChange(r: Role, next: Permission[]): Permission[] {
  const fixed = new Set(r.fixed);
  const wanted = new Set(next.filter((p) => !fixed.has(p)));
  for (const p of r.permissions) if (fixed.has(p)) wanted.add(p);
  // Anything beyond "view" needs "view".
  for (const m of MODULES) {
    const view = `${m}.view` as Permission;
    if (!fixed.has(view) && [...wanted].some((p) => p.startsWith(`${m}.`) && p !== view)) wanted.add(view);
  }
  return ALL_PERMISSIONS.filter((p) => wanted.has(p));
}

export function validateRoleName(name: string, existing: Role[], ignoreId?: string): string | null {
  const n = name.trim();
  if (n.length < 3) return "Give the role a name of at least 3 letters.";
  if (existing.some((r) => r.id !== ignoreId && r.name.toLowerCase() === n.toLowerCase())) return "A role with that name already exists.";
  return null;
}
