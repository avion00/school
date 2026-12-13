/**
 * The student Home's selectors. Pure: the service gathers the student's own
 * data once (`HomeData`), and these turn it into what each card shows for a
 * given moment, so Now / Next and the glance line follow the clock (and dev
 * time travel) without another load.
 */
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { isBreakSlot, nowNext, type NowNext } from "@/lib/student/nowNext";
import { homeworkOnTimePct, onTimeStreak } from "@/lib/student/homework";

export { homeworkOnTimePct };
import type { HouseColor } from "@/types/academics";
import type { MyHomework } from "@/types/homework";
import type { AgendaItem, OwnAttendance, StudentDay, StudentPeriod } from "@/services/student/studentApp";

/* ── The data the service gathers (own records only, JSON-safe for the offline cache) ── */

export interface HomeTest {
  id: string;
  subjectId: string;
  subject: string;
  colorIndex: number;
  topic: string;
  date: string;
  start: string;
}

export interface HomeExamPaper {
  subject: string;
  start: string;
  end: string;
  room: string | null;
  seat: string | null;
}

export interface HomeData {
  date: string;
  day: StudentDay | null;
  /** The next school day with lessons after `date` (its first bell). */
  nextDay: { date: string; start: string } | null;
  /** The holiday or break `date` falls in, with the day school opens again. */
  holiday: { name: string; from: string; to: string } | null;
  /** null when Homework is switched off. */
  homework: MyHomework[] | null;
  /** Events this student goes to that still need a parent's permission. */
  consents: { id: string; title: string; date: string }[];
  /** Class tests (released to students) from today on. */
  tests: HomeTest[];
  /** Events, exam days and holidays from today, a few weeks ahead. */
  agenda: AgendaItem[];
  /** My exam papers on `date` (exam day), with my seat once seating is out. */
  examToday: HomeExamPaper[];
  /** null when Attendance is switched off. */
  attendance: { today: OwnAttendance | null; termPct: number | null } | null;
  /** Published results only; null when Results is off or the student may not see them. */
  results: { exams: { examId: string; name: string; gpa: number | null; percentage: number; grade: string }[]; previousGpa: number | null; previousName: string | null; strongest: string | null; weakest: string | null } | null;
  exam: { id: string; name: string; startDate: string; syllabusPct: number | null; admitReady: boolean } | null;
  teacherNote: { name: string; photoUrl: string | null; title: string; body: string; at: string } | null;
  houses: { id: string; name: string; color: HouseColor; points: number; mine: boolean }[] | null;
}

const addDays = (iso: string, n: number) => isoDay(shift(parseIsoDay(iso), { days: n }));
const dayDiff = (from: string, to: string) => Math.round((parseIsoDay(to).getTime() - parseIsoDay(from).getTime()) / 86_400_000);
const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const clockOf = (now: Date) => `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

/* ── Now / Next ───────────────────────────────────────────────────────── */

export type HomeNowState = "holiday" | "exam" | "unpublished" | "none" | "before" | "lesson" | "break" | "after";

export interface HomeNow extends Omit<NowNext<StudentPeriod>, "state"> {
  state: HomeNowState;
  /** Exam day: the paper now or next (null once the last one is over). */
  paper: HomeExamPaper | null;
  holiday: HomeData["holiday"];
}

/** Where the student is now: holiday, exam, before school, in a lesson, on a break, after school. */
export function getNowNext(data: Pick<HomeData, "day" | "holiday" | "examToday">, now: Date): HomeNow {
  const base = nowNext(data.day ?? null, now);
  const extra = { paper: null as HomeExamPaper | null, holiday: data.holiday };
  if (!data.day || data.day.closed) return { ...base, ...extra, state: "holiday" };
  if (data.examToday.length) {
    const m = minutesOf(clockOf(now));
    const paper = data.examToday.find((p) => minutesOf(p.end) > m) ?? null;
    if (paper) return { ...base, ...extra, paper, state: "exam" };
  }
  if (!data.day.published) return { ...base, ...extra, state: "unpublished" };
  return { ...base, ...extra, state: base.state === "closed" ? "holiday" : base.state };
}

/* ── My Tasks ─────────────────────────────────────────────────────────── */

export type TaskRange = "today" | "upcoming" | "overdue";
export type TaskKind = "homework" | "form" | "revision" | "practice";

/** A task the student added (a Practice Plan step), kept on this device. */
export interface SelfTask {
  id: string;
  title: string;
  subject: { name: string; colorIndex: number } | null;
  /** School date ("2026-12-16"). */
  due: string;
  to: string | null;
  addedAt: number;
}

export interface HomeTask {
  id: string;
  kind: TaskKind;
  title: string;
  subject: { name: string; colorIndex: number } | null;
  /** "Homework", "Revision", "Form". */
  typeLabel: string;
  /** Date (YYYY-MM-DD) or date-time it is due. */
  due: string;
  range: TaskRange;
  status: "todo" | "due-today" | "overdue" | "returned" | "waiting";
  action: { label: "Submit" | "Start" | "Open"; to: string } | null;
  /** The student can tick it off themselves (revision, "nothing to hand in" homework). */
  selfMark: boolean;
  homeworkId: string | null;
}

const HOMEWORK_ACTION: Record<MyHomework["homework"]["submissionType"], NonNullable<HomeTask["action"]>["label"]> = {
  photo: "Submit",
  file: "Submit",
  text: "Start",
  none: "Open",
};

/**
 * One list from homework still to hand in, forms waiting for a parent, and
 * revision for tests in the next 7 days. The homework parts count exactly as
 * the Homework page does (Due today, To do, Overdue).
 */
export function getMyTasks(data: Pick<HomeData, "homework" | "consents" | "tests">, now: Date, done: ReadonlySet<string> = new Set(), self: readonly SelfTask[] = []): Record<TaskRange, HomeTask[]> {
  const today = isoDay(now);
  const out: Record<TaskRange, HomeTask[]> = { today: [], upcoming: [], overdue: [] };
  for (const h of data.homework ?? []) {
    const range: TaskRange | null =
      h.state === "due-today" ? "today" : h.state === "late-open" ? "overdue" : h.state === "to-do" ? "upcoming" : h.state === "returned" ? (h.homework.dueAt.slice(0, 10) < today ? "overdue" : h.homework.dueAt.slice(0, 10) === today ? "today" : "upcoming") : null;
    if (!range || done.has(`hw:${h.homework.id}`)) continue;
    const type = h.homework.submissionType;
    out[range].push({
      id: `hw:${h.homework.id}`,
      kind: "homework",
      title: h.homework.title,
      subject: { name: h.subject.name, colorIndex: h.subject.colorIndex },
      typeLabel: "Homework",
      due: h.homework.dueAt,
      range,
      status: h.state === "returned" ? "returned" : range === "overdue" ? "overdue" : range === "today" ? "due-today" : "todo",
      action: h.canSubmit ? { label: HOMEWORK_ACTION[type], to: `/student/homework/${h.homework.id}` } : null,
      selfMark: type === "none" && h.canSubmit,
      homeworkId: h.homework.id,
    });
  }
  for (const c of data.consents) {
    if (c.date < today) continue;
    out[c.date === today ? "today" : "upcoming"].push({ id: `form:${c.id}`, kind: "form", title: `${c.title} permission form`, subject: null, typeLabel: "Form", due: c.date, range: c.date === today ? "today" : "upcoming", status: "waiting", action: null, selfMark: false, homeworkId: null });
  }
  for (const t of data.tests) {
    const gap = dayDiff(today, t.date);
    if (gap < 0 || gap > 7 || done.has(`rev:${t.id}`)) continue;
    // Revise the day before (or on the day, for a test today).
    const range: TaskRange = gap <= 1 ? "today" : "upcoming";
    out[range].push({ id: `rev:${t.id}`, kind: "revision", title: `Revise: ${t.topic.replace(/ test$/i, "")}`, subject: { name: t.subject, colorIndex: t.colorIndex }, typeLabel: "Revision", due: t.date, range, status: range === "today" ? "due-today" : "todo", action: null, selfMark: true, homeworkId: null });
  }
  // Practice the student added (Results › Practice Plan): today when due or past, else upcoming.
  for (const t of self) {
    const id = `self:${t.id}`;
    if (done.has(id)) continue;
    const range: TaskRange = t.due <= today ? "today" : "upcoming";
    out[range].push({ id, kind: "practice", title: t.title, subject: t.subject, typeLabel: "Practice", due: t.due < today ? today : t.due, range, status: range === "today" ? "due-today" : "todo", action: t.to ? { label: "Open", to: t.to } : null, selfMark: true, homeworkId: null });
  }
  const byDue = (a: HomeTask, b: HomeTask) => a.due.localeCompare(b.due);
  out.today.sort(byDue);
  out.upcoming.sort(byDue);
  out.overdue.sort(byDue);
  return out;
}

/* ── Today at a glance ────────────────────────────────────────────────── */

export interface TodayAtAGlance {
  classesCount: number;
  classesLeft: number;
  tasksDueToday: number;
  nextTest: { subject: string; date: string } | null;
}

export function getTodayAtAGlance(data: Pick<HomeData, "day" | "tests">, tasks: Record<TaskRange, HomeTask[]>, now: Date): TodayAtAGlance {
  const lessons = data.day && !data.day.closed ? data.day.periods.filter((p) => p.type === "class" && p.subject && p.change?.kind !== "cancelled") : [];
  const m = minutesOf(clockOf(now));
  const today = isoDay(now);
  const test = data.tests.find((t) => t.date >= today && dayDiff(today, t.date) <= 7) ?? null;
  return {
    classesCount: lessons.length,
    classesLeft: lessons.filter((p) => minutesOf(p.end) > m).length,
    tasksDueToday: tasks.today.filter((t) => t.kind === "homework").length,
    nextTest: test ? { subject: test.subject, date: test.date } : null,
  };
}

/** "5 classes · 2 tasks due · Mathematics test on Friday". `weekday` names a date ("Friday"). */
export function glanceSentence(g: TodayAtAGlance, today: string, weekday: (date: string) => string): string {
  const parts: string[] = [];
  if (g.classesCount) parts.push(g.classesLeft && g.classesLeft < g.classesCount ? `${g.classesLeft} of ${g.classesCount} classes left` : `${g.classesCount} ${g.classesCount === 1 ? "class" : "classes"}`);
  parts.push(g.tasksDueToday ? `${g.tasksDueToday} ${g.tasksDueToday === 1 ? "task" : "tasks"} due` : "Nothing due today");
  if (g.nextTest) {
    const gap = dayDiff(today, g.nextTest.date);
    parts.push(`${g.nextTest.subject} test ${gap === 0 ? "today" : gap === 1 ? "tomorrow" : `on ${weekday(g.nextTest.date)}`}`);
  }
  return parts.join(" · ");
}

/* ── Upcoming ─────────────────────────────────────────────────────────── */

export type UpcomingKind = "test" | "exam" | "event" | "holiday" | "meeting";

export interface UpcomingItem {
  id: string;
  kind: UpcomingKind;
  title: string;
  detail: string | null;
  date: string;
  /** Last day, for holidays and breaks that run several days. */
  end: string;
  time: string | null;
  /** Where it opens. */
  to: string;
}

/** Tests, exams, events, holidays and meetings from `from` for `days` days, by date. */
export function getUpcoming(data: Pick<HomeData, "agenda" | "tests">, from: string, days = 7): UpcomingItem[] {
  const to = addDays(from, days - 1);
  const items: UpcomingItem[] = [];
  const seenExam = new Set<string>();
  for (const a of data.agenda) {
    if (a.end < from || a.start > to) continue;
    const date = a.start < from ? from : a.start;
    if (a.kind === "exam") {
      // One line per exam (its first day in the window), not one per paper.
      const key = a.title;
      if (seenExam.has(key)) continue;
      seenExam.add(key);
      items.push({ id: a.id, kind: "exam", title: a.title, detail: null, date, end: date, time: a.startTime, to: "/student/exams" });
    } else if (a.kind === "holiday") {
      items.push({ id: a.id, kind: "holiday", title: a.title, detail: null, date, end: a.end, time: null, to: "/student/notices?tab=calendar" });
    } else {
      const meeting = a.category === "meeting" || /parent.teacher/i.test(a.title);
      items.push({ id: a.id, kind: meeting ? "meeting" : "event", title: a.title, detail: a.location || null, date, end: a.end, time: a.startTime, to: `/student/notices?tab=events&event=${encodeURIComponent(a.id)}` });
    }
  }
  for (const t of data.tests) {
    if (t.date < from || t.date > to) continue;
    items.push({ id: `test:${t.id}`, kind: "test", title: `${t.subject} test`, detail: t.topic, date: t.date, end: t.date, time: t.start, to: "/student/exams" });
  }
  return items.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "99").localeCompare(b.time ?? "99"));
}

/* ── My Progress, Next exam, House and streaks ───────────────────────── */

export interface MyProgress {
  attendancePct: number | null;
  /** Homework handed in by its due time ÷ homework that was due. */
  homeworkOnTimePct: number | null;
  /** `points`: the GPA after each exam, oldest first (last year's Final leads when this year has only one). */
  gpa: { last: number; previous: number | null; series: number[]; points: { label: string; value: number }[]; examName: string } | null;
  strongest: string | null;
  weakest: string | null;
}

export function getMyProgress(data: Pick<HomeData, "attendance" | "homework" | "results">, now: Date): MyProgress {
  const exams = data.results?.exams.filter((e) => e.gpa !== null) ?? [];
  const last = exams[exams.length - 1] ?? null;
  const previous = exams.length > 1 ? exams[exams.length - 2].gpa : (data.results?.previousGpa ?? null);
  const lead = exams.length > 1 || previous === null ? [] : [{ label: data.results?.previousName ?? "Previous", value: previous }];
  const points = [...lead, ...exams.map((e) => ({ label: e.name, value: e.gpa as number }))];
  const series = points.map((p) => p.value);
  return {
    attendancePct: data.attendance?.termPct ?? null,
    homeworkOnTimePct: data.homework ? homeworkOnTimePct(data.homework, now) : null,
    gpa: last ? { last: last.gpa as number, previous, series, points, examName: last.name } : null,
    strongest: data.results?.strongest ?? null,
    weakest: data.results?.weakest ?? null,
  };
}

export interface ExamCountdown {
  id: string;
  name: string;
  startDate: string;
  daysLeft: number;
  syllabusPct: number | null;
  admitReady: boolean;
}

export function getExamCountdown(data: Pick<HomeData, "exam">, today: string): ExamCountdown | null {
  const e = data.exam;
  if (!e || e.startDate < today) return null;
  return { ...e, daysLeft: dayDiff(today, e.startDate) };
}

export interface HouseAndStreaks {
  house: { name: string; color: HouseColor; rank: number; points: number; all: { id: string; name: string; color: HouseColor; points: number; mine: boolean }[] } | null;
  attendanceStreak: number;
  homeworkStreak: number;
}

export function getHouseAndStreaks(data: Pick<HomeData, "houses" | "attendance" | "homework">, now: Date): HouseAndStreaks {
  const ranked = [...(data.houses ?? [])].sort((a, b) => b.points - a.points);
  const mine = ranked.findIndex((h) => h.mine);
  return {
    house: mine >= 0 ? { name: ranked[mine].name, color: ranked[mine].color, rank: mine + 1, points: ranked[mine].points, all: data.houses ?? [] } : null,
    attendanceStreak: data.attendance?.today?.streak ?? 0,
    homeworkStreak: data.homework ? onTimeStreak(data.homework, now) : 0,
  };
}

/** The attendance line for Home: never "Present" on a day without school. */
export function attendanceToday(data: Pick<HomeData, "attendance" | "day" | "date">): { kind: "holiday"; name: string } | { kind: "status"; status: OwnAttendance["status"]; checkInAt: string | null } | null {
  if (!data.attendance) return null;
  if (!data.day || data.day.closed) return { kind: "holiday", name: data.day?.reason ?? "No school" };
  const own = data.attendance.today;
  if (own?.holiday) return { kind: "holiday", name: own.holiday };
  // The attendance record is for the real school day; a travelled-to date shows "not marked".
  if (!own || own.date !== data.date) return { kind: "status", status: null, checkInAt: null };
  return { kind: "status", status: own.status, checkInAt: own.checkInAt };
}

/** Lessons (and breaks) for the Today's Classes list; empty on a holiday. */
export const timelineOf = (day: StudentDay | null): StudentPeriod[] => (day && !day.closed ? day.periods.filter((p) => p.subject || isBreakSlot(p.type)) : []);
