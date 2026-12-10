/**
 * Parent tools (tenant-scoped): Visits & Appointments, Volunteers & Skills,
 * Financial Aid. Every write is audited (module
 * "parents"); people are told through notifications and Communication.
 */
import { formatDate, formatTime } from "@/lib/format";
import { maskPhone } from "@/lib/access/evaluate";
import { aidScore, approvalProblem, budgetStatus, concessionPreview, criterionScores, decisionCost, type AidFacts } from "@/lib/parents/aid";
import { bookingProblem, clashes, dateOf, daySlots, holdsSlot, isNoShow, noShowStats, remindersDue } from "@/lib/parents/appointments";
import { formatNpPhone, normalizeNpPhone } from "@/lib/parents/phone";
import { autoMatch, hoursTotals, matchVolunteers, skillCounts } from "@/lib/parents/volunteers";
import { captureSchool, currentSchoolId } from "@/lib/tenancy/context";
import { ACCESS_TODAY, accessNow, assertCan, currentSubject, sessionCan } from "@/services/accessSession";
import { auditService } from "@/services/auditService";
import { getRosterFacts } from "@/services/attendanceService";
import { db as commDb } from "@/services/commStore";
import { getExamFacts } from "@/services/examService";
import { getFinanceFacts } from "@/services/financeStore";
import { grantAidConcession, yearlyTuition } from "@/services/financeService";
import { emitNotification } from "@/services/notify";
import { toPeople } from "@/services/outbox";
import { familyOfGuardian, fullName, guardianById, linksOfGuardian, parentsData } from "@/services/parentsStore";
import { nextToolId, toolsData, touchTools } from "@/services/parentToolsStore";
import { getStudentDirectory } from "@/services/student/directory";
import { mockRequest, ServiceError } from "@/services/source";
import { scopedService } from "@/services/tenantClient";
import type {
  AidApplication,
  AidCriterion,
  AidDecision,
  AidRules,
  AidStatus,
  AidType,
  Appointment,
  AppointmentMode,
  AppointmentRole,
  ChildChip,
  StaffAvailability,
  VisitorLogEntry,
  Volunteer,
  VolunteerAvailability,
  VolunteerShift,
  WeeklySlot,
} from "@/types/parents";

const fail = (message: string): never => {
  throw new ServiceError(message);
};
const nowLocal = () => accessNow().slice(0, 16);
const me = () => currentSubject();

async function write<T>(fn: () => T): Promise<T> {
  const here = captureSchool();
  await mockRequest(() => null, null);
  return here(fn);
}

function audit(action: string, item: string, targets: string[], record?: { type: string; id: string; label: string; route: string }) {
  auditService.record({ module: "parents", area: "records", action, item, record: record ? { module: "parents" as const, ...record } : null, targets });
}

/* ── People ───────────────────────────────────────────────────────────── */

const directory = () => new Map(getStudentDirectory(ACCESS_TODAY).map((s) => [s.id, s]));

function chip(id: string, dir = directory()): ChildChip {
  const s = dir.get(id);
  const name = s?.name ?? "Student";
  return { id, name, firstName: name.split(" ")[0], className: s?.className ?? "", section: s?.section ?? null, label: s?.label ?? "", admissionNo: s?.admissionNo ?? "" };
}

const shownPhone = (e164: string | undefined) => (!e164 ? null : sessionCan("parents.contacts.view") ? formatNpPhone(e164) : maskPhone(e164.replace(/^\+977/, "")));

export interface PersonLite {
  id: string;
  name: string;
  photo: string | null;
  phone: string | null;
  children: ChildChip[];
}

function person(guardianId: string, dir = directory()): PersonLite {
  const g = guardianById(guardianId);
  if (!g) return { id: guardianId, name: "Parent", photo: null, phone: null, children: [] };
  const phone = g.phones.find((p) => p.isPrimary) ?? g.phones[0];
  return { id: g.id, name: fullName(g), photo: g.photo ?? null, phone: shownPhone(phone?.number), children: linksOfGuardian(g.id).map((l) => chip(l.studentId, dir)) };
}

/** Parents a message can reach (Communication knows them by guardian id). */
function message(ids: string[], trigger: string, title: string, body: string, label: string) {
  toPeople(ids, { source: "students", trigger, channels: ["app", "sms"], title, body, label });
}

/* ── Appointments ─────────────────────────────────────────────────────── */

export const ROLE_LABEL: Record<AppointmentRole, string> = { principal: "Principal", office: "Office", accountant: "Accountant", "class-teacher": "Class teacher", counsellor: "Counsellor" };

export interface AppointmentRow extends Appointment {
  parent: PersonLite;
  hostName: string;
  clash: boolean;
  late: boolean;
}

const hostOf = (a: Pick<Appointment, "withStaffId">) => toolsData().staff.find((s) => s.staffId === a.withStaffId) ?? null;

function rows(list: Appointment[]): AppointmentRow[] {
  const dir = directory();
  const now = nowLocal();
  const clashing = new Set(clashes(toolsData().appointments).flat().map((a) => a.id));
  return list.map((a) => ({ ...a, parent: person(a.guardianId, dir), hostName: hostOf(a)?.name ?? ROLE_LABEL[a.role], clash: clashing.has(a.id), late: isNoShow(a, now) }));
}

const counted = (a: Appointment) => a.status !== "requested" && a.status !== "cancelled";

/** Sunday of the week containing `date` (the school week runs Sunday–Friday). */
export function weekStartOf(date: string) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - d.getDay());
  return d.toISOString().slice(0, 10);
}
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

function visitsOverview(weekStart = weekStartOf(ACCESS_TODAY), staffId = "", role = "") {
  assertCan("parents.visits.manage");
  const t = toolsData();
  sendDueReminders();
  const weekEnd = addDays(weekStart, 6);
  const inWeek = (a: Appointment) => dateOf(a.start) >= weekStart && dateOf(a.start) <= weekEnd;
  const thisWeek = weekStartOf(ACCESS_TODAY);
  const filtered = t.appointments.filter((a) => (!staffId || a.withStaffId === staffId) && (!role || a.role === role));
  return {
    today: ACCESS_TODAY,
    now: nowLocal(),
    kpis: {
      today: t.appointments.filter((a) => counted(a) && dateOf(a.start) === ACCESS_TODAY).length,
      week: t.appointments.filter((a) => counted(a) && dateOf(a.start) >= thisWeek && dateOf(a.start) <= addDays(thisWeek, 6)).length,
      requests: t.appointments.filter((a) => a.status === "requested").length,
      noShows: noShowStats(t.appointments, ACCESS_TODAY.slice(0, 7)).noShows,
    },
    weekStart,
    days: Array.from({ length: 6 }, (_, i) => addDays(weekStart, i)),
    appointments: rows(filtered.filter((a) => inWeek(a) && a.status !== "requested" && a.status !== "cancelled")),
    requests: rows(t.appointments.filter((a) => a.status === "requested").sort((a, b) => a.start.localeCompare(b.start))),
    staff: t.staff.map((s) => ({ ...s })),
  };
}

function appointmentDetail(id: string) {
  assertCan("parents.visits.manage");
  const a = toolsData().appointments.find((x) => x.id === id) ?? fail("Appointment not found");
  const finance = getFinanceFacts();
  const exams = getExamFacts();
  const roster = getRosterFacts();
  const [row] = rows([a]);
  const due = new Map(finance.defaulters().map((d) => [d.student.id, d.due]));
  return {
    ...row,
    snapshot: row.parent.children.map((c) => {
      const last = exams.studentResults(c.id).at(-1);
      return {
        child: c,
        attendancePct: roster.attendancePct(c.id),
        result: last ? { exam: last.exam.name, percentage: Math.round(last.result.percentage), grade: last.result.grade } : null,
        duePaisa: due.get(c.id) ?? 0,
      };
    }),
    visitor: toolsData().visitors.find((v) => v.appointmentId === id) ?? null,
  };
}

export interface BookingInput {
  guardianId: string;
  studentIds: string[];
  staffId: string;
  purpose: string;
  mode: AppointmentMode;
  link?: string;
  start: string;
  end: string;
  notes?: string;
}

const staffOf = (id: string) => toolsData().staff.find((s) => s.staffId === id) ?? fail("Choose who the parent will meet.");
const problem = (host: StaffAvailability, start: string, end: string, ignoreId?: string) =>
  bookingProblem(host, start, end, { booked: toolsData().appointments, now: nowLocal(), ignoreId });

function book(input: BookingInput): Appointment {
  assertCan("parents.visits.manage");
  const t = toolsData();
  const g = guardianById(input.guardianId) ?? fail("Choose a parent.");
  if (!input.purpose.trim()) fail("Say what the meeting is about.");
  if (input.mode === "online" && input.link && !/^https?:\/\//.test(input.link)) fail("The meeting link should start with https://");
  const host = staffOf(input.staffId);
  const why = problem(host, input.start, input.end);
  if (why) fail(why);
  const a: Appointment = {
    id: nextToolId("apt"), schoolId: currentSchoolId(), guardianId: g.id, studentIds: input.studentIds.length ? input.studentIds : linksOfGuardian(g.id).map((l) => l.studentId).slice(0, 1),
    withStaffId: host.staffId, role: host.role, purpose: input.purpose.trim(), mode: input.mode, link: input.link?.trim() || undefined, start: input.start, end: input.end,
    status: "confirmed", source: "office", notes: input.notes?.trim() || undefined, followUps: [], createdAt: accessNow(),
  };
  t.appointments.push(a);
  touchTools();
  audit("created", `Appointment booked: ${fullName(g)} with ${host.name}`, [g.id, a.id], appointmentRef(a, g));
  message([g.id], "Appointment confirmed", "Appointment confirmed", `Your appointment with ${host.name} is confirmed for ${when(a)}. Purpose: ${a.purpose}.`, fullName(g));
  return a;
}

/** "Thu, 27 Nov at 3:00 PM" in the school's date and time format. */
const when = (a: Pick<Appointment, "start" | "end">) => `${formatDate(a.start.slice(0, 10), { style: "weekdayDate" })} at ${formatTime(`${a.start}:00`)}`;
const appointmentRef = (a: Appointment, g = guardianById(a.guardianId)) => ({ type: "appointment", id: a.id, label: `Appointment: ${g ? fullName(g) : "parent"}`, route: `/parents/visits?a=${a.id}` });

function find(id: string) {
  return toolsData().appointments.find((x) => x.id === id) ?? fail("Appointment not found");
}

/** A parent's request from the app (the parent app and the demo use this). */
function request(input: Omit<BookingInput, "staffId"> & { role: AppointmentRole }): Appointment {
  const g = guardianById(input.guardianId) ?? fail("Parent not found");
  const host = toolsData().staff.find((s) => s.role === input.role) ?? null;
  const a: Appointment = {
    id: nextToolId("apt"), schoolId: currentSchoolId(), guardianId: g.id, studentIds: input.studentIds, withStaffId: host?.staffId ?? null, role: input.role,
    purpose: input.purpose.trim() || "Meeting", mode: input.mode, start: input.start, end: input.end, status: "requested", source: "parent-app", followUps: [], createdAt: accessNow(),
  };
  toolsData().appointments.push(a);
  touchTools();
  audit("requested", `Appointment requested by ${fullName(g)}`, [g.id, a.id], appointmentRef(a, g));
  emitNotification("parent-appointment-requested", { id: a.id, data: { person: fullName(g), with: host?.name ?? ROLE_LABEL[input.role], when: when(a), purpose: a.purpose } });
  return a;
}

/** Confirms a request, at its asked time or another slot. */
function confirm(id: string, slot?: { staffId: string; start: string; end: string }) {
  assertCan("parents.visits.manage");
  const a = find(id);
  if (a.status !== "requested") fail("This request has already been handled.");
  const host = staffOf(slot?.staffId ?? a.withStaffId ?? "");
  const start = slot?.start ?? a.start;
  const end = slot?.end ?? a.end;
  const why = problem(host, start, end, a.id);
  if (why) fail(why);
  Object.assign(a, { status: "confirmed", withStaffId: host.staffId, role: host.role, start, end });
  touchTools();
  const g = guardianById(a.guardianId)!;
  audit("confirmed", `Appointment confirmed: ${fullName(g)} with ${host.name}`, [g.id, a.id], appointmentRef(a, g));
  message([g.id], "Appointment confirmed", "Appointment confirmed", `Your appointment with ${host.name} is confirmed for ${when(a)}.`, fullName(g));
  return a;
}

function suggest(id: string, slot: { staffId: string; start: string; end: string }) {
  assertCan("parents.visits.manage");
  const a = find(id);
  const host = staffOf(slot.staffId);
  const why = problem(host, slot.start, slot.end, a.id);
  if (why) fail(why);
  Object.assign(a, { withStaffId: host.staffId, role: host.role, start: slot.start, end: slot.end, notes: "Another time suggested; waiting for the parent." });
  touchTools();
  const g = guardianById(a.guardianId)!;
  audit("updated", `Another time suggested to ${fullName(g)}`, [g.id, a.id], appointmentRef(a, g));
  message([g.id], "Appointment time suggested", "Can you come at another time?", `${host.name} can meet you on ${when(a)}. Reply in the app to confirm.`, fullName(g));
  return a;
}

function setStatus(id: string, status: Appointment["status"], extra: { outcome?: string; reason?: string } = {}) {
  assertCan("parents.visits.manage");
  const a = find(id);
  const g = guardianById(a.guardianId)!;
  const host = hostOf(a);
  const allowed: Record<string, Appointment["status"][]> = {
    "checked-in": ["confirmed"],
    completed: ["checked-in", "confirmed"],
    "no-show": ["confirmed"],
    cancelled: ["requested", "confirmed"],
  };
  if (!allowed[status]?.includes(a.status)) fail(`A ${a.status.replace("-", " ")} appointment can't be marked ${status.replace("-", " ")}.`);
  if (status === "completed" && !extra.outcome?.trim()) fail("Write what was agreed.");
  a.status = status;
  if (extra.outcome) a.outcome = extra.outcome.trim();
  const t = toolsData();
  if (status === "checked-in") {
    // The parent is on site: they go in the visitor log, and the host hears.
    const entry: VisitorLogEntry = { id: nextToolId("vis"), schoolId: currentSchoolId(), visitorName: fullName(g), relation: "Parent", guardianId: g.id, appointmentId: a.id, purpose: a.purpose, host: host?.name ?? ROLE_LABEL[a.role], checkInAt: accessNow(), passCode: passCode() };
    t.visitors.unshift(entry);
    emitNotification("visitor-arrived", { id: entry.id, to: host ? { userIds: [host.staffId] } : undefined, data: { person: fullName(g), purpose: a.purpose, pass: entry.passCode } });
  }
  if (status === "completed") {
    const v = t.visitors.find((x) => x.appointmentId === a.id && !x.checkOutAt);
    if (v) v.checkOutAt = accessNow();
  }
  if (status === "cancelled") message([g.id], "Appointment cancelled", "Appointment cancelled", extra.reason?.trim() || `Your appointment on ${when(a)} is cancelled. The office will call to find a new time.`, fullName(g));
  touchTools();
  audit(status === "cancelled" ? "cancelled" : "updated", `Appointment ${status.replace("-", " ")}: ${fullName(g)}`, [g.id, a.id], appointmentRef(a, g));
  return a;
}

function reschedule(id: string, start: string, end: string, staffId?: string) {
  assertCan("parents.visits.manage");
  const a = find(id);
  if (!holdsSlot(a)) fail("Only upcoming appointments can be moved.");
  const host = staffOf(staffId ?? a.withStaffId ?? "");
  const why = problem(host, start, end, a.id);
  if (why) fail(why);
  const before = when(a);
  Object.assign(a, { start, end, withStaffId: host.staffId, role: host.role });
  toolsData().reminded.delete(a.id);
  touchTools();
  const g = guardianById(a.guardianId)!;
  auditService.record({ module: "parents", area: "records", action: "updated", item: `Appointment moved: ${fullName(g)}`, record: { module: "parents", ...appointmentRef(a, g) }, changes: [{ field: "start", label: "Time", before, after: when(a) }], targets: [g.id, a.id] });
  message([g.id], "Appointment moved", "Your appointment has moved", `Your appointment with ${host.name} is now on ${when(a)}.`, fullName(g));
  return a;
}

function followUp(id: string, kind: "request" | "meeting" | "summary", text: string) {
  assertCan("parents.visits.manage");
  const a = find(id);
  if (!text.trim()) fail("Write the follow-up first.");
  a.followUps.push({ id: nextToolId("fu"), kind, text: text.trim(), at: accessNow() });
  const g = guardianById(a.guardianId)!;
  if (kind === "summary") message([g.id], "Meeting summary", "Summary of your meeting", text.trim(), fullName(g));
  touchTools();
  audit("noted", `Follow-up added: ${fullName(g)}`, [g.id, a.id], appointmentRef(a, g));
  return a;
}

/** Reminders for confirmed meetings in the next 24 hours, once each. */
function sendDueReminders() {
  const t = toolsData();
  for (const a of remindersDue(t.appointments, nowLocal())) {
    if (t.reminded.has(a.id)) continue;
    t.reminded.add(a.id);
    const g = guardianById(a.guardianId);
    if (!g) continue;
    const host = hostOf(a);
    const day = dateOf(a.start) === ACCESS_TODAY ? "today" : "tomorrow";
    message([g.id], "Appointment reminder", `Reminder: appointment ${day}`, `You meet ${host?.name ?? ROLE_LABEL[a.role]} on ${when(a)}. Purpose: ${a.purpose}.`, fullName(g));
    emitNotification("parent-appointment-reminder", { id: a.id, auto: "Appointment reminders", to: host ? { userIds: [host.staffId] } : undefined, data: { person: fullName(g), day: day === "today" ? "Today" : "Tomorrow", when: when(a), purpose: a.purpose } });
  }
}

function slots(staffId: string, date: string) {
  const host = staffOf(staffId);
  return daySlots(host, date, { booked: toolsData().appointments, now: nowLocal() });
}

function saveAvailability(staffId: string, patch: { weeklySlots?: WeeklySlot[]; blockedDates?: string[]; maxPerDay?: number }) {
  assertCan("parents.visits.manage");
  const host = staffOf(staffId);
  for (const w of patch.weeklySlots ?? []) if (w.to <= w.from) fail("Each time range must end after it starts.");
  if (patch.maxPerDay !== undefined && !(patch.maxPerDay >= 1 && patch.maxPerDay <= 30)) fail("Allow between 1 and 30 appointments a day.");
  Object.assign(host, patch);
  touchTools();
  audit("updated", `Appointment hours changed: ${host.name}`, [host.staffId]);
  return host;
}

/* ── Visitor log ──────────────────────────────────────────────────────── */

const passCode = () => `VP-${String(1000 + ((toolsData().seq * 7919) % 9000))}`;

function visitorLog(date = ACCESS_TODAY) {
  assertCan("parents.visits.manage");
  const list = toolsData().visitors.filter((v) => v.checkInAt.startsWith(date)).sort((a, b) => b.checkInAt.localeCompare(a.checkInAt));
  return { date, rows: list.map((v) => ({ ...v, phone: v.phone ? shownPhone(v.phone) ?? undefined : undefined })), inside: list.filter((v) => !v.checkOutAt).length, hosts: [...new Set(toolsData().staff.map((s) => s.name))] };
}

function newVisitor(input: { name: string; phone?: string; purpose: string; host: string; guardianId?: string; idLast4?: string }): VisitorLogEntry {
  assertCan("parents.visits.manage");
  if (!input.name.trim()) fail("Enter the visitor's name.");
  if (!input.purpose.trim()) fail("Say why they are visiting.");
  if (!input.host.trim()) fail("Choose who they are here to see.");
  const phone = input.phone?.trim() ? normalizeNpPhone(input.phone) ?? fail("Check the phone number.") : undefined;
  const g = input.guardianId ? guardianById(input.guardianId) : null;
  const entry: VisitorLogEntry = {
    id: nextToolId("vis"), schoolId: currentSchoolId(), visitorName: input.name.trim(), phone, relation: g ? "Parent" : "Visitor", guardianId: g?.id, purpose: input.purpose.trim(),
    host: input.host.trim(), checkInAt: accessNow(), passCode: passCode(), idLast4: input.idLast4?.trim() || undefined,
  };
  toolsData().visitors.unshift(entry);
  touchTools();
  audit("created", `Visitor checked in: ${entry.visitorName} to see ${entry.host}`, [entry.id]);
  const host = toolsData().staff.find((s) => s.name === entry.host);
  emitNotification("visitor-arrived", { id: entry.id, to: host ? { userIds: [host.staffId] } : undefined, data: { person: entry.visitorName, purpose: entry.purpose, pass: entry.passCode } });
  return entry;
}

function checkOut(id: string) {
  assertCan("parents.visits.manage");
  const v = toolsData().visitors.find((x) => x.id === id) ?? fail("Visitor not found");
  if (v.checkOutAt) fail("Already checked out.");
  v.checkOutAt = accessNow();
  touchTools();
  audit("updated", `Visitor checked out: ${v.visitorName}`, [v.id]);
  return v;
}

/* ── Volunteers ───────────────────────────────────────────────────────── */

export interface VolunteerRow extends Volunteer {
  parent: PersonLite;
  hours: number;
}

function volunteersOverview() {
  assertCan("parents.volunteers.manage");
  const t = toolsData();
  const list = [...t.volunteers.values()];
  const hours = hoursTotals(list, t.shifts);
  const dir = directory();
  const year = ACCESS_TODAY.slice(0, 4);
  const events = new Map(commDb().events.map((e) => [e.id, e]));
  return {
    kpis: {
      volunteers: list.length,
      hours: [...hours.values()].reduce((n, h) => n + h, 0),
      openShifts: t.shifts.filter((s) => s.status === "open").length,
      skills: new Set(list.flatMap((v) => v.skills)).size,
    },
    year,
    volunteers: list.map((v): VolunteerRow => ({ ...v, parent: person(v.guardianId, dir), hours: hours.get(v.guardianId) ?? 0 })).sort((a, b) => b.hours - a.hours || a.parent.name.localeCompare(b.parent.name)),
    shifts: t.shifts
      .map((s) => ({ ...s, assigned: s.assignedGuardianIds.map((id) => person(id, dir)), location: events.get(s.eventId)?.location ?? "" }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.role.localeCompare(b.role)),
    skills: skillCounts(list),
    events: commDb()
      .events.filter((e) => e.start >= ACCESS_TODAY)
      .map((e) => ({ id: e.id, title: e.title, date: e.start }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

/** Who auto-match proposes for each open shift (nothing is changed). */
function matchPreview(shiftIds?: string[]) {
  assertCan("parents.volunteers.manage");
  const t = toolsData();
  const shifts = t.shifts.filter((s) => s.status === "open" && (!shiftIds || shiftIds.includes(s.id)));
  const out = autoMatch(shifts, [...t.volunteers.values()]);
  const dir = directory();
  return shifts.map((s) => ({ shiftId: s.id, role: s.role, eventTitle: s.eventTitle, date: s.date, open: s.needed - s.assignedGuardianIds.length, picks: (out.get(s.id) ?? []).map((m) => ({ ...m, parent: person(m.guardianId, dir) })) }));
}

/** Asks the proposed people: they are invited (and placed) on the shift and messaged. */
function inviteToShift(shiftId: string, guardianIds: string[]) {
  assertCan("parents.volunteers.manage");
  const t = toolsData();
  const s = t.shifts.find((x) => x.id === shiftId) ?? fail("Shift not found");
  const fresh = guardianIds.filter((id) => !s.assignedGuardianIds.includes(id)).slice(0, Math.max(0, s.needed - s.assignedGuardianIds.length));
  if (!fresh.length) fail("Nobody new to ask for this shift.");
  s.assignedGuardianIds.push(...fresh);
  s.invitedGuardianIds = [...new Set([...s.invitedGuardianIds, ...fresh])];
  for (const id of fresh) {
    const v = t.volunteers.get(id);
    if (v) v.timesAsked++;
  }
  if (s.assignedGuardianIds.length >= s.needed) s.status = "filled";
  touchTools();
  message(fresh, "Volunteer shift", `Can you help at ${s.eventTitle}?`, `We'd love your help as "${s.role}" on ${s.date} (${s.hours} hours). Reply in the app if you can't make it.`, `${s.eventTitle} volunteers`);
  emitNotification("volunteer-shift-reminder", { id: `${s.id}:${fresh.join(",")}`, to: { contactIds: fresh }, data: { role: s.role, event: s.eventTitle, date: s.date } });
  audit("invited", `${fresh.length} volunteers asked for "${s.role}" at ${s.eventTitle}`, [s.id, ...fresh]);
  return s;
}

function removeFromShift(shiftId: string, guardianId: string) {
  assertCan("parents.volunteers.manage");
  const s = toolsData().shifts.find((x) => x.id === shiftId) ?? fail("Shift not found");
  s.assignedGuardianIds = s.assignedGuardianIds.filter((id) => id !== guardianId);
  if (s.status === "filled") s.status = "open";
  touchTools();
  audit("updated", `Volunteer taken off "${s.role}" at ${s.eventTitle}`, [s.id, guardianId]);
  return s;
}

function shiftCheckIn(shiftId: string, guardianId: string) {
  assertCan("parents.volunteers.manage");
  const s = toolsData().shifts.find((x) => x.id === shiftId) ?? fail("Shift not found");
  if (!s.assignedGuardianIds.includes(guardianId)) fail("This parent isn't on the shift.");
  s.checkedInGuardianIds = [...new Set([...s.checkedInGuardianIds, guardianId])];
  touchTools();
  audit("checked-in", `Volunteer checked in for "${s.role}"`, [s.id, guardianId]);
  return s;
}

/** Closes a shift: hours go to everyone who checked in. */
function completeShift(shiftId: string) {
  assertCan("parents.volunteers.manage");
  const t = toolsData();
  const s = t.shifts.find((x) => x.id === shiftId) ?? fail("Shift not found");
  if (s.status === "done") fail("This shift is already closed.");
  if (!s.checkedInGuardianIds.length) fail("Check volunteers in before closing the shift.");
  s.status = "done";
  for (const id of s.checkedInGuardianIds) {
    const v = t.volunteers.get(id);
    if (v) v.lastVolunteeredOn = s.date;
  }
  touchTools();
  audit("updated", `Shift closed: "${s.role}" at ${s.eventTitle} (${s.checkedInGuardianIds.length} × ${s.hours} hours)`, [s.id, ...s.checkedInGuardianIds]);
  return s;
}

function addShift(input: { eventId: string; role: string; needed: number; hours: number; skill?: string }) {
  assertCan("parents.volunteers.manage");
  const ev = commDb().events.find((e) => e.id === input.eventId) ?? fail("Choose an event.");
  if (!input.role.trim()) fail("Name the role, e.g. \"Registration desk\".");
  if (!(input.needed >= 1 && input.needed <= 50)) fail("Ask for between 1 and 50 people.");
  if (!(input.hours > 0 && input.hours <= 12)) fail("A shift is between 1 and 12 hours.");
  const s: VolunteerShift = {
    id: nextToolId("shf"), schoolId: currentSchoolId(), eventId: ev.id, eventTitle: ev.title, date: ev.start, role: input.role.trim(), skill: input.skill || undefined,
    needed: Math.round(input.needed), hours: input.hours, assignedGuardianIds: [], invitedGuardianIds: [], checkedInGuardianIds: [], status: "open",
  };
  toolsData().shifts.push(s);
  touchTools();
  audit("created", `Volunteer shift added: "${s.role}" at ${ev.title}`, [s.id]);
  return s;
}

function addVolunteer(input: { guardianId: string; skills: string[]; availability: VolunteerAvailability }) {
  assertCan("parents.volunteers.manage");
  const g = guardianById(input.guardianId) ?? fail("Choose a parent.");
  const t = toolsData();
  if (t.volunteers.has(g.id)) fail(`${fullName(g)} is already a volunteer.`);
  t.volunteers.set(g.id, { guardianId: g.id, skills: [...new Set(input.skills.map((s) => s.trim()).filter(Boolean))], availability: input.availability, interests: [], backgroundCheckStatus: "not-required", hoursLogged: 0, lastVolunteeredOn: null, timesAsked: 0 });
  touchTools();
  audit("created", `Volunteer added: ${fullName(g)}`, [g.id]);
}

function thankVolunteers(ids: string[]) {
  assertCan("parents.volunteers.manage");
  if (!ids.length) fail("Choose who to thank.");
  message(ids, "Volunteer thanks", "Thank you for volunteering", "Thank you for giving your time to the school this year. It made a real difference to our children.", "Volunteers");
  audit("sent", `Thank-you message sent to ${ids.length} volunteers`, ids);
  return ids.length;
}

/** Parents with a skill (career day, guest talks). */
function bySkill(skill: string) {
  assertCan("parents.volunteers.manage");
  const dir = directory();
  return [...toolsData().volunteers.values()].filter((v) => v.skills.includes(skill)).map((v) => person(v.guardianId, dir));
}

/** Certificate details for volunteers (printed by the page). */
function certificates(ids: string[]) {
  assertCan("parents.volunteers.manage");
  const t = toolsData();
  const hours = hoursTotals([...t.volunteers.values()], t.shifts);
  audit("exported", `Appreciation certificates printed (${ids.length})`, ids);
  return ids.map((id) => ({ id, name: guardianById(id) ? fullName(guardianById(id)!) : "Volunteer", hours: hours.get(id) ?? 0 }));
}

/* ── Financial aid ────────────────────────────────────────────────────── */

const canSeeIncome = () => sessionCan("parents.sensitive.view") || sessionCan("parents.aid.approve");
const aidRoles = () => [...(sessionCan("parents.aid.approve") ? [toolsData().rules.approveRole] : []), ...(sessionCan("parents.aid.review") ? [toolsData().rules.recommendRole] : [])];

/** Rupees a year of tuition for the family's children. */
function familyFees(studentIds: string[]) {
  const finance = getFinanceFacts();
  return Math.round(studentIds.filter((id) => finance.knows(id)).reduce((n, id) => n + yearlyTuition(id), 0) / 100);
}

function factsOf(app: AidApplication): AidFacts {
  const exams = getExamFacts();
  const results = app.studentIds.map((id) => exams.studentResults(id).at(-1)?.result.percentage).filter((x): x is number => typeof x === "number");
  return {
    incomeBand: app.householdInfo.incomeBand,
    members: app.householdInfo.members,
    earningMembers: app.householdInfo.earningMembers,
    siblings: app.studentIds.length,
    resultsPct: results.length ? Math.round(results.reduce((n, x) => n + x, 0) / results.length) : null,
    specialCircumstances: app.specialCircumstances,
  };
}

const committed = (except?: string) => toolsData().aid.filter((a) => a.id !== except && a.decision && (a.status === "approved" || a.status === "partially-approved")).map((a) => a.decision!.amount);

export interface AidRow {
  id: string;
  number: string;
  familyId: string;
  familyName: string;
  parent: PersonLite;
  children: ChildChip[];
  type: AidType;
  requestedPercent: number | null;
  requestedAmount: number | null;
  score: number;
  reviewers: AidApplication["reviewers"];
  status: AidStatus;
  submittedAt: string | null;
  awaitingApproval: boolean;
}

function aidRow(a: AidApplication, dir = directory()): AidRow {
  const rules = toolsData().rules;
  return {
    id: a.id, number: a.number, familyId: a.familyId, familyName: parentsData().families.get(a.familyId)?.name ?? "Family", parent: person(a.guardianId, dir), children: a.studentIds.map((id) => chip(id, dir)),
    type: a.type, requestedPercent: a.requestedPercent, requestedAmount: a.requestedAmount, score: aidScore(criterionScores(factsOf(a), a.scoreOverrides), rules.weights).total,
    reviewers: a.reviewers, status: a.status, submittedAt: a.submittedAt,
    awaitingApproval: a.status === "under-review" && a.reviewers.some((r) => r.step === "recommend" && r.decision === "recommended"),
  };
}

function aidOverview() {
  assertCan("parents.aid.review");
  const t = toolsData();
  const dir = directory();
  const status = budgetStatus(t.rules.budget, committed());
  return {
    kpis: {
      total: t.aid.filter((a) => a.status !== "draft").length,
      underReview: t.aid.filter((a) => a.status === "under-review").length,
      approved: t.aid.filter((a) => a.status === "approved" || a.status === "partially-approved").length,
      budget: status,
    },
    rows: t.aid.map((a) => aidRow(a, dir)).sort((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? "")),
    canApprove: sessionCan("parents.aid.approve"),
  };
}

function aidDetail(id: string) {
  assertCan("parents.aid.review");
  const t = toolsData();
  const a = t.aid.find((x) => x.id === id) ?? fail("Application not found");
  const dir = directory();
  const facts = factsOf(a);
  const scores = criterionScores(facts, a.scoreOverrides);
  const fees = familyFees(a.studentIds);
  const finance = getFinanceFacts();
  const roster = getRosterFacts();
  const exams = getExamFacts();
  const askedCost = a.requestedAmount ? Math.min(a.requestedAmount, fees) : decisionCost({ percent: a.requestedPercent ?? 0, amount: 0 }, fees);
  const subject = me();
  const sensitive = canSeeIncome();
  auditService.logView({ key: `aid-${id}`, module: "parents", what: `Financial aid application opened: ${a.number}`, record: { module: "parents", type: "aid", id: a.id, label: a.number, route: `/parents/aid/${a.id}` } });
  return {
    ...aidRow(a, dir),
    reason: a.reason,
    household: { members: a.householdInfo.members, earningMembers: a.householdInfo.earningMembers, incomeBand: sensitive ? a.householdInfo.incomeBand : null },
    specialCircumstances: a.specialCircumstances,
    documents: a.documents,
    decision: a.decision,
    history: [...a.history].reverse(),
    concessionId: a.concessionId,
    rubric: aidScore(scores, t.rules.weights),
    scoreOverrides: a.scoreOverrides,
    facts: { siblings: facts.siblings, resultsPct: facts.resultsPct },
    family: {
      yearlyFees: fees,
      children: a.studentIds.map((sid) => {
        const s = finance.knows(sid) ? finance.student(sid) : null;
        const last = exams.studentResults(sid).at(-1);
        return { child: chip(sid, dir), billed: s ? s.billed / 100 : 0, paid: s ? s.paid / 100 : 0, due: s ? s.due / 100 : 0, status: s?.status ?? null, attendancePct: roster.attendancePct(sid), resultPct: last ? Math.round(last.result.percentage) : null };
      }),
    },
    budget: { ...budgetStatus(t.rules.budget, committed(a.id), askedCost), asked: askedCost },
    rules: t.rules,
    can: {
      recommend: !approvalProblem(a, "recommend", subject.id, aidRoles(), t.rules),
      approve: !approvalProblem(a, "approve", subject.id, aidRoles(), t.rules),
      why: approvalProblem(a, a.reviewers.some((r) => r.step === "recommend" && r.decision === "recommended") ? "approve" : "recommend", subject.id, aidRoles(), t.rules),
      seeIncome: sensitive,
    },
  };
}

const aidRef = (a: AidApplication) => ({ type: "aid", id: a.id, label: a.number, route: `/parents/aid/${a.id}` });
const findAid = (id: string) => toolsData().aid.find((x) => x.id === id) ?? fail("Application not found");
const familyIdsOf = (a: AidApplication) => parentsData().families.get(a.familyId)?.guardianIds ?? [a.guardianId];

function previewDecision(id: string, decision: Pick<AidDecision, "percent" | "amount">) {
  const a = findAid(id);
  const fees = familyFees(a.studentIds);
  const cost = decisionCost(decision, fees);
  return { ...concessionPreview(decision, fees), budget: budgetStatus(toolsData().rules.budget, committed(a.id), cost) };
}

function checkDecision(d: AidDecision) {
  if (!(d.percent > 0 || d.amount > 0)) fail("Give a percentage or an amount.");
  if (d.percent > 100) fail("The percentage can't be over 100.");
  if (d.validTo <= d.validFrom) fail("The end date must be after the start date.");
}

function recommend(id: string, decision: AidDecision, note: string) {
  assertCan("parents.aid.review");
  const t = toolsData();
  const a = findAid(id);
  const why = approvalProblem(a, "recommend", me().id, aidRoles(), t.rules);
  if (why) fail(why);
  checkDecision(decision);
  const fees = familyFees(a.studentIds);
  a.status = "under-review";
  a.decision = { ...decision, amount: decisionCost(decision, fees) };
  a.reviewers.push({ id: me().id, name: me().name, step: "recommend", decision: "recommended", at: accessNow() });
  a.history.push({ at: accessNow(), by: me().name, text: `Recommended ${decision.percent ? `${decision.percent}%` : `Rs ${decision.amount}`}${note.trim() ? `: ${note.trim()}` : ""}` });
  touchTools();
  auditService.record({ module: "parents", area: "records", action: "recommended", item: `Financial aid recommended: ${a.number}`, record: { module: "parents", ...aidRef(a) }, targets: [a.id] });
  emitNotification("aid-awaiting-approval", { id: a.id, data: { number: a.number, family: parentsData().families.get(a.familyId)?.name ?? "", amount: `Rs ${a.decision.amount.toLocaleString("en-IN")} a year`, by: me().name } });
  return a;
}

/** The second person's approval: the concession is created in Fees and the family told. */
function approve(id: string, decision: AidDecision) {
  assertCan("parents.aid.approve");
  const t = toolsData();
  const a = findAid(id);
  const why = approvalProblem(a, "approve", me().id, aidRoles(), t.rules);
  if (why) fail(why);
  checkDecision(decision);
  const fees = familyFees(a.studentIds);
  const amount = decisionCost(decision, fees);
  const percent = decision.percent || Math.max(1, Math.round((amount / Math.max(1, fees)) * 100));
  const asked = a.requestedPercent ?? (a.requestedAmount ? Math.round((a.requestedAmount / Math.max(1, fees)) * 100) : percent);
  a.decision = { ...decision, percent, amount };
  a.status = percent < asked ? "partially-approved" : "approved";
  a.reviewers.push({ id: me().id, name: me().name, step: "approve", decision: "approved", at: accessNow() });
  const studentIds = a.studentIds.filter((sid) => getFinanceFacts().knows(sid));
  if (studentIds.length) a.concessionId = grantAidConcession({ studentIds, percent, label: "Financial aid", approvedBy: me().name }).ids.join(",");
  a.history.push({ at: accessNow(), by: me().name, text: `Approved ${percent}% (Rs ${amount.toLocaleString("en-IN")} a year); concession applied in Fees` });
  touchTools();
  auditService.record({ module: "parents", area: "records", action: "approved", item: `Financial aid approved: ${a.number} · ${percent}%`, record: { module: "parents", ...aidRef(a) }, changes: [{ field: "status", label: "Status", before: "Under review", after: a.status === "approved" ? "Approved" : "Partly approved" }], targets: [a.id, ...a.studentIds] });
  message(familyIdsOf(a), "Financial aid", "Your application for fee support", `Your application ${a.number} is approved: ${percent}% off tuition from ${decision.validFrom} to ${decision.validTo}.${decision.conditions.length ? ` Conditions: ${decision.conditions.join("; ")}.` : ""} Your next invoices show the reduced amount.`, "Aid recipients");
  return a;
}

function reject(id: string, reason: string) {
  assertCan("parents.aid.review");
  const a = findAid(id);
  if (["approved", "partially-approved", "rejected"].includes(a.status)) fail("This application is already decided.");
  if (!reason.trim()) fail("Say why, so the family understands.");
  a.status = "rejected";
  a.reviewers.push({ id: me().id, name: me().name, step: sessionCan("parents.aid.approve") ? "approve" : "recommend", decision: "rejected", at: accessNow() });
  a.history.push({ at: accessNow(), by: me().name, text: `Not approved: ${reason.trim()}` });
  touchTools();
  auditService.record({ module: "parents", area: "records", action: "rejected", item: `Financial aid not approved: ${a.number}`, record: { module: "parents", ...aidRef(a) }, targets: [a.id] });
  message(familyIdsOf(a), "Financial aid", "Your application for fee support", `We're sorry: application ${a.number} was not approved. ${reason.trim()}`, "Aid applicants");
  return a;
}

function askForInfo(id: string, items: string[], note: string) {
  assertCan("parents.aid.review");
  const a = findAid(id);
  if (!items.length && !note.trim()) fail("Say what the family needs to send.");
  a.status = "needs-info";
  a.history.push({ at: accessNow(), by: me().name, text: `Asked for: ${[...items, note.trim()].filter(Boolean).join("; ")}` });
  touchTools();
  audit("updated", `More information asked for ${a.number}`, [a.id], aidRef(a));
  message(familyIdsOf(a), "Financial aid", "We need a little more information", `To finish reviewing application ${a.number}, please send:\n${items.map((i) => `• ${i}`).join("\n")}${note.trim() ? `\n${note.trim()}` : ""}`, "Aid applicants");
  return a;
}

function startReview(id: string) {
  assertCan("parents.aid.review");
  const a = findAid(id);
  if (a.status !== "submitted" && a.status !== "needs-info") fail("Only new applications can be taken for review.");
  a.status = "under-review";
  a.history.push({ at: accessNow(), by: me().name, text: "Taken for review" });
  touchTools();
  audit("updated", `Review started: ${a.number}`, [a.id], aidRef(a));
  return a;
}

function setScore(id: string, criterion: AidCriterion, value: number | null) {
  assertCan("parents.aid.review");
  const a = findAid(id);
  if (value === null) delete a.scoreOverrides[criterion];
  else a.scoreOverrides[criterion] = Math.min(10, Math.max(0, Math.round(value)));
  touchTools();
  audit("updated", `Rubric score changed on ${a.number} (${criterion})`, [a.id], aidRef(a));
  return a;
}

function verifyDocument(id: string, docId: string, status: "verified" | "rejected") {
  assertCan("parents.aid.review");
  const a = findAid(id);
  const d = a.documents.find((x) => x.id === docId) ?? fail("Document not found");
  d.status = status;
  touchTools();
  audit("updated", `Document ${status} on ${a.number}: ${d.name}`, [a.id], aidRef(a));
  return a;
}

function createAid(input: { familyId: string; type: AidType; requestedPercent: number | null; requestedAmount: number | null; reason: string; members: number; earningMembers: number; incomeBand: AidApplication["householdInfo"]["incomeBand"]; specialCircumstances: boolean }) {
  assertCan("parents.aid.review");
  const t = toolsData();
  const f = parentsData().families.get(input.familyId) ?? fail("Choose a family.");
  if (!input.reason.trim()) fail("Write the family's reason.");
  if (!input.requestedPercent && !input.requestedAmount) fail("Say how much support the family asks for.");
  if (input.earningMembers > input.members) fail("Earning members can't be more than the household.");
  if (t.aid.some((a) => a.familyId === f.id && !["approved", "partially-approved", "rejected"].includes(a.status))) fail("This family already has an open application.");
  const n = t.aid.length + 1;
  const a: AidApplication = {
    id: nextToolId("aid"), schoolId: currentSchoolId(), number: `FA-2025-${String(n).padStart(3, "0")}`, familyId: f.id, studentIds: [...f.studentIds], guardianId: f.primaryPayerGuardianId ?? f.guardianIds[0],
    type: input.type, requestedPercent: input.requestedPercent, requestedAmount: input.requestedAmount, reason: input.reason.trim(),
    householdInfo: { members: input.members, earningMembers: input.earningMembers, incomeBand: input.incomeBand }, scoreOverrides: {}, specialCircumstances: input.specialCircumstances,
    documents: t.rules.requiredDocuments.map((name, k) => ({ id: `doc-${n}-${k}`, name, status: "pending" })), status: "submitted", reviewers: [], decision: null, concessionId: null,
    history: [{ at: accessNow(), by: me().name, text: "Application entered by the office for the family" }], submittedAt: accessNow(),
  };
  t.aid.unshift(a);
  touchTools();
  audit("created", `Financial aid application ${a.number} for the ${f.name}`, [a.id, f.id], aidRef(a));
  return a;
}

function saveAidRules(next: AidRules) {
  assertCan("parents.aid.approve");
  if (Object.values(next.weights).some((w) => w < 0) || Object.values(next.weights).reduce((n, w) => n + w, 0) <= 0) fail("Give at least one criterion some weight.");
  if (!(next.budget > 0)) fail("Set the year's aid budget.");
  if (next.window.to <= next.window.from) fail("The application window must end after it opens.");
  const t = toolsData();
  t.rules = { ...next, requiredDocuments: next.requiredDocuments.map((d) => d.trim()).filter(Boolean) };
  touchTools();
  audit("updated", "Financial aid rules changed", ["aid-rules"]);
  return t.rules;
}

/* ── Parent search (booking, new aid application) ─────────────────────── */

function searchParents(q: string) {
  assertCan("parents.view");
  const term = q.trim().toLowerCase();
  const digits = term.replace(/\D/g, "");
  if (term.length < 2) return [];
  const dir = directory();
  return [...parentsData().guardians.values()]
    .filter((g) => g.status !== "archived")
    .filter((g) => fullName(g).toLowerCase().includes(term) || (digits.length >= 4 && g.phones.some((p) => p.number.includes(digits))) || linksOfGuardian(g.id).some((l) => dir.get(l.studentId)?.name.toLowerCase().includes(term)))
    .slice(0, 8)
    .map((g) => person(g.id, dir));
}

/* ── Overview counts and search (other modules read these) ───────────── */

export function parentToolsCounts() {
  const t = toolsData();
  return {
    appointmentRequests: t.appointments.filter((a) => a.status === "requested").length,
    appointmentsToday: t.appointments.filter((a) => counted(a) && dateOf(a.start) === ACCESS_TODAY).length,
    visitorsInside: t.visitors.filter((v) => v.checkInAt.startsWith(ACCESS_TODAY) && !v.checkOutAt).length,
    openShifts: t.shifts.filter((s) => s.status === "open").length,
    aidAwaitingApproval: t.aid.filter((a) => a.status === "under-review" && a.reviewers.some((r) => r.step === "recommend" && r.decision === "recommended")).length,
    aidUnderReview: t.aid.filter((a) => a.status === "under-review" || a.status === "submitted").length,
    volunteers: t.volunteers.size,
  };
}

/** Audiences Communication can build from parent tools (contact ids = guardian ids). */
export function parentToolAudiences() {
  const t = toolsData();
  const tomorrow = addDays(ACCESS_TODAY, 1);
  return {
    volunteersBySkill: (skill?: string) => [...t.volunteers.values()].filter((v) => !skill || v.skills.includes(skill)).map((v) => v.guardianId),
    aidRecipients: () => [...new Set(t.aid.filter((a) => a.status === "approved" || a.status === "partially-approved").flatMap((a) => familyIdsOf(a)))],
    appointmentsTomorrow: () => [...new Set(t.appointments.filter((a) => holdsSlot(a) && dateOf(a.start) === tomorrow).map((a) => a.guardianId))],
  };
}

export const parentToolsService = scopedService({
  getVisits: (weekStart?: string, staffId = "", role = "") => mockRequest(() => visitsOverview(weekStart, staffId, role), null),
  getAppointment: (id: string) => mockRequest(() => appointmentDetail(id), null),
  getSlots: (staffId: string, date: string) => mockRequest(() => slots(staffId, date), []),
  book: (input: BookingInput) => write(() => book(input)),
  request: (input: Omit<BookingInput, "staffId"> & { role: AppointmentRole }) => write(() => request(input)),
  confirm: (id: string, slot?: { staffId: string; start: string; end: string }) => write(() => confirm(id, slot)),
  suggest: (id: string, slot: { staffId: string; start: string; end: string }) => write(() => suggest(id, slot)),
  decline: (id: string, reason: string) => write(() => setStatus(id, "cancelled", { reason })),
  checkIn: (id: string) => write(() => setStatus(id, "checked-in")),
  complete: (id: string, outcome: string) => write(() => setStatus(id, "completed", { outcome })),
  noShow: (id: string) => write(() => setStatus(id, "no-show")),
  cancel: (id: string, reason: string) => write(() => setStatus(id, "cancelled", { reason })),
  reschedule: (id: string, start: string, end: string, staffId?: string) => write(() => reschedule(id, start, end, staffId)),
  followUp: (id: string, kind: "request" | "meeting" | "summary", text: string) => write(() => followUp(id, kind, text)),
  saveAvailability: (staffId: string, patch: { weeklySlots?: WeeklySlot[]; blockedDates?: string[]; maxPerDay?: number }) => write(() => saveAvailability(staffId, patch)),
  getVisitorLog: (date?: string) => mockRequest(() => visitorLog(date), null),
  newVisitor: (input: { name: string; phone?: string; purpose: string; host: string; guardianId?: string; idLast4?: string }) => write(() => newVisitor(input)),
  checkOut: (id: string) => write(() => checkOut(id)),
  getVolunteers: () => mockRequest(volunteersOverview, null),
  matchPreview: (shiftIds?: string[]) => mockRequest(() => matchPreview(shiftIds), []),
  inviteToShift: (shiftId: string, guardianIds: string[]) => write(() => inviteToShift(shiftId, guardianIds)),
  removeFromShift: (shiftId: string, guardianId: string) => write(() => removeFromShift(shiftId, guardianId)),
  shiftCheckIn: (shiftId: string, guardianId: string) => write(() => shiftCheckIn(shiftId, guardianId)),
  completeShift: (shiftId: string) => write(() => completeShift(shiftId)),
  addShift: (input: { eventId: string; role: string; needed: number; hours: number; skill?: string }) => write(() => addShift(input)),
  addVolunteer: (input: { guardianId: string; skills: string[]; availability: VolunteerAvailability }) => write(() => addVolunteer(input)),
  thankVolunteers: (ids: string[]) => write(() => thankVolunteers(ids)),
  bySkill: (skill: string) => mockRequest(() => bySkill(skill), []),
  certificates: (ids: string[]) => write(() => certificates(ids)),
  matchFor: (shiftId: string) => mockRequest(() => {
    const t = toolsData();
    const s = t.shifts.find((x) => x.id === shiftId) ?? fail("Shift not found");
    return matchVolunteers(s, [...t.volunteers.values()]).slice(0, 10);
  }, []),
  getAid: () => mockRequest(aidOverview, null),
  getAidApplication: (id: string) => mockRequest(() => aidDetail(id), null),
  previewDecision: (id: string, decision: Pick<AidDecision, "percent" | "amount">) => mockRequest(() => previewDecision(id, decision), null),
  createAid: (input: Parameters<typeof createAid>[0]) => write(() => createAid(input)),
  startReview: (id: string) => write(() => startReview(id)),
  recommend: (id: string, decision: AidDecision, note: string) => write(() => recommend(id, decision, note)),
  approveAid: (id: string, decision: AidDecision) => write(() => approve(id, decision)),
  rejectAid: (id: string, reason: string) => write(() => reject(id, reason)),
  askForInfo: (id: string, items: string[], note: string) => write(() => askForInfo(id, items, note)),
  setScore: (id: string, criterion: AidCriterion, value: number | null) => write(() => setScore(id, criterion, value)),
  verifyDocument: (id: string, docId: string, status: "verified" | "rejected") => write(() => verifyDocument(id, docId, status)),
  getAidRules: () => mockRequest(() => ({ ...toolsData().rules }), null),
  saveAidRules: (rules: AidRules) => write(() => saveAidRules(rules)),
  searchParents: (q: string) => mockRequest(() => searchParents(q), []),
  familyOf: (guardianId: string) => mockRequest(() => familyOfGuardian(guardianId), null),
});
