/**
 * School calendar: events (with RSVP, consent, reminders, checklist and
 * schedule) plus the holidays from the holiday store, in one list. Feeds the
 * Dashboard's upcoming events, timetable event days and the hub.
 */
import { captureSchool } from "@/lib/tenancy/context";
import { scopedService } from "@/services/tenantClient";
import { seedProfile } from "@/mocks/schools";
import { bsDayLabel } from "@/lib/communication/bs";
import { buildIcs } from "@/lib/communication/ics";
import { addDays, daysBetween } from "@/lib/communication/time";
import { audienceOf, commNow, commToday, db, dir, liveRecipients, nextId, send, touch, directory } from "@/services/commStore";
import { holidaysInRange, isSchoolDay } from "@/services/holidayService";
import { mockRequest, QUICK_DELAY, ServiceError } from "@/services/source";
import type { AudienceRule, CalendarEvent, EventCategory, Holiday } from "@/types/communication";
import { schoolName } from "@/services/branding";
import { emitNotification } from "@/services/notify";
import { resolveAudience } from "@/lib/communication/audience";
import { formatDate } from "@/lib/format";

const req = <T,>(build: () => T, empty: T) => mockRequest(build, empty, QUICK_DELAY);

export { bsDayLabel };

export interface CalendarItem {
  id: string;
  title: string;
  category: EventCategory;
  start: string;
  end: string;
  startTime: string | null;
  endTime: string | null;
  location: string;
  audienceLabel: string;
  audienceRoles: string[];
  holidayId: string | null;
  holidayType: Holiday["type"] | null;
  rsvpGoing: number | null;
  expected: number | null;
}

const rolesOf = (rules: AudienceRule[]) => [...new Set(rules.map((r) => ("role" in r ? r.role : r.kind === "department" ? "teachers" : "parents")))];

/** PTM-style RSVPs come from the linked notice's "acted" recipients. */
function rsvpOf(e: CalendarEvent) {
  if (!e.rsvp) return null;
  if (e.rsvp.going || e.rsvp.notGoing) return e.rsvp;
  const notice = db().notices.find((n) => n.eventId === e.id && n.rsvp && n.messageId);
  const m = notice ? db().messages.find((x) => x.id === notice.messageId) : null;
  if (!m) return e.rsvp;
  const people = new Map<string, string>();
  for (const r of liveRecipients(m)) if (people.get(r.contactId) !== "acted") people.set(r.contactId, r.state);
  const going = [...people.values()].filter((s) => s === "acted").length;
  const notGoing = Math.round(people.size * 0.04);
  return { enabled: true, going, notGoing, noReply: Math.max(0, people.size - going - notGoing) };
}

function toItem(e: CalendarEvent): CalendarItem {
  return {
    id: e.id,
    title: e.title,
    category: e.category,
    start: e.start,
    end: e.end,
    startTime: e.startTime,
    endTime: e.endTime,
    location: e.location,
    audienceLabel: e.audience.label,
    audienceRoles: rolesOf(e.audience.rules),
    holidayId: null,
    holidayType: null,
    rsvpGoing: rsvpOf(e)?.going ?? null,
    expected: e.expected ?? null,
  };
}

const holidayItem = (h: Holiday): CalendarItem => ({
  id: `hol:${h.id}`,
  title: h.name,
  category: "holiday",
  start: h.from,
  end: h.to,
  startTime: null,
  endTime: null,
  location: "",
  audienceLabel: h.appliesTo === "all" ? "All" : h.appliesTo === "staff" ? "Staff" : "Students",
  audienceRoles: ["parents", "students", "teachers"],
  holidayId: h.id,
  holidayType: h.type,
  rsvpGoing: null,
  expected: null,
});

export interface CalendarQuery {
  from: string;
  to: string;
  categories?: EventCategory[];
  audience?: "all" | "parents" | "teachers" | "students";
}

/** Events and holidays overlapping a range (sync; other modules use it too). */
export function calendarItems(q: CalendarQuery): CalendarItem[] {
  const events = db().events.filter((e) => e.end >= q.from && e.start <= q.to).map(toItem);
  const holidays = holidaysInRange(q.from, q.to).map(holidayItem);
  return [...events, ...holidays]
    .filter((i) => !q.categories || q.categories.includes(i.category))
    .filter((i) => !q.audience || q.audience === "all" || i.audienceRoles.includes(q.audience))
    .sort((a, b) => a.start.localeCompare(b.start) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
}

/** Next events from today (holidays included), soonest first. */
export function upcomingItems(n = 5, from = commToday()): CalendarItem[] {
  return calendarItems({ from, to: addDays(from, 120) }).filter((i) => i.end >= from && !(i.holidayType === "public" && i.start < from)).slice(0, n);
}

/**
 * Days events change the bell schedule (timetable integration). The calendar is
 * seeded for 2025–26; other ranges see it shifted by whole 52-week periods so
 * events keep their weekday (mock approximation for modules on the live clock).
 * Exam days are left out: the exam store owns them.
 */
export function calendarEventDays(from: string, to: string) {
  const out: { id: string; title: string; start: string; end: string; location: string; scheduleId: string; slotIds: string[]; grades: number[]; projected: boolean }[] = [];
  const span = Math.ceil(Math.abs(daysBetween("2025-12-01", from)) / 364) + Math.ceil(Math.abs(daysBetween("2025-12-01", to)) / 364) + 1;
  for (let k = -span; k <= span; k++) {
    for (const e of db().events) {
      const t = e.effects.timetable;
      if (!t || t.scheduleId === "bell-exam") continue;
      const start = addDays(e.start, k * 364);
      const end = addDays(e.end, k * 364);
      if (end < from || start > to) continue;
      out.push({ id: e.id, title: e.title, start, end, location: e.location, scheduleId: t.scheduleId, slotIds: t.slotIds, grades: t.grades, projected: k !== 0 });
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/** Changes whenever the communication store does (the timetable re-reads event days). */
export function calendarVersion() {
  return db().version;
}

export interface EventDetails extends CalendarEvent {
  daysLeft: number;
  status: "upcoming" | "today" | "past";
  bsLabel: string;
  responded: number;
}

function details(id: string): EventDetails {
  const e = db().events.find((x) => x.id === id);
  if (!e) throw new ServiceError("That event no longer exists.");
  const today = commToday();
  const rsvp = rsvpOf(e);
  return {
    ...e,
    rsvp,
    daysLeft: Math.max(0, daysBetween(today, e.start)),
    status: e.end < today ? "past" : e.start <= today ? "today" : "upcoming",
    bsLabel: bsDayLabel(e.start),
    responded: rsvp ? rsvp.going + rsvp.notGoing : 0,
  };
}

export interface EventInput {
  title: string;
  category: EventCategory;
  start: string;
  end: string;
  startTime: string | null;
  endTime: string | null;
  location: string;
  description: string;
  rules: AudienceRule[];
  audienceLabel?: string;
  rsvp: boolean;
  consent: boolean;
  notify: boolean;
}

function validate(i: EventInput) {
  if (!i.title.trim()) throw new ServiceError("Give the event a title.");
  if (!i.start) throw new ServiceError("Choose a date.");
  if (i.end < i.start) throw new ServiceError("The end date is before the start date.");
  if (!i.rules.length) throw new ServiceError("Choose who the event is for.");
}

function create(i: EventInput): CalendarEvent {
  validate(i);
  const e: CalendarEvent = {
    id: nextId("ev"),
    title: i.title.trim(),
    category: i.category,
    start: i.start,
    end: i.end || i.start,
    startTime: i.startTime,
    endTime: i.endTime,
    location: i.location,
    description: i.description,
    audience: audienceOf(i.rules, i.audienceLabel),
    organiserId: null,
    organiserName: seedProfile().principal.name,
    rsvp: i.rsvp ? { enabled: true, going: 0, notGoing: 0, noReply: 0 } : null,
    consent: i.consent ? { required: true, signed: 0, total: 0, byGroup: [] } : null,
    reminders: [],
    checklist: [],
    volunteers: { count: 0, names: [] },
    schedule: [],
    effects: {},
    holidayId: null,
  };
  db().events.push(e);
  if (i.notify) announce(e);
  touch();
  return e;
}

function update(id: string, i: EventInput) {
  validate(i);
  const e = db().events.find((x) => x.id === id);
  if (!e) throw new ServiceError("That event no longer exists.");
  Object.assign(e, {
    title: i.title.trim(), category: i.category, start: i.start, end: i.end || i.start, startTime: i.startTime, endTime: i.endTime,
    location: i.location, description: i.description, audience: audienceOf(i.rules, i.audienceLabel),
    rsvp: i.rsvp ? (e.rsvp ?? { enabled: true, going: 0, notGoing: 0, noReply: 0 }) : null,
    consent: i.consent ? (e.consent ?? { required: true, signed: 0, total: 0, byGroup: [] }) : null,
  });
  if (i.notify) announce(e, true);
  touch();
}

function announce(e: CalendarEvent, changed = false) {
  const when = `${e.start}${e.startTime ? ` at ${e.startTime}` : ""}`;
  send({ kind: "notice", source: "calendar", trigger: changed ? "Event changed" : "Event created", audience: e.audience, channels: ["app"], content: { title: changed ? `Updated: ${e.title}` : e.title, body: `${e.title} on ${when}${e.location ? `, ${e.location}` : ""}. ${e.description}` } });
}

function remind(id: string, onlyNonResponders: boolean) {
  const e = db().events.find((x) => x.id === id);
  if (!e) throw new ServiceError("That event no longer exists.");
  const rsvp = rsvpOf(e);
  const label = onlyNonResponders ? `${rsvp?.noReply ?? 0} who haven't replied` : e.audience.label;
  const m = send({ kind: "reminder", source: "calendar", trigger: onlyNonResponders ? "RSVP reminder" : "Event reminder", audience: { ...e.audience, label }, channels: ["app", "sms"], content: { title: `Reminder: ${e.title}`, body: `Reminder: ${e.title} on ${e.start}${e.startTime ? ` at ${e.startTime}` : ""}. ${onlyNonResponders ? "Please RSVP in the app." : ""}`.trim() } });
  e.reminders.push({ id: nextId("rm"), label: onlyNonResponders ? "RSVP reminder" : "Reminder", at: commNow(), status: "sent", messageId: m.id });
  touch();
  emitNotification("event-reminder", { id: e.id, to: { contactIds: resolveAudience(e.audience, directory(), ["app"]).contacts.map((c) => c.id) }, data: { title: e.title, when: formatDate(e.start), place: e.location } });
  // Non-responders only: the count is the people who still haven't replied.
  return { recipients: onlyNonResponders ? (rsvp?.noReply ?? m.recipientCount) : m.recipientCount };
}

/** Students whose consent slip isn't signed yet (first `limit`). */
function unsignedConsent(id: string, limit = 60) {
  const ids = db().consentUnsigned.get(id) ?? [];
  const d = dir();
  return {
    total: ids.length,
    students: ids.slice(0, limit).map((sid) => ({ id: sid, name: d.studentName.get(sid) ?? sid, classLabel: (d.sectionLabel.get(d.sectionOf.get(sid) ?? "") ?? "").replace(/^Class /, "") })),
  };
}

export interface ModuleEffect {
  module: "timetable" | "attendance" | "transport";
  text: string;
  applied: boolean;
}

/**
 * What the event changes in other modules, read from those modules: the
 * timetable store's event day, the holiday store's school days, and the
 * transport note on the event (no transport module yet).
 */
async function effects(id: string): Promise<ModuleEffect[]> {
  const here = captureSchool();
  const e = db().events.find((x) => x.id === id);
  if (!e) throw new ServiceError("That event no longer exists.");
  const out: ModuleEffect[] = [];
  const t = e.effects.timetable;
  if (t) {
    if (t.scheduleId === "bell-exam") {
      out.push({ module: "timetable", text: "Timetable: exam days follow the published exam routine", applied: true });
    } else {
      const { timetableEventDay } = await import("@/services/timetableService");
      const day = here(() => timetableEventDay(e.start));
      const periods = day?.slots.length ? ` (${day.slots.length === 8 ? "all periods" : `${day.slots[0].toUpperCase()}–${day.slots[day.slots.length - 1].toUpperCase()}`}${day.grades.length ? `, Classes ${day.grades.join(" & ")}` : ""})` : "";
      out.push(day ? { module: "timetable", text: `Timetable: ${day.scheduleName} schedule applied${periods}`, applied: true } : { module: "timetable", text: "Timetable: not applied yet", applied: false });
    }
  }
  if (e.effects.attendance) {
    const school = here(() => isSchoolDay(e.start));
    out.push({ module: "attendance", text: school ? "Attendance: marked as event day" : "Attendance: not a school day", applied: school });
  }
  if (e.effects.transport) out.push({ module: "transport", text: `Transport: ${e.effects.transport[0].toLowerCase()}${e.effects.transport.slice(1)}`, applied: true });
  return out;
}

export const calendarService = scopedService({
  unsignedConsent: (id: string) => req(() => unsignedConsent(id), { total: 0, students: [] }),
  effects: async (id: string) => {
    const here = captureSchool();
    const value = await effects(id);
    return here(() => mockRequest(() => value, [], QUICK_DELAY));
  },
  list: (q: CalendarQuery) => req(() => calendarItems(q), []),
  upcoming: (n = 5) => req(() => upcomingItems(n), []),
  get: (id: string) => req(() => details(id), null),
  create: (i: EventInput) => req(() => create(i), null),
  update: (id: string, i: EventInput) => req(() => update(id, i), undefined),
  remove: (id: string) =>
    req(() => {
      db().events = db().events.filter((e) => e.id !== id);
      touch();
    }, undefined),
  remind: (id: string, onlyNonResponders = false) => req(() => remind(id, onlyNonResponders), { recipients: 0 }),
  toggleChecklist: (eventId: string, itemId: string, done: boolean) =>
    req(() => {
      const item = db().events.find((e) => e.id === eventId)?.checklist.find((c) => c.id === itemId);
      if (!item) throw new ServiceError("That item no longer exists.");
      item.done = done;
      touch();
    }, undefined),
  addChecklistItem: (eventId: string, label: string) =>
    req(() => {
      const e = db().events.find((x) => x.id === eventId);
      if (!e || !label.trim()) throw new ServiceError("Write the task first.");
      e.checklist.push({ id: nextId("ck"), label: label.trim(), done: false, assigneeId: null, assigneeName: null });
      touch();
    }, undefined),
  /** iCalendar feed of events and holidays for the next year. */
  ics: () => {
    const from = addDays(commToday(), -30);
    const items = calendarItems({ from, to: addDays(from, 400) });
    return buildIcs(items.map((i) => ({ ...i, description: i.audienceLabel })), { name: `${schoolName()} Calendar` });
  },
});
