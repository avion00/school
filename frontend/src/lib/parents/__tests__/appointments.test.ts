import { describe, expect, it } from "vitest";

import { bookingProblem, clashes, daySlots, isNoShow, noShowStats, remindersDue } from "@/lib/parents/appointments";
import type { Appointment, StaffAvailability } from "@/types/parents";

// 2025-11-26 is a Wednesday (3).
const avail: StaffAvailability = {
  staffId: "st-1", name: "Principal", role: "principal",
  weeklySlots: [{ weekday: 3, from: "10:00", to: "12:00" }],
  blockedDates: ["2025-12-03"], maxPerDay: 3, slotMinutes: 30,
};

const appt = (id: string, start: string, end: string, over: Partial<Appointment> = {}): Appointment => ({
  id, schoolId: "s", guardianId: "g", studentIds: [], withStaffId: "st-1", role: "principal", purpose: "Talk",
  mode: "in-person", start, end, status: "confirmed", source: "office", followUps: [], createdAt: "2025-11-01", ...over,
});

describe("daySlots", () => {
  it("cuts the weekly window into slots and marks booked and teaching ones", () => {
    const slots = daySlots(avail, "2025-11-26", { booked: [appt("a", "2025-11-26T10:00", "2025-11-26T10:30")], busy: [{ start: "2025-11-26T11:00", end: "2025-11-26T11:45" }] });
    expect(slots.map((s) => s.start.slice(11))).toEqual(["10:00", "10:30", "11:00", "11:30"]);
    expect(slots.map((s) => s.reason ?? "free")).toEqual(["Booked", "free", "Teaching", "Teaching"]);
  });

  it("has nothing on other weekdays and blocks leave and blocked days", () => {
    expect(daySlots(avail, "2025-11-27")).toHaveLength(0);
    expect(daySlots(avail, "2025-12-03").every((s) => s.reason === "Not available that day")).toBe(true);
    expect(daySlots(avail, "2025-11-26", { onLeave: true }).every((s) => !s.free)).toBe(true);
  });

  it("marks the whole day full at the daily limit", () => {
    const booked = ["10:00", "10:30", "11:00"].map((t, i) => appt(`a${i}`, `2025-11-26T${t}`, `2025-11-26T${t.replace(":00", ":30").replace(":30", t.endsWith(":30") ? ":59" : ":30")}`));
    expect(daySlots(avail, "2025-11-26", { booked }).find((s) => s.start.endsWith("11:30"))?.reason).toBe("Day is full");
  });
});

describe("bookingProblem", () => {
  it("accepts a free slot and explains every refusal", () => {
    expect(bookingProblem(avail, "2025-11-26T10:30", "2025-11-26T11:00")).toBeNull();
    expect(bookingProblem(avail, "2025-11-26T09:30", "2025-11-26T10:00")).toMatch(/doesn't take appointments/);
    expect(bookingProblem(avail, "2025-12-03T10:00", "2025-12-03T10:30")).toMatch(/not taking/);
    expect(bookingProblem(avail, "2025-11-26T10:00", "2025-11-26T10:30", { booked: [appt("a", "2025-11-26T10:15", "2025-11-26T10:45")] })).toMatch(/already has an appointment/);
    expect(bookingProblem(avail, "2025-11-26T10:00", "2025-11-26T10:30", { now: "2025-11-26T11:00" })).toMatch(/passed/);
  });

  it("ignores the appointment being moved", () => {
    const a = appt("a", "2025-11-26T10:00", "2025-11-26T10:30");
    expect(bookingProblem(avail, "2025-11-26T10:15", "2025-11-26T10:45", { booked: [a], ignoreId: "a" })).toBeNull();
  });
});

describe("clashes, reminders and no-shows", () => {
  it("finds overlapping appointments with the same person", () => {
    const list = [appt("a", "2025-11-26T10:00", "2025-11-26T10:30"), appt("b", "2025-11-26T10:15", "2025-11-26T10:45"), appt("c", "2025-11-26T10:15", "2025-11-26T10:45", { withStaffId: "st-2" })];
    expect(clashes(list).map(([x, y]) => `${x.id}${y.id}`)).toEqual(["ab"]);
  });

  it("lists confirmed appointments in the next day for reminders", () => {
    const list = [appt("a", "2025-11-27T09:00", "2025-11-27T09:30"), appt("b", "2025-11-28T09:00", "2025-11-28T09:30"), appt("c", "2025-11-27T09:00", "2025-11-27T09:30", { status: "requested" })];
    expect(remindersDue(list, "2025-11-26T10:00").map((a) => a.id)).toEqual(["a"]);
  });

  it("calls a no-show after the grace time and counts them per month", () => {
    const a = appt("a", "2025-11-26T10:00", "2025-11-26T10:30");
    expect(isNoShow(a, "2025-11-26T10:10")).toBe(false);
    expect(isNoShow(a, "2025-11-26T10:20")).toBe(true);
    const list = [appt("x", "2025-11-03T10:00", "x", { status: "no-show" }), appt("y", "2025-11-04T10:00", "y", { status: "completed" }), appt("z", "2025-10-04T10:00", "z", { status: "no-show" })];
    expect(noShowStats(list, "2025-11")).toEqual({ noShows: 1, rate: 50 });
  });
});
