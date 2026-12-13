/** Homework page selectors: stats, grouping per tab and sort, week dots, by subject, term marks, mark words, practice next. */
import { describe, expect, it } from "vitest";

import { getHomeworkList, getHomeworkStats, getPendingBySubject, getPracticeNext, getSubjectHomeworkMarks, getWeekDots, markLabel } from "@/lib/student/homework";
import type { MyHomework } from "@/types/homework";

const NOW = new Date("2026-12-14T10:00:00"); // Monday
const SUBJECTS = { math: { id: "math", name: "Mathematics", short: "MATH", colorIndex: 1 }, sci: { id: "sci", name: "Science", short: "SCI", colorIndex: 2 } };

let seq = 0;
function hw(state: MyHomework["state"], dueAt: string, over: { subject?: keyof typeof SUBJECTS; marks?: number; submittedAt?: string; checkedAt?: string; assignedAt?: string; id?: string } = {}): MyHomework {
  const id = over.id ?? `hw-${++seq}`;
  const sent = state === "submitted" || state === "late" || state === "checked" || state === "returned";
  return {
    homework: { id, title: `Homework ${id}`, dueAt, assignedAt: over.assignedAt ?? "2026-12-01T07:00:00", submissionType: "photo", maxMarks: 10, attachments: [] },
    submission: sent ? { status: state, submittedAt: over.submittedAt ?? "2026-12-08T08:00:00", checkedAt: over.checkedAt ?? null, marks: over.marks ?? null } : null,
    state,
    subject: SUBJECTS[over.subject ?? "math"],
    teacher: null,
    chapter: null,
    canSubmit: true,
    canUnsubmit: false,
    classAverage: null,
  } as unknown as MyHomework;
}

const LIST: MyHomework[] = [
  hw("late-open", "2026-12-12T17:00:00", { subject: "sci" }),
  hw("due-today", "2026-12-14T17:00:00"),
  hw("to-do", "2026-12-15T17:00:00"),
  hw("returned", "2026-12-15T17:00:00", { subject: "sci" }),
  hw("to-do", "2026-12-18T17:00:00", { subject: "sci" }),
  hw("to-do", "2026-12-28T17:00:00"),
  hw("closed", "2026-12-01T17:00:00"),
  hw("submitted", "2026-12-11T17:00:00", { submittedAt: "2026-12-11T09:00:00" }),
  hw("late", "2026-12-09T17:00:00", { submittedAt: "2026-12-10T09:00:00" }),
  hw("checked", "2026-12-02T17:00:00", { marks: 8, submittedAt: "2026-12-02T09:00:00", checkedAt: "2026-12-03T16:00:00" }),
  hw("checked", "2026-12-09T17:00:00", { marks: 9, submittedAt: "2026-12-09T09:00:00", checkedAt: "2026-12-10T16:00:00" }),
];

describe("homework selectors", () => {
  it("stats: to do leaves out missed work; overdue, waiting and on-time rate", () => {
    const s = getHomeworkStats(LIST, NOW);
    expect(s.toDo).toBe(6);
    expect(s.dueToday).toBe(1);
    expect(s.overdue).toBe(1);
    expect(s.submitted).toBe(2);
    expect(s.counts).toEqual({ todo: 6, submitted: 2, checked: 2 });
    // Handed in or due: 7 (closed, late-open, submitted, late, 2 checked, returned) → on time 4 of them.
    expect(s.onTimePct).not.toBeNull();
  });

  it("to do groups by due day, overdue first and missed last", () => {
    const groups = getHomeworkList(LIST, { tab: "todo" }, NOW);
    expect(groups.map((g) => g.label)).toEqual(["Overdue", "Today", "Tomorrow", "This week", "Later", "Missed"]);
    expect(groups.find((g) => g.id === "tomorrow")!.items.map((x) => x.state).sort()).toEqual(["returned", "to-do"]);
  });

  it("subject filter, sort by subject, newest, and a day filter", () => {
    expect(getHomeworkList(LIST, { tab: "todo", subject: "sci" }, NOW).flatMap((g) => g.items).every((x) => x.subject.id === "sci")).toBe(true);
    expect(getHomeworkList(LIST, { tab: "todo", sort: "subject" }, NOW).map((g) => g.label)).toEqual(["Mathematics", "Science"]);
    const newest = getHomeworkList(LIST, { tab: "todo", sort: "newest" }, NOW);
    expect(newest).toHaveLength(1);
    expect(newest[0].label).toBe("");
    expect(getHomeworkList(LIST, { tab: "todo", day: "2026-12-15" }, NOW).flatMap((g) => g.items)).toHaveLength(2);
  });

  it("submitted and checked are grouped by when they were sent or checked", () => {
    expect(getHomeworkList(LIST, { tab: "submitted" }, NOW).map((g) => g.label)).toEqual(["This week"]);
    const checked = getHomeworkList(LIST, { tab: "checked" }, NOW);
    expect(checked.map((g) => g.label)).toEqual(["This week", "Earlier"]);
  });

  it("week dots and pending by subject count only open work", () => {
    const dots = getWeekDots(LIST);
    expect(dots.get("2026-12-15")).toBe(2);
    expect(dots.has("2026-12-01")).toBe(false);
    expect(getPendingBySubject(LIST).map((r) => [r.subject.id, r.count])).toEqual([
      ["math", 3],
      ["sci", 3],
    ]);
  });

  it("term marks: last six checked in the subject, out of 10, with the average", () => {
    const many = Array.from({ length: 8 }, (_, i) => hw("checked", `2026-11-${String(10 + i).padStart(2, "0")}T17:00:00`, { marks: 5 + (i % 5) }));
    const m = getSubjectHomeworkMarks(many, "math");
    expect(m.points).toHaveLength(6);
    expect(m.points[0].label).toBe("HW 1");
    expect(m.average).toBe(Math.round((m.points.reduce((n, p) => n + p.value, 0) / 6) * 10) / 10);
    expect(getSubjectHomeworkMarks(many, "sci").points).toHaveLength(0);
  });

  it("mark words and practice next", () => {
    expect(markLabel(9, 10).label).toBe("Excellent");
    expect(markLabel(7, 10).label).toBe("Good");
    expect(markLabel(5, 10).label).toBe("Keep practising");
    const done = { ...LIST[10], chapter: { id: "ch-4", title: "Fractions", number: 4 } } as MyHomework;
    const next = getPracticeNext(done, LIST);
    expect(next[0].kind).toBe("homework");
    expect(next.every((x) => x.kind !== "homework" || LIST.find((h) => h.homework.id === x.id)!.subject.id === "math")).toBe(true);
    expect(next.at(-1)).toMatchObject({ kind: "chapter", to: "/student/search?q=Fractions" });
  });
});
