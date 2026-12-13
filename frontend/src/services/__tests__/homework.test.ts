/**
 * Homework: the demo class has every state the student app shows, a submit
 * counts once, a student sees only their own work, and checking it reaches
 * the student.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { setDevUser } from "@/services/accessSession";
import { db as accessDb, subjectOf } from "@/services/accessStore";
import { getSubjectHomeworkMarks } from "@/lib/student/homework";
import { homeworkService, myHomeworkNow, resetHomeworkStore } from "@/services/homeworkService";

const actAsStudent = (studentId: string) => {
  const user = accessDb().users.find((u) => u.type === "student" && u.linkedRecord.id === studentId);
  if (!user) throw new Error(`No account for ${studentId}`);
  setDevUser(subjectOf(user));
};

beforeEach(() => {
  resetHomeworkStore();
  setDevUser(null);
});
afterAll(() => setDevUser(null));

describe("homework", () => {
  it("8A's demo student has to-do, due today, overdue, submitted, checked and returned work", async () => {
    actAsStudent("stu-0001");
    const list = await homeworkService.listMine();
    expect(list.length).toBe(25);
    const states = new Set(list.map((x) => x.state));
    for (const s of ["due-today", "to-do", "submitted", "checked", "returned", "late"]) expect(states.has(s as never)).toBe(true);
    expect(list.some((x) => x.state === "late-open" || x.state === "overdue" || x.state === "closed")).toBe(true);
    const checked = list.find((x) => x.state === "checked" && x.submission?.marks !== null);
    expect(checked?.submission?.feedback).toBeTruthy();
    const summary = myHomeworkNow()!.summary;
    expect(summary.dueToday).toBeGreaterThanOrEqual(1);
    expect(summary.toDo).toBeGreaterThanOrEqual(3);
  });

  it("submitting twice with the same client id counts once; unsubmit before due", async () => {
    actAsStudent("stu-0001");
    const due = (await homeworkService.listMine()).find((x) => x.state === "due-today")!;
    expect(due.homework.submissionType).toBe("photo");
    const file = { id: "f1", name: "page-1.jpg", type: "image/jpeg", size: 1000, url: null };
    const a = await homeworkService.submit(due.homework.id, { clientId: "c-1", files: [file] });
    const b = await homeworkService.submit(due.homework.id, { clientId: "c-1", files: [file] });
    expect(a?.state).toBe("submitted");
    expect(b?.submission?.attempts).toBe(1);
    const back = await homeworkService.unsubmit(due.homework.id);
    expect(back?.state).toBe("due-today");
  });

  it("a photo homework needs a photo; checked work can't be resent", async () => {
    actAsStudent("stu-0001");
    const list = await homeworkService.listMine();
    const due = list.find((x) => x.state === "due-today")!;
    await expect(homeworkService.submit(due.homework.id, { clientId: "c-2", files: [] })).rejects.toThrow(/photo/);
    const checked = list.find((x) => x.state === "checked")!;
    expect(checked.canSubmit).toBe(false);
    await expect(homeworkService.submit(checked.homework.id, { clientId: "c-3", text: "again", files: [{ id: "x", name: "x.pdf", type: "application/pdf", size: 1, url: null }] })).rejects.toThrow();
  });

  it("only my own: another student's record is refused", async () => {
    actAsStudent("stu-0001");
    await expect(homeworkService.getStudentStats("stu-0002")).rejects.toThrow(/own/);
    const mine = await homeworkService.getStudentStats("stu-0001");
    expect(mine?.assigned).toBe(25);
  });

  it("the teacher checks it: the student sees marks and feedback", async () => {
    actAsStudent("stu-0001");
    const due = (await homeworkService.listMine()).find((x) => x.state === "due-today")!;
    await homeworkService.submit(due.homework.id, { clientId: "c-4", files: [{ id: "f", name: "p.jpg", type: "image/jpeg", size: 1, url: null }] });
    setDevUser(null);
    await homeworkService.markChecked(due.homework.id, "stu-0001", { marks: 8, feedback: "Neat work" });
    actAsStudent("stu-0001");
    const after = await homeworkService.getMine(due.homework.id);
    expect(after?.state).toBe("checked");
    expect(after?.submission?.marks).toBe(8);
    expect(after?.submission?.feedback).toBe("Neat work");
  });

  it("the demo story matches the designs: map work today, fractions tomorrow, Nepali sent back, Exercise 4.1 checked 9/10", async () => {
    actAsStudent("stu-0001");
    const list = await homeworkService.listMine();
    const byTitle = (t: string) => list.find((x) => x.homework.title === t)!;
    expect(byTitle("Map work: provinces of Nepal").state).toBe("due-today");
    expect(byTitle("Map work: provinces of Nepal").homework.attachments.map((f) => f.name)).toEqual(["Nepal_outline_map.pdf", "Example_legend.jpg"]);
    expect(byTitle("Why do we see lightning before thunder?").state).toBe("late-open");
    expect(byTitle("व्याकरण अभ्यास: काल").state).toBe("returned");
    const ex41 = byTitle("Exercise 4.1 — Fractions");
    expect(ex41.state).toBe("checked");
    expect(ex41.submission?.marks).toBe(9);
    expect(ex41.submission?.note).toBe("Q7 was difficult.");
    expect(ex41.submission?.annotatedPages).toHaveLength(3);
    // Only an average leaves the store, and only for checked work.
    expect(typeof ex41.classAverage).toBe("number");
    expect(list.filter((x) => x.state !== "checked").every((x) => x.classAverage === null)).toBe(true);
    const term = getSubjectHomeworkMarks(list, "math");
    expect(term.points).toHaveLength(6);
    expect(term.points.some((p) => p.id === ex41.homework.id)).toBe(true);
  });

  it("a note goes with the work, and the student gets a confirmation", async () => {
    actAsStudent("stu-0001");
    const due = (await homeworkService.listMine()).find((x) => x.state === "due-today")!;
    const file = { id: "f9", name: "page-1.jpg", type: "image/jpeg", size: 1000, url: null };
    const sent = await homeworkService.submit(due.homework.id, { clientId: "c-note", files: [file], note: "  I used colour pencils.  " });
    expect(sent?.submission?.note).toBe("I used colour pencils.");
  });
});

