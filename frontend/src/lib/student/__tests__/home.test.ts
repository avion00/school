/** Student Home selectors: Now / Next states, tasks, the glance line, upcoming, progress, house, and old-link mapping. */
import { describe, expect, it } from "vitest";

import { attendanceToday, getExamCountdown, getHouseAndStreaks, getMyProgress, getMyTasks, getNowNext, getTodayAtAGlance, getUpcoming, glanceSentence, type HomeData } from "@/lib/student/home";
import { studentPathFrom } from "@/lib/student/paths";
import type { MyHomework } from "@/types/homework";
import type { StudentDay, StudentPeriod } from "@/services/student/studentApp";

const TODAY = "2026-12-14"; // a Monday
const at = (hhmm: string, date = TODAY) => new Date(`${date}T${hhmm}:00`);

const period = (id: string, start: string, end: string, type: StudentPeriod["type"] = "class", subject = "Mathematics"): StudentPeriod => ({
  id,
  name: type === "class" ? `Period ${id.slice(1)}` : type === "lunch" ? "Lunch" : "Break",
  start,
  end,
  type,
  subject: type === "class" ? { id: subject.toLowerCase(), name: subject, short: subject.slice(0, 4), colorIndex: 1 } : null,
  teacher: null,
  room: "Room 204",
  change: null,
});

const day = (over: Partial<StudentDay> = {}): StudentDay => ({
  date: TODAY,
  closed: false,
  reason: null,
  examDay: false,
  scheduleName: "Regular",
  published: true,
  exams: [],
  periods: [period("p1", "09:15", "10:00", "class", "English"), period("p2", "10:00", "10:45"), period("l", "12:30", "13:15", "lunch"), period("p3", "13:15", "14:00", "class", "Science")],
  ...over,
});

const hw = (id: string, state: MyHomework["state"], dueAt: string, type: MyHomework["homework"]["submissionType"] = "photo"): MyHomework =>
  ({
    homework: { id, title: `Homework ${id}`, dueAt, submissionType: type },
    submission: state === "submitted" ? { submittedAt: "2026-12-10T08:00:00" } : null,
    state,
    subject: { id: "sci", name: "Science", short: "SCI", colorIndex: 2 },
    canSubmit: state !== "closed" && state !== "submitted",
    canUnsubmit: false,
  }) as unknown as MyHomework;

const base = (over: Partial<HomeData> = {}): HomeData => ({
  date: TODAY,
  day: day(),
  nextDay: { date: "2026-12-15", start: "09:15" },
  holiday: null,
  homework: [],
  consents: [],
  tests: [],
  agenda: [],
  examToday: [],
  attendance: null,
  results: null,
  exam: null,
  teacherNote: null,
  houses: null,
  ...over,
});

describe("getNowNext", () => {
  it("before school, in a lesson, at lunch, after school", () => {
    expect(getNowNext(base(), at("08:30")).state).toBe("before");
    const lesson = getNowNext(base(), at("10:20"));
    expect(lesson.state).toBe("lesson");
    expect(lesson.current?.subject?.name).toBe("Mathematics");
    expect(lesson.minutesLeft).toBe(25);
    const lunch = getNowNext(base(), at("12:45"));
    expect(lunch.state).toBe("break");
    expect(lunch.next?.subject?.name).toBe("Science");
    expect(getNowNext(base(), at("15:00")).state).toBe("after");
  });

  it("a holiday or closed day is a holiday, whatever the time", () => {
    const h = getNowNext(base({ day: day({ closed: true, reason: "Winter Break", periods: [] }), holiday: { name: "Winter Break", from: "2026-12-20", to: "2027-01-04" } }), at("10:20"));
    expect(h.state).toBe("holiday");
    expect(h.holiday?.name).toBe("Winter Break");
  });

  it("exam day shows the paper until it ends", () => {
    const data = base({ examToday: [{ subject: "Mathematics", start: "10:00", end: "12:00", room: "Room 204", seat: "C3" }] });
    const now = getNowNext(data, at("09:00"));
    expect(now.state).toBe("exam");
    expect(now.paper?.seat).toBe("C3");
    expect(getNowNext(data, at("12:30")).state).not.toBe("exam");
  });
});

describe("getMyTasks", () => {
  const data = base({
    homework: [hw("a", "due-today", `${TODAY}T17:00:00`), hw("b", "to-do", "2026-12-16T17:00:00", "text"), hw("c", "overdue", "2026-12-11T17:00:00"), hw("d", "late-open", "2026-12-12T17:00:00"), hw("e", "submitted", "2026-12-10T17:00:00"), hw("f", "due-today", `${TODAY}T16:00:00`, "none")],
    consents: [{ id: "ev-1", title: "Science Exhibition", date: "2026-12-18" }],
    tests: [{ id: "t1", subjectId: "math", subject: "Mathematics", colorIndex: 1, topic: "Fractions", date: "2026-12-15", start: "11:00" }],
  });

  it("splits homework as the Homework page counts it, plus forms and revision", () => {
    const t = getMyTasks(data, at("10:00"));
    expect(t.today.filter((x) => x.kind === "homework")).toHaveLength(2);
    // Only work that can still be sent late; "c" (no late window) is missed, as on the Homework page.
    expect(t.overdue.map((x) => x.homeworkId).sort()).toEqual(["d"]);
    expect(t.upcoming.find((x) => x.homeworkId === "b")?.action?.label).toBe("Start");
    expect(t.today.find((x) => x.homeworkId === "a")?.action?.label).toBe("Submit");
    // Submitted work isn't a task.
    expect([...t.today, ...t.upcoming, ...t.overdue].some((x) => x.homeworkId === "e")).toBe(false);
    // A form waits for the parent: status only, no action.
    const form = t.upcoming.find((x) => x.kind === "form")!;
    expect(form.status).toBe("waiting");
    expect(form.action).toBeNull();
    // Revision for tomorrow's test is today's, and can be ticked.
    const rev = t.today.find((x) => x.kind === "revision")!;
    expect(rev.selfMark).toBe(true);
    // Only "nothing to hand in" homework can be ticked.
    expect(t.today.find((x) => x.homeworkId === "f")?.selfMark).toBe(true);
    expect(t.today.find((x) => x.homeworkId === "a")?.selfMark).toBe(false);
  });

  it("ticked revision drops out", () => {
    const t = getMyTasks(data, at("10:00"), new Set(["rev:t1"]));
    expect(t.today.some((x) => x.kind === "revision")).toBe(false);
  });

  it("practice added from Results shows as a task until ticked", () => {
    const self = [
      { id: "chapter:math:2", title: "Practise Chapter 2: Linear equations", subject: { name: "Mathematics", colorIndex: 1 }, due: "2026-12-10", to: "/student/search?q=Linear", addedAt: 1 },
      { id: "test:u1", title: "Weekly test: Geometry", subject: { name: "Mathematics", colorIndex: 1 }, due: "2026-12-17", to: null, addedAt: 1 },
    ];
    const t = getMyTasks(data, at("10:00"), new Set(), self);
    // A past date is today's (never overdue); a later one is upcoming.
    expect(t.today.find((x) => x.id === "self:chapter:math:2")).toMatchObject({ kind: "practice", selfMark: true, due: TODAY, action: { label: "Open" } });
    expect(t.upcoming.find((x) => x.id === "self:test:u1")?.action).toBeNull();
    const after = getMyTasks(data, at("10:00"), new Set(["self:chapter:math:2"]), self);
    expect(after.today.some((x) => x.kind === "practice")).toBe(false);
  });

  it("the glance line reads as one sentence", () => {
    const t = getMyTasks(data, at("08:00"));
    const g = getTodayAtAGlance(data, t, at("08:00"));
    expect(g).toEqual({ classesCount: 3, classesLeft: 3, tasksDueToday: 2, nextTest: { subject: "Mathematics", date: "2026-12-15" } });
    expect(glanceSentence(g, TODAY, () => "Tuesday")).toBe("3 classes · 2 tasks due · Mathematics test tomorrow");
    const later = getTodayAtAGlance(data, t, at("13:30"));
    expect(glanceSentence(later, TODAY, () => "")).toContain("1 of 3 classes left");
  });
});

describe("getUpcoming", () => {
  it("only the next 7 days, sorted, one line per exam", () => {
    const data = base({
      agenda: [
        { id: "e1", kind: "event", title: "Inter-house Football", start: "2026-12-18", end: "2026-12-18", startTime: "14:00", endTime: null, location: "Ground", category: "sports" },
        { id: "x1", kind: "exam", title: "Second Terminal Exam", start: "2026-12-20", end: "2026-12-20", startTime: "10:00", endTime: "12:00", location: "", category: "exams" },
        { id: "x2", kind: "exam", title: "Second Terminal Exam", start: "2026-12-21", end: "2026-12-21", startTime: "10:00", endTime: "12:00", location: "", category: "exams" },
        { id: "m1", kind: "event", title: "Parent-Teacher Meeting", start: "2026-12-19", end: "2026-12-19", startTime: null, endTime: null, location: "", category: "meeting" },
        { id: "far", kind: "event", title: "Far away", start: "2027-02-01", end: "2027-02-01", startTime: null, endTime: null, location: "", category: "event" },
        { id: "h1", kind: "holiday", title: "Winter Break", start: "2026-12-12", end: "2027-01-04", startTime: null, endTime: null, location: "", category: "holiday" },
      ],
      tests: [{ id: "t1", subjectId: "math", subject: "Mathematics", colorIndex: 1, topic: "Fractions", date: "2026-12-15", start: "11:00" }],
    });
    const items = getUpcoming(data, TODAY, 7);
    expect(items.map((x) => x.kind)).toEqual(["holiday", "test", "event", "meeting", "exam"]);
    expect(items.every((x) => x.date >= TODAY && x.date <= "2026-12-20")).toBe(true);
    // A break that started earlier shows from today.
    expect(items[0].date).toBe(TODAY);
  });
});

describe("progress, exam, house, attendance", () => {
  it("GPA uses published results; on-time homework; strongest / weakest", () => {
    const data = base({
      homework: [hw("e", "submitted", "2026-12-10T17:00:00"), hw("c", "overdue", "2026-12-11T17:00:00")],
      attendance: { today: null, termPct: 96 },
      results: { exams: [{ examId: "ex-t1", name: "First Terminal", gpa: 3.4, percentage: 82, grade: "A" }], previousGpa: 3.2, previousName: "Last year's Final", strongest: "Science", weakest: "Mathematics" },
    });
    const p = getMyProgress(data, at("10:00"));
    expect(p.attendancePct).toBe(96);
    expect(p.homeworkOnTimePct).toBe(50);
    expect(p.gpa).toEqual({ last: 3.4, previous: 3.2, series: [3.2, 3.4], points: [{ label: "Last year's Final", value: 3.2 }, { label: "First Terminal", value: 3.4 }], examName: "First Terminal" });
    expect(getMyProgress(base(), at("10:00")).gpa).toBeNull();
  });

  it("exam countdown in days; none once it has started", () => {
    const data = base({ exam: { id: "ex-t2", name: "Second Terminal Exam", startDate: "2026-12-27", syllabusPct: 68, admitReady: false } });
    expect(getExamCountdown(data, TODAY)?.daysLeft).toBe(13);
    expect(getExamCountdown(data, "2026-12-28")).toBeNull();
  });

  it("house rank and streaks", () => {
    const hs = getHouseAndStreaks(base({ houses: [{ id: "h1", name: "Everest", color: "series-1", points: 125, mine: false }, { id: "h2", name: "Makalu", color: "series-2", points: 118, mine: true }, { id: "h3", name: "Annapurna", color: "series-3", points: 90, mine: false }] }), at("10:00"));
    expect(hs.house).toMatchObject({ name: "Makalu", rank: 2, points: 118 });
  });

  it("attendance on Home is never 'Present' on a day without school", () => {
    const own = { date: TODAY, holiday: null, status: "present" as const, checkInAt: "09:05", method: null, monthPct: 95, monthDays: 10, streak: 12 };
    expect(attendanceToday(base({ attendance: { today: own, termPct: 95 } }))).toEqual({ kind: "status", status: "present", checkInAt: "09:05" });
    expect(attendanceToday(base({ attendance: { today: own, termPct: 95 }, day: day({ closed: true, reason: "Winter Break", periods: [] }) }))).toEqual({ kind: "holiday", name: "Winter Break" });
    // A travelled-to date doesn't borrow today's record.
    expect(attendanceToday(base({ date: "2026-12-16", attendance: { today: own, termPct: 95 } }))).toEqual({ kind: "status", status: null, checkInAt: null });
  });
});

describe("old student links", () => {
  it("map /s/* to /student/*", () => {
    expect(studentPathFrom("/s")).toBe("/student");
    expect(studentPathFrom("/s/")).toBe("/student");
    expect(studentPathFrom("/s/homework/123")).toBe("/student/homework/123");
    expect(studentPathFrom("/s/notices")).toBe("/student/notices");
  });
});
