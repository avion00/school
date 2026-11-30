/**
 * Working days, next working day and what a new holiday changes elsewhere
 * (timetable days, fee due dates, exams, events). Saturday is the weekly holiday.
 */
import type { Holiday, HolidayImpact } from "@/types/communication";

import { addDays, eachDay, weekdayOf } from "./time";

/** Weekdays the school is closed (0 = Sunday … 6 = Saturday). */
export const WEEKLY_OFF = [6];

type HolidayRange = Pick<Holiday, "from" | "to"> & Partial<Pick<Holiday, "appliesTo">>;

export const holidayOn = <H extends HolidayRange>(date: string, holidays: readonly H[]): H | null =>
  holidays.find((h) => h.from <= date && date <= h.to && h.appliesTo !== "staff") ?? null;

export const isWorkingDay = (date: string, holidays: readonly HolidayRange[], weeklyOff = WEEKLY_OFF) =>
  !weeklyOff.includes(weekdayOf(date)) && !holidayOn(date, holidays);

/** School days from `from` to `to`, inclusive. */
export function workingDays(from: string, to: string, holidays: readonly HolidayRange[], weeklyOff = WEEKLY_OFF): string[] {
  if (to < from) return [];
  return eachDay(from, to).filter((d) => isWorkingDay(d, holidays, weeklyOff));
}

/** `date` itself when it is a school day, else the next one. */
export function nextWorkingDay(date: string, holidays: readonly HolidayRange[], weeklyOff = WEEKLY_OFF): string {
  let d = date;
  for (let i = 0; i < 400 && !isWorkingDay(d, holidays, weeklyOff); i++) d = addDays(d, 1);
  return d;
}

/** Days in a holiday's range (inclusive). */
export const holidayDays = (h: Pick<Holiday, "from" | "to">) => eachDay(h.from, h.to).length;

export interface ImpactInput {
  holiday: Pick<Holiday, "from" | "to" | "appliesTo">;
  existing: readonly HolidayRange[];
  /** Dates fees fall due (one per invoice line or student). */
  feeDueDates: readonly string[];
  examDates: readonly string[];
  eventDates: readonly { start: string; end: string }[];
  weeklyOff?: number[];
}

/** What adding `holiday` changes: school days lost, timetable days, fee due dates moved, exams and events hit. */
export function holidayImpact({ holiday, existing, feeDueDates, examDates, eventDates, weeklyOff = WEEKLY_OFF }: ImpactInput): HolidayImpact {
  const days = eachDay(holiday.from, holiday.to);
  const lost = days.filter((d) => isWorkingDay(d, existing, weeklyOff));
  const lostSet = new Set(lost);
  const after = [...existing, holiday];
  const moved = feeDueDates.filter((d) => lostSet.has(d));
  const lastDay = days[days.length - 1];
  return {
    schoolDays: lost.length,
    timetableDays: holiday.appliesTo === "staff" ? 0 : lost.length,
    feeDueDates: moved.length,
    feeMovesTo: moved.length ? nextWorkingDay(addDays(lastDay, 1), after, weeklyOff) : null,
    exams: examDates.filter((d) => lostSet.has(d)).length,
    events: eventDates.filter((e) => days.some((d) => e.start <= d && d <= e.end)).length,
  };
}

/** A due date moved past holidays and weekly offs. */
export const shiftDueDate = (date: string, holidays: readonly HolidayRange[], weeklyOff = WEEKLY_OFF) => nextWorkingDay(date, holidays, weeklyOff);
