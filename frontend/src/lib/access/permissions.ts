/**
 * The permission catalogue: modules × actions, each with a plain-language
 * label and a "sensitive" flag. Pure data, so the backend can share it.
 */

export const MODULES = ["dashboard", "students", "teachers", "parents", "academics", "attendance", "timetable", "exams", "fees", "communication", "reports", "users", "settings"] as const;
export type ModuleId = (typeof MODULES)[number];

export const ACTIONS = ["view", "create", "edit", "delete", "approve", "export"] as const;
export type ActionId = (typeof ACTIONS)[number];

/** Permissions outside the six columns. */
/** Settings sections with their own permission (see lib/settings/sections). */
export const SETTINGS_PERMISSIONS = [
  ["settings.setup.edit", "Manage the setup checklist"],
  ["settings.school-profile.edit", "Change school profile and branding"],
  ["settings.academic.edit", "Change academic years and run the new year rollover"],
  ["settings.regional.edit", "Change regional and language settings"],
  ["settings.appearance.edit", "Change appearance and theme"],
  ["settings.role-preferences.edit", "Change role preferences"],
  ["settings.messaging.edit", "Change messaging settings"],
  ["settings.integrations.edit", "Manage all integrations"],
  ["settings.integrations.payments", "Manage payment gateways only"],
  ["settings.data.edit", "Back up, restore and export all data"],
  ["settings.history.view", "See settings change history"],
  ["settings.history.edit", "Undo settings changes"],
  ["settings.system.view", "See system health"],
  ["settings.system.edit", "Change maintenance mode and support details"],
  ["settings.billing.manage", "See and pay the school's subscription"],
] as const;

export type SettingsPermission = (typeof SETTINGS_PERMISSIONS)[number][0];

/** The utility layer (notifications, activity, audit log, access requests), shown under the module they belong to. */
export const UTILITY_PERMISSIONS = [
  ["notifications.view", "dashboard", "view", "Receive notifications"],
  ["activity.view.own", "dashboard", "view", "See their own activity"],
  ["access.request", "users", "view", "Ask for access"],
  ["access.approve", "users", "edit", "Approve access requests for their modules"],
  ["audit.view", "users", "view", "See the audit log for their modules"],
  ["audit.verify", "users", "view", "Check the audit log's integrity"],
  ["audit.export", "users", "export", "Export the audit log"],
] as const;

export type UtilityPermission = (typeof UTILITY_PERMISSIONS)[number][0];

/** Everyone holds these: their own notifications and activity, and asking for access. */
export const EVERYONE_PERMISSIONS: UtilityPermission[] = ["notifications.view", "activity.view.own", "access.request"];

/** The Academics module has its own editing permissions instead of the shared columns. */
export const ACADEMICS_PERMISSIONS = [
  ["academics.classes.edit", "Add and change classes and sections", false],
  ["academics.subjects.edit", "Add and change subjects", false],
  ["academics.curriculum.edit", "Change the curriculum, periods and marks", true],
  ["academics.syllabus.edit", "Plan syllabus chapters", false],
  ["academics.syllabus.progress.update", "Update syllabus progress", false],
  ["academics.choices.manage", "Manage optional subject choices", false],
  ["academics.houses.manage", "Manage houses and house points", false],
] as const;

export type AcademicsPermission = (typeof ACADEMICS_PERMISSIONS)[number][0];

/** Parents & guardians: contact details, sensitive records and the parent-facing tools. */
export const PARENTS_PERMISSIONS = [
  ["parents.contacts.view", "See parents' full phone numbers", true],
  ["parents.sensitive.view", "See custody notes, legal notes and income", true],
  ["parents.merge", "Merge duplicate parent records", true],
  ["parents.meetings.manage", "Run parent-teacher meetings", false],
  ["parents.consents.manage", "Send and track consent forms", false],
  ["parents.pickup.manage", "Manage pickup people and gate passes", true],
  ["parents.requests.manage", "Handle parent requests", false],
  ["parents.committees.manage", "Manage the PTA and committees", false],
  ["parents.visits.manage", "Book appointments and keep the visitor log", false],
  ["parents.volunteers.manage", "Organise parent volunteers", false],
  ["parents.aid.review", "Review and recommend financial aid", true],
  ["parents.aid.approve", "Give the final approval for financial aid", true],
] as const;

export type ParentsPermission = (typeof PARENTS_PERMISSIONS)[number][0];

export type SpecialPermission = "exams.edit-after-lock" | AcademicsPermission | ParentsPermission | SettingsPermission | UtilityPermission;
export type Permission = `${ModuleId}.${ActionId}` | SpecialPermission;

export const MODULE_LABEL: Record<ModuleId, string> = {
  dashboard: "Dashboard",
  students: "Students",
  teachers: "Teachers",
  parents: "Parents",
  academics: "Academics",
  attendance: "Attendance",
  timetable: "Timetable",
  exams: "Exams & Results",
  fees: "Fees & Finance",
  communication: "Communication",
  reports: "Reports",
  users: "Users & Access",
  settings: "Settings",
};

export const ACTION_LABEL: Record<ActionId, string> = { view: "View", create: "Create", edit: "Edit", delete: "Delete", approve: "Approve", export: "Export" };

/** What each module offers; a missing action shows as a dash in the matrix. */
const MODULE_ACTIONS: Record<ModuleId, readonly ActionId[]> = {
  dashboard: ["view", "export"],
  students: ["view", "create", "edit", "delete", "export"],
  teachers: ["view", "create", "edit", "delete", "approve", "export"],
  parents: ["view", "create", "edit", "delete", "export"],
  academics: ["view"],
  attendance: ["view", "create", "edit", "approve", "export"],
  timetable: ["view", "create", "edit", "delete", "approve", "export"],
  exams: ["view", "create", "edit", "delete", "approve", "export"],
  fees: ["view", "create", "edit", "delete", "approve", "export"],
  communication: ["view", "create", "edit", "delete", "approve", "export"],
  reports: ["view", "create", "edit", "delete", "export"],
  users: ["view", "create", "edit", "delete", "export"],
  settings: ["view", "edit"],
};

/** Clearer words than "create attendance". */
const LABELS: Partial<Record<Permission, string>> = {
  "dashboard.view": "See the dashboard",
  "dashboard.export": "Export dashboard figures",
  "attendance.create": "Mark attendance",
  "attendance.approve": "Approve leave requests",
  "teachers.approve": "Approve teacher leave",
  "timetable.approve": "Publish the timetable",
  "exams.edit": "Enter and edit marks",
  "exams.approve": "Approve and publish results",
  "exams.edit-after-lock": "Edit marks after they are locked",
  "fees.create": "Collect fees",
  "fees.edit": "Change fees and discounts",
  "fees.delete": "Void receipts",
  "fees.approve": "Approve refunds and discounts",
  "communication.create": "Send messages and notices",
  "communication.approve": "Approve messages",
  "parents.view": "See parents and guardians",
  "parents.create": "Add parents",
  "parents.edit": "Change parents, links and notes",
  "parents.delete": "Archive parents",
  "parents.export": "Export the parent list",
  "users.view": "See user accounts",
  "users.create": "Add user accounts",
  "users.edit": "Change accounts and roles",
  "users.delete": "Delete accounts",
  "users.export": "Export the user list",
  "settings.view": "See school settings",
  "settings.edit": "Change school settings",
};

/** Where a rule narrows a permission (shown as a note in the matrix). */
export const PERMISSION_NOTES: Partial<Record<Permission, string>> = {
  "exams.edit": "Until marks are locked",
  "academics.curriculum.edit": "Changes during the year show their effect first",
  "academics.syllabus.progress.update": "Teachers: their own sections and subjects",
  "fees.approve": "Never your own request",
  "parents.view": "Class teachers: parents of their own class",
  "attendance.edit": "Today's register; older days need approval",
};

const SENSITIVE: ReadonlySet<Permission> = new Set<Permission>([
  "students.delete",
  "academics.curriculum.edit",
  "teachers.delete",
  "exams.approve",
  "exams.edit-after-lock",
  "fees.delete",
  "fees.approve",
  "parents.export",
  "parents.contacts.view",
  "parents.sensitive.view",
  "parents.merge",
  "parents.pickup.manage",
  "parents.aid.review",
  "parents.aid.approve",
  "users.view",
  "users.create",
  "users.edit",
  "users.delete",
  "users.export",
  "settings.edit",
  "settings.academic.edit",
  "settings.regional.edit",
  "settings.integrations.edit",
  "settings.integrations.payments",
  "settings.data.edit",
  "settings.system.edit",
  "settings.billing.manage",
  "access.approve",
  "audit.export",
]);

export interface PermissionDef {
  id: Permission;
  module: ModuleId;
  /** The matrix column; special permissions sit in the "edit" column of their own row. */
  action: ActionId;
  label: string;
  sensitive: boolean;
  note?: string;
}

const plain = (module: ModuleId, action: ActionId) => `${ACTION_LABEL[action]} ${MODULE_LABEL[module].toLowerCase()}`;

function define(id: Permission, module: ModuleId, action: ActionId): PermissionDef {
  return { id, module, action, label: LABELS[id] ?? plain(module, action), sensitive: SENSITIVE.has(id), note: PERMISSION_NOTES[id] };
}

export const SPECIAL_PERMISSIONS: PermissionDef[] = [
  define("exams.edit-after-lock", "exams", "edit"),
  ...ACADEMICS_PERMISSIONS.map(([id, label]) => ({ ...define(id, "academics", "edit"), label })),
  ...PARENTS_PERMISSIONS.map(([id, label]) => ({ ...define(id, "parents", id === "parents.contacts.view" || id === "parents.sensitive.view" ? "view" : "edit"), label })),
  ...SETTINGS_PERMISSIONS.map(([id, label]) => ({ ...define(id, "settings", id.endsWith(".view") ? "view" : "edit"), label })),
  ...UTILITY_PERMISSIONS.map(([id, module, action, label]) => ({ ...define(id, module, action), label })),
];

export const PERMISSIONS: PermissionDef[] = [...MODULES.flatMap((m) => MODULE_ACTIONS[m].map((a) => define(`${m}.${a}`, m, a))), ...SPECIAL_PERMISSIONS];

export const ALL_PERMISSIONS: Permission[] = PERMISSIONS.map((p) => p.id);

const BY_ID = new Map(PERMISSIONS.map((p) => [p.id, p]));

export const permissionDef = (id: Permission) => BY_ID.get(id);
export const isSensitive = (id: Permission) => SENSITIVE.has(id);
export const permissionLabel = (id: Permission) => BY_ID.get(id)?.label ?? id;
export const moduleActions = (module: ModuleId) => MODULE_ACTIONS[module];
export const hasAction = (module: ModuleId, action: ActionId) => MODULE_ACTIONS[module].includes(action);
export const moduleOf = (permission: Permission) => BY_ID.get(permission)?.module ?? (permission.slice(0, permission.indexOf(".")) as ModuleId);
