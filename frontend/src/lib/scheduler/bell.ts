/**
 * Bell schedules, pure: checking a day's rows, shifting the rows after a
 * change, day totals, which schedule a date runs on, and what a change does to
 * the published timetable. No store access — the timetable service passes the
 * data in, the Bell Schedule page and tests call these directly.
 */
import { fromMinutes, toMinutes } from "@/lib/attendance";
import type { BellSchedule, Lesson, SchoolDay, Slot, SpecialDay } from "@/types/timetable";

export const MIN_PERIOD_MINUTES = 30;
export const SCHOOL_HOURS = { start: "06:00", end: "18:00" } as const;

const length = (s: Pick<Slot, "start" | "end">) => toMinutes(s.end) - toMinutes(s.start);

/* ── Checking ─────────────────────────────────────────────────────────── */

export interface SlotProblem {
  index: number;
  message: string;
}

/** Every problem in a day's rows, at most one per row (the most important). */
export function validateSlots(slots: Slot[], opts: { minPeriod?: number; hours?: { start: string; end: string } } = {}): SlotProblem[] {
  const minPeriod = opts.minPeriod ?? MIN_PERIOD_MINUTES;
  const hours = opts.hours ?? SCHOOL_HOURS;
  const out: SlotProblem[] = [];
  slots.forEach((s, i) => {
    const prev = slots[i - 1];
    const len = length(s);
    let message: string | null = null;
    if (!s.name.trim()) message = "Give it a name";
    else if (len <= 0) message = "Ends before it starts";
    else if (prev && toMinutes(s.start) < toMinutes(prev.end)) message = `Overlaps ${prev.name}`;
    else if (s.type === "class" && len < minPeriod) message = `Periods need at least ${minPeriod} minutes`;
    else if (toMinutes(s.start) < toMinutes(hours.start) || toMinutes(s.end) > toMinutes(hours.end)) message = "Outside school hours";
    if (message) out.push({ index: i, message });
  });
  if (!slots.some((s) => s.type === "class")) out.push({ index: -1, message: "Add at least one period" });
  return out;
}

/* ── Editing ──────────────────────────────────────────────────────────── */

/** Moves every row after `index` by `deltaMin` minutes (the day keeps its shape). */
export function shiftFollowing(slots: Slot[], index: number, deltaMin: number): Slot[] {
  if (!deltaMin) return slots;
  return slots.map((s, i) => (i > index ? { ...s, start: fromMinutes(toMinutes(s.start) + deltaMin), end: fromMinutes(toMinutes(s.end) + deltaMin) } : s));
}

/* ── Totals ───────────────────────────────────────────────────────────── */

export interface DayTotals {
  periods: number;
  teachingMinutes: number;
  breakMinutes: number;
  start: string | null;
  end: string | null;
}

export function dayTotals(slots: Slot[]): DayTotals {
  const sorted = [...slots].sort((a, b) => a.order - b.order);
  const classes = sorted.filter((s) => s.type === "class");
  return {
    periods: classes.length,
    teachingMinutes: classes.reduce((n, s) => n + Math.max(0, length(s)), 0),
    breakMinutes: sorted.filter((s) => s.type === "break" || s.type === "lunch").reduce((n, s) => n + Math.max(0, length(s)), 0),
    start: sorted[0]?.start ?? null,
    end: sorted.at(-1)?.end ?? null,
  };
}

/* ── Which schedule a date runs on ────────────────────────────────────── */

/** The schedule as it stands on a date: a saved change takes over from its effective date. */
export function effectiveOn(schedule: BellSchedule, date: string): BellSchedule {
  const p = schedule.pending;
  if (!p || date < p.effectiveFrom) return schedule;
  return { ...schedule, slots: p.slots, appliesToDays: p.appliesToDays, dateRange: p.dateRange ?? schedule.dateRange, pending: undefined };
}

const inRange = (date: string, r?: { from: string; to: string }) => Boolean(r && date >= r.from && date <= r.to);

export type DateSchedule = { closed: true; reason: string; source: "holiday" | "manual" } | { closed: false; schedule: BellSchedule; special: SpecialDay | null; seasonal: boolean };

/**
 * A date's bell schedule: a holiday closes it; a special day uses its
 * schedule; a seasonal schedule covering the date wins over the weekday
 * default; otherwise the schedule for that weekday (or the regular day).
 * Archived schedules are skipped.
 */
export function scheduleForDate(
  date: string,
  day: SchoolDay | null,
  input: { schedules: BellSchedule[]; specialDays: SpecialDay[]; holiday?: string | null },
): DateSchedule {
  if (input.holiday) return { closed: true, reason: input.holiday, source: "holiday" };
  const special = input.specialDays.find((d) => d.date === date) ?? null;
  if (special?.scheduleId === "closed") return { closed: true, reason: special.reason, source: "manual" };
  const active = input.schedules.filter((s) => s.status !== "archived").map((s) => effectiveOn(s, date));
  if (special) {
    const s = active.find((x) => x.id === special.scheduleId);
    if (s) return { closed: false, schedule: s, special, seasonal: false };
  }
  const d = day ?? 0;
  const seasonal = active.find((s) => s.type === "seasonal" && inRange(date, s.dateRange) && s.appliesToDays.includes(d));
  if (seasonal) return { closed: false, schedule: seasonal, special: null, seasonal: true };
  const weekday = active.find((s) => s.type !== "seasonal" && s.appliesToDays.includes(d)) ?? active.find((s) => s.type === "regular") ?? active[0];
  return { closed: false, schedule: weekday, special: null, seasonal: false };
}

/* ── Impact of a change ───────────────────────────────────────────────── */

export interface ScheduleImpact {
  /** Class periods that disappear (with lessons in them). */
  removedSlots: Slot[];
  /** Class periods whose times change. */
  retimedSlots: Slot[];
  addedSlots: Slot[];
  /** Lessons sitting in a removed period. */
  lessonsInRemoved: number;
  /** Sections with at least one lesson in a removed or retimed period. */
  sectionsAffected: number;
  /** Anything a teacher would notice. */
  changed: boolean;
}

export function impactOfChange(before: BellSchedule, after: BellSchedule, lessons: Pick<Lesson, "slotId" | "sectionId" | "day">[]): ScheduleImpact {
  const days = new Set<SchoolDay>([...before.appliesToDays, ...after.appliesToDays]);
  const relevant = before.type === "regular" || days.size === 0 ? lessons : lessons.filter((l) => days.has(l.day));
  const cls = (s: BellSchedule) => s.slots.filter((x) => x.type === "class");
  const afterById = new Map(cls(after).map((s) => [s.id, s]));
  const beforeIds = new Set(cls(before).map((s) => s.id));
  const removedSlots = cls(before).filter((s) => !afterById.has(s.id));
  const retimedSlots = cls(before).filter((s) => {
    const a = afterById.get(s.id);
    return a && (a.start !== s.start || a.end !== s.end);
  });
  const addedSlots = cls(after).filter((s) => !beforeIds.has(s.id));
  const removed = new Set(removedSlots.map((s) => s.id));
  const touched = new Set([...removed, ...retimedSlots.map((s) => s.id)]);
  const inRemoved = relevant.filter((l) => removed.has(l.slotId));
  const sections = new Set(relevant.filter((l) => touched.has(l.slotId)).map((l) => l.sectionId));
  const rowsChanged = JSON.stringify(before.slots.map(({ id, name, start, end, type }) => [id, name, start, end, type])) !== JSON.stringify(after.slots.map(({ id, name, start, end, type }) => [id, name, start, end, type]));
  return {
    removedSlots,
    retimedSlots,
    addedSlots,
    lessonsInRemoved: inRemoved.length,
    sectionsAffected: sections.size,
    changed: rowsChanged || JSON.stringify([...before.appliesToDays].sort()) !== JSON.stringify([...after.appliesToDays].sort()) || before.name !== after.name,
  };
}
