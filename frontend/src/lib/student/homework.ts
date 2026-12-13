/** Pure homework helpers shared by the service and the pages. */
import { Camera, FileText, Hand, Type } from "lucide-react";

import type { HomeworkState, MyHomework, SubmissionType } from "@/types/homework";

/** Homework handed in on time, in a row, back from the latest due date that has passed. */
export function onTimeStreak(items: MyHomework[], now: Date): number {
  let n = 0;
  const past = items.filter((x) => new Date(x.homework.dueAt) < now).sort((a, b) => b.homework.dueAt.localeCompare(a.homework.dueAt));
  for (const x of past) {
    const sent = x.submission?.submittedAt;
    if (sent && x.submission?.status !== "not-submitted" && sent <= x.homework.dueAt) n++;
    else break;
  }
  return n;
}

export const SUBMISSION_ICON: Record<SubmissionType, typeof Camera> = { photo: Camera, file: FileText, text: Type, none: Hand };
/** How the work is handed in, as the row's meta line says it. */
export const SUBMISSION_HINT: Record<SubmissionType, { label: string; icon: typeof Camera }> = {
  photo: { label: "Photo upload", icon: Camera },
  file: { label: "File upload", icon: FileText },
  text: { label: "Answer in text", icon: Type },
  none: { label: "Mark as done", icon: Hand },
};

export const SUBMISSION_LABEL: Record<SubmissionType, string> = { photo: "Photo", file: "File", text: "Written answer", none: "Mark as done" };


/* ── Selectors for the Homework pages (and Home) ──────────────────────── */

export type HomeworkTab = "todo" | "submitted" | "checked";
export type HomeworkSort = "due" | "subject" | "newest";

/** Which tab each state lives in. Missed work (closed) stays in To do, last. */
export const TAB_OF: Record<HomeworkState, HomeworkTab> = {
  "to-do": "todo",
  "due-today": "todo",
  overdue: "todo",
  "late-open": "todo",
  closed: "todo",
  returned: "todo",
  submitted: "submitted",
  late: "submitted",
  checked: "checked",
};

/**
 * Still to hand in: open work in the To do tab. Missed work (past due with no
 * late window, or past the late window) stays listed but doesn't count.
 */
export const isOpenWork = (x: MyHomework) => TAB_OF[x.state] === "todo" && x.state !== "closed" && x.state !== "overdue";

const DAY_MS = 86_400_000;
const dayOf = (iso: string | Date) => {
  const d = new Date(iso);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
/** Whole days from `now`'s day to the date's day (negative = past). */
export const daysUntil = (iso: string, now: Date) => Math.round((dayOf(iso) - dayOf(now)) / DAY_MS);

/** Handed in on time, out of everything handed in or already due. */
export function homeworkOnTimePct(list: MyHomework[], now: Date): number | null {
  const due = list.filter((h) => new Date(h.homework.dueAt) <= now || h.submission?.submittedAt);
  if (!due.length) return null;
  const onTime = due.filter((h) => h.submission?.submittedAt && h.submission.submittedAt <= h.homework.dueAt).length;
  return Math.round((onTime / due.length) * 100);
}

export interface HomeworkStats {
  /** Still to hand in (sent-back work included, missed work not). */
  toDo: number;
  dueToday: number;
  /** Past due, still open for late work. */
  overdue: number;
  /** Handed in, waiting for the teacher. */
  submitted: number;
  checked: number;
  onTimePct: number | null;
  /** Items per tab (the To do count leaves out missed work, like the badge). */
  counts: Record<HomeworkTab, number>;
}

export function getHomeworkStats(list: MyHomework[], now: Date): HomeworkStats {
  const toDo = list.filter(isOpenWork).length;
  const submitted = list.filter((x) => TAB_OF[x.state] === "submitted").length;
  const checked = list.filter((x) => TAB_OF[x.state] === "checked").length;
  return {
    toDo,
    dueToday: list.filter((x) => x.state === "due-today").length,
    overdue: list.filter((x) => x.state === "late-open").length,
    submitted,
    checked,
    onTimePct: homeworkOnTimePct(list, now),
    counts: { todo: toDo, submitted, checked },
  };
}

export interface HomeworkGroup {
  id: string;
  /** Empty for a list with one unlabelled group. */
  label: string;
  items: MyHomework[];
}

/** Where a to-do item sits by its due day. */
function dueGroup(x: MyHomework, now: Date): { id: string; label: string; rank: number } {
  if (x.state === "closed" || x.state === "overdue") return { id: "missed", label: "Missed", rank: 9 };
  if (x.state === "late-open") return { id: "overdue", label: "Overdue", rank: 0 };
  const d = daysUntil(x.homework.dueAt, now);
  if (d < 0) return { id: "overdue", label: "Overdue", rank: 0 };
  if (d === 0) return { id: "today", label: "Today", rank: 1 };
  if (d === 1) return { id: "tomorrow", label: "Tomorrow", rank: 2 };
  if (d <= 7) return { id: "week", label: "This week", rank: 3 };
  return { id: "later", label: "Later", rank: 4 };
}

const byDue = (a: MyHomework, b: MyHomework) => a.homework.dueAt.localeCompare(b.homework.dueAt);
const byNewest = (a: MyHomework, b: MyHomework) => b.homework.assignedAt.localeCompare(a.homework.assignedAt);
const sentAt = (x: MyHomework) => x.submission?.checkedAt ?? x.submission?.submittedAt ?? "";

/**
 * One tab of the list, grouped. To do by due day (Overdue / Today / Tomorrow /
 * This week / Later, missed work last); Submitted and Checked by when they
 * were sent or checked (This week / Earlier). Sorting by subject groups by
 * subject; newest is one list by the date it was set.
 */
export function getHomeworkList(list: MyHomework[], opts: { tab: HomeworkTab; subject?: string | null; sort?: HomeworkSort; day?: string | null }, now: Date): HomeworkGroup[] {
  const sort = opts.sort ?? "due";
  const items = list.filter((x) => TAB_OF[x.state] === opts.tab && (!opts.subject || x.subject.id === opts.subject) && (!opts.day || x.homework.dueAt.slice(0, 10) === opts.day));
  if (!items.length) return [];
  if (sort === "newest") return [{ id: "all", label: "", items: [...items].sort(byNewest) }];
  if (sort === "subject") {
    const map = new Map<string, MyHomework[]>();
    for (const x of [...items].sort(byDue)) map.set(x.subject.name, [...(map.get(x.subject.name) ?? []), x]);
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, xs]) => ({ id: `subject:${name}`, label: name, items: xs }));
  }
  if (opts.tab === "todo") {
    const groups = new Map<string, HomeworkGroup & { rank: number }>();
    for (const x of [...items].sort(byDue)) {
      const g = dueGroup(x, now);
      const cur = groups.get(g.id) ?? { id: g.id, label: g.label, rank: g.rank, items: [] };
      cur.items.push(x);
      groups.set(g.id, cur);
    }
    return [...groups.values()].sort((a, b) => a.rank - b.rank).map(({ rank: _rank, ...g }) => g);
  }
  const recent = [...items].sort((a, b) => sentAt(b).localeCompare(sentAt(a)));
  const week = recent.filter((x) => sentAt(x) && daysUntil(sentAt(x), now) > -7);
  const earlier = recent.filter((x) => !week.includes(x));
  return [
    { id: "week", label: "This week", items: week },
    { id: "earlier", label: "Earlier", items: earlier },
  ].filter((g) => g.items.length);
}

/** Homework still to do, counted by due day (for week strips and calendars). */
export function getWeekDots(list: MyHomework[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of list) {
    if (!isOpenWork(x)) continue;
    const d = x.homework.dueAt.slice(0, 10);
    m.set(d, (m.get(d) ?? 0) + 1);
  }
  return m;
}

/** Still to do, per subject, most first. */
export function getPendingBySubject(list: MyHomework[]): { subject: MyHomework["subject"]; count: number }[] {
  const m = new Map<string, { subject: MyHomework["subject"]; count: number }>();
  for (const x of list) {
    if (!isOpenWork(x)) continue;
    const cur = m.get(x.subject.id) ?? { subject: x.subject, count: 0 };
    cur.count++;
    m.set(x.subject.id, cur);
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.subject.name.localeCompare(b.subject.name));
}

export const getOnTimeStreak = onTimeStreak;

/** Marks out of 10 for the last six checked homework in a subject (oldest first), and their average. */
export function getSubjectHomeworkMarks(list: MyHomework[], subjectId: string): { points: { id: string; label: string; title: string; value: number }[]; average: number | null } {
  const marked = list
    .filter((x) => x.subject.id === subjectId && x.state === "checked" && x.submission?.marks !== null && x.submission?.marks !== undefined && x.homework.maxMarks)
    .sort(byDue)
    .slice(-6);
  const points = marked.map((x, i) => ({ id: x.homework.id, label: `HW ${i + 1}`, title: x.homework.title, value: Math.round((x.submission!.marks! / x.homework.maxMarks!) * 100) / 10 }));
  const average = points.length ? Math.round((points.reduce((n, p) => n + p.value, 0) / points.length) * 10) / 10 : null;
  return { points, average };
}

/** A word for a mark: 90%+ Excellent, 70%+ Good, else Keep practising. */
export function markLabel(marks: number, max: number): { label: string; tone: "success" | "info" | "warning" } {
  const pct = max ? marks / max : 0;
  return pct >= 0.9 ? { label: "Excellent", tone: "success" } : pct >= 0.7 ? { label: "Good", tone: "info" } : { label: "Keep practising", tone: "warning" };
}

export interface PracticeItem {
  id: string;
  label: string;
  kind: "homework" | "chapter";
  to: string;
}

/**
 * What to practise after a checked homework: the next homework in the same
 * subject that is still to do, then the linked chapter in your search.
 * (There is no learning-resource store yet; see the progress notes.)
 */
export function getPracticeNext(item: MyHomework, list: MyHomework[]): PracticeItem[] {
  const next = list
    .filter((x) => x.subject.id === item.subject.id && x.homework.id !== item.homework.id && isOpenWork(x))
    .sort(byDue)
    .slice(0, 2)
    .map((x) => ({ id: x.homework.id, label: x.homework.title, kind: "homework" as const, to: `/student/homework/${x.homework.id}` }));
  const chapter = item.chapter ? [{ id: `ch:${item.chapter.id}`, label: `Revise Chapter ${item.chapter.number} · ${item.chapter.title}`, kind: "chapter" as const, to: `/student/search?q=${encodeURIComponent(item.chapter.title)}` }] : [];
  return [...next, ...chapter];
}
