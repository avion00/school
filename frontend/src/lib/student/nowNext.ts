/**
 * Where a student is in their day: in a lesson, on a break, before the first
 * bell, after the last one, or no school at all. Pure, so it can be tested
 * with any clock (dev time travel uses the same code).
 */
import type { SlotType } from "@/types/timetable";

export interface NowNextPeriod {
  id: string;
  start: string;
  end: string;
  type: SlotType;
}

export type NowState = "closed" | "none" | "before" | "lesson" | "break" | "after";

export interface NowNext<P extends NowNextPeriod> {
  state: NowState;
  current: P | null;
  next: P | null;
  /** 0–1 through the current period. */
  progress: number;
  /** Minutes until the current period ends. */
  minutesLeft: number;
  /** Minutes until the next lesson starts. */
  minutesToNext: number;
  /** The first bell of the day (assembly included), "HH:MM"; null without periods. */
  dayStart: string | null;
}

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Breaks, lunch and assembly: not a lesson. */
export const isBreakSlot = (type: SlotType) => type === "break" || type === "lunch";

export function nowNext<P extends NowNextPeriod>(day: { closed: boolean; periods: P[] } | null, now: Date): NowNext<P> {
  const empty = { current: null, next: null, progress: 0, minutesLeft: 0, minutesToNext: 0, dayStart: null };
  if (!day) return { state: "none", ...empty };
  if (day.closed) return { state: "closed", ...empty };
  const periods = [...day.periods].sort((a, b) => minutesOf(a.start) - minutesOf(b.start));
  if (!periods.length) return { state: "none", ...empty };
  const m = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const current = periods.find((p) => m >= minutesOf(p.start) && m < minutesOf(p.end)) ?? null;
  // The next lesson: breaks, lunch and assembly are not "next".
  const next = periods.find((p) => minutesOf(p.start) > m && p.type === "class") ?? null;
  const minutesToNext = next ? Math.max(0, Math.ceil(minutesOf(next.start) - m)) : 0;
  const dayStart = periods[0].start;
  if (!current) {
    const state: NowState = m < minutesOf(periods[0].start) ? "before" : m >= minutesOf(periods[periods.length - 1].end) ? "after" : "break";
    return { state, current: null, next, progress: 0, minutesLeft: 0, minutesToNext, dayStart };
  }
  const length = Math.max(1, minutesOf(current.end) - minutesOf(current.start));
  return {
    state: isBreakSlot(current.type) ? "break" : "lesson",
    current,
    next,
    progress: Math.min(1, Math.max(0, (m - minutesOf(current.start)) / length)),
    minutesLeft: Math.max(0, Math.ceil(minutesOf(current.end) - m)),
    minutesToNext,
    dayStart,
  };
}

/** "Good morning" / "Good afternoon" / "Good evening". */
export function greetingKey(now: Date): "student.goodMorning" | "student.goodAfternoon" | "student.goodEvening" {
  const h = now.getHours();
  return h < 12 ? "student.goodMorning" : h < 17 ? "student.goodAfternoon" : "student.goodEvening";
}
