import { describe, expect, it } from "vitest";

import { can, effectiveAccess, filterByScope, maskPhone, visiblePhone, type AccessSubject, type RoleAssignment } from "../evaluate";
import { ALL_PERMISSIONS, isSensitive, PERMISSIONS } from "../permissions";
import { applyPermissionChange, BUILT_IN_ROLES, builtInRole, canDeleteRole, canRenameRole, copyRole, validateRoleName } from "../roles";
import { canOpen, homeFor } from "../routes";
import { NO_LINKS, type AccessLinks } from "../scope";
import {
  checkPassword,
  DEFAULT_SECURITY_RULES as RULES,
  isLockedOut,
  mustUseTwoStep,
  needsVerification,
  passwordRuleText,
  registerFailure,
  securityScore,
  sessionExpired,
  UNLOCKED,
  withinAllowedHours,
} from "../security";
import { checkCode } from "../legacy";

const NOW = { now: "2025-11-26" };

const user = (roles: (string | RoleAssignment)[], links: Partial<AccessLinks> = {}, patch: Partial<AccessSubject> = {}): AccessSubject => ({
  id: "u1",
  name: "Test",
  status: "active",
  roles: roles.map((r) => (typeof r === "string" ? { roleId: r, source: "manual" } : r)),
  twoStepEnabled: true,
  links: { ...NO_LINKS, ...links },
  ...patch,
});

const STUDENTS = [
  { studentId: "a", sectionId: "c8-A" },
  { studentId: "b", sectionId: "c8-B" },
  { studentId: "c", sectionId: "c5-B" },
];
const ids = (list: { studentId: string }[]) => list.map((s) => s.studentId);

const classTeacher8A = user(["class-teacher"], { classTeacherOf: ["c8-A"], teachesSectionIds: ["c8-A"] });
const parent = user(["parent"], { childIds: ["a", "c"], childSectionIds: ["c8-A", "c5-B"] });

describe("catalogue", () => {
  it("labels every permission and marks the sensitive ones", () => {
    expect(PERMISSIONS.every((p) => p.label.length > 3)).toBe(true);
    for (const p of ["fees.delete", "fees.approve", "exams.approve", "exams.edit-after-lock", "users.view", "users.delete", "settings.edit", "students.delete"] as const) expect(isSensitive(p)).toBe(true);
    expect(isSensitive("students.view")).toBe(false);
  });
});

describe("roles add up", () => {
  const both = user(["teacher", "class-teacher"], { teachesSectionIds: ["c8-A", "c5-B"], classTeacherOf: ["c8-A"], subjectIds: ["science"] });

  it("gives the union of the permissions", () => {
    expect(can(user(["teacher"]), "attendance.approve", undefined, NOW)).toBe(false);
    expect(can(both, "attendance.approve", undefined, NOW)).toBe(true);
    expect(can(both, "attendance.create", undefined, NOW)).toBe(true);
    expect(can(both, "fees.view", undefined, NOW)).toBe(false);
  });

  it("takes the widest scope of the applicable roles", () => {
    expect(ids(filterByScope(both, "students", STUDENTS, undefined, NOW))).toEqual(["a", "c"]);
    expect(ids(filterByScope(user(["class-teacher", "accountant"], { classTeacherOf: ["c8-A"] }), "students", STUDENTS, undefined, NOW))).toEqual(["a", "b", "c"]);
    expect(effectiveAccess(both, NOW).fields).toMatchObject({ studentPhones: true, fees: "status", marks: "all" });
  });

  it("ignores a role that doesn't open the module when working out its scope", () => {
    // Cashier sees fees for everyone; being a parent too doesn't narrow it, nor widen attendance.
    const mix = user(["parent", "teacher"], { childIds: ["c"], teachesSectionIds: ["c8-A"] });
    expect(effectiveAccess(mix, NOW).scopes.fees).toEqual({ all: false, kinds: ["own-children"] });
    expect(ids(filterByScope(mix, "attendance", STUDENTS, undefined, NOW))).toEqual(["a", "c"]);
  });
});

describe("data scope", () => {
  it("a class teacher sees only 8A", () => {
    expect(ids(filterByScope(classTeacher8A, "students", STUDENTS, undefined, NOW))).toEqual(["a"]);
    expect(can(classTeacher8A, "students.edit", { sectionId: "c8-A" }, NOW)).toBe(true);
    expect(can(classTeacher8A, "students.edit", { sectionId: "c8-B" }, NOW)).toBe(false);
    expect(effectiveAccess(classTeacher8A, NOW).fields.fees).toBe("status");
  });

  it("a parent sees only their children", () => {
    expect(ids(filterByScope(parent, "students", STUDENTS, undefined, NOW))).toEqual(["a", "c"]);
    expect(can(parent, "fees.view", { studentId: "b", sectionId: "c8-B" }, NOW)).toBe(false);
    expect(can(parent, "timetable.view", { sectionId: "c5-B" }, NOW)).toBe(true);
  });

  it("a student sees only their own record", () => {
    const student = user(["student"], { studentId: "b", childSectionIds: ["c8-B"] });
    expect(ids(filterByScope(student, "students", STUDENTS, undefined, NOW))).toEqual(["b"]);
  });

  it("own subjects need the subject and the class", () => {
    const teacher = user(["teacher"], { subjectIds: ["science"], teachesSectionIds: ["c8-A"] });
    expect(can(teacher, "exams.edit", { subjectId: "science", sectionId: "c8-A" }, NOW)).toBe(true);
    expect(can(teacher, "exams.edit", { subjectId: "math", sectionId: "c8-A" }, NOW)).toBe(false);
    expect(can(teacher, "exams.edit", { subjectId: "science", sectionId: "c8-B" }, NOW)).toBe(false);
  });

  it("hides phone numbers where the role says so", () => {
    expect(visiblePhone(user(["teacher"]), "9841234521", NOW)).toBe("98••••••21");
    expect(visiblePhone(classTeacher8A, "9841234521", NOW)).toBe("9841234521");
    expect(maskPhone("+977-9841234521")).toBe("98••••••21");
  });
});

describe("temporary roles", () => {
  const temp = user([{ roleId: "exam-coordinator", source: "manual", validUntil: "2025-12-20" }]);

  it("counts up to and including the end date, then stops", () => {
    expect(can(temp, "exams.approve", undefined, { now: "2025-12-20T23:00:00" })).toBe(true);
    expect(can(temp, "exams.approve", undefined, { now: "2025-12-21" })).toBe(false);
  });

  it("keeps the permanent roles after it ends", () => {
    const mixed = user(["teacher", { roleId: "principal", source: "manual", validUntil: "2025-11-01" }]);
    expect(can(mixed, "fees.view", undefined, NOW)).toBe(false);
    expect(can(mixed, "attendance.view", undefined, NOW)).toBe(true);
  });
});

describe("blocked accounts", () => {
  it.each(["locked", "deactivated"] as const)("a %s account gets nothing", (status) => {
    const blocked = user(["school-admin"], {}, { status });
    expect(ALL_PERMISSIONS.some((p) => can(blocked, p, undefined, NOW))).toBe(false);
    expect(filterByScope(blocked, "students", STUDENTS, undefined, NOW)).toEqual([]);
  });

  it("nobody signed in gets nothing", () => {
    expect(can(null, "dashboard.view")).toBe(false);
  });
});

describe("2-step for sensitive actions", () => {
  it("asks once, and only for sensitive permissions", () => {
    expect(needsVerification("fees.delete", RULES, false)).toBe(true);
    expect(needsVerification("fees.delete", RULES, true)).toBe(false);
    expect(needsVerification("students.edit", RULES, false)).toBe(false);
    expect(needsVerification("fees.delete", { twoStepForSensitive: false }, false)).toBe(false);
  });

  it("is required for admin and accountant roles", () => {
    expect(mustUseTwoStep(["accountant"], RULES)).toBe(true);
    expect(mustUseTwoStep(["teacher"], RULES)).toBe(false);
  });
});

describe("built-in role protections", () => {
  const principal = builtInRole("principal")!;

  it("can't be deleted or renamed", () => {
    expect(BUILT_IN_ROLES.every((r) => r.builtIn && !canDeleteRole(r).ok && !canRenameRole(r).ok)).toBe(true);
  });

  it("keeps fixed permissions", () => {
    const next = applyPermissionChange(principal, ["students.view"]);
    expect(next).toEqual(expect.arrayContaining(["dashboard.view", "users.view", "students.view"]));
    const parentRole = builtInRole("parent")!;
    expect(applyPermissionChange(parentRole, [...parentRole.permissions, "users.view"])).not.toContain("users.view");
    const admin = builtInRole("school-admin")!;
    expect(applyPermissionChange(admin, [])).toHaveLength(ALL_PERMISSIONS.length);
  });

  it("adds View when another action is given", () => {
    expect(applyPermissionChange(builtInRole("staff")!, ["reports.export"])).toContain("reports.view");
  });

  it("copies into a free custom role", () => {
    const copy = copyRole(principal, { id: "x", name: "Vice Principal" });
    expect(copy).toMatchObject({ builtIn: false, basedOn: "principal", fixed: [] });
    expect(canDeleteRole(copy).ok).toBe(true);
    expect(applyPermissionChange(copy, [])).toEqual([]);
    expect(validateRoleName("principal", BUILT_IN_ROLES)).toMatch(/already exists/);
  });
});

describe("pages", () => {
  it("opens only what the user may", () => {
    expect(canOpen(parent, "/students/list", NOW)).toBe(true);
    expect(canOpen(parent, "/students", NOW)).toBe(false);
    expect(canOpen(parent, "/finance", NOW)).toBe(false);
    expect(canOpen(parent, "/users", NOW)).toBe(false);
    expect(canOpen(parent, "/settings/my-profile", NOW)).toBe(true);
    expect(canOpen(classTeacher8A, "/attendance/students/c8/A", NOW)).toBe(true);
    expect(canOpen(classTeacher8A, "/attendance/rules", NOW)).toBe(false);
    expect(canOpen(user(["accountant"]), "/finance/collect", NOW)).toBe(true);
    expect(homeFor(parent, NOW)).toBe("/students/list");
  });

  it("answers the backend's older codes", () => {
    expect(checkCode(user(["principal"]), "superuser", NOW)).toBe(true);
    expect(checkCode(user(["accountant"]), "fee.view", NOW)).toBe(true);
    expect(checkCode(parent, "fee.view", NOW)).toBe(false);
    expect(checkCode(user(["teacher"]), "unknown.code", NOW)).toBeNull();
  });
});

describe("passwords", () => {
  it("explains what is missing", () => {
    expect(checkPassword("abc", RULES.password)).toHaveLength(3);
    expect(checkPassword("Sunrise2025", RULES.password)).toEqual([]);
    expect(checkPassword("Sunrise2025", { ...RULES.password, requireSymbol: true })).toEqual(["Add a symbol such as ! or #."]);
    expect(checkPassword("Bikash2025", RULES.password, ["bikash"])).toEqual(["Don't use your name or username."]);
    expect(passwordRuleText(RULES.password)).toBe("at least 8 characters, a capital letter and a number");
  });
});

describe("lockout", () => {
  const at = (minute: number) => `2025-11-26T10:${String(minute).padStart(2, "0")}:00`;

  it("locks after the 5th wrong password for 15 minutes", () => {
    let state = { ...UNLOCKED, justLocked: false };
    for (let i = 1; i <= 4; i++) state = registerFailure(state, RULES, at(i));
    expect(state).toMatchObject({ failedAttempts: 4, justLocked: false, lockedUntil: null });
    state = registerFailure(state, RULES, at(5));
    expect(state).toMatchObject({ justLocked: true, lockedUntil: at(20) });
    expect(isLockedOut(state, at(19))).toBe(true);
    expect(isLockedOut(state, at(20))).toBe(false);
    // Trying again while locked changes nothing; afterwards the count starts over.
    expect(registerFailure(state, RULES, at(10))).toMatchObject({ lockedUntil: at(20), justLocked: false });
    expect(registerFailure(state, RULES, at(30))).toMatchObject({ failedAttempts: 1, lockedUntil: null });
  });

  it("signs out after inactivity and watches the allowed hours", () => {
    expect(sessionExpired(at(0), RULES, at(29))).toBe(false);
    expect(sessionExpired(at(0), RULES, at(30))).toBe(true);
    expect(withinAllowedHours("2025-11-26T23:42:00", RULES.staffHours)).toBe(false);
    expect(withinAllowedHours("09:00", RULES.staffHours)).toBe(true);
    expect(withinAllowedHours("23:00", { enabled: false, from: "06:00", to: "20:00" })).toBe(true);
  });

  it("scores security out of 100", () => {
    const result = securityScore({ admins: 9, adminsWithTwoStep: 8, lockedAccounts: 2, failedToday: 14, inactiveAccounts: 38, rules: RULES });
    expect(result.score).toBe(86);
    expect(result.parts.reduce((n, p) => n + p.lost, 0)).toBe(14);
  });
});
