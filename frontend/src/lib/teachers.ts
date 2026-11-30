/**
 * Static reference data for the Teacher module (departments, bell schedule,
 * weekdays). Shared by the UI, services and mocks; contains no mock data.
 */
import { formatTime } from "@/lib/format";
import { classSlots, REGULAR_SCHEDULE } from "@/lib/timetable/bellDefaults";
import { DAY_LONG, DAY_SHORT, schoolDayOf } from "@/lib/timetable/week";
import type { Department, DepartmentId, Period, Slot, Weekday } from "@/types/teacher";

export const DEPARTMENTS: Department[] = [
  { id: "science", name: "Science", short: "Science" },
  { id: "mathematics", name: "Mathematics", short: "Mathematics" },
  { id: "english", name: "English", short: "English" },
  { id: "nepali", name: "Nepali", short: "Nepali" },
  { id: "social", name: "Social Studies", short: "Social" },
  { id: "computer", name: "Computer", short: "Computer" },
  { id: "others", name: "Others", short: "Others" },
];

const DEPARTMENT_BY_ID = new Map(DEPARTMENTS.map((d) => [d.id, d]));

export function departmentName(id: DepartmentId, { short = false } = {}): string {
  const dep = DEPARTMENT_BY_ID.get(id);
  return dep ? (short ? dep.short : dep.name) : id;
}

/** Display subjects per department (form choices, filters). */
export const DEPARTMENT_SUBJECTS: Record<DepartmentId, string[]> = {
  science: ["Physics", "Chemistry", "Biology", "Science"],
  mathematics: ["Math", "Algebra", "Statistics", "Geometry"],
  english: ["English", "Literature", "Grammar"],
  nepali: ["Nepali", "Literature"],
  social: ["History", "Civics", "Geography"],
  computer: ["Programming", "IT", "Computer"],
  others: ["Health & PE", "Art", "Music", "Moral Education"],
};

export const ALL_SUBJECTS = Array.from(new Set(Object.values(DEPARTMENT_SUBJECTS).flat())).sort();

/**
 * Default bell periods (Regular Day, from lib/timetable/bellDefaults). Live
 * views read the active bell schedule through the timetable service; this
 * static list is only for seeds and labels.
 */
export const PERIODS: Period[] = classSlots(REGULAR_SCHEDULE).map((s, i) => ({ number: i + 1, start: s.start, end: s.end }));

export const PERIODS_PER_DAY = PERIODS.length;

/** School days: Sunday to Friday (Saturday is the weekly holiday). */
export const WEEKDAYS = DAY_SHORT;
export const WEEKDAY_NAMES = DAY_LONG;

/** Max periods a teacher should carry per week. */
export const DEFAULT_MAX_PERIODS = 30;

/** Sun=0 … Fri=5; Saturday → null (holiday). */
export function weekdayOf(date: Date): Weekday | null {
  return schoolDayOf(date);
}

export const slotKey = (slot: Slot) => `${slot.day}-${slot.period}`;

export function slotLabel(slot: Slot): string {
  return `period ${slot.period} on ${WEEKDAY_NAMES[slot.day]}`;
}

/** "08:00" → "8:00 AM" */
export const formatClock = (hhmm: string): string => formatTime(hhmm);

/** "Mr. Bikash Rai" */
export const withTitle = (t: { title: string; fullName: string }) => `${t.title} ${t.fullName}`;
