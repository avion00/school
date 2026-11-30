/**
 * The school's own (custom) roles and the few identities needed before the
 * full account list is built: kept small, because the signed-in session uses
 * them at start-up.
 */
import { BUILT_IN_ROLES, builtInRole, copyRole, type Role } from "@/lib/access/roles";
import type { AccessSubject } from "@/lib/access/evaluate";
import { NO_LINKS } from "@/lib/access/scope";
import { EVERYONE_PERMISSIONS } from "@/lib/access/permissions";
import { seedProfile } from "@/mocks/schools";

const staff = builtInRole("staff")!;

export const CUSTOM_ROLES: Role[] = [
  {
    ...copyRole(staff, { id: "cashier", name: "Cashier", description: "Takes payments at the fee counter." }),
    plural: "Cashiers",
    color: "accountant",
    permissions: ["dashboard.view", "students.view", "fees.view", "fees.create", "fees.edit", "fees.export", ...EVERYONE_PERMISSIONS],
    fields: { studentPhones: true, fees: "amounts", marks: "own-subjects" },
  },
  {
    ...copyRole(staff, { id: "office-admin", name: "Office Admin", description: "Runs the front office: students, parents and notices." }),
    plural: "Office Admins",
    permissions: ["dashboard.view", "students.view", "students.create", "students.edit", "students.export", "timetable.view", "communication.view", "communication.create", "reports.view", "reports.export", ...EVERYONE_PERMISSIONS],
  },
];

export const SEED_ROLES: Role[] = [...BUILT_IN_ROLES, ...CUSTOM_ROLES];

const person = (id: string, name: string, roleId: string): AccessSubject => ({ id, name, status: "active", roles: [{ roleId, source: "manual" }], twoStepEnabled: true, links: NO_LINKS });

const subjects = new Map<string, AccessSubject>();
/** One object per person, so identity checks stay stable. */
function demo(who: "principal" | "accountant" | "cashier", roleId: string): AccessSubject {
  const { id, name } = seedProfile()[who];
  const key = `${id}|${roleId}`;
  let subject = subjects.get(key);
  if (!subject) subjects.set(key, (subject = person(id, name, roleId)));
  return subject;
}

/** The current school's finance demo identities (their ids appear in the finance history). */
export const FINANCE_SUBJECTS = {
  get principal() { return demo("principal", "school-admin"); },
  get accountant() { return demo("accountant", "accountant"); },
  get cashier() { return demo("cashier", "cashier"); },
};

/** Who is signed in when nothing else says otherwise. */
export const defaultSubject = (): AccessSubject => FINANCE_SUBJECTS.principal;
