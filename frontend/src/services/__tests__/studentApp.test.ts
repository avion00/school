/**
 * The student app reads only the signed-in student's own data, and what it
 * shows agrees with the admin screens: the class week, the day as it really
 * runs (substitutions), and the ID card's QR payload.
 */
import { afterAll, describe, expect, it } from "vitest";

import { idCardPerson } from "@/components/students/idCardPerson";
import { switchTenant, withTenant } from "@/lib/tenancy/context";
import { HIMALAYAN_ID, SUNRISE_ID } from "@/lib/tenancy/ids";
import { setDevUser } from "@/services/accessSession";
import { db as accessDb, subjectOf } from "@/services/accessStore";
import { attendanceService } from "@/services/attendanceService";
import { demoStudentIds } from "@/services/student/demoStudents";
import { studentAppService } from "@/services/student/studentApp";
import { studentService } from "@/services/student";
import { timetableService } from "@/services/timetableService";

const actAsStudent = (studentId: string) => {
  const user = accessDb().users.find((u) => u.type === "student" && u.linkedRecord.id === studentId);
  if (!user) throw new Error(`No account for ${studentId}`);
  setDevUser(subjectOf(user));
  return user;
};

afterAll(() => setDevUser(null));

describe("student app", () => {
  it("every demo case has a student with an active account", async () => {
    await withTenant(SUNRISE_ID, async () => {
      const ids = demoStudentIds((id) => accessDb().users.some((u) => u.type === "student" && u.status === "active" && !u.mustChangePassword && u.linkedRecord.id === id));
      expect(ids.full).toBe("stu-0001");
      expect(ids.junior).toBeTruthy();
      expect(ids.blocked).toBeTruthy();
      for (const id of [ids.full, ids.junior, ids.blocked]) {
        const u = accessDb().users.find((x) => x.linkedRecord.id === id);
        expect(u?.status).toBe("active");
        expect(u?.mustChangePassword).toBe(false);
      }
    });
    // Async work: switch the school the way the app does (withTenant covers synchronous code only).
    switchTenant(HIMALAYAN_ID);
    try {
      const senior = demoStudentIds((id) => accessDb().users.some((u) => u.status === "active" && u.linkedRecord.id === id)).senior;
      expect(senior).toBeTruthy();
      actAsStudent(senior!);
      const me = await studentAppService.me();
      expect(me?.grade).toBe(11);
      expect(me?.stream?.name).toBe("Science");
    } finally {
      setDevUser(null);
      switchTenant(SUNRISE_ID);
    }
  });

  it("8A: my record, my week matches the Class Timetable, and today runs with its substitutions", async () => {
    await withTenant(SUNRISE_ID, async () => {
      actAsStudent("stu-0001");
      const me = await studentAppService.me();
      expect(me).toMatchObject({ name: "Aarav Thapa", label: "8A", roll: 12 });
      expect(me?.house?.name).toBeTruthy();

      const week = await studentAppService.classWeek();
      setDevUser(null);
      const admin = await timetableService.getClassTimetable("c8", "c8-A", "view");
      expect(week?.lessons.map((l) => `${l.day}|${l.slotId}|${l.subjectId}|${l.teacherId}`)).toEqual(admin?.lessons.map((l) => `${l.day}|${l.slotId}|${l.subjectId}|${l.teacherId}`));

      actAsStudent("stu-0001");
      const today = timetableService.today();
      const day = await studentAppService.day(today);
      const raw = timetableService.sectionDay("c8-A", today);
      expect(day?.periods.length).toBe(raw.periods.length);
      for (const p of raw.periods.filter((x) => x.lesson?.adjustment?.type === "substitution" && x.lesson.adjustment.newTeacherId)) {
        const shown = day!.periods.find((x) => x.id === p.slot.id)!;
        expect(shown.change?.kind).toBe("substitute");
        expect(shown.teacher?.id).toBe(p.lesson!.adjustment!.newTeacherId);
      }
      setDevUser(null);
    });
  });

  it("only my own record: another student's attendance and profile are refused", async () => {
    await withTenant(SUNRISE_ID, async () => {
      actAsStudent("stu-0001");
      await expect(attendanceService.getOwnAttendance("stu-0001")).resolves.toBeTruthy();
      await expect(attendanceService.getOwnAttendance("stu-0002")).rejects.toThrow();
      expect(await studentService.getStudent("stu-0002")).toBeNull();
      setDevUser(null);
    });
  });

  it("the digital card encodes the same QR payload as the printed card", async () => {
    await withTenant(SUNRISE_ID, async () => {
      const [printed] = await studentService.getIdCardData(["stu-0001"]);
      actAsStudent("stu-0001");
      const mine = await studentAppService.idCard();
      setDevUser(null);
      expect(idCardPerson(mine!, "Sunrise Academy").qrValue).toBe(idCardPerson(printed, "Sunrise Academy").qrValue);
    });
  });
});
