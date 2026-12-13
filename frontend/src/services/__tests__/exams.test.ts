import { beforeEach, describe, expect, it, vi } from "vitest";

import { resetAttendanceStore } from "@/services/attendanceService";
import { examService, getExamFacts } from "@/services/examService";
import { resetTeacherStore } from "@/services/teacherService";
import { getTimetableFacts } from "@/services/timetableService";

vi.mock("@/services/source", async (orig) => {
  const actual = await orig<typeof import("@/services/source")>();
  return { ...actual, mockRequest: async <T,>(build: () => T) => build() };
});

describe("exam store", () => {
  beforeEach(() => {
    resetAttendanceStore();
    resetTeacherStore();
  });

  it("seeds the session: First Terminal published, Second in preparation, Final planned", async () => {
    const hub = await examService.getHub();
    expect(hub?.current?.exam.name).toBe("Second Terminal Exam");
    expect(hub?.current?.startsInDays).toBeGreaterThanOrEqual(13);
    expect(hub?.results).toMatchObject({ published: 1, total: 3, latest: "First Terminal" });
    expect(hub?.papers.total).toBe(64);
    expect(hub?.papers.ready).toBe(52);
    expect(hub?.needs.invigilatorsUnassigned).toBe(4);
    expect(hub?.needs.papersToReview).toBe(6);
    expect(hub?.lifecycle.map((s) => s.status).slice(0, 3)).toEqual(["done", expect.stringMatching(/active|attention/), "done"]);
    // First Terminal: a realistic pass rate.
    expect(hub?.lastPerformance?.passRate).toBeGreaterThan(80);
    expect(hub?.lastPerformance?.passRate).toBeLessThan(99.5);
  });

  it("publishes exam days and duties to the timetable", () => {
    const days = getExamFacts().examDays().filter((d) => d.examId === "ex-t2");
    expect(days).toHaveLength(10);
    const first = days[0].date;
    expect(getTimetableFacts().periodsFor(first)).toHaveLength(1);
    const duty = getExamFacts().duties().find((d) => d.date === first);
    expect(duty).toBeDefined();
    const day = getTimetableFacts().teacherDay(duty?.teacherId ?? "", first);
    expect(day.some((p) => p.duty?.includes("Invigilation"))).toBe(true);
    // Nobody invigilates two rooms the same day.
    const keys = getExamFacts().duties().map((d) => `${d.teacherId}|${d.date}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("student results come from the exam store", () => {
    const facts = getExamFacts();
    const results = facts.studentResults("stu-0001");
    // Last session's Final (seeded from last year's marks) and this year's First Terminal.
    expect(results.map((x) => x.exam.id)).toEqual(["ex-p3", "ex-t1"]);
    expect(results[1].result.subjects).toHaveLength(6);
  });

  it("creates an exam from a draft: setups auto-filled, setters from assignments, papers and reminders", async () => {
    const draft = await examService.getDraft(null);
    draft.name = "Pre-board Test";
    draft.classIds = ["c9", "c10"];
    draft.setups = examService.defaultSetups("", draft.classIds);
    draft.setters = examService.defaultSetters(draft.classIds, draft.setups, draft.papersDeadline);
    expect(draft.setters.every((s) => s.teacherId)).toBe(true);
    expect(examService.draftProblems(draft)).toEqual([]);
    const exam = await examService.createExam(draft);
    expect(exam?.status).toMatch(/planned|in-preparation/);
    const rows = await examService.getSetupRows(exam?.id ?? "");
    expect(rows.map((r) => r.classId)).toEqual(["c9", "c10"]);
    // The six written subjects plus Optional Math, which the Class 9 curriculum adds.
    expect(rows[0].papers.total).toBe(7);
    const list = await examService.getExams({ tab: "terminal" });
    expect(list.some((e) => e.exam.name === "Pre-board Test")).toBe(true);
  });

  it("blocks invalid drafts and deleting an exam with marks", async () => {
    const draft = await examService.getDraft(null);
    expect(examService.draftProblems(draft).map((p) => p.field)).toEqual(expect.arrayContaining(["name", "classIds"]));
    await expect(examService.deleteExam("ex-t1")).rejects.toThrow(/marks/);
  });

  it("copies last year's exam into this session as a draft", async () => {
    const archived = await examService.getArchived();
    const src = archived.find((e) => e.name === "Second Terminal Exam");
    const copy = await examService.copyFromLastYear(src?.id ?? "");
    expect(copy?.startDate).toBe((await examService.getDraft("ex-t2")).startDate);
    expect(copy?.setups.length).toBeGreaterThan(0);
  });
});

describe("exam workflows", () => {
  beforeEach(() => {
    resetAttendanceStore();
    resetTeacherStore();
  });

  it("papers: blocked moves, redo with a comment, resubmit as v2, approve and lock", async () => {
    const board = await examService.getPaperBoard("ex-t2");
    const draft = board?.cards.find((c) => c.status === "drafting");
    const review = board?.cards.find((c) => c.status === "submitted");
    expect(examService.paperMoveRule("not-started", "approved")).toMatch(/setter/);
    expect(examService.paperMoveRule("submitted", "approved")).toBeNull();
    await expect(examService.approvePaper(draft?.id ?? "")).rejects.toThrow();
    await expect(examService.requestRedo(review?.id ?? "", "")).rejects.toThrow();
    await examService.requestRedo(review?.id ?? "", "Q5 is out of the syllabus", "q5");
    const back = await examService.simulateSubmission(review?.id ?? "");
    expect(back?.status).toBe("submitted");
    expect(back?.version).toBeGreaterThanOrEqual(2);
    const approved = await examService.approvePaper(review?.id ?? "");
    expect(approved).toMatchObject({ status: "approved", locked: true });
  });

  it("routine: holidays block, moves swap, publish keeps the timetable in sync", async () => {
    const r = await examService.getRoutine("ex-t2");
    const closed = r?.days.find((d) => !d.open);
    const entry = r?.entries.find((e) => e.classId === "c8");
    expect(closed).toBeDefined();
    expect(examService.checkRoutineMove("ex-t2", entry?.id ?? "", closed?.date ?? "").verdict).toBe("blocked");
    const other = r?.entries.find((e) => e.classId === "c8" && e.date !== entry?.date);
    await examService.moveRoutineEntry("ex-t2", entry?.id ?? "", other?.date ?? "");
    const after = await examService.getRoutine("ex-t2");
    expect(after?.entries.find((e) => e.id === entry?.id)?.date).toBe(other?.date);
    expect(after?.checks.clashes).toEqual([]);
  });

  it("seating: refuses a swap that seats classmates together; duties land in the timetable", async () => {
    const v = await examService.getSeating("ex-t2");
    const [a, b] = v?.seats ?? [];
    const sameClass = v?.seats.find((x) => x.classId === b?.classId && x.studentId !== b?.studentId);
    expect(examService.checkSeatSwap("ex-t2", v?.date ?? "", a?.studentId ?? "", sameClass?.studentId ?? "").ok).toBe(false);
    const open = v?.duties.find((d) => !d.teacher);
    const choices = await examService.suggestDuty(open?.id ?? "");
    await examService.assignDuty(open?.id ?? "", choices[0].teacherId);
    const day = getTimetableFacts().teacherDay(choices[0].teacherId, v?.date ?? "");
    expect(day.some((p) => p.duty)).toBe(true);
  });

  it("class tests: the policy blocks a third test in a day", async () => {
    const v = await examService.getClassTests();
    const busy = v?.week.tests.find((t) => v.week.tests.filter((x) => x.sectionId === t.sectionId && x.date === t.date).length >= 2);
    expect(busy).toBeDefined();
    const problem = examService.checkTestPolicy({ sectionId: busy?.sectionId ?? "", subjectId: "social", date: busy?.date ?? "", kind: "weekly", maxMarks: 20, topic: "x" });
    expect(problem).toMatch(/max 2/);
  });

  it("marks → approve → publish → the student's results update; grading changes leave published results alone", async () => {
    await examService.simulateMarksEntry("ex-t2");
    const m = await examService.getMarks("ex-t2");
    expect(m?.flags.length).toBeGreaterThan(0);
    for (const f of m?.flags ?? []) await examService.acceptFlag(f.id);
    await examService.approveAllVerified("ex-t2");
    // Approve the rest (entered / in progress) for the test.
    const mm = await examService.getMarks("ex-t2");
    for (const [k, st] of Object.entries(mm?.cells ?? {})) if (st !== "approved" && st !== "not-started") {
      const [sec, sub] = k.split("|");
      await examService.approveSheet("ex-t2", sec, sub);
    }
    const res = await examService.getResults("ex-t2");
    expect(res?.checklist.calculated).toBe(true);
    const { getExamFacts: facts, getStudentExamFacts } = await import("@/services/examService");
    // Marked and approved but not published: the student app sees nothing of it.
    const before = getStudentExamFacts("stu-0001");
    expect(before.results().some((x) => x.exam.id === "ex-t2")).toBe(false);
    expect(before.sectionStats("ex-t2")).toBeNull();
    const pub = await examService.publishResults("ex-t2", { students: true, parents: true, holdUnpaid: false, scheduleFor: null }).catch((e: Error) => e);
    expect(pub).not.toBeInstanceOf(Error);
    // Last year's Final, the First Terminal and this newly published exam.
    expect(facts().studentResults("stu-0001").length).toBe(3);
    expect(getStudentExamFacts("stu-0001").results().some((x) => x.exam.id === "ex-t2")).toBe(true);
    const g = await examService.getGrading();
    if (!g) return;
    g.schemes[0].bands = g.schemes[0].bands.map((b) => (b.grade === "A+" ? { ...b, min: 92 } : b.grade === "A" ? { ...b, max: 91 } : b));
    const saved = await examService.saveGrading(g);
    expect(saved?.recalculated).not.toContain("Second Terminal Exam");
  });
});
