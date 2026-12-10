/**
 * Appointment rules: free slots from a staff member's weekly hours (minus
 * timetable periods, leave and blocked days), booking checks, clashes,
 * reminders and no-shows. Times are local ISO ("2025-11-26T10:30").
 */
import type { Appointment, StaffAvailability } from "@/types/parents";

export interface Busy {
  start: string;
  end: string;
}

export interface Slot {
  start: string;
  end: string;
  free: boolean;
  /** Why a slot can't be booked. */
  reason?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const fromMinutes = (n: number) => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
export const timeOf = (iso: string) => iso.slice(11, 16);
export const dateOf = (iso: string) => iso.slice(0, 10);
export const weekdayOf = (date: string) => new Date(`${date}T12:00:00`).getDay();
export const overlaps = (a: Busy, b: Busy) => a.start < b.end && b.start < a.end;

/** Appointments that still hold a slot. */
export const holdsSlot = (a: Appointment) => a.status === "requested" || a.status === "confirmed" || a.status === "checked-in";

export interface DayContext {
  /** Lessons and other fixed duties that day. */
  busy?: Busy[];
  /** On leave all day. */
  onLeave?: boolean;
  /** Appointments already booked (any staff; filtered here). */
  booked?: Appointment[];
  /** Slots before this moment can't be booked. */
  now?: string;
}

/** Every slot of one day for one staff member, each marked free or not (with the reason). */
export function daySlots(avail: StaffAvailability, date: string, ctx: DayContext = {}): Slot[] {
  const windows = avail.weeklySlots.filter((w) => w.weekday === weekdayOf(date));
  const mine = (ctx.booked ?? []).filter((a) => a.withStaffId === avail.staffId && holdsSlot(a) && dateOf(a.start) === date);
  const full = mine.length >= avail.maxPerDay;
  const slots: Slot[] = [];
  for (const w of windows) {
    for (let t = toMinutes(w.from); t + avail.slotMinutes <= toMinutes(w.to); t += avail.slotMinutes) {
      const slot = { start: `${date}T${fromMinutes(t)}`, end: `${date}T${fromMinutes(t + avail.slotMinutes)}` };
      const reason = ctx.onLeave
        ? "On leave"
        : avail.blockedDates.includes(date)
          ? "Not available that day"
          : ctx.now && slot.start < ctx.now
            ? "Already past"
            : mine.some((a) => overlaps(a, slot))
              ? "Booked"
              : (ctx.busy ?? []).some((b) => overlaps(b, slot))
                ? "Teaching"
                : full
                  ? "Day is full"
                  : undefined;
      slots.push({ ...slot, free: !reason, ...(reason ? { reason } : {}) });
    }
  }
  return slots;
}

/** Why a booking (or a reschedule) can't go ahead; null when it can. */
export function bookingProblem(avail: StaffAvailability, start: string, end: string, ctx: DayContext & { ignoreId?: string } = {}): string | null {
  if (end <= start) return "The meeting must end after it starts.";
  if (dateOf(start) !== dateOf(end)) return "A meeting can't run past midnight.";
  const date = dateOf(start);
  if (ctx.now && start < ctx.now) return "That time has already passed.";
  if (ctx.onLeave) return `${avail.name} is on leave that day.`;
  if (avail.blockedDates.includes(date)) return `${avail.name} is not taking appointments that day.`;
  const inWindow = avail.weeklySlots.some((w) => w.weekday === weekdayOf(date) && toMinutes(w.from) <= toMinutes(timeOf(start)) && toMinutes(timeOf(end)) <= toMinutes(w.to));
  if (!inWindow) return `${avail.name} doesn't take appointments at that time.`;
  if ((ctx.busy ?? []).some((b) => overlaps(b, { start, end }))) return `${avail.name} is teaching then.`;
  const others = (ctx.booked ?? []).filter((a) => a.id !== ctx.ignoreId && a.withStaffId === avail.staffId && holdsSlot(a));
  if (others.some((a) => overlaps(a, { start, end }))) return `${avail.name} already has an appointment then.`;
  if (others.filter((a) => dateOf(a.start) === date).length >= avail.maxPerDay) return `${avail.name} already has ${avail.maxPerDay} appointments that day.`;
  return null;
}

/** Pairs of appointments with the same person that overlap. */
export function clashes(list: Appointment[]): [Appointment, Appointment][] {
  const live = list.filter(holdsSlot).sort((a, b) => a.start.localeCompare(b.start));
  const out: [Appointment, Appointment][] = [];
  for (let i = 0; i < live.length; i++)
    for (let j = i + 1; j < live.length && live[j].start < live[i].end; j++)
      if (live[i].withStaffId && live[i].withStaffId === live[j].withStaffId) out.push([live[i], live[j]]);
  return out;
}

const addHours = (iso: string, h: number) => {
  const d = new Date(`${iso}:00`);
  d.setMinutes(d.getMinutes() + h * 60);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Confirmed appointments starting within the next `hours` (reminders to send). */
export function remindersDue(list: Appointment[], now: string, hours = 24): Appointment[] {
  const until = addHours(now, hours);
  return list.filter((a) => a.status === "confirmed" && a.start > now && a.start <= until);
}

/** A confirmed appointment nobody checked in to, `graceMinutes` after it started. */
export const isNoShow = (a: Appointment, now: string, graceMinutes = 15) => a.status === "confirmed" && addHours(a.start, graceMinutes / 60) < now;

/** No-shows in a month ("2025-11"), and the share of finished appointments they are. */
export function noShowStats(list: Appointment[], month: string) {
  const done = list.filter((a) => a.start.startsWith(month) && (a.status === "completed" || a.status === "no-show"));
  const noShows = done.filter((a) => a.status === "no-show").length;
  return { noShows, rate: done.length ? Math.round((noShows / done.length) * 100) : 0 };
}
