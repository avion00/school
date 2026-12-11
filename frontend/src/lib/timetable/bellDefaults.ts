/**
 * Default bell schedules (reference configuration, like DEPARTMENTS in
 * lib/teachers.ts). The store starts from these; the Bell Schedule page edits
 * copies. Class slots keep stable ids p1…p8 so lessons survive time changes;
 * other schedules map lessons by slot order.
 */
import type { BellSchedule, Slot, SlotType } from "@/types/timetable";

const slot = (order: number, id: string, name: string, start: string, end: string, type: SlotType): Slot => ({ id, name, start, end, type, order });

export const REGULAR_SCHEDULE: BellSchedule = {
  id: "bell-regular",
  name: "Regular Day",
  type: "regular",
  appliesToDays: [0, 1, 2, 3, 4],
  slots: [
    slot(1, "assembly", "Assembly", "09:00", "09:15", "assembly"),
    slot(2, "p1", "Period 1", "09:15", "10:00", "class"),
    slot(3, "p2", "Period 2", "10:00", "10:45", "class"),
    slot(4, "break", "Short Break", "10:45", "11:00", "break"),
    slot(5, "p3", "Period 3", "11:00", "11:45", "class"),
    slot(6, "p4", "Period 4", "11:45", "12:30", "class"),
    slot(7, "lunch", "Lunch", "12:30", "13:00", "lunch"),
    slot(8, "p5", "Period 5", "13:00", "13:45", "class"),
    slot(9, "p6", "Period 6", "13:45", "14:30", "class"),
    slot(10, "p7", "Period 7", "14:30", "15:15", "class"),
    slot(11, "p8", "Period 8", "15:15", "15:45", "class"),
  ],
};

export const FRIDAY_SCHEDULE: BellSchedule = {
  id: "bell-friday",
  name: "Friday (short)",
  type: "short",
  appliesToDays: [5],
  slots: [
    slot(1, "assembly", "Assembly", "09:00", "09:15", "assembly"),
    slot(2, "p1", "Period 1", "09:15", "09:55", "class"),
    slot(3, "p2", "Period 2", "09:55", "10:35", "class"),
    slot(4, "break", "Short Break", "10:35", "10:50", "break"),
    slot(5, "p3", "Period 3", "10:50", "11:30", "class"),
    slot(6, "p4", "Period 4", "11:30", "12:10", "class"),
    slot(7, "lunch", "Lunch", "12:10", "12:40", "lunch"),
    slot(8, "p5", "Period 5", "12:40", "13:20", "class"),
    slot(9, "p6", "Period 6", "13:20", "14:00", "class"),
  ],
};

export const EXAM_SCHEDULE: BellSchedule = {
  id: "bell-exam",
  name: "Exam Day",
  type: "exam",
  appliesToDays: [],
  // Exam days (applied automatically from a published exam routine): report at 9:30, write 10:00–1:00.
  slots: [
    slot(1, "report", "Report", "09:30", "10:00", "assembly"),
    slot(2, "p1", "Exam", "10:00", "13:00", "class"),
  ],
};

export const EVENT_SCHEDULE: BellSchedule = {
  id: "bell-event",
  name: "Event Day",
  type: "event",
  appliesToDays: [],
  slots: REGULAR_SCHEDULE.slots.map((s) => ({ ...s })),
};

/**
 * Winter timing (Mangsir–Magh, roughly mid-Nov to mid-Feb): starts at 10:00
 * with 40-minute periods, Sun–Thu. The seed sets the date range for the
 * current winter (see `winterRange`).
 */
export const WINTER_SCHEDULE: BellSchedule = {
  id: "bell-winter",
  name: "Winter Timing",
  type: "seasonal",
  appliesToDays: [0, 1, 2, 3, 4],
  slots: [
    slot(1, "assembly", "Assembly", "10:00", "10:10", "assembly"),
    slot(2, "p1", "Period 1", "10:10", "10:50", "class"),
    slot(3, "p2", "Period 2", "10:50", "11:30", "class"),
    slot(4, "break", "Short Break", "11:30", "11:40", "break"),
    slot(5, "p3", "Period 3", "11:40", "12:20", "class"),
    slot(6, "p4", "Period 4", "12:20", "13:00", "class"),
    slot(7, "lunch", "Lunch", "13:00", "13:25", "lunch"),
    slot(8, "p5", "Period 5", "13:25", "14:05", "class"),
    slot(9, "p6", "Period 6", "14:05", "14:45", "class"),
    slot(10, "p7", "Period 7", "14:45", "15:25", "class"),
    slot(11, "p8", "Period 8", "15:25", "16:05", "class"),
  ],
};

/** The winter around a date: 16 Nov (≈ 1 Mangsir) to 12 Feb (≈ end of Magh). */
export function winterRange(now: Date): { from: string; to: string } {
  const y = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  return { from: `${y}-11-16`, to: `${y + 1}-02-12` };
}

export const DEFAULT_SCHEDULES: BellSchedule[] = [REGULAR_SCHEDULE, FRIDAY_SCHEDULE, EXAM_SCHEDULE, EVENT_SCHEDULE];

/** Class slots of a schedule, in order. */
export const classSlots = (s: Pick<BellSchedule, "slots">) => s.slots.filter((x) => x.type === "class").sort((a, b) => a.order - b.order);

/** Staff are expected before the first bell of a regular day. */
export const STAFF_DAY_START = REGULAR_SCHEDULE.slots[0].start;
