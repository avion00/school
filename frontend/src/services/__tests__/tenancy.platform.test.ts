/**
 * The platform level: who may reach a school's data, support sessions, the two
 * audit logs, accounts and their school, plans, new schools from templates and
 * settings layers.
 */
import { QueryClient } from "@tanstack/react-query";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { platformCan } from "@/lib/access/platform";
import { resolveSetting } from "@/lib/settings/resolve";
import { currentSchoolId, switchTenant, withTenant } from "@/lib/tenancy/context";
import { EVEREST_ID, HIMALAYAN_ID, SUNRISE_ID } from "@/lib/tenancy/ids";
import { limitState, pathInPlan } from "@/lib/tenancy/modules";
import { tenantQueryHash } from "@/lib/tenancy/queryHash";
import { NO_SESSION_MESSAGE, READ_ONLY_MESSAGE } from "@/lib/tenancy/support";
import { currentSubject } from "@/services/accessSession";
import { auditService } from "@/services/auditService";
import { automationRules } from "@/services/automationService";
import { financeService } from "@/services/financeService";
import { notificationService } from "@/services/notificationService";
import { notificationsSettled } from "@/services/notify";
import { installTenancy } from "@/services/platform/accessPolicy";
import { actAsPlatformUser, actAsSchoolUser, getMockSession, signOutSession as signOut } from "@/services/platform/authSession";
import { platformAudit } from "@/services/platform/platformAudit";
import { createSchool, deleteSchool, platformService, schoolToEdit, setArchived, setSchoolStatus, updateSchool, validateNewSchool, validateSchoolEdit, type NewSchoolInput } from "@/services/platform/platformService";
import { directoryService } from "@/services/platform/directoryService";
import { findSchool, platformState, updatePlatform } from "@/services/platform/platformStore";
import { decideSupport, endSupport, expireSupportSessions, manageSchool, openSupport, requestSupport, findSession } from "@/services/platform/supportService";
import { reportService } from "@/services/reportService";
import { settingsService } from "@/services/settingsService";
import { setupService } from "@/services/setupService";
import { getSettingsState, schoolSetting } from "@/services/settingsStore";
import { studentService } from "@/services/student";
import { teacherService } from "@/services/teacherService";
import { templateService } from "@/services/templateService";

const OWNER = "id-platform-owner";
const AGENT = "id-platform-support";

async function run<T>(promise: Promise<T>): Promise<T> {
  const settled = promise.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  await vi.runAllTimersAsync();
  const result = await settled;
  if (!result.ok) throw result.error;
  return result.value;
}

const aTemplate = () => ({ name: "Support note", source: "communication" as const, channel: "app" as const, body: { en: "Hello" }, icon: "general" as const });

const NEW_SCHOOL: NewSchoolInput = {
  name: "Green Hills Academy", slug: "greenhills", code: "GRN04", planId: "plan-standard", modules: ["students", "teachers", "finance", "communication", "settings"],
  adminName: "Mina Newadmin", adminPhone: "9812345678", adminEmail: "mina@greenhills.edu.np",
};

beforeAll(() => {
  vi.useFakeTimers({ now: new Date("2025-11-26T05:00:00Z") });
  installTenancy();
});
beforeEach(() => {
  signOut();
  switchTenant(SUNRISE_ID);
});
afterAll(() => vi.useRealTimers());

describe("platform users and school data", () => {
  it("gives a platform user no school data without a support session", async () => {
    actAsPlatformUser(AGENT);
    await expect(run(studentService.getStats())).rejects.toThrow(NO_SESSION_MESSAGE);
    await expect(run(financeService.getHub())).rejects.toThrow(NO_SESSION_MESSAGE);
    await expect(run(templateService.save(aTemplate()))).rejects.toThrow(NO_SESSION_MESSAGE);
    // The console's own figures are head-counts.
    const overview = await run(platformService.getOverview());
    expect(overview).toMatchObject({ trialsEndingSoon: 1 });
    expect(overview!.students).toBeGreaterThan(1245 + 400);
  });

  it("keeps each platform role to its permissions", () => {
    expect(platformCan(["platform-super-admin"], "platform.schools.delete")).toBe(true);
    expect(platformCan(["platform-support"], "platform.schools.create")).toBe(false);
    expect(platformCan(["platform-billing"], "platform.support.access")).toBe(false);
    expect(platformCan(["platform-developer"], "platform.audit.view")).toBe(true);
    actAsPlatformUser(AGENT);
    expect(() => createSchool(NEW_SCHOOL)).toThrow(/access/);
    expect(() => setSchoolStatus(EVEREST_ID, "suspended")).toThrow(/access/);
  });

  it("lets only platform staff into the platform", () => {
    expect(() => actAsPlatformUser("id-u-principal")).toThrow(/platform user/);
    actAsSchoolUser(SUNRISE_ID, "u-principal");
    expect(() => requestSupport(HIMALAYAN_ID, "read-only", "x")).toThrow(/platform staff/);
  });
});

describe("the Platform Super Admin", () => {
  it("reads and changes any school's data from the console, and only the Super Admin can", async () => {
    actAsPlatformUser(OWNER);
    await expect(run(studentService.getStats())).resolves.toBeTruthy();
    await expect(run(withTenant(HIMALAYAN_ID, () => studentService.getStats()))).resolves.toBeTruthy();
    await expect(run(templateService.save(aTemplate()))).resolves.toBeTruthy();
    expect(platformCan(["platform-support"], "platform.schools.manage")).toBe(false);
  });

  it("goes straight into a school with full control, no approval", async () => {
    actAsPlatformUser(OWNER);
    const session = manageSchool(EVEREST_ID);
    expect(session).toMatchObject({ mode: "manage", status: "active", schoolId: EVEREST_ID });
    expect(currentSchoolId()).toBe(EVEREST_ID);
    expect(currentSubject().name).toBe("Super Admin: Platform Owner");
    // Entering again reuses the live session.
    expect(manageSchool(EVEREST_ID).id).toBe(session.id);
    endSupport(session.id);
    actAsPlatformUser(AGENT);
    expect(() => manageSchool(EVEREST_ID)).toThrow(/access/);
  });

  it("lists every school's people and acts on them, in both logs", async () => {
    actAsPlatformUser(OWNER);
    const students = await run(directoryService.list("students"));
    expect(students.failed).toEqual([]);
    expect(new Set(students.rows.map((r) => r.schoolId)).size).toBeGreaterThan(1);
    const target = students.rows.find((r) => r.schoolId === HIMALAYAN_ID)!;
    await run(directoryService.act(target, "delete") as Promise<unknown>);
    const after = await run(directoryService.list("students", HIMALAYAN_ID));
    expect(after.rows.some((r) => r.id === target.id)).toBe(false);
    expect(platformAudit.entries().some((e) => e.action === "student-deleted" && e.targets.includes(target.id))).toBe(true);
    // The school's own log names the Super Admin.
    const other = after.rows.find((r) => r.status === "active")!;
    await run(directoryService.act(other, "deactivate", "Left the school") as Promise<unknown>);
    expect(withTenant(HIMALAYAN_ID, () => auditService.entries({ search: "Super Admin: Platform Owner" }).length)).toBeGreaterThan(0);
    actAsPlatformUser(AGENT);
    await expect(run(directoryService.list("students"))).rejects.toThrow(/Super Admin/);
  });

  it("edits a school, archives and restores it, and deletes it for good", async () => {
    actAsPlatformUser(OWNER);
    const school = findSchool(EVEREST_ID)!;
    const edit = { ...schoolToEdit(school), name: "Everest English Secondary School", limits: { ...school.limits, students: 2000 } };
    expect(validateSchoolEdit(EVEREST_ID, { ...edit, code: findSchool(SUNRISE_ID)!.code })).toHaveProperty("code");
    expect(updateSchool(EVEREST_ID, edit)).toMatchObject({ name: "Everest English Secondary School", limits: { students: 2000 } });
    expect(setArchived(EVEREST_ID, true).status).toBe("archived");
    expect(setArchived(EVEREST_ID, false).status).toBe(school.status);
    updateSchool(EVEREST_ID, schoolToEdit(school));
    const { school: doomed } = createSchool({ ...NEW_SCHOOL, name: "Short Lived School", slug: "shortlived", code: "SHL01", adminEmail: "admin@shortlived.edu.np", adminPhone: "9812345679" });
    deleteSchool(doomed.id);
    expect(findSchool(doomed.id)).toBeNull();
    expect(platformState().deleted).toContain(doomed.id);
    actAsPlatformUser(AGENT);
    expect(() => updateSchool(SUNRISE_ID, schoolToEdit(findSchool(SUNRISE_ID)!))).toThrow(/access/);
  });
});

describe("support sessions", () => {
  it("read-only reads, blocks every write in the services, and is written to both logs", async () => {
    actAsPlatformUser(AGENT);
    const session = requestSupport(SUNRISE_ID, "read-only", "Ticket 41");
    expect(session.status).toBe("active");
    openSupport(session.id);
    expect(currentSubject().name).toBe("Support: Support Agent");
    await expect(run(studentService.getStats())).resolves.toBeTruthy();
    await expect(run(templateService.save(aTemplate()))).rejects.toThrow(READ_ONLY_MESSAGE);
    await expect(run(teacherService.deleteTeacher("t001"))).rejects.toThrow(READ_ONLY_MESSAGE);
    await expect(run(automationRules.toggle("auto-absent", false))).rejects.toThrow(READ_ONLY_MESSAGE);
    await expect(run(settingsService.saveSection("school-profile", { "school.motto": "No" }))).rejects.toThrow(READ_ONLY_MESSAGE);
    // Another school stays closed.
    await expect(run(withTenant(HIMALAYAN_ID, () => studentService.getStats()))).rejects.toThrow(NO_SESSION_MESSAGE);
    auditService.logView({ key: "support-view", module: "students", what: "Student list" });
    expect(auditService.entries({ search: "Support: Support Agent" }).length).toBeGreaterThan(0);
    expect(platformAudit.entries().some((e) => e.action === "support-started" && e.targets.includes(session.id))).toBe(true);
    expect(platformAudit.entries().some((e) => e.action === "viewed" && e.targets.includes(session.id))).toBe(true);
    endSupport(session.id);
    expect(getMockSession()).toMatchObject({ scope: "platform", schoolId: null });
    await expect(run(studentService.getStats())).rejects.toThrow(NO_SESSION_MESSAGE);
  });

  it("full access waits for a School Admin, who is notified; then writes work", async () => {
    actAsPlatformUser(OWNER);
    const session = requestSupport(SUNRISE_ID, "full", "Fix a template");
    expect(session.status).toBe("pending");
    expect(() => openSupport(session.id)).toThrow(/isn't active/);
    await notificationsSettled();
    const asked = notificationService.all().filter((n) => n.type === "support-access-requested" && n.record?.id === session.id);
    expect(asked.map((n) => n.recipientId)).toContain("u-principal");

    signOut();
    actAsSchoolUser(SUNRISE_ID, "u-principal-2");
    expect(() => decideSupport(session.id, true)).toThrow(/School Admin/);
    actAsSchoolUser(SUNRISE_ID, "u-principal");
    expect(decideSupport(session.id, true)).toMatchObject({ status: "active", approvedBy: "Dr. Ramesh Sharma" });

    signOut();
    actAsPlatformUser(OWNER);
    openSupport(session.id);
    const saved = await run(templateService.save(aTemplate()));
    expect(saved).toBeTruthy();
    expect(platformAudit.entries().some((e) => e.action === "support-approved")).toBe(true);
    expect(auditService.entries({ search: "approved" }).some((e) => e.targets.includes(session.id))).toBe(true);
    endSupport(session.id);
  });

  it("starts full access at once only where the school allows it", async () => {
    actAsSchoolUser(HIMALAYAN_ID, "u-h-principal");
    await run(settingsService.saveSection("system", { "system.supportFullAccess": true }));
    signOut();
    actAsPlatformUser(OWNER);
    expect(requestSupport(HIMALAYAN_ID, "full", "Allowed").status).toBe("active");
    expect(requestSupport(EVEREST_ID, "full", "Not allowed").status).toBe("pending");
    expect(() => requestSupport(EVEREST_ID, "read-only", "  ")).toThrow(/reason/);
  });

  it("expires on time and returns to the platform", async () => {
    actAsPlatformUser(AGENT);
    const session = requestSupport(SUNRISE_ID, "read-only", "Short look", 1);
    openSupport(session.id);
    vi.setSystemTime(Date.now() + 61_000);
    await expect(run(studentService.getStats())).rejects.toThrow(NO_SESSION_MESSAGE);
    expect(expireSupportSessions()).toBeGreaterThan(0);
    expect(findSession(session.id)?.status).toBe("expired");
    expect(getMockSession()?.schoolId).toBeNull();
    expect(platformAudit.entries().some((e) => e.action === "support-expired")).toBe(true);
  });
});

describe("audit chains", () => {
  it("verifies per school and for the platform, with nothing crossing", async () => {
    for (const school of [SUNRISE_ID, HIMALAYAN_ID]) {
      const check = await withTenant(school, () => auditService.verify());
      expect(check.ok).toBe(true);
      expect(withTenant(school, () => auditService.entries().every((e) => e.schoolId === school))).toBe(true);
    }
    expect((await platformAudit.verify()).ok).toBe(true);
    expect(platformAudit.entries().every((e) => e.schoolId === undefined)).toBe(true);
    // Tampering in one school breaks only its chain.
    const target = withTenant(HIMALAYAN_ID, () => auditService.entries()[0]);
    withTenant(HIMALAYAN_ID, () => auditService.tamper(target.id));
    expect((await withTenant(HIMALAYAN_ID, () => auditService.verify())).ok).toBe(false);
    expect((await withTenant(SUNRISE_ID, () => auditService.verify())).ok).toBe(true);
  });
});

describe("one account, one school", () => {
  it("opens the account's school, with cached answers kept apart", () => {
    const cache = new QueryClient({ defaultOptions: { queries: { queryKeyHashFn: tenantQueryHash } } });
    actAsSchoolUser(SUNRISE_ID, "u-principal");
    expect(currentSchoolId()).toBe(SUNRISE_ID);
    cache.setQueryData(["students", "stats"], "sunrise answer");
    actAsSchoolUser(HIMALAYAN_ID, "u-h-principal");
    expect(getMockSession()).toMatchObject({ schoolId: HIMALAYAN_ID, accountId: "u-h-principal" });
    expect(schoolSetting("school.name")).toBe("Himalayan Secondary School");
    expect(cache.getQueryData(["students", "stats"])).toBeUndefined();
    actAsSchoolUser(SUNRISE_ID, "u-principal");
    expect(cache.getQueryData(["students", "stats"])).toBe("sunrise answer");
    expect(() => actAsSchoolUser(HIMALAYAN_ID, "u-principal")).toThrow(/no longer exists/);
  });
});

describe("suspension and plans", () => {
  it("closes a suspended school to its people and opens it again", async () => {
    actAsPlatformUser(OWNER);
    setSchoolStatus(EVEREST_ID, "suspended");
    signOut();
    actAsSchoolUser(EVEREST_ID, "u-e-principal");
    await expect(run(studentService.getStats())).rejects.toThrow(/suspended/);
    signOut();
    actAsPlatformUser(OWNER);
    expect(setSchoolStatus(EVEREST_ID, "active").status).toBe("trial");
    signOut();
    actAsSchoolUser(EVEREST_ID, "u-e-principal");
    await expect(run(studentService.getStats())).resolves.toBeTruthy();
  });

  it("leaves modules outside the plan out of screens, reports and notifications", async () => {
    const everest = findSchool(EVEREST_ID)!;
    const himalayan = findSchool(HIMALAYAN_ID)!;
    expect(pathInPlan(everest, "/exams/results")).toBe(false);
    expect(pathInPlan(everest, "/students/list")).toBe(true);
    expect(pathInPlan(himalayan, "/communication/campaigns")).toBe(false);
    expect(pathInPlan(himalayan, "/reports/builder")).toBe(false);
    expect(pathInPlan(himalayan, "/reports/library")).toBe(true);
    expect(pathInPlan(findSchool(SUNRISE_ID)!, "/reports/builder")).toBe(true);

    switchTenant(EVEREST_ID);
    const library = await run(reportService.getLibrary());
    expect(library.reports.some((r) => r.area === "exams")).toBe(false);
    notificationService.emit("paper-submitted", { id: "not-in-plan", actor: null, to: { userIds: ["u-e-principal"] }, data: {} });
    expect(notificationService.all().some((n) => n.type === "paper-submitted")).toBe(false);
  });

  it("blocks additions only at the hard limit", async () => {
    expect(limitState(80, 100)).toBe("ok");
    expect(limitState(90, 100)).toBe("near");
    expect(limitState(100, 100)).toBe("reached");
    const everest = findSchool(EVEREST_ID)!;
    updatePlatform((s) => ({ schools: s.schools.map((x) => (x.id === EVEREST_ID ? { ...x, limits: { ...x.limits, students: 1 } } : x)) }));
    switchTenant(EVEREST_ID);
    const existing = (await run(studentService.getStudent("stu-e0001")))!;
    await expect(run(studentService.createStudent({ ...existing, photo: null, documents: [], guardians: existing.guardians } as never))).rejects.toThrow(/plan's limit/);
    updatePlatform((s) => ({ schools: s.schools.map((x) => (x.id === EVEREST_ID ? everest : x)) }));
  });
});

describe("new schools and settings layers", () => {
  it("copies the platform's templates, invites the School Admin and starts empty", async () => {
    actAsPlatformUser(OWNER);
    expect(validateNewSchool({ ...NEW_SCHOOL, slug: "sunrise", code: "SUN01" })).toMatchObject({ slug: expect.any(String), code: expect.any(String) });
    const { school, address } = createSchool(NEW_SCHOOL);
    expect(address).toBe("https://greenhills.schoolos.com.np");
    expect(platformAudit.entries().some((e) => e.action === "school-created" && e.targets.includes(school.id))).toBe(true);
    const membership = platformState().memberships.find((m) => m.schoolId === school.id)!;
    expect(membership.status).toBe("invited");

    // The platform changes its template afterwards: the school keeps its copy.
    updatePlatform((s) => ({ settings: { ...s.settings, templates: { ...s.settings.templates, settings: { ...s.settings.templates.settings, "appearance.primaryColor": "#ff0000" }, holidayIds: [] } } }));
    signOut();
    actAsSchoolUser(school.id, membership.userId);
    expect(schoolSetting("appearance.primaryColor")).toBe("#1e6b45");
    expect(schoolSetting("school.name")).toBe("Green Hills Academy");
    expect(schoolSetting("setup.regionalConfirmed")).toBe(false);
    expect((await run(studentService.getStats()))?.total).toBe(0);
    expect(await run(studentService.getNextAdmissionNo())).toMatch(/-1$/);
    expect((await run(financeService.getStructure()))).toBeTruthy();
    expect(await run(setupService.getStatus())).toMatchObject({ done: 0, percent: 0 });
    expect(currentSubject().roles.map((r) => r.roleId)).toContain("school-admin");
  });

  it("puts the platform default between the school's setting and the built-in one", () => {
    const state = { school: {}, role: {}, user: {}, platform: { "regional.calendar": "bs" } };
    expect(resolveSetting(state, "regional.calendar")).toMatchObject({ value: "bs", source: "platform" });
    expect(resolveSetting({ ...state, school: { "regional.calendar": "both" } }, "regional.calendar")).toMatchObject({ value: "both", source: "school" });
    expect(resolveSetting({ ...state, platform: {} }, "regional.calendar")).toMatchObject({ source: "default" });
    updatePlatform((s) => ({ settings: { ...s.settings, defaults: { "system.supportPhone": "01-4444444" } } }));
    switchTenant(SUNRISE_ID);
    expect(getSettingsState().platform).toEqual({ "system.supportPhone": "01-4444444" });
    // Sunrise set its own, so nothing changes for it.
    expect(schoolSetting("system.supportPhone")).toBe("01-5540199");
    updatePlatform((s) => ({ settings: { ...s.settings, defaults: {} } }));
  });

  it("gives each demo school its own look and language", () => {
    expect(withTenant(HIMALAYAN_ID, () => [schoolSetting("regional.calendar"), schoolSetting("regional.language")])).toEqual(["bs", "ne"]);
    expect(withTenant(SUNRISE_ID, () => schoolSetting("appearance.primaryColor"))).not.toBe(withTenant(HIMALAYAN_ID, () => schoolSetting("appearance.primaryColor")));
  });
});

