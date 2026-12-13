/**
 * Development only: the demo accounts the dev panel can sign in as, one per
 * role in each school, the platform's staff, and one account for each special
 * case of sign-in.
 */
import { mobileDigits } from "@/lib/auth/identifier";
import { withTenant } from "@/lib/tenancy/context";
import { profileOf } from "@/mocks/schools";
import { ACCESS_TODAY, accessNow, getSession } from "@/services/accessSession";
import { db as accessDb, saveUser, teacherFacts } from "@/services/accessStore";
import { accountRecord } from "@/services/auth/accountStore";
import { platformAccounts } from "@/services/auth/directory";
import { platformState } from "@/services/platform/platformStore";
import { platformRoleName } from "@/lib/access/platform";
import { DEMO_PASSWORD } from "@/services/secretVault";
import { DEMO_STUDENT_LABEL, demoStudentIds, type DemoStudentCase } from "@/services/student/demoStudents";
import type { User } from "@/types/access";
import type { SchoolId } from "@/types/tenancy";

export interface DevAccount {
  key: string;
  label: string;
  username: string;
  /** What to type in the sign-in field. */
  identifier: string;
  name: string;
  /** Null when the password has been changed since the demo started. */
  password: string | null;
  /** Gets the account into the state its label promises. */
  prepare?: () => void;
}

export interface DevGroup {
  schoolId: SchoolId | null;
  slug: string | null;
  title: string;
  accounts: DevAccount[];
}

const passwordOf = (id: string) => (accountRecord(id).passwordHash ? null : DEMO_PASSWORD);

const entry = (key: string, label: string, user: User | undefined, extra: Partial<DevAccount> = {}): DevAccount[] =>
  user ? [{ key, label, identifier: user.username, username: user.username, name: user.name, password: passwordOf(user.id), ...extra }] : [];

/** One student per case of the student app (full, junior, too young, senior), else any student. */
function studentEntries(active: User[]): DevAccount[] {
  const ids = demoStudentIds((id) => active.some((u) => u.type === "student" && u.linkedRecord.id === id));
  const out = (Object.keys(DEMO_STUDENT_LABEL) as DemoStudentCase[]).flatMap((key) => {
    const id = ids[key];
    return id ? entry(`student-${key}`, DEMO_STUDENT_LABEL[key], active.find((u) => u.type === "student" && u.linkedRecord.id === id)) : [];
  });
  return out.length ? out : entry("student", "Student", active.find((u) => u.type === "student"));
}

function schoolAccounts(schoolId: SchoolId): DevAccount[] {
  return withTenant(schoolId, () => {
    const users = accessDb().users;
    const school = profileOf(schoolId);
    const active = users.filter((u) => u.status === "active" && !u.mustChangePassword);
    const holding = (roleId: string) => active.find((u) => u.roles.some((r) => r.roleId === roleId));
    const classTeachers = new Set(teacherFacts().filter((t) => t.classTeacherOf).map((t) => t.id));
    const classTeacher = active.find((u) => u.type === "teacher" && classTeachers.has(u.linkedRecord.id ?? "") && u.roles.length < 3);
    const teacher =
      active.find((u) => u.type === "teacher" && !classTeachers.has(u.linkedRecord.id ?? "") && u.roles.every((r) => r.roleId === "teacher")) ??
      active.find((u) => u.type === "teacher" && u !== classTeacher);
    const parent = active.find((u) => u.type === "parent" && u.childIds.length && mobileDigits(u.phone ?? "") !== school.sharedPhone);
    return [
      ...entry("school-admin", "School Admin", users.find((u) => u.id === school.principal.id)),
      ...entry("principal", "Principal", active.find((u) => u.id !== school.principal.id && u.roles.some((r) => r.roleId === "principal"))),
      ...entry("accountant", "Accountant", holding("accountant")),
      ...entry("class-teacher", "Class Teacher", classTeacher),
      ...entry("teacher", "Teacher", teacher),
      ...studentEntries(active),
      ...entry("parent", "Parent", parent),
    ];
  });
}

/** One account for each thing sign-in has to handle (the design school and the suspended one). */
function specialAccounts(): DevAccount[] {
  const [first] = platformState().schools;
  const suspended = platformState().schools.find((s) => s.status === "suspended");
  const out = withTenant(first.id, () => {
    const users = accessDb().users;
    const locked = users.find((u) => u.status === "locked" && u.type === "parent") ?? users.find((u) => u.status === "locked");
    const invited = users.find((u) => u.status === "invited" && u.type === "teacher" && u.mustChangePassword);
    const twoStep = users.find((u) => u.status === "active" && !u.roles.some((r) => r.roleId === "school-admin") && u.roles.some((r) => getSession().rules.twoStepRoles.includes(r.roleId)));
    const sharedPhone = profileOf(platformState().schools[1].id).sharedPhone;
    const shared = users.find((u) => u.type === "parent" && !!u.phone && mobileDigits(u.phone) === sharedPhone);
    const disabled = users.find((u) => u.status === "deactivated" && u.type === "teacher");
    return [
      ...entry("locked", "Locked account", locked, {
        prepare: () =>
          locked &&
          withTenant(first.id, () => {
            const until = new Date(new Date(accessNow()).getTime() + getSession().rules.lockoutMinutes * 60_000);
            const two = (n: number) => String(n).padStart(2, "0");
            saveUser(locked.id, { status: "locked", failedAttempts: getSession().rules.lockoutAttempts, lockedUntil: `${ACCESS_TODAY}T${two(until.getHours())}:${two(until.getMinutes())}:${two(until.getSeconds())}` });
          }),
      }),
      ...entry("first-login", "First sign-in", invited),
      ...entry("two-step", "Needs 2-step", twoStep),
      ...entry("shared-phone", "Phone used in two schools", shared, { identifier: sharedPhone! }),
      ...entry("disabled", "Disabled account", disabled),
    ];
  });
  if (!suspended) return out;
  return [...out, ...withTenant(suspended.id, () => entry("suspended", "Suspended school", accessDb().users[0]))];
}

export function devAccounts(): DevGroup[] {
  const { schools, identities, platformUsers } = platformState();
  const platform = platformAccounts();
  return [
    {
      schoolId: null,
      slug: null,
      title: "Platform",
      accounts: platform.map((a) => ({
        key: a.id,
        label: platformRoleName(platformUsers.find((u) => u.identityId === a.id)?.platformRoles[0] ?? ""),
        identifier: identities.find((i) => i.id === a.id)?.email || a.username,
        username: a.username,
        name: a.name,
        password: passwordOf(a.id),
      })),
    },
    { schoolId: null, slug: null, title: "Special cases", accounts: specialAccounts() },
    ...schools.filter((s) => s.status === "active" || s.status === "trial").map((s) => ({ schoolId: s.id, slug: s.slug, title: s.name, accounts: schoolAccounts(s.id) })),
  ];
}
