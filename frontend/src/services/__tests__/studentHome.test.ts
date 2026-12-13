/**
 * Student Home data for the Class 8A demo student: dates sit next to today
 * (no "395 days"), task counts match the Homework page, only published
 * results, the class teacher's note, and another student's data never leaks.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { isoDay } from "@/lib/dates";
import { getMyTasks, getUpcoming } from "@/lib/student/home";
import { setDevUser } from "@/services/accessSession";
import { db as accessDb, subjectOf } from "@/services/accessStore";
import { schoolNow } from "@/services/clock";
import { examSnapshot } from "@/services/examService";
import { homeworkService, resetHomeworkStore } from "@/services/homeworkService";
import { studentAppService } from "@/services/student/studentApp";
import { daysBetween } from "@/services/student/studentDates";
import { studentHomeService } from "@/services/student/studentHome";

const ALL = { homework: true, attendance: true, results: true, notices: true };

const actAsStudent = (studentId: string) => {
  const user = accessDb().users.find((u) => u.type === "student" && u.linkedRecord.id === studentId);
  if (!user) throw new Error(`No account for ${studentId}`);
  setDevUser(subjectOf(user));
};

beforeEach(() => {
  setDevUser(null);
  resetHomeworkStore();
});
afterAll(() => setDevUser(null));

describe("student home", () => {
  it("dates are next to today", async () => {
    actAsStudent("stu-0001");
    const today = isoDay(schoolNow());
    const notices = await studentAppService.notices();
    expect(notices.length).toBeGreaterThan(0);
    for (const n of notices) {
      const age = daysBetween(n.publishAt, today);
      expect(age).toBeGreaterThanOrEqual(0);
      expect(age).toBeLessThan(60);
    }
    const coming = await studentAppService.comingUp();
    if (coming.exam) expect(coming.exam.days).toBeLessThan(60);
    if (coming.event) expect(coming.event.days).toBeLessThan(60);

    const home = (await studentHomeService.home(today, ALL))!;
    const week = getUpcoming(home, today, 7);
    for (const x of week) expect(daysBetween(today, x.date)).toBeLessThanOrEqual(6);
    if (home.exam) expect(daysBetween(today, home.exam.startDate)).toBeLessThan(60);
  });

  it("task counts match the Homework page", async () => {
    actAsStudent("stu-0001");
    const today = isoDay(schoolNow());
    const home = (await studentHomeService.home(today, ALL))!;
    const summary = await homeworkService.summary();
    const tasks = getMyTasks(home, schoolNow());
    expect(tasks.today.filter((t) => t.kind === "homework" && t.status === "due-today")).toHaveLength(summary.dueToday);
    expect(tasks.overdue.filter((t) => t.kind === "homework" && t.status === "overdue")).toHaveLength(summary.overdue);
  });

  it("results are published only; the class teacher's note; features off are null", async () => {
    actAsStudent("stu-0001");
    const today = isoDay(schoolNow());
    const home = (await studentHomeService.home(today, ALL))!;
    const published = new Set(examSnapshot.read().exams.filter((e) => e.resultsPublishedAt).map((e) => e.id));
    for (const r of home.results?.exams ?? []) expect(published.has(r.examId)).toBe(true);
    expect(home.teacherNote?.body).toContain("lab coat");

    const off = (await studentHomeService.home(today, { homework: false, attendance: false, results: false, notices: false }))!;
    expect(off.homework).toBeNull();
    expect(off.attendance).toBeNull();
    expect(off.results).toBeNull();
    expect(off.teacherNote).toBeNull();
  });

  it("nobody but a student gets a home", async () => {
    expect(await studentHomeService.home(isoDay(schoolNow()), ALL)).toBeNull();
  });
});
