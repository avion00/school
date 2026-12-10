/**
 * Isolation, service by service: what school A creates, school B can't list,
 * search, open by id, change, delete or export; writes carrying another
 * school's record are refused; and every school numbers its own documents.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { NO_LINKS } from "@/lib/access/scope";
import { switchTenant, withTenant } from "@/lib/tenancy/context";
import { assertSameTenant, findForeign, guardResult, TenantLeakError } from "@/lib/tenancy/guard";
import { HIMALAYAN_ID, SUNRISE_ID } from "@/lib/tenancy/ids";
import { peekSequence } from "@/lib/tenancy/sequences";
import { academicsHousesService, academicsSyllabusService } from "@/services/academicsLearningService";
import { academicsService } from "@/services/academicsService";
import { accessService } from "@/services/accessService";
import { setDevUser } from "@/services/accessSession";
import { attendanceService } from "@/services/attendanceService";
import { auditService } from "@/services/auditService";
import { backupService } from "@/services/backupService";
import { calendarService } from "@/services/calendarService";
import { examService } from "@/services/examService";
import { financeService } from "@/services/financeService";
import { db as financeDb } from "@/services/financeStore";
import { holidayService } from "@/services/holidayService";
import { messagingService } from "@/services/messagingService";
import { notificationService } from "@/services/notificationService";
import { parentsService, parentsStats } from "@/services/parentsService";
import { parentToolsService } from "@/services/parentToolsService";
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
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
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

    // Daily adjustments and generated drafts stay in their school.
    const tt = A.use(timetableService);
    let date = tt.today();
    const ref = (await run(tt.getReference()))!;
    let section = "";
    let slot = "";
    for (let i = 0; i < 10 && !slot; i++) {
      for (const s of ref.sections) {
        const day = A.run(() => timetableService.lessonsOfDay(date, s.id));
        if (day.length) {
          section = s.id;
          slot = day[0].slotId;
          break;
        }
      }
      if (!slot) date = isoDay(shift(parseIsoDay(date), { days: 1 }));
    }
    expect(slot).not.toBe("");
    const adj = (await run(tt.createAdjustment({ date, slotId: slot, sectionId: section, type: "cancelled", reason: "Isolation" })))!;
    expect((await run(tt.getAdjustments(date)))?.adjustments.some((a) => a.id === adj.id)).toBe(true);
    expect((await run(B.use(timetableService).getAdjustments(date)))?.adjustments.some((a) => a.id === adj.id) ?? false).toBe(false);
    const draftsBefore = B.run(() => timetableService.draftChangeCount());
    const input = A.run(() => timetableService.getGenerationInput({ sectionIds: [section], keepLocked: true, scheduleId: "", days: [0, 1, 2, 3, 4, 5], preferences: { coreInMorning: true, noSameSubjectInARow: true, maxPerTeacherPerDay: 6, labsBackToBack: true, spreadAcrossWeek: true, teacherFreePeriodDaily: true, priority: 40 }, timeBudgetMs: 0, seed: 1 }));
    await run(tt.applyGenerated(input.base, input.config));
    expect(A.run(() => timetableService.draftChangeCount())).toBeGreaterThan(0);
    expect(B.run(() => timetableService.draftChangeCount())).toBe(draftsBefore);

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

describe("academics", () => {
  it("keeps sections, subjects, chapters and house points inside their school", async () => {
    const classes = A.use(academicsService);
    const other = B.use(academicsService);

    const sectionId = await run(classes.saveSection({ classId: "c8", name: "Z", capacity: 40, shift: "morning", streamId: null, roomId: null }));
    expect((await run(classes.getSections())).some((s) => s.id === sectionId)).toBe(true);
    expect((await run(other.getSections())).some((s) => s.id === sectionId)).toBe(false);
    await absent(other.getSection(sectionId));
    await refused(other.archiveSection(sectionId));

    const subjectId = await run(classes.saveSubject({ code: "ISO", name: "Isolation Studies", shortName: "Iso", type: "compulsory", components: { theory: true, practical: false }, colorIndex: 1, departmentId: null }));
    expect((await run(other.getSubjects())).some((s) => s.name === "Isolation Studies")).toBe(false);
    await refused(other.archiveSubject(subjectId));
    expect((await run(classes.getSubjects())).some((s) => s.id === subjectId)).toBe(true);

    const houses = A.use(academicsHousesService);
    const theirHouses = B.use(academicsHousesService);
    const house = (await run(houses.getHouses()))!.houses[0];
    await run(houses.awardPoints({ houseId: house.id, points: 5, reason: "Isolation award", eventId: null, date: "2025-11-20" }));
    expect((await run(theirHouses.getHouses()))!.ledger.some((e) => e.reason === "Isolation award")).toBe(false);

    await run(
      A.use(academicsSyllabusService).saveChapter({ classId: "c8", subjectId, unit: "Isolation unit", title: "Isolation chapter", topics: [], periodsPlanned: 4, term: 0, targetMonth: "2025-06", weightagePercent: 10 }),
    );
    const theirs = await run(B.use(academicsSyllabusService).getSyllabus("c8", subjectId));
    expect(JSON.stringify(theirs ?? {})).not.toContain("Isolation chapter");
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

describe("parents", () => {
  const Q = { tab: "all", q: "Paremeswori", classId: "", sectionId: "", relation: "", app: "", language: "", tag: "", band: "", sort: "name", dir: "asc", page: 1, pageSize: 5 } as const;
  it("seeds every school's parents from its own students", () => {
    // The students test above admits one child with one new guardian.
    const a = A.run(parentsStats);
    expect(a.accounts).toBe(1402);
    expect([1960, 1961]).toContain(a.guardians);
    expect(a.families - a.guardians).toBe(1090 - 1960);
    expect(B.run(parentsStats).guardians).toBeLessThan(1960);
  });

  it("keeps a new parent inside their school", async () => {
    const made = await run(A.use(parentsService).create({
      firstName: "Paremeswori", lastName: "Testmother", relationDefault: "mother", preferredLanguage: "ne", preferredChannel: "sms", tags: [],
      phones: [{ number: "9841999123", type: "mobile", isPrimary: true, verified: true, smsOptOut: false }],
      address: { province: "Bagmati", district: "Kathmandu", municipality: "Kathmandu", ward: "4", street: "" },
    }));
    expect(made.id).toBeTruthy();
    expect((await run(A.use(parentsService).getGuardians({ ...Q }))).total).toBe(1);
    expect((await run(B.use(parentsService).getGuardians({ ...Q }))).total).toBe(0);
    await absent(B.use(parentsService).getGuardian(made.id));
    await refused(B.use(parentsService).update(made.id, { lastName: "Stolen" }));
    await refused(B.use(parentsService).archive([made.id]));
  });
});

describe("parent tools", () => {
  it("keeps appointments, visitors, volunteers and aid inside their school", async () => {
    const a = A.use(parentToolsService);
    const b = B.use(parentToolsService);
    const visits = (await run(a.getVisits()))!;
    expect(visits.kpis).toEqual({ today: 8, week: 27, requests: 4, noShows: 3 });
    const host = visits.staff.find((s) => s.role === "office")!;
    const slot = (await run(a.getSlots(host.staffId, "2025-11-27"))).find((s) => s.free)!;
    const guardianId = visits.requests[0].guardianId;
    const made = await run(a.book({ guardianId, studentIds: [], staffId: host.staffId, purpose: "Isolation check", mode: "in-person", start: slot.start, end: slot.end }));
    expect((await run(b.getVisits()))!.appointments.some((x) => x.id === made.id)).toBe(false);
    await refused(b.checkIn(made.id));
    await refused(b.getAppointment(made.id));

    const visitor = await run(a.newVisitor({ name: "Isolde Visitor", purpose: "Delivery", host: host.name }));
    expect((await run(b.getVisitorLog()))!.rows.some((v) => v.id === visitor.id)).toBe(false);
    await refused(b.checkOut(visitor.id));

    const aid = (await run(a.getAid()))!;
    expect(aid.kpis).toMatchObject({ total: 64, underReview: 9, approved: 38 });
    expect(aid.kpis.budget).toMatchObject({ used: 840_000, budget: 1_200_000 });
    await refused(b.getAidApplication(aid.rows[0].id));
    expect((await run(a.getVolunteers()))!.kpis).toEqual({ volunteers: 146, hours: 1280, openShifts: 9, skills: 38 });
  });

  it("won't let the person who recommended aid also approve it", async () => {
    const a = A.use(parentToolsService);
    const row = (await run(a.getAid()))!.rows.find((r) => r.status === "under-review" && !r.awaitingApproval)!;
    const decision = { percent: 40, amount: 0, validFrom: "2025-12-01", validTo: "2026-04-13", conditions: [] };
    await run(a.recommend(row.id, decision, ""));
    await expect(run(a.approveAid(row.id, decision))).rejects.toThrow(/second person/);
  });

  it("applies the concession in Fees when a second person approves", async () => {
    const a = A.use(parentToolsService);
    const row = (await run(a.getAid()))!.rows.find((r) => r.awaitingApproval)!;
    const decision = { percent: 30, amount: 0, validFrom: "2025-12-01", validTo: "2026-04-13", conditions: [] };
    setDevUser({ id: "u-principal-2", name: "Sunita Adhikari", status: "active", roles: [{ roleId: "principal", source: "manual" }], twoStepEnabled: true, links: NO_LINKS });
    try {
      const done = await run(a.approveAid(row.id, decision));
      expect(["approved", "partially-approved"]).toContain(done.status);
      expect(done.concessionId).toBeTruthy();
      const concessions = withTenant(SUNRISE_ID, () => financeDb().concessions);
      const made = concessions.filter((c) => done.concessionId!.split(",").includes(c.id));
      expect(made.length).toBeGreaterThan(0);
      expect(made.every((c) => c.status === "active" && c.percent === 30 && done.studentIds.includes(c.studentId))).toBe(true);
    } finally {
      setDevUser(null);
    }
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
