/**
 * Isolation, service by service: what school A creates, school B can't list,
 * search, open by id, change, delete or export; writes carrying another
 * school's record are refused; and every school numbers its own documents.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { switchTenant } from "@/lib/tenancy/context";
import { assertSameTenant, findForeign, guardResult, TenantLeakError } from "@/lib/tenancy/guard";
import { HIMALAYAN_ID, SUNRISE_ID } from "@/lib/tenancy/ids";
import { peekSequence } from "@/lib/tenancy/sequences";
import { accessService } from "@/services/accessService";
import { attendanceService } from "@/services/attendanceService";
import { auditService } from "@/services/auditService";
import { backupService } from "@/services/backupService";
import { calendarService } from "@/services/calendarService";
import { examService } from "@/services/examService";
import { financeService } from "@/services/financeService";
import { holidayService } from "@/services/holidayService";
import { messagingService } from "@/services/messagingService";
import { notificationService } from "@/services/notificationService";
import { runIsolationCheck } from "@/services/platform/isolationCheck";
import { reportService } from "@/services/reportService";
import { searchService } from "@/services/searchService";
import { settingsService } from "@/services/settingsService";
import { schoolSetting } from "@/services/settingsStore";
import { studentService } from "@/services/student";
import { teacherService } from "@/services/teacherService";
import { templateService } from "@/services/templateService";
import { getTenantClient } from "@/services/tenantClient";
import { timetableService } from "@/services/timetableService";
import type { StudentInput } from "@/types/student";

const A = getTenantClient(SUNRISE_ID);
const B = getTenantClient(HIMALAYAN_ID);

/** Runs a service call to completion on fake time. */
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

/** Not there: nothing comes back, or the service says it doesn't exist. */
async function absent(promise: Promise<unknown>) {
  const outcome = await run(promise).then(
    (value) => value,
    () => null,
  );
  expect(outcome === null || outcome === undefined || (Array.isArray(outcome) && !outcome.length)).toBe(true);
}

const refused = (promise: Promise<unknown>) => expect(run(promise)).rejects.toThrow();

const STUDENT: StudentInput = {
  firstName: "Isolde", lastName: "Testperson", dateOfBirth: "2013-05-01", gender: "Female", bloodGroup: "O+", religion: "Hindu",
  nationality: "Nepali", phone: "+977 9841111199", email: "isolde@example.test", currentAddress: "Kathmandu", permanentAddress: "Kathmandu",
  photo: null, academicYearId: "y-2025", classId: "c7", sectionId: "c7-A", roll: 39, admissionDate: "2025-11-20", previousSchool: "",
  guardians: [{ relation: "father", name: "Guard Testperson", phone: "+977 9842222299", email: "", occupation: "Guide", isPrimary: true }],
  emergencyContactName: "Guard Testperson", emergencyContactPhone: "+977 9842222299", documents: [],
};

beforeAll(() => vi.useFakeTimers({ now: new Date("2025-11-26T05:00:00Z") }));
afterAll(() => {
  vi.useRealTimers();
  switchTenant(SUNRISE_ID);
});

describe("students", () => {
  it("keeps a new student inside their school", async () => {
    const students = A.use(studentService);
    const other = B.use(studentService);
    const made = await run(students.createStudent(STUDENT));
    expect(made.schoolId).toBe(SUNRISE_ID);
    expect((await run(students.getStudents({ search: "Isolde", page: 1, pageSize: 5 }))).total).toBe(1);
    expect((await run(other.getStudents({ search: "Isolde", page: 1, pageSize: 5 }))).total).toBe(0);
    await absent(other.getStudent(made.id));
    await refused(other.updateStudent(made.id, { ...STUDENT, lastName: "Stolen" }));
    await run(other.deleteStudent(made.id)).catch(() => null);
    expect((await run(students.getStudent(made.id)))?.name).toBe("Isolde Testperson");
  });

  it("does not open a design-school student from another school", async () => {
    await absent(B.use(studentService).getStudent("stu-0001"));
    expect((await run(A.use(studentService).getStudent("stu-0001")))?.name).toBe("Aarav Thapa");
  });
});

describe("teachers", () => {
  it("keeps a new teacher inside their school", async () => {
    const input = (await run(A.use(teacherService).getTeacherInput("t001")))!;
    const made = await run(A.use(teacherService).createTeacher({ ...input, firstName: "Isolde", lastName: "Teacherson", loginEmail: "isolde.t@example.test" }));
    expect(made.id).toBeTruthy();
    await absent(B.use(teacherService).getTeacherById(made.id));
    expect((await run(B.use(teacherService).getTeachers({ q: "Teacherson", tab: "all", department: "", subject: "", employment: "", status: "", freePeriod: null, sort: "name", dir: "asc", page: 1, pageSize: 5 } as never))).total).toBe(0);
    await refused(B.use(teacherService).deleteTeacher(made.id));
    expect(await run(A.use(teacherService).getTeacherById(made.id))).not.toBeNull();
  });

  it("numbers employees per school", async () => {
    const a = await run(A.use(teacherService).getTeacherFormOptions());
    const b = await run(B.use(teacherService).getTeacherFormOptions());
    expect(a.nextEmployeeId).not.toBe(b.nextEmployeeId);
  });
});

describe("attendance, timetable and exams", () => {
  it("keeps devices, bell schedules and exams apart", async () => {
    const before = (await run(B.use(attendanceService).getDevices())).length;
    await run(A.use(attendanceService).addDevice({ name: "Isolation Camera", kind: "camera", location: "Gate" }));
    const theirs = await run(B.use(attendanceService).getDevices());
    expect(theirs).toHaveLength(before);
    expect(theirs.some((d) => d.name === "Isolation Camera")).toBe(false);

    const bell = (await run(A.use(timetableService).createBellSchedule("Isolation Bell")))!;
    expect((await run(B.use(timetableService).getBellSchedules())).some((s) => s.id === bell.id)).toBe(false);

    const exams = A.use(examService);
    const draft = await run(exams.getDraft(null));
    draft.name = "Isolation Exam";
    draft.classIds = ["c9"];
    draft.setups = exams.defaultSetups("", draft.classIds) as never;
    draft.setters = exams.defaultSetters(draft.classIds, draft.setups, draft.papersDeadline) as never;
    const setups = A.run(() => examService.defaultSetups("", ["c9"]));
    const setters = A.run(() => examService.defaultSetters(["c9"], setups, draft.papersDeadline));
    const exam = (await run(exams.createExam({ ...draft, setups, setters })))!;
    await absent(B.use(examService).getExam(exam.id));
    await refused(B.use(examService).deleteExam(exam.id));
    expect(await run(exams.getExam(exam.id))).not.toBeNull();
  });
});

describe("finance", () => {
  const collect = async (client: typeof A, key: string) => {
    const finance = client.use(financeService);
    const [first] = (await run(finance.getDefaulters({ search: "", bucket: "all", classId: "all", sort: "amount", page: 1, pageSize: 1 } as never))).rows;
    const studentId = first.student.id;
    const sheet = (await run(finance.getFeeSheet(studentId)))!;
    const lineIds = sheet.lines.map((l) => l.lineId);
    return run(finance.confirmPayment({ studentId, lineIds, lateFeeLineIds: sheet.lateFees.map((f) => f.lineId), amount: 100_00, method: "cash", reference: "", received: 100_00, remarks: "", sendReceipt: false, idempotencyKey: key }));
  };

  it("starts each school's receipt sequence on its own and hides receipts by id", async () => {
    const a = await collect(A, "iso-a");
    const b = await collect(B, "iso-b");
    const seq = (n: string) => Number(n.slice(-6));
    expect(a.receipt.number).toMatch(/^RCP-2082-\d{6}$/);
    expect(seq(a.receipt.number)).toBe(peekSequence(SUNRISE_ID, "receipt:2082"));
    expect(seq(b.receipt.number)).toBe(peekSequence(HIMALAYAN_ID, "receipt:2082"));
    expect(seq(b.receipt.number)).toBeLessThan(seq(a.receipt.number));
    expect(b.receipt.id).not.toBe(a.receipt.id);
    await absent(B.use(financeService).getReceipt(a.receipt.id));
    await refused(B.use(financeService).requestVoid(a.receipt.id, "Not ours"));
  });

  it("numbers admissions per school", async () => {
    const a = await run(A.use(studentService).getNextAdmissionNo());
    const b = await run(B.use(studentService).getNextAdmissionNo());
    expect(a.split("-")[1]).not.toBe(b.split("-")[1]);
  });

  it("starts certificate serials per school", async () => {
    const issue = async (client: typeof A) => {
      const reports = client.use(reportService);
      const [person] = await run(reports.getCertificatePeople("bonafide", "c5"));
      return run(reports.issueCertificates("bonafide", [person.id], { language: "en", photo: false, qr: true, signature: true, conduct: "Good", reason: "", allowDues: true }));
    };
    const [a] = await issue(A);
    const [b] = await issue(B);
    const tail = (s: string) => Number(/(\d+)$/.exec(s)![1]);
    expect(tail(a.serial)).toBe(peekSequence(SUNRISE_ID, `certificate:bonafide:${a.fiscalYear}`));
    expect(tail(b.serial)).toBe(peekSequence(HIMALAYAN_ID, `certificate:bonafide:${b.fiscalYear}`));
    expect(tail(b.serial)).toBeLessThan(tail(a.serial));
  });
});

describe("communication, reports, users, settings and utilities", () => {
  it("keeps templates, events, holidays and messages apart, and refuses foreign records", async () => {
    const template = (await run(A.use(templateService).save({ name: "Isolation template", source: "communication", channel: "app", body: { en: "Hello" }, icon: "general" })))!;
    await absent(B.use(templateService).get(template.id));
    await run(B.use(templateService).remove(template.id)).catch(() => null);
    expect(await run(A.use(templateService).get(template.id))).not.toBeNull();
    await expect(run(B.use(templateService).save({ ...template, schoolId: SUNRISE_ID }))).rejects.toThrow(TenantLeakError);

    const sent = await run(
      A.use(messagingService).compose({ type: "message", rules: [{ kind: "role", role: "teachers" }], title: "Isolation message", body: "Only for us", channels: ["app"], language: "en", attachments: [], pin: false, requireAck: false, rsvp: false, scheduledAt: null, draft: false, fallbackAfterHours: null }),
    );
    await absent(B.use(messagingService).getMessage(sent.messageId));

    const events = (await run(B.use(calendarService).upcoming(50))) as unknown[];
    expect(findForeign(events, HIMALAYAN_ID)).toBeNull();
    const holidays = await run(B.use(holidayService).list({ start: "2025-04-01", end: "2026-03-31" } as never));
    expect(findForeign(holidays, HIMALAYAN_ID)).toBeNull();
  });

  it("keeps saved reports, accounts and roles apart", async () => {
    const saved = (await run(A.use(reportService).saveReport({ name: "Isolation report", reportId: "absentees", filters: {}, spec: null })))!;
    await absent(B.use(reportService).getSavedById(saved.id));
    expect((await run(B.use(reportService).getSaved())).some((r) => r.name === "Isolation report")).toBe(false);

    const user = (await run(A.use(accessService).createUser({ type: "admin", recordId: null, name: "Isolde Account", username: "isolde.account", phone: "9841999999", email: "isolde.account@example.test", roleIds: ["principal"], sendLogin: false, requirePasswordChange: true }))) as unknown as { id: string } | { user: { id: string } };
    const userId = "id" in user ? user.id : user.user.id;
    await absent(B.use(accessService).getUser(userId));
    await refused(B.use(accessService).deactivate([userId]));

    await run(A.use(accessService).createRole({ name: "Isolation Role", copyFrom: "staff", description: "x" }));
    expect((await run(B.use(accessService).getRoles())).some((r) => r.role.name === "Isolation Role")).toBe(false);
  });

  it("keeps settings, backups, notifications, audit and search apart", async () => {
    const theirsBefore = B.run(() => schoolSetting("school.motto"));
    await run(A.use(settingsService).saveSection("school-profile", { "school.motto": "Isolation motto" }));
    expect(A.run(() => schoolSetting("school.motto"))).toBe("Isolation motto");
    expect(B.run(() => schoolSetting("school.motto"))).toBe(theirsBefore);

    await run(A.use(backupService).create());
    expect((await run(B.use(backupService).list())).some((x) => x.fileName.includes("sunrise"))).toBe(false);

    A.run(() => notificationService.emit("maintenance-scheduled", { id: "iso", actor: null, to: { userIds: ["u-principal"] }, data: { message: "Isolation notice" } }));
    expect(B.run(() => notificationService.all().some((n) => n.detail.includes("Isolation notice")))).toBe(false);

    A.run(() => auditService.record({ module: "system", action: "checked", item: "Isolation audit line" }));
    expect(B.run(() => auditService.entries({ search: "Isolation audit line" }))).toHaveLength(0);

    await run(A.run(() => searchService.refresh()));
    await run(B.run(() => searchService.refresh()));
    expect(JSON.stringify(A.run(() => searchService.query("Isolde")))).toContain("Isolde");
    expect(B.run(() => searchService.query("Isolde"))).toEqual([]);
    expect(JSON.stringify(B.run(() => searchService.query("Aarav Thapa")))).not.toContain("stu-0001");
  });
});

describe("the dev guard", () => {
  it("throws on a foreign record in development and filters it in production", () => {
    const rows = [{ id: "1", schoolId: SUNRISE_ID }, { id: "2", schoolId: HIMALAYAN_ID }];
    expect(() => guardResult(rows, SUNRISE_ID, [], { strict: true })).toThrow(/Cross-school data leak/);
    const log = vi.fn();
    expect(guardResult(rows, SUNRISE_ID, [], { strict: false, log })).toEqual([rows[0]]);
    expect(log).toHaveBeenCalled();
    expect(() => assertSameTenant(rows[1], SUNRISE_ID)).toThrow(TenantLeakError);
  });

  it("passes the full isolation check", () => {
    expect(runIsolationCheck().filter((r) => !r.ok)).toEqual([]);
  });
});
