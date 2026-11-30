/**
 * Holidays: the one source for timetable special days, attendance working
 * days, fee due-date shifting and exam date checks. Seeded for 2025–26; other
 * years are projected by whole years (mock approximation) so modules on the
 * live clock still see a holiday calendar.
 */
import { scopedService } from "@/services/tenantClient";
import { bsMonthsOf, bsRangeLabel, bsYearOf } from "@/lib/communication/bs";
import { holidayDays, holidayImpact, isWorkingDay, nextWorkingDay, workingDays } from "@/lib/communication/holidays";
import { addDays, daysBetween, eachDay, weekdayOf } from "@/lib/communication/time";
import { activeYears, currentYear, followingYear } from "@/lib/settings/academicYear";
import { audienceOf, commToday, db, nextId, send, touch } from "@/services/commStore";
import { derived as financeDerived } from "@/services/financeStore";
import { mockRequest, QUICK_DELAY, ServiceError } from "@/services/source";
import type { Closure, ClosureReason, Holiday, HolidayImpact, HolidayType } from "@/types/communication";
import { smsSignature } from "@/services/branding";
import { formatDate } from "@/lib/format";

const req = <T,>(build: () => T, empty: T) => mockRequest(build, empty, QUICK_DELAY);

/** An academic year by name ("2025–26"). */
export type AcademicYear = string;
/** Its dates, from Settings › Academic Year (or the year after the current one). */
export function yearRange(name: AcademicYear): { from: string; to: string } {
  const years = activeYears();
  const current = currentYear(years);
  const upcoming = current ? followingYear(current) : null;
  const year = years.find((y) => y.name === name) ?? (upcoming?.name === name ? upcoming : current);
  return { from: year?.start ?? `${name.slice(0, 4)}-04-01`, to: year?.end ?? `${Number(name.slice(0, 4)) + 1}-03-31` };
}

const shiftYears = (iso: string, years: number) => `${Number(iso.slice(0, 4)) + years}${iso.slice(4)}`;

/** Holidays overlapping a range; years outside the seed reuse the 2025–26 calendar shifted by whole years. */
export function holidaysInRange(from: string, to: string): Holiday[] {
  const base = db().holidays;
  const out: Holiday[] = [];
  const fromYear = Number(from.slice(0, 4));
  const toYear = Number(to.slice(0, 4));
  for (let shift = fromYear - 2026; shift <= toYear - 2025; shift++) {
    for (const h of base) {
      const f = shift ? shiftYears(h.from, shift) : h.from;
      const t = shift ? shiftYears(h.to, shift) : h.to;
      if (t < from || f > to) continue;
      out.push(shift ? { ...h, id: `${h.id}@${shift}`, from: f, to: t, bsLabel: bsRangeLabel(f, t) || h.bsLabel } : h);
    }
  }
  return out.sort((a, b) => a.from.localeCompare(b.from));
}

/** Sync helpers for other modules. */
export function holidayOnDate(date: string) {
  return holidaysInRange(date, date).find((h) => h.appliesTo !== "staff") ?? null;
}
export function isSchoolDay(date: string) {
  return isWorkingDay(date, holidaysInRange(date, date));
}
export function nextSchoolDay(date: string) {
  return nextWorkingDay(date, holidaysInRange(date, addDays(date, 60)));
}
export function schoolDaysBetween(from: string, to: string) {
  return workingDays(from, to, holidaysInRange(from, to));
}

export interface HolidayRow extends Holiday {
  days: number;
}

function list(year: AcademicYear): HolidayRow[] {
  const { from, to } = yearRange(year);
  return holidaysInRange(from, to).map((h) => ({ ...h, days: holidayDays(h) }));
}

export interface HolidayKpis {
  totalDays: number;
  /** School days so far this year, of the year's total. */
  workingDays: number;
  totalWorkingDays: number;
  workingDelta: number;
  next: { name: string; date: string; daysLeft: number } | null;
  closures: number;
}

function kpis(year: AcademicYear): HolidayKpis {
  const { from, to } = yearRange(year);
  const hs = holidaysInRange(from, to);
  const days = new Set<string>();
  for (const h of hs) for (const d of eachDay(h.from, h.to)) if (d >= from && d <= to && weekdayOf(d) !== 6) days.add(d);
  const today = commToday();
  const total = workingDays(from, to, hs).length;
  const done = workingDays(from, today < to ? today : to, hs).length;
  const next = hs.find((h) => h.from > today && h.type !== "closure");
  return {
    totalDays: days.size,
    workingDays: done,
    totalWorkingDays: total,
    // Last year's calendar had two fewer school days (records before 2082 are not in the system).
    workingDelta: 2,
    next: next ? { name: next.name, date: next.from, daysLeft: daysBetween(today, next.from) } : null,
    closures: hs.filter((h) => h.type === "closure").length,
  };
}

export type DayKind = "school" | "weekend" | "holiday" | "break" | "closure" | "exam" | "event";

/** The year view: 12 BS months, each with its days' kinds. */
function yearView(year: AcademicYear) {
  const { from } = yearRange(year);
  const s = db();
  const bs = bsYearOf(from);
  const hs = holidaysInRange(yearRange(year).from, yearRange(year).to);
  const today = commToday();
  return bsMonthsOf(bs).map((m) => ({
    name: m.name,
    start: m.start,
    current: m.start <= today && today <= m.end,
    days: eachDay(m.start, m.end).map((date) => {
      const h = hs.find((x) => x.from <= date && date <= x.to);
      const ev = s.events.find((e) => e.start <= date && date <= e.end);
      let kind: DayKind = weekdayOf(date) === 6 ? "weekend" : "school";
      if (ev && kind === "school") kind = ev.category === "exams" ? "exam" : "event";
      if (h) kind = h.type === "school-break" ? "break" : h.type === "closure" ? "closure" : "holiday";
      return { date, kind, label: h?.name ?? ev?.title ?? null };
    }),
  }));
}

/* ── Impact ───────────────────────────────────────────────────────────── */

export interface HolidayInput {
  name: string;
  type: HolidayType;
  from: string;
  to: string;
  appliesTo: Holiday["appliesTo"];
}

function examDates(): string[] {
  return db().events.filter((e) => e.category === "exams").flatMap((e) => eachDay(e.start, e.end));
}

function impact(input: Pick<Holiday, "from" | "to" | "appliesTo">, ignoreId?: string): HolidayImpact {
  const s = db();
  const existing = holidaysInRange(addDays(input.from, -30), addDays(input.to, 120)).filter((h) => h.id !== ignoreId);
  return holidayImpact({
    holiday: input,
    existing,
    feeDueDates: financeDerived().open.map((l) => l.dueDate),
    examDates: examDates(),
    eventDates: s.events.filter((e) => e.category !== "exams" && e.category !== "holiday"),
  });
}

/** What "What updates automatically" shows: the year's holidays applied to each module. */
function autoEffects(year: AcademicYear) {
  const { from, to } = yearRange(year);
  const hs = holidaysInRange(from, to);
  const dues = financeDerived().open.map((l) => l.dueDate);
  const moved = dues.filter((d) => !isWorkingDay(d, hs)).length;
  const exams = examDates().filter((d) => !isWorkingDay(d, hs)).length;
  const upcoming = hs.filter((h) => h.from > commToday() && daysBetween(commToday(), h.from) <= 30).length;
  return {
    timetableDays: hs.reduce((a, h) => a + workingDays(h.from, h.to, []).length, 0),
    attendanceDays: hs.reduce((a, h) => a + workingDays(h.from, h.to, []).length, 0),
    feeDatesMoved: moved,
    examClashes: exams,
    notifyUpcoming: upcoming,
  };
}

/* ── Writes ───────────────────────────────────────────────────────────── */

function validate(input: HolidayInput) {
  if (!input.name.trim()) throw new ServiceError("Give the holiday a name.");
  if (!input.from || !input.to) throw new ServiceError("Choose the dates.");
  if (input.to < input.from) throw new ServiceError("The end date is before the start date.");
}

function notifyHoliday(h: Holiday) {
  send({ kind: "notice", source: "calendar", trigger: "Holiday added", automationId: "auto-holiday", audience: audienceOf([{ kind: "role", role: "parents" }, { kind: "role", role: "students" }, { kind: "role", role: "teachers" }], "Everyone"), channels: ["app"], content: { title: `Holiday: ${h.name}`, body: `School is closed for ${h.name} (${h.bsLabel}). Classes resume on ${nextSchoolDay(addDays(h.to, 1))}.` } });
  h.notified = true;
}

function add(input: HolidayInput, notify: boolean): Holiday {
  validate(input);
  const h: Holiday = { id: nextId("hol"), name: input.name.trim(), type: input.type, from: input.from, to: input.to, bsLabel: bsRangeLabel(input.from, input.to), appliesTo: input.appliesTo, notified: false };
  db().holidays.push(h);
  db().holidays.sort((a, b) => a.from.localeCompare(b.from));
  if (notify) notifyHoliday(h);
  touch();
  return h;
}

function update(id: string, input: HolidayInput, notify: boolean) {
  validate(input);
  const h = db().holidays.find((x) => x.id === id);
  if (!h) throw new ServiceError("That holiday no longer exists.");
  Object.assign(h, { name: input.name.trim(), type: input.type, from: input.from, to: input.to, appliesTo: input.appliesTo, bsLabel: bsRangeLabel(input.from, input.to) });
  if (notify) notifyHoliday(h);
  touch();
}

const REASON_LABEL: Record<ClosureReason, string> = { weather: "heavy rain", strike: "a strike", emergency: "an emergency", other: "unforeseen reasons" };

function closeSchool(c: Closure): { holidayId: string; recipients: number } {
  if (!c.date) throw new ServiceError("Choose the date.");
  if (db().holidays.some((h) => h.from <= c.date && c.date <= h.to)) throw new ServiceError("School is already closed on that day.");
  const h: Holiday = { id: nextId("hol"), name: `Closed: ${REASON_LABEL[c.reason]}`, type: "closure", from: c.date, to: c.date, bsLabel: bsRangeLabel(c.date, c.date), appliesTo: "all", notified: c.sendAlert, closureReason: c.reason };
  db().holidays.push(h);
  db().holidays.sort((a, b) => a.from.localeCompare(b.from));
  db().closures.push(c);
  let recipients = 0;
  if (c.sendAlert) {
    const text = `Due to ${REASON_LABEL[c.reason]}, school will remain closed on ${formatDate(c.date)}. Stay safe. ${smsSignature()}`;
    const m = send({ kind: "alert", source: "communication", trigger: "Unplanned closure", audience: audienceOf([{ kind: "role", role: "parents" }, { kind: "role", role: "teachers" }], "All parents & teachers"), channels: ["sms", "voice", "app"], content: { title: "School closed", body: text, sms: text }, emergency: true, respectQuietHours: false });
    recipients = m.recipientCount;
  }
  touch();
  return { holidayId: h.id, recipients };
}

/* ── Import (government list) ─────────────────────────────────────────── */

export interface ImportRow {
  row: number;
  name: string;
  from: string;
  to: string;
  type: HolidayType;
  problem: string | null;
  duplicate: boolean;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Validates parsed rows (name, date / from, to, type) before anything is saved. */
export function previewImport(rows: Record<string, string>[]): ImportRow[] {
  const existing = db().holidays;
  return rows.map((r, i) => {
    const get = (...keys: string[]) => keys.map((k) => Object.entries(r).find(([h]) => h.trim().toLowerCase() === k)?.[1]?.toString().trim() ?? "").find(Boolean) ?? "";
    const name = get("name", "holiday", "title");
    const from = get("date", "from", "start", "start date");
    const to = get("to", "end", "end date") || from;
    const rawType = get("type", "category").toLowerCase();
    const type: HolidayType = rawType.includes("fest") ? "festival" : rawType.includes("break") ? "school-break" : "public";
    let problem: string | null = null;
    if (!name) problem = "Missing name";
    else if (!ISO.test(from) || !ISO.test(to)) problem = "Dates must be YYYY-MM-DD";
    else if (to < from) problem = "End is before start";
    const duplicate = !problem && existing.some((h) => h.from === from && h.name.toLowerCase() === name.toLowerCase());
    return { row: i + 2, name, from, to, type, problem, duplicate };
  });
}

function commitImport(rows: ImportRow[]): number {
  const ok = rows.filter((r) => !r.problem && !r.duplicate);
  for (const r of ok) db().holidays.push({ id: nextId("hol"), name: r.name, type: r.type, from: r.from, to: r.to, bsLabel: bsRangeLabel(r.from, r.to), appliesTo: "all", notified: false });
  db().holidays.sort((a, b) => a.from.localeCompare(b.from));
  touch();
  return ok.length;
}

export const holidayService = scopedService({
  list: (year: AcademicYear) => req(() => list(year), []),
  kpis: (year: AcademicYear) => req(() => kpis(year), null),
  yearView: (year: AcademicYear) => req(() => yearView(year), []),
  autoEffects: (year: AcademicYear) => req(() => autoEffects(year), null),
  /** Sync: the impact preview updates as the dialog changes. */
  impact,
  add: (input: HolidayInput, notify: boolean) => req(() => add(input, notify), null),
  update: (id: string, input: HolidayInput, notify: boolean) => req(() => update(id, input, notify), undefined),
  remove: (id: string) =>
    req(() => {
      db().holidays = db().holidays.filter((h) => h.id !== id);
      touch();
    }, undefined),
  notify: (id: string) =>
    req(() => {
      const h = db().holidays.find((x) => x.id === id);
      if (!h) throw new ServiceError("That holiday no longer exists.");
      notifyHoliday(h);
      touch();
    }, undefined),
  closeSchool: (c: Closure) => req(() => closeSchool(c), { holidayId: "", recipients: 0 }),
  commitImport: (rows: ImportRow[]) => req(() => commitImport(rows), 0),
});
