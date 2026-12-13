/**
 * Student app, Part 2: results only for published exams, the routine and
 * seat from the exam store, attendance that matches the admin register,
 * notices for my audience, consent from the parent's answer, and search
 * that finds only my own things.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { setDevUser } from "@/services/accessSession";
import { db as accessDb, subjectOf } from "@/services/accessStore";
import { attendanceService, attendanceSnapshot } from "@/services/attendanceService";
import { db as commDb } from "@/services/commStore";
import { examSnapshot, getStudentExamFacts } from "@/services/examService";
import { resetHomeworkStore } from "@/services/homeworkService";
import { studentAppService } from "@/services/student/studentApp";
import { studentExamService } from "@/services/student/studentExams";
import { searchMine } from "@/services/student/studentSearch";
import { getResultsOverview, getSubjectResult, getSubjectStrengths } from "@/lib/student/results";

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

describe("student app, part 2", () => {
  it("results: only exams with published results", async () => {
    actAsStudent("stu-0001");
    const results = await studentExamService.results();
    const published = new Set(examSnapshot.read().exams.filter((e) => e.resultsPublishedAt).map((e) => e.id));
    expect(results.length).toBeGreaterThan(0);
    for (const r of results) expect(published.has(r.examId)).toBe(true);
    // An exam not yet published is never returned, even by id.
    const unpublished = examSnapshot.read().exams.find((e) => !e.resultsPublishedAt)!;
    expect(await studentExamService.result(unpublished.id)).toBeNull();
    const detail = await studentExamService.result(results[0].examId);
    expect(detail?.result.subjects.length).toBeGreaterThan(0);
    expect(detail?.reportCard).toBe(true);
    const card = await studentExamService.reportCard(results[0].examId);
    expect(card?.data.student.id).toBe("stu-0001");
  });

  it("results facts: published exams only, my marks only; the demo story", async () => {
    actAsStudent("stu-0001");
    const f = (await studentExamService.facts())!;
    const published = new Set(examSnapshot.read().exams.filter((e) => e.resultsPublishedAt).map((e) => e.id));
    expect(f.results.length).toBeGreaterThan(1);
    for (const r of f.results) {
      expect(published.has(r.examId)).toBe(true);
      expect(r.result.studentId).toBe("stu-0001");
    }
    // Unpublished exams appear as names and dates only.
    for (const e of f.exams.filter((x) => !x.published)) expect(f.results.some((r) => r.examId === e.id)).toBe(false);
    // Class test marks: mine, never another student's.
    expect(f.classTests.some((t) => t.marks !== null)).toBe(true);
    expect(JSON.stringify(f.classTests)).not.toContain("stu-0002");
    // The designs: First Terminal GPA 3.40, up 0.20 on last year's Final; Mathematics to practise.
    const o = getResultsOverview(f, null);
    expect(o.latest).toMatchObject({ gpa: 3.4, change: { value: 0.2, unit: "gpa" } });
    expect(getSubjectStrengths(f)?.needsPractice?.subjectId).toBe("math");
    expect(getSubjectResult(f, o.latest!.examId, "math")?.chapters?.length).toBeGreaterThanOrEqual(4);
  });

  it("exams: my class's published routine; seats only after seating is confirmed", async () => {
    actAsStudent("stu-0001");
    const plans = await studentExamService.exams();
    const next = plans[0];
    expect(next.exam.routinePublishedAt).toBeTruthy();
    const routine = examSnapshot.read().routine.filter((r) => r.examId === next.exam.id && r.classId === "c8");
    expect(next.days.length).toBe(routine.length);
    expect(next.days.every((d) => (next.exam.seatingConfirmedAt ? !!d.seat : d.seat === null))).toBe(true);
    expect(next.admitCard === null).toBe(!next.exam.seatingConfirmedAt);
    expect(next.syllabus.length).toBeGreaterThan(0);
  });

  it("another student's exams are refused", () => {
    actAsStudent("stu-0001");
    expect(() => getStudentExamFacts("stu-0002")).toThrow(/own/);
  });

  it("attendance month agrees with the admin register", async () => {
    actAsStudent("stu-0001");
    const today = attendanceSnapshot.read().today;
    const month = await attendanceService.getOwnMonth("stu-0001", today.slice(0, 7));
    setDevUser(null);
    const reg = attendanceSnapshot.read();
    for (const d of month!.days.filter((x) => x.date < today && x.status !== "holiday" && x.status !== null)) {
      expect(reg.days.get(d.date)?.get("stu-0001")?.status).toBe(d.status);
    }
    actAsStudent("stu-0001");
    await expect(attendanceService.getOwnMonth("stu-0002", today.slice(0, 7))).rejects.toThrow(/own/);
  });

  it("notices: only my audience; reading and confirming count once", async () => {
    actAsStudent("stu-0001");
    const list = await studentAppService.notices();
    const me = await studentAppService.me();
    for (const n of list) {
      const rules = commDb().notices.find((x) => x.id === n.id)!.audience.rules;
      expect(rules.some((r) => "role" in r && r.role === "students")).toBe(true);
      expect(rules.some((r) => r.kind === "class" && r.grade !== me!.grade && rules.length === 1)).toBe(false);
    }
    if (list[0]) {
      const before = commDb().notices.find((x) => x.id === list[0].id)!.readCount;
      await studentAppService.markNoticeRead(list[0].id);
      await studentAppService.markNoticeRead(list[0].id);
      expect(commDb().notices.find((x) => x.id === list[0].id)!.readCount).toBe(before + 1);
      expect((await studentAppService.notices()).find((x) => x.id === list[0].id)?.read).toBe(true);
    }
  });

  it("event consent shows the parent's answer", async () => {
    actAsStudent("stu-0001");
    const withConsent = commDb().events.find((e) => e.consent?.required);
    if (!withConsent) return;
    const ev = await studentAppService.event(withConsent.id);
    if (!ev) return; // not for my class
    const waiting = commDb().consentUnsigned.get(withConsent.id)?.includes("stu-0001");
    expect(ev.consent).toBe(waiting ? "waiting" : "given");
  });

  it("search finds my homework, never other students", async () => {
    actAsStudent("stu-0001");
    const hits = await searchMine("essay");
    expect(hits.some((h) => h.group === "homework")).toBe(true);
    const names = await searchMine("Sharma");
    expect(names.every((h) => h.group !== ("people" as never))).toBe(true);
  });
});
