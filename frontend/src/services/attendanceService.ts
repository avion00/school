/**
 * Attendance data service (mock-only for now).
 *
 * One in-memory store, seeded from mocks/attendance.ts. Every number the
 * pages show (KPIs, heatmap, class cards, trend, at-risk, devices…) is
 * computed from the records, so a change anywhere (marking a student,
 * approving leave, changing a rule, restarting a device) flows everywhere.
 * Each public call goes through `mockRequest` (realistic delay + the dev
 * panel's Slow / Empty / Error scenarios). A backend adapter can replace
 * this file behind the same function names.
 */
import { currentSchoolId } from "@/lib/tenancy/context";
import { idTag } from "@/lib/tenancy/ids";
import { seedProfile } from "@/mocks/schools";
import { scopedService } from "@/services/tenantClient";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { formatDate, formatDateRange } from "@/lib/format";
import { formatTime, fromMinutes, isWorkingDay, ratePct, toMinutes } from "@/lib/attendance";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { activeYears, currentYear, termOn } from "@/lib/settings/academicYear";
import {
  createAttendanceSeed,
  DEFAULT_RULES,
  historicalRecord,
  locationFor,
  pickMethod,
} from "@/mocks/attendance";
import { rngFor } from "@/mocks/students";
import {
  applyApprovedLeave,
  autoMarkAbsent,
  classifyCheckin,
  flagAtRisk,
  notifyParents,
  reclassify,
} from "@/services/automationService";
import { assertCan, sectionLimit, studentFilter } from "@/services/accessSession";
import { schoolNow } from "@/services/clock";
import { db as commDb, touch as commTouch } from "@/services/commStore";
import { holidaysInRange } from "@/services/holidayService";
import { currentSubject } from "@/services/accessSession";
import { auditService } from "@/services/auditService";
import { emitNotification, resolveNotification } from "@/services/notify";
import { toParents, toPeople, toSections } from "@/services/outbox";
import { localIdOf, scheduleStore } from "@/services/scheduleStore";
import { mockRequest, ServiceError } from "@/services/source";
import { getStaffFacts } from "@/services/teacherService";
import { getTimetableFacts } from "@/services/timetableService";
import type {
  AlertsOverview,
  ArrivalSlot,
  AtRiskStudent,
  AttendanceOverview,
  AttendanceRecord,
  AttendanceRules,
  AttendanceStatus,
  AttendanceUpdate,
  CalendarDay,
  Channel,
  CheckInEvent,
  CheckInMethod,
  ClassAttendanceSummary,
  ClassRegister,
  CustomRule,
  Device,
  DeviceInput,
  FollowUp,
  FollowUpQuery,
  Holiday,
  HourlyPoint,
  LeaveCalendarEntry,
  LeaveStats,
  LeaveTypeShare,
  LiveOverview,
  MethodShare,
  NeedsAttention,
  NotificationTemplate,
  PeriodAttendance,
  PersonRef,
  RegisterState,
  ReportConfig,
  ReportPreviewData,
  ReportRow,
  RosterStudent,
  ScheduledReport,
  SectionRef,
  StatusCounts,
  StudentAttendanceQuery,
  StudentAttendanceSummary,
  StudentLeaveInput,
  StudentLeaveRequest,
  StudentLeaveStatus,
  StudentLeaveType,
  StudentSpotlight,
  TrendPoint,
  TrendRange,
} from "@/types/attendance";
import type { ReportScheduleEntry } from "@/types/reports";
import { smsSignature } from "@/services/branding";
import { academicsVersion, operationalSections, shortOf } from "@/services/academicsStore";
import { primaryGuardianFact } from "@/services/parentsStore";

/* ── Store ────────────────────────────────────────────────────────────── */

interface Store {
  today: string;
  sections: SectionRef[];
  sectionById: Map<string, SectionRef>;
  rosters: Record<string, RosterStudent[]>;
  students: Map<string, RosterStudent>;
  propensity: Record<string, number>;
  /** Materialised days: date → studentId → record. */
  days: Map<string, Map<string, AttendanceRecord>>;
  /** `${date}|${sectionId}` → register state (only stored when it differs from the default). */
  states: Map<string, RegisterState>;
  /** Today's students who haven't arrived yet (live simulation pool). */
  pending: string[];
  /** How many live arrivals the simulation produced (capped). */
  simulated: number;
  events: CheckInEvent[];
  devices: Device[];
  leaves: StudentLeaveRequest[];
  followUps: FollowUp[];
  holidays: Holiday[];
  rules: AttendanceRules;
  paused: boolean;
  plans: Set<string>;
  /** Bumped on every change; memoised aggregates key on it. */
  version: number;
  seq: number;
  /** The academic master version the sections follow. */
  academics: number;
}

let store: Store | null = null;

/** Sections follow the academic master; a new section starts with an empty register. */
function followAcademics(s: Store) {
  const version = academicsVersion();
  if (s.academics === version) return;
  s.academics = version;
  s.sections = operationalSections().map((x) => ({ classId: x.classId, sectionId: x.id, className: x.cls.name, section: x.name, label: shortOf(x), grade: x.cls.level, shift: x.shift }));
  s.sectionById = new Map(s.sections.map((x) => [x.sectionId, x]));
  for (const x of s.sections) s.rosters[x.sectionId] ??= [];
  s.version++;
}

function db(): Store {
  if (store) {
    followAcademics(store);
    if (commSeen !== commDb().version) syncFromComm(store);
    return store;
  }
  const seed = createAttendanceSeed(new Date());
  const days = new Map<string, Map<string, AttendanceRecord>>();
  days.set(seed.today, new Map(seed.todayRecords.map((r) => [r.studentId, r])));
  store = {
    today: seed.today,
    sections: seed.sections,
    sectionById: new Map(seed.sections.map((s) => [s.sectionId, s])),
    rosters: seed.rosters,
    students: new Map(Object.values(seed.rosters).flat().map((s) => [s.id, s])),
    propensity: seed.propensity,
    days,
    states: new Map(Object.entries(seed.states).map(([sectionId, st]) => [`${seed.today}|${sectionId}`, st])),
    pending: seed.pending,
    simulated: 0,
    events: seed.events,
    devices: seed.devices,
    leaves: seed.leaves,
    followUps: seed.followUps,
    holidays: [],
    rules: seed.rules,
    paused: false,
    plans: new Set(),
    version: 1,
    seq: 1,
    academics: -1,
  };
  followAcademics(store);
  syncFromComm(store);
  return store;
}

/* ── Communication: shared rules, templates and holidays; the outbox ──── */
/*
 * The automation rules, message templates and holidays live in the ONE
 * communication store (Templates & Automations, Holidays). This store keeps a
 * synced copy for its own logic and writes rule changes back.
 */
let commSeen = -1;
tenantState("attendance", {
  init: () => ({ store: null as Store | null, commSeen: -1 }),
  save: () => ({ store, commSeen }),
  load: (s) => ({ store, commSeen } = s),
});
const ACTION_KEYS = ["notifyParents", "alertClassTeacher", "weeklySummary", "escalateToPrincipal"] as const;
const CUSTOM_TRIGGERS = new Set(["absent-days", "below-pct", "late-count"]);
const toAttendanceChannel = (c: string): Channel => (c === "voice" ? "call" : (c as Channel));

function syncFromComm(s: Store) {
  const c = commDb();
  commSeen = c.version;
  for (const a of c.automations) {
    if (a.moduleKey && (ACTION_KEYS as readonly string[]).includes(a.moduleKey)) s.rules.actions[a.moduleKey as (typeof ACTION_KEYS)[number]] = a.enabled;
    if (a.id === "auto-absent") s.rules.notifications.channels = a.channels.map(toAttendanceChannel);
    if (a.id === "auto-teacher-alert" && a.threshold !== null) s.rules.teacherAlertAfter = a.threshold;
    if (a.id === "auto-escalate" && a.threshold !== null) s.rules.escalateBelow = a.threshold;
  }
  s.rules.custom = c.automations
    .filter((a) => a.source === "attendance" && !a.builtIn && CUSTOM_TRIGGERS.has(a.trigger))
    .map((a) => ({ id: a.id, name: a.name, trigger: a.trigger as CustomRule["trigger"], threshold: a.threshold ?? 0, action: a.action === "notify-parent" || a.action === "notify-principal" ? a.action : "notify-teacher", enabled: a.enabled }));
  const from = isoDay(shift(parseIsoDay(s.today), { days: -400 }));
  const to = isoDay(shift(parseIsoDay(s.today), { days: 400 }));
  s.holidays = holidaysInRange(from, to)
    .filter((h) => h.appliesTo !== "staff")
    .map((h) => ({ id: h.id, name: h.name, from: h.from, to: h.to, days: Math.round((parseIsoDay(h.to).getTime() - parseIsoDay(h.from).getTime()) / 86_400_000) + 1 }));
}

const CUSTOM_TEXT: Record<CustomRule["trigger"], (n: number) => string> = {
  "absent-days": (n) => `Absent ${n} days in a row`,
  "below-pct": (n) => `Attendance below ${n}%`,
  "late-count": (n) => `Late ${n} times this month`,
};
const ACTION_TEXT: Record<CustomRule["action"], string> = { "notify-parent": "Notify the parent", "notify-teacher": "Alert the class teacher", "notify-principal": "Escalate to the principal" };

/** Rule changes made on Attendance › Rules / Alerts go to the shared automation store. */
function pushRulesToComm(r: AttendanceRules) {
  const c = commDb();
  for (const a of c.automations) {
    if (a.moduleKey && (ACTION_KEYS as readonly string[]).includes(a.moduleKey)) a.enabled = r.actions[a.moduleKey as (typeof ACTION_KEYS)[number]];
    if (a.id === "auto-absent") a.channels = [...new Set(r.notifications.channels.map((x) => (x === "call" ? "voice" : x)))];
    if (a.id === "auto-teacher-alert") a.threshold = r.teacherAlertAfter;
    if (a.id === "auto-escalate") a.threshold = r.escalateBelow;
  }
  const keep = new Set(r.custom.map((x) => x.id));
  c.automations = c.automations.filter((a) => !(a.source === "attendance" && !a.builtIn && CUSTOM_TRIGGERS.has(a.trigger)) || keep.has(a.id));
  for (const cr of r.custom) {
    const next = {
      id: cr.id, name: cr.name, source: "attendance" as const, trigger: cr.trigger, triggerDetail: CUSTOM_TEXT[cr.trigger](cr.threshold), threshold: cr.threshold, time: null,
      schoolDaysOnly: true, action: cr.action, actionLabel: ACTION_TEXT[cr.action], audienceLabel: cr.action === "notify-parent" ? "The student's parents" : cr.action === "notify-teacher" ? "Class teacher" : "Principal",
      channels: ["app" as const], templateId: null, language: "per-parent" as const, quietHours: true, enabled: cr.enabled, sentThisMonth: null, lastRun: null, builtIn: false,
    };
    const existing = c.automations.find((a) => a.id === cr.id);
    if (existing) Object.assign(existing, next);
    else c.automations.push(next);
  }
  commTouch();
}

const absenceText = () => `Dear Parent, your child was absent today. Please send a message if this was expected. ${smsSignature()}`;

/** Tests: start again from the seed. */
export function resetAttendanceStore() {
  scheduleStore.reset("attendance");
  store = null;
}

const touch = () => {
  db().version++;
};
const nextId = (prefix: string) => `${prefix}-${idTag(currentSchoolId())}${Date.now().toString(36)}-${db().seq++}`;
const todayIso = () => db().today;
const ref = (s: RosterStudent): PersonRef => ({ id: s.id, name: s.name, photoUrl: s.photoUrl });
const addDays = (iso: string, n: number) => isoDay(shift(parseIsoDay(iso), { days: n }));
const round1 = (n: number) => Math.round(n * 10) / 10;

const clockHHMM = () => {
  const c = schoolNow();
  return fromMinutes(c.getHours() * 60 + c.getMinutes());
};

/* ── Days, holidays & records ─────────────────────────────────────────── */

/** A holiday, a weekly day off, or null for a school day. */
function holidayOn(date: string): Holiday | null {
  const h = db().holidays.find((x) => x.from <= date && date <= x.to);
  if (h) return h;
  if (!isWorkingDay(parseIsoDay(date), db().rules)) return { id: "day-off", name: "Weekly day off", from: date, to: date, days: 1 };
  return null;
}

const isSchoolDay = (date: string) => holidayOn(date) === null;

/** Previous school day before `date` (within 14 days). */
function previousSchoolDay(date: string): string | null {
  for (let i = 1; i <= 14; i++) {
    const d = addDays(date, -i);
    if (isSchoolDay(d)) return d;
  }
  return null;
}

/** The last `n` school days up to and including `date`. */
function schoolDaysUntil(date: string, n: number): string[] {
  const out: string[] = [];
  for (let i = 0; out.length < n && i < n * 3; i++) {
    const d = addDays(date, -i);
    if (d <= todayIso() && isSchoolDay(d)) out.push(d);
  }
  return out.reverse();
}

function materialise(date: string): Map<string, AttendanceRecord> {
  const s = db();
  const cached = s.days.get(date);
  if (cached) return cached;
  const map = new Map<string, AttendanceRecord>();
  const future = date > s.today;
  for (const st of s.students.values()) {
    map.set(
      st.id,
      future
        ? {
            studentId: st.id,
            sectionId: st.sectionId,
            date,
            status: null,
            checkInAt: null,
            method: null,
            deviceId: null,
            confidence: null,
            needsReview: false,
            note: null,
            parentNotifiedAt: null,
            leaveId: null,
            markedBy: "auto",
          }
        : historicalRecord(st, s.propensity[st.id] ?? 0.9, date, s.rules),
    );
  }
  // Approved leave covering this day excuses those students.
  let records = [...map.values()];
  for (const l of s.leaves) if (l.status === "approved" && l.from <= date && date <= l.to) records = applyApprovedLeave(records, { id: l.id, studentId: l.student.id, from: l.from, to: l.to });
  const out = new Map(records.map((r) => [r.studentId, r]));
  s.days.set(date, out);
  return out;
}

/**
 * The rules as they stand on a date: the gate / start / late / absent times
 * move with that day's first bell (winter timing starts later, exam days
 * report later), keeping the school's offsets.
 */
function rulesOn(date: string, rules: AttendanceRules): AttendanceRules {
  const delta = getTimetableFacts().dayStartShift(date);
  if (!delta) return rules;
  const move = (t: string) => fromMinutes(toMinutes(t) + delta);
  const h = rules.hours;
  return { ...rules, hours: { ...h, gateOpens: move(h.gateOpens), schoolStart: move(h.schoolStart), lateAfter: move(h.lateAfter), absentAfter: move(h.absentAfter) } };
}

/** Today's housekeeping: after "Mark Absent After", unmarked students become absent and parents are told. */
function ensureToday() {
  const s = db();
  if (s.paused) return;
  const day = materialise(s.today);
  const changed = autoMarkAbsent([...day.values()], rulesOn(s.today, s.rules), clockHHMM());
  if (!changed.length) return;
  const now = clockHHMM();
  for (const r of changed) day.set(r.studentId, { ...r, parentNotifiedAt: s.rules.actions.notifyParents ? now : null });
  s.pending = s.pending.filter((id) => day.get(id)?.status === null);
  if (s.rules.actions.notifyParents) {
    s.followUps.unshift(
      ...notifyParents(
        changed.slice(0, 6).flatMap((r) => {
          const st = s.students.get(r.studentId);
          return st ? [{ student: ref(st), classLabel: s.sectionById.get(st.sectionId)?.label ?? "", parentPhone: parentPhoneOf(st) }] : [];
        }),
        s.rules.notifications.channels,
        schoolNow(),
        "fu-auto",
      ),
    );
    toParents(changed.map((r) => r.studentId), { source: "attendance", trigger: "Student absent", automationId: "auto-absent", channels: s.rules.notifications.channels, title: "Absence alert", body: absenceText(), kind: "alert", label: "Parents of absent students" });
  }
  touch();
  tellClassTeachers(changed.map((r) => r.studentId), s.today, "Absent after the cut-off");
}

/** A student's leave was decided: close the requests and tell the family. */
function decided(l: StudentLeaveRequest, approved: boolean) {
  auditService.record({ module: "attendance", area: "leave", action: approved ? "approved" : "rejected", item: `Leave of ${l.student.name}, ${formatDateRange(l.from, l.to)}`, record: { module: "attendance", type: "leave of", id: l.id, label: l.student.name, route: "/attendance/leave" }, changes: [{ field: "status", label: "Leave request", before: "Pending", after: approved ? "Approved" : "Rejected" }], reason: l.rejectReason ?? null, targets: [l.student.id] });
  resolveNotification({ module: "attendance", recordId: l.id, types: ["student-leave-requested"], outcome: approved ? "Approved" : "Rejected" });
  emitNotification(approved ? "leave-approved" : "leave-rejected", { id: l.id, to: { studentIds: [l.student.id] }, data: { person: l.student.name, dates: formatDateRange(l.from, l.to), by: currentSubject().name, reason: l.rejectReason ?? "" } });
}

/** Class teachers hear about absences in the app; parents hear through Communication. */
function tellClassTeachers(studentIds: string[], date: string, rule?: string) {
  const s = db();
  for (const id of studentIds) {
    const st = s.students.get(id);
    if (!st) continue;
    const section = s.sectionById.get(st.sectionId);
    const [classId, letter = ""] = st.sectionId.split("-");
    emitNotification("student-absent", { id: `${id}:${date}`, member: id, auto: rule, to: { sectionIds: [st.sectionId], studentIds: [id] }, data: { person: st.name, className: `Class ${section?.label ?? ""}`, classId, section: letter, sectionId: st.sectionId, date: formatDate(date) } });
    // The student's own app says so too (a mistake gets caught early).
    emitNotification("student-marked-absent", { id: `${id}:${date}`, auto: rule, to: { studentIds: [id] }, data: { date: formatDate(date) } });
  }
}

const recordsOf = (date: string, sectionId: string) => (db().rosters[sectionId] ?? []).map((st) => materialise(date).get(st.id)).filter((r): r is AttendanceRecord => Boolean(r));

function countsOf(records: AttendanceRecord[]): StatusCounts {
  const c: StatusCounts = { enrolled: records.length, present: 0, late: 0, absent: 0, excused: 0, unmarked: 0 };
  for (const r of records) {
    if (r.status === null) c.unmarked++;
    else c[r.status]++;
  }
  return c;
}

const sum = (list: StatusCounts[]): StatusCounts =>
  list.reduce(
    (a, c) => ({
      enrolled: a.enrolled + c.enrolled,
      present: a.present + c.present,
      late: a.late + c.late,
      absent: a.absent + c.absent,
      excused: a.excused + c.excused,
      unmarked: a.unmarked + c.unmarked,
    }),
    { enrolled: 0, present: 0, late: 0, absent: 0, excused: 0, unmarked: 0 },
  );

function stateOf(date: string, sectionId: string, counts: StatusCounts): RegisterState {
  const stored = db().states.get(`${date}|${sectionId}`);
  if (stored) return stored;
  // Nothing to mark in a section without students yet.
  if (date < todayIso() || !counts.enrolled) return "completed";
  return counts.unmarked === counts.enrolled ? "not-marked" : "in-progress";
}

function primaryMethod(records: AttendanceRecord[]): CheckInMethod | null {
  const n = new Map<CheckInMethod, number>();
  for (const r of records) if (r.method) n.set(r.method, (n.get(r.method) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function classSummary(date: string, sec: SectionRef): ClassAttendanceSummary {
  const records = recordsOf(date, sec.sectionId);
  const counts = countsOf(records);
  return {
    ...sec,
    ...counts,
    teacher: getStaffFacts().classTeacherOf(sec.sectionId),
    pct: ratePct(counts),
    state: stateOf(date, sec.sectionId, counts),
    needsReview: records.filter((r) => r.needsReview).length,
  };
}

/* ── Data scope: what the acting user may see (lib/access) ────────────── */

/** Keeps the rows of sections this user may see (a class teacher: their own class). */
function mine<T extends { sectionId: string }>(rows: T[]): T[] {
  const limit = sectionLimit("attendance");
  return limit ? rows.filter((r) => limit.has(r.sectionId)) : rows;
}
const mySections = () => mine(db().sections);

function assertSection(sectionId: string) {
  const limit = sectionLimit("attendance");
  if (limit && !limit.has(sectionId)) throw new ServiceError("You don't have access to this class.");
}

/** A day's records, within the user's scope. */
const myRecords = (date: string) => mine([...materialise(date).values()]);
const myLeaves = () => mine(db().leaves);

const allClasses = (date: string) => mySections().map((sec) => classSummary(date, sec));
const dayCounts = (date: string) => sum(allClasses(date));
const dayPct = (date: string) => ratePct(dayCounts(date));

/** One number per school day (oldest first) for KPI sparklines. */
const seriesOf = (date: string, n: number, pick: (c: StatusCounts) => number) => schoolDaysUntil(date, n).map((d) => pick(dayCounts(d)));

/* ── Overview (Hub) ───────────────────────────────────────────────────── */

const EMPTY_COUNTS: StatusCounts = { enrolled: 0, present: 0, late: 0, absent: 0, excused: 0, unmarked: 0 };

function overview(date: string): AttendanceOverview {
  if (date === todayIso()) ensureToday();
  const holiday = holidayOn(date);
  const c = dayCounts(date);
  const pct = ratePct(c);
  const lastWeek = addDays(date, -7);
  const prev = previousSchoolDay(date);
  const staff = getStaffFacts().daySummary(date);
  const staffPct = staff.total ? Math.round((staff.present / staff.total) * 100) : 0;
  const staffLastWeek = getStaffFacts().presentPct(lastWeek);
  const prevCounts = prev ? dayCounts(prev) : null;
  const records = myRecords(date);
  return {
    date,
    holiday,
    students: { ...c, pct, deltaPct: isSchoolDay(lastWeek) ? round1(pct - dayPct(lastWeek)) : 0, checkIns: c.present + c.late },
    teachers: { present: staff.present, total: staff.total, pct: staffPct, deltaPct: staffLastWeek === null ? 0 : staffPct - staffLastWeek },
    late: { value: c.late, delta: prevCounts ? c.late - prevCounts.late : 0, trend: seriesOf(date, 10, (x) => x.late) },
    absent: {
      value: c.absent + c.excused,
      delta: prevCounts ? c.absent + c.excused - (prevCounts.absent + prevCounts.excused) : 0,
      trend: seriesOf(date, 10, (x) => x.absent + x.excused),
      parentsNotified: records.filter((r) => r.parentNotifiedAt).length,
      excused: c.excused,
    },
    devices: { online: db().devices.filter((d) => d.status === "online").length, total: db().devices.length },
  };
}

const SLOT_MINUTES = 15;

function hourly(date: string): HourlyPoint[] {
  const records = myRecords(date).filter((r) => r.checkInAt);
  const live = date === todayIso();
  const now = toMinutes(clockHHMM());
  const out: HourlyPoint[] = [];
  let cumulative = 0;
  for (let m = toMinutes("07:00"); m <= toMinutes("10:00"); m += SLOT_MINUTES) {
    const count = records.filter((r) => {
      const t = toMinutes(r.checkInAt ?? "00:00");
      return t > m - SLOT_MINUTES && t <= m;
    }).length;
    cumulative += count;
    const future = live && m > now;
    out.push({ time: fromMinutes(m), label: formatTime(fromMinutes(m)), count: future ? 0 : count, cumulative: future ? 0 : cumulative, future });
  }
  return out;
}

const METHODS: CheckInMethod[] = ["face", "rfid", "qr", "manual"];

function methodBreakdown(date: string): MethodShare[] {
  const arrived = myRecords(date).filter((r) => r.method);
  return METHODS.map((method) => {
    const count = arrived.filter((r) => r.method === method).length;
    return { method, count, pct: arrived.length ? Math.round((count / arrived.length) * 100) : 0 };
  });
}

function atRiskRows(): AtRiskStudent[] {
  const s = db();
  const days = schoolDaysUntil(todayIso(), 30);
  const rows: AtRiskStudent[] = [];
  for (const st of s.students.values()) {
    // Cheap pre-filter: only students whose usual rate is low can fall below a sane threshold.
    if ((s.propensity[st.id] ?? 1) > 0.86) continue;
    const recs = days.map((d) => materialise(d).get(st.id));
    const counted = recs.filter((r) => r && r.status !== null && r.status !== "excused");
    const attended = counted.filter((r) => r?.status === "present" || r?.status === "late").length;
    const pct = counted.length ? Math.round((attended / counted.length) * 100) : 100;
    const weekly = Array.from({ length: 6 }, (_, w) => {
      const slice = recs.slice(w * 5, w * 5 + 5).filter((r) => r && r.status !== null && r.status !== "excused");
      return slice.length ? Math.round((slice.filter((r) => r?.status === "present" || r?.status === "late").length / slice.length) * 100) : pct;
    });
    rows.push({
      student: ref(st),
      classLabel: s.sectionById.get(st.sectionId)?.label ?? "",
      sectionId: st.sectionId,
      pct,
      trend: weekly,
      absentDays: recs.filter((r) => r?.status === "absent").length,
      hasPlan: s.plans.has(st.id),
    });
  }
  return flagAtRisk(rows, s.rules.atRiskThreshold);
}

let atRiskMemo: { version: number; threshold: number; rows: AtRiskStudent[] } | null = null;
tenantState("attendance-at-risk", { init: () => null as typeof atRiskMemo, save: () => atRiskMemo, load: (s) => (atRiskMemo = s) });
function atRisk(): AtRiskStudent[] {
  const s = db();
  if (atRiskMemo && atRiskMemo.version === s.version && atRiskMemo.threshold === s.rules.atRiskThreshold) return atRiskMemo.rows;
  const rows = atRiskRows();
  atRiskMemo = { version: s.version, threshold: s.rules.atRiskThreshold, rows };
  return rows;
}
const myAtRisk = () => mine(atRisk());

function needsAttention(date: string): NeedsAttention {
  const offline = db().devices.filter((d) => d.status === "offline");
  return {
    unmarkedClasses: allClasses(date).filter((c) => c.state === "not-marked").length,
    pendingLeave: myLeaves().filter((l) => l.status === "pending").length,
    atRisk: myAtRisk().length,
    offlineDevices: offline.length,
    offlineDeviceId: offline[0]?.id ?? null,
  };
}

/* ── Student attendance ───────────────────────────────────────────────── */

function studentSummary(q: StudentAttendanceQuery): StudentAttendanceSummary {
  if (q.date === todayIso()) ensureToday();
  const all = allClasses(q.date);
  const term = (q.q ?? "").trim().toLowerCase();
  const scoped = all.filter(
    (c) =>
      (!q.classId || q.classId === "all" || c.classId === q.classId) &&
      (!q.sectionId || q.sectionId === "all" || c.section === q.sectionId || c.sectionId === q.sectionId) &&
      (!q.shift || q.shift === "all" || c.shift === q.shift) &&
      (!q.method || q.method === "all" || primaryMethod(recordsOf(q.date, c.sectionId)) === q.method) &&
      (!term || `${c.className} ${c.section} ${c.label} ${c.teacher?.name ?? ""}`.toLowerCase().includes(term)),
  );
  const stateCounts: Record<RegisterState, number> = { completed: 0, "in-progress": 0, "not-marked": 0 };
  for (const c of scoped) stateCounts[c.state]++;
  const classes = scoped.filter((c) => !q.state || q.state === "all" || c.state === q.state);
  const totals = sum(scoped);
  const prev = previousSchoolDay(q.date);
  const prevTotals = prev ? sum(db().sections.filter((s) => scoped.some((c) => c.sectionId === s.sectionId)).map((s) => countsOf(recordsOf(prev, s.sectionId)))) : null;
  const lastWeek = addDays(q.date, -7);
  const pct = ratePct(totals);
  return {
    date: q.date,
    holiday: holidayOn(q.date),
    overall: { pct, deltaPct: isSchoolDay(lastWeek) ? round1(pct - dayPct(lastWeek)) : 0, trend: schoolDaysUntil(q.date, 10).map(dayPct) },
    present: { value: totals.present + totals.late, delta: prevTotals ? totals.present + totals.late - (prevTotals.present + prevTotals.late) : 0, trend: seriesOf(q.date, 10, (x) => x.present + x.late) },
    late: { value: totals.late, delta: prevTotals ? totals.late - prevTotals.late : 0, trend: seriesOf(q.date, 10, (x) => x.late) },
    absent: { value: totals.absent + totals.excused, excused: totals.excused, delta: prevTotals ? totals.absent + totals.excused - (prevTotals.absent + prevTotals.excused) : 0, trend: seriesOf(q.date, 10, (x) => x.absent + x.excused) },
    classes,
    stateCounts,
  };
}

const RANGE_DAYS: Record<TrendRange, number> = { "7d": 7, "30d": 30, term: 90 };
const SHORT_DATE = { format: (d: Date) => formatDate(d, { style: "dayMonth" }) };

function trend(range: TrendRange, classId?: string, sectionId?: string, end = todayIso()): TrendPoint[] {
  const selected = mySections().filter((sec) => (classId && classId !== "all" ? sec.classId === classId : false) && (!sectionId || sectionId === "all" || sec.section === sectionId || sec.sectionId === sectionId));
  const n = RANGE_DAYS[range];
  return Array.from({ length: n }, (_, i) => addDays(end, i - n + 1)).map((date) => {
    const off = !isSchoolDay(date);
    return {
      date,
      label: SHORT_DATE.format(parseIsoDay(date)),
      overall: off ? null : dayPct(date),
      selected: off || !selected.length ? null : ratePct(sum(selected.map((sec) => countsOf(recordsOf(date, sec.sectionId))))),
      off,
    };
  });
}

function lowest(date: string): ClassAttendanceSummary[] {
  return allClasses(date)
    .filter((c) => c.state !== "not-marked")
    .sort((a, b) => a.pct - b.pct)
    .slice(0, 5);
}

function calendar(month: string, classId?: string, sectionId?: string): CalendarDay[] {
  const [y, m] = month.split("-").map(Number);
  const daysIn = new Date(y, m, 0).getDate();
  const scope = mySections().filter((sec) => (!classId || classId === "all" || sec.classId === classId) && (!sectionId || sectionId === "all" || sec.section === sectionId));
  return Array.from({ length: daysIn }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, "0")}`;
    const h = holidayOn(date);
    if (h) return { date, pct: null, holiday: h.name };
    if (date > todayIso()) return { date, pct: null, holiday: null };
    return { date, pct: ratePct(sum(scope.map((sec) => countsOf(recordsOf(date, sec.sectionId))))), holiday: null };
  });
}

/* ── Register ─────────────────────────────────────────────────────────── */

function requireSection(classId: string, sectionId: string): SectionRef {
  const sec = db().sections.find((x) => x.classId === classId && (x.sectionId === sectionId || x.section === sectionId));
  if (!sec) throw new ServiceError("Class not found.");
  assertSection(sec.sectionId);
  return sec;
}

function register(classId: string, sectionId: string, date: string): ClassRegister {
  if (date === todayIso()) ensureToday();
  const sec = requireSection(classId, sectionId);
  const records = recordsOf(date, sec.sectionId);
  const counts = countsOf(records);
  const state = stateOf(date, sec.sectionId, counts);
  return {
    section: sec,
    teacher: getStaffFacts().classTeacherOf(sec.sectionId),
    date,
    holiday: holidayOn(date),
    state,
    autoMarkedAt: date <= todayIso() && counts.unmarked < counts.enrolled ? (date === todayIso() ? "09:15" : "09:30") : null,
    entries: (db().rosters[sec.sectionId] ?? []).map((student) => ({ student, record: { ...(materialise(date).get(student.id) as AttendanceRecord) } })),
  };
}

function applyUpdates(updates: AttendanceUpdate[]) {
  assertCan("attendance.edit");
  for (const sectionId of new Set(updates.map((u) => u.sectionId))) assertSection(sectionId);
  const s = db();
  const now = clockHHMM();
  const touched = new Set<string>();
  const absentNow: string[] = [];
  for (const u of updates) {
    const day = materialise(u.date);
    const cur = day.get(u.studentId);
    if (!cur) continue;
    const becameAbsent = u.status === "absent" && cur.status !== "absent";
    if (becameAbsent && u.date === s.today) absentNow.push(u.studentId);
    day.set(u.studentId, {
      ...cur,
      status: u.status,
      markedBy: "manual",
      needsReview: false,
      note: null,
      parentNotifiedAt: becameAbsent && s.rules.actions.notifyParents && u.date === s.today ? now : u.status === "absent" ? cur.parentNotifiedAt : null,
    });
    touched.add(`${u.date}|${u.sectionId}`);
    if (u.date === s.today && u.status !== null) s.pending = s.pending.filter((id) => id !== u.studentId);
  }
  // Saving a register confirms it.
  for (const key of touched) s.states.set(key, "completed");
  touch();
  for (const key of touched) {
    const [date, sectionId] = key.split("|");
    const saved = updates.filter((u) => u.date === date && u.sectionId === sectionId);
    const label = `Class ${s.sectionById.get(sectionId)?.label ?? sectionId}, ${formatDate(date)}`;
    auditService.record({ module: "attendance", area: "register", action: "updated", item: `Attendance saved for ${label}: ${saved.length} students`, record: { module: "attendance", type: "register", id: `${sectionId}:${date}`, label, route: `/attendance/students/${sectionId.replace("-", "/")}?date=${date}` }, targets: saved.map((u) => u.studentId), meta: { students: saved.length } });
  }
  if (!absentNow.length) return;
  if (s.rules.actions.notifyParents) toParents(absentNow, { source: "attendance", trigger: "Student absent", automationId: "auto-absent", channels: s.rules.notifications.channels, title: "Absence alert", body: absenceText(), kind: "alert", label: "Parents of absent students" });
  tellClassTeachers(absentNow, s.today);
  // An absence may take someone below the attendance limit.
  for (const row of atRisk().filter((r) => absentNow.includes(r.student.id))) {
    emitNotification("student-at-risk", { id: row.student.id, member: row.student.id, auto: "Attendance below the limit", to: { sectionIds: [row.sectionId] }, data: { person: row.student.name, className: `Class ${row.classLabel}`, reason: `Attendance ${row.pct}%`, date: s.today } });
  }
}

function periods(sectionId: string, date: string): PeriodAttendance[] {
  assertSection(sectionId);
  const s = db();
  const base = ratePct(countsOf(recordsOf(date, sectionId)));
  const live = date === s.today;
  const now = toMinutes(clockHHMM());
  const rand = rngFor(`att-periods-${sectionId}-${date}`);
  // Class periods of that date's bell schedule (special days included).
  return getTimetableFacts().periodsFor(date).map(({ number, start }) => ({
    period: number,
    label: `P${number}`,
    pct: (live && toMinutes(start) > now) || date > s.today ? null : Math.max(0, Math.min(100, Math.round(base + (rand() - 0.6) * 4))),
  }));
}

function spotlight(studentId: string): StudentSpotlight {
  const s = db();
  const st = s.students.get(studentId);
  if (!st) throw new ServiceError("Student not found.");
  assertSection(st.sectionId);
  const statusOn = (date: string): AttendanceStatus | null => (date > s.today ? null : holidayOn(date) ? "holiday" : (materialise(date).get(studentId)?.status ?? null));
  const pctOver = (days: string[]) => {
    const counted = days.map((d) => materialise(d).get(studentId)).filter((r) => r && r.status !== null && r.status !== "excused");
    return counted.length ? Math.round((counted.filter((r) => r?.status === "present" || r?.status === "late").length / counted.length) * 100) : 100;
  };
  const last30 = schoolDaysUntil(s.today, 30);
  const prev30 = schoolDaysUntil(addDays(last30[0] ?? s.today, -1), 30);
  // Three weeks, Monday first, ending with this week.
  const today = parseIsoDay(s.today);
  const monday = shift(today, { days: -((today.getDay() + 6) % 7) - 14 });
  const weeks = Array.from({ length: 3 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = isoDay(shift(monday, { days: w * 7 + d }));
      return { date, status: statusOn(date) };
    }),
  );
  return {
    student: st,
    pct: pctOver(last30),
    deltaPct: pctOver(last30) - pctOver(prev30),
    weeks,
    last5: schoolDaysUntil(s.today, 5).map((date) => ({ date, status: statusOn(date) })),
  };
}

/** One student's own attendance at a glance (student app): today, this month, the present streak. */
export interface OwnAttendance {
  date: string;
  /** A holiday or the weekly day off: nothing to mark. */
  holiday: string | null;
  status: AttendanceRecord["status"];
  checkInAt: string | null;
  method: CheckInMethod | null;
  /** Attended ÷ marked school days this month; null before any are marked. */
  monthPct: number | null;
  monthDays: number;
  /** School days in a row, present or late, up to the last marked one. */
  streak: number;
}

function ownAttendance(studentId: string): OwnAttendance | null {
  const s = db();
  ensureToday();
  const st = s.students.get(studentId);
  if (!st) return null;
  const allowed = studentFilter("attendance");
  if (allowed && !allowed({ studentId, sectionId: st.sectionId })) throw new ServiceError("You can only see your own attendance.");
  const today = s.today;
  const holiday = holidayOn(today);
  const rec = holiday ? null : (materialise(today).get(studentId) ?? null);
  const monthStart = `${today.slice(0, 8)}01`;
  const marked = schoolDaysUntil(today, 31)
    .filter((d) => d >= monthStart)
    .map((d) => materialise(d).get(studentId))
    .filter((r): r is AttendanceRecord => !!r && r.status !== null && r.status !== "excused");
  const attended = marked.filter((r) => r.status === "present" || r.status === "late").length;
  let streak = 0;
  for (const d of schoolDaysUntil(today, 90).reverse()) {
    const status = materialise(d).get(studentId)?.status ?? null;
    if (status === null && d === today) continue;
    if (status === "present" || status === "late") streak++;
    else if (status !== "excused") break;
  }
  return {
    date: today,
    holiday: holiday?.name ?? null,
    status: rec?.status ?? null,
    checkInAt: rec?.checkInAt ?? null,
    method: rec?.method ?? null,
    monthPct: marked.length ? Math.round((attended / marked.length) * 100) : null,
    monthDays: marked.length,
    streak,
  };
}

/** One student's month, day by day (student app calendar). Own record only. */
export interface OwnAttendanceDay {
  date: string;
  /** "holiday" for holidays and the weekly day off; null = not marked (or still to come). */
  status: AttendanceRecord["status"] | "holiday";
  holiday: string | null;
  checkInAt: string | null;
  method: CheckInMethod | null;
  /** Why the student was away: the approved leave's reason, if any. */
  reason: string | null;
}

export interface OwnAttendanceMonth {
  month: string;
  days: OwnAttendanceDay[];
  monthStats: { pct: number | null; present: number; late: number; absent: number; excused: number };
  term: { name: string; pct: number | null; present: number; late: number; absent: number; excused: number };
  /** This school year's absences, latest first, with whether they were excused. */
  absences: { date: string; excused: boolean; reason: string | null }[];
  /** Pending and decided leave requests for this student. */
  leaves: { id: string; from: string; to: string; reason: string; status: StudentLeaveRequest["status"]; submittedBy: string }[];
}

function assertOwn(studentId: string) {
  const st = db().students.get(studentId);
  const allowed = studentFilter("attendance");
  if (!st || (allowed && !allowed({ studentId, sectionId: st.sectionId }))) throw new ServiceError("You can only see your own attendance.");
  return st;
}

function ownMonth(studentId: string, month: string): OwnAttendanceMonth {
  const s = db();
  ensureToday();
  assertOwn(studentId);
  const leaveOf = (date: string) => s.leaves.find((l) => l.student.id === studentId && l.status === "approved" && l.from <= date && date <= l.to) ?? null;
  const dayOf = (date: string): OwnAttendanceDay => {
    const h = holidayOn(date);
    if (h) return { date, status: "holiday", holiday: h.name, checkInAt: null, method: null, reason: null };
    const r = date <= s.today ? (materialise(date).get(studentId) ?? null) : null;
    const leave = r?.status === "excused" || r?.status === "absent" ? leaveOf(date) : null;
    return { date, status: r?.status ?? null, holiday: null, checkInAt: r?.checkInAt ?? null, method: r?.method ?? null, reason: leave?.reason ?? r?.note ?? null };
  };
  const first = parseIsoDay(`${month}-01`);
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const days = Array.from({ length: count }, (_, i) => dayOf(`${month}-${String(i + 1).padStart(2, "0")}`));
  const stats = (list: OwnAttendanceDay[]) => {
    const n = (k: string) => list.filter((d) => d.status === k).length;
    const present = n("present");
    const late = n("late");
    const absent = n("absent");
    const counted = present + late + absent;
    return { pct: counted ? Math.round(((present + late) / counted) * 100) : null, present, late, absent, excused: n("excused") };
  };
  const year = currentYear(activeYears());
  const term = termOn(year, s.today);
  const termFrom = term?.start ?? addDays(s.today, -90);
  const yearFrom = year?.start ?? addDays(s.today, -180);
  const span = (from: string) => {
    const out: OwnAttendanceDay[] = [];
    for (let d = from; d <= s.today; d = addDays(d, 1)) out.push(dayOf(d));
    return out;
  };
  const termDays = span(termFrom);
  const yearDays = termFrom <= yearFrom ? termDays : span(yearFrom);
  return {
    month,
    days,
    monthStats: stats(days.filter((d) => d.date <= s.today)),
    term: { name: term?.name ?? "This term", ...stats(termDays) },
    absences: yearDays
      .filter((d) => d.status === "absent" || d.status === "excused")
      .reverse()
      .map((d) => ({ date: d.date, excused: d.status === "excused", reason: d.reason })),
    leaves: s.leaves.filter((l) => l.student.id === studentId).map((l) => ({ id: l.id, from: l.from, to: l.to, reason: l.reason, status: l.status, submittedBy: l.submittedBy })),
  };
}

/** A senior student asks for leave themselves; it joins the usual approval flow. */
function requestOwnLeave(studentId: string, input: { type: StudentLeaveRequest["type"]; from: string; to: string; reason: string; attachmentName?: string | null }): StudentLeaveRequest {
  const s = db();
  const st = assertOwn(studentId);
  if (!input.reason.trim()) throw new ServiceError("Say why you need leave.");
  if (input.to < input.from) throw new ServiceError("The end date is before the start date.");
  if (input.from < s.today) throw new ServiceError("Leave can't start in the past.");
  if (s.leaves.some((l) => l.student.id === studentId && l.status === "pending" && l.from <= input.to && input.from <= l.to)) throw new ServiceError("You already asked for leave on these days.");
  const l: StudentLeaveRequest = {
    id: nextId("sl"),
    student: ref(st),
    classLabel: s.sectionById.get(st.sectionId)?.label ?? "",
    sectionId: st.sectionId,
    type: input.type,
    from: input.from,
    to: input.to,
    days: schoolDaysBetween(input.from, input.to),
    reason: input.reason.trim(),
    submittedBy: "Student",
    channel: "student-app",
    attachment: input.attachmentName ? { name: input.attachmentName, kind: /\.pdf$/i.test(input.attachmentName) ? "pdf" : "image" } : null,
    status: "pending",
    submittedAt: new Date().toISOString(),
    decidedAt: null,
    rejectReason: null,
  };
  s.leaves.unshift(l);
  touch();
  emitNotification("student-leave-requested", { id: l.id, to: { sectionIds: [l.sectionId], studentIds: [l.student.id] }, data: { person: l.student.name, className: `Class ${l.classLabel}`, dates: formatDateRange(l.from, l.to), reason: l.reason } });
  return { ...l };
}

/* ── Live & devices ───────────────────────────────────────────────────── */

function devicesWithCounts(): Device[] {
  const counts = new Map<string, number>();
  for (const r of materialise(todayIso()).values()) if (r.deviceId) counts.set(r.deviceId, (counts.get(r.deviceId) ?? 0) + 1);
  return db().devices.map((d) => ({ ...d, countToday: d.status === "offline" ? 0 : (counts.get(d.id) ?? 0) }));
}

function liveOverview(): LiveOverview {
  const s = db();
  ensureToday();
  const c = dayCounts(s.today);
  const prev = previousSchoolDay(s.today);
  const prevArrived = prev ? (() => {
    const pc = dayCounts(prev);
    return pc.present + pc.late;
  })() : 0;
  const arrived = c.present + c.late;
  const online = s.devices.filter((d) => d.status === "online").length;
  const curve = hourly(s.today).filter((p) => !p.future).map((p) => p.cumulative);
  return {
    checkIns: { value: arrived, delta: prevArrived ? Math.round(((arrived - prevArrived) / prevArrived) * 100) : 0, trend: curve },
    devices: { online, total: s.devices.length, delta: 1 },
    avgCheckInSec: { value: 3.2, delta: -0.4, trend: [4.1, 3.9, 3.8, 3.6, 3.5, 3.6, 3.3, 3.2] },
    accuracy: { value: 98.6, delta: 0.1 },
    autoMarkingPaused: s.paused,
  };
}

function arrivals(date: string): ArrivalSlot[] {
  const records = [...materialise(date).values()].filter((r) => r.checkInAt);
  const live = date === todayIso();
  const now = toMinutes(clockHHMM());
  const out: ArrivalSlot[] = [];
  for (let m = toMinutes("07:30"); m <= toMinutes("09:30"); m += SLOT_MINUTES) {
    const time = fromMinutes(m);
    const future = live && m > now;
    out.push({
      time,
      label: formatTime(time).replace(" AM", "").replace(" PM", ""),
      count: future ? null : records.filter((r) => {
        const t = toMinutes(r.checkInAt ?? "00:00");
        return t >= m && t < m + SLOT_MINUTES;
      }).length,
      future,
    });
  }
  return out;
}

/**
 * Dev simulation step: one student who hasn't arrived yet checks in now
 * (or a face the cameras can't match). Returns null when auto-marking is
 * paused or nobody is left. Capped so the demo's totals stay believable.
 */
export function nextLiveCheckin(): CheckInEvent | null {
  const s = db();
  if (s.paused || s.simulated >= 40) return null;
  const day = materialise(s.today);
  const rand = rngFor(`att-live-${s.seq}-${Date.now()}`);
  const at = schoolNow();
  // Keep the clock moving on the frozen demo morning.
  const minute = at.getHours() * 60 + at.getMinutes() + (at.getSeconds() === 0 ? Math.floor(s.simulated / 3) : 0);
  const time = `${fromMinutes(minute)}:${String(Math.floor(rand() * 60)).padStart(2, "0")}`;
  const stamp = new Date(at.getFullYear(), at.getMonth(), at.getDate(), Math.floor(minute / 60), minute % 60, Number(time.slice(-2)));
  s.simulated++;
  // Every 7th event: an unrecognised face.
  if (s.simulated % 7 === 0) {
    const ev: CheckInEvent = {
      id: nextId("evt"),
      at: stamp.toISOString(),
      time,
      studentId: null,
      studentName: "Unrecognised face",
      photoUrl: null,
      classLabel: "—",
      method: "face",
      location: "Main Gate",
      deviceId: "dev-cam-main",
      confidence: 0.4 + rand() * 0.1,
      result: "unknown",
    };
    s.events.unshift(ev);
    touch();
    return ev;
  }
  // Not-yet-arrived first, then absent students arriving late (not excused ones).
  const candidate =
    s.pending.find((id) => day.get(id)?.status === null) ??
    [...day.values()].find((r) => r.status === "absent" && !r.needsReview && r.sectionId !== "c8-A")?.studentId;
  const st = candidate ? s.students.get(candidate) : undefined;
  const cur = candidate ? day.get(candidate) : undefined;
  if (!st || !cur) return null;
  const method = s.rules.methods.face ? pickMethod(rand) : "rfid";
  const loc = locationFor(rand, method);
  const result = classifyCheckin(fromMinutes(minute), rulesOn(s.today, s.rules));
  day.set(st.id, {
    ...cur,
    status: result === "late" ? "late" : "present",
    checkInAt: fromMinutes(minute),
    method,
    deviceId: loc.deviceId,
    confidence: method === "face" ? 0.93 + rand() * 0.06 : null,
    markedBy: method === "manual" ? "manual" : "auto",
  });
  s.pending = s.pending.filter((id) => id !== st.id);
  const ev: CheckInEvent = {
    id: nextId("evt"),
    at: stamp.toISOString(),
    time,
    studentId: st.id,
    studentName: st.name,
    photoUrl: st.photoUrl,
    classLabel: s.sectionById.get(st.sectionId)?.label ?? "",
    method,
    location: loc.location,
    deviceId: loc.deviceId,
    confidence: method === "face" ? 0.95 : null,
    result,
  };
  s.events.unshift(ev);
  touch();
  return ev;
}

export const isAutoMarkingPaused = () => db().paused;

/* ── Follow-ups & alerts ──────────────────────────────────────────────── */

function followUps(q: FollowUpQuery): FollowUp[] {
  ensureToday();
  const labels = new Set(mySections().map((s) => s.label));
  return db().followUps.filter((f) => labels.has(f.classLabel) && (!q.status || q.status === "all" || f.status === q.status));
}

function alertsOverview(): AlertsOverview {
  const s = db();
  ensureToday();
  const today = myRecords(s.today);
  const notified = today.filter((r) => r.parentNotifiedAt);
  const risk = myAtRisk();
  const chronic = risk.filter((r) => r.absentDays >= s.rules.late.chronicAfterDays);
  return {
    parentsNotified: {
      value: notified.length,
      delta: 12,
      trend: seriesOf(s.today, 8, (c) => c.absent),
      faces: notified.slice(0, 3).flatMap((r) => {
        const st = s.students.get(r.studentId);
        return st ? [ref(st)] : [];
      }),
    },
    replies: { value: s.followUps.filter((f) => f.parentReply).length + 36, delta: 8, trend: [22, 25, 24, 30, 28, 33, 35, 41] },
    atRisk: { value: risk.length, delta: -2, trend: [27, 26, 26, 25, 24, 25, 24, risk.length] },
    chronic: { value: chronic.length, delta: 1, trend: [5, 6, 6, 6, 7, 6, 7, chronic.length] },
  };
}

/* ── Leave ────────────────────────────────────────────────────────────── */

function leaveStats(): LeaveStats {
  const s = db();
  const weekAgo = addDays(s.today, -7);
  const leaves = myLeaves();
  const onLeave = leaves.filter((l) => l.status === "approved" && l.from <= s.today && s.today <= l.to);
  const counts: Record<StudentLeaveStatus | "all", number> = { pending: 0, approved: 0, rejected: 0, all: leaves.length };
  for (const l of leaves) counts[l.status]++;
  const decided = leaves.filter((l) => l.decidedAt);
  const avg = decided.length ? decided.reduce((n, l) => n + (new Date(l.decidedAt ?? l.submittedAt).getTime() - new Date(l.submittedAt).getTime()) / 3_600_000, 0) / decided.length : 0;
  return {
    pending: { value: counts.pending, trend: [3, 4, 2, 5, 4, 6, 5, counts.pending] },
    approvedThisWeek: {
      value: leaves.filter((l) => l.status === "approved" && (l.decidedAt ?? "") >= weekAgo).length,
      delta: 12,
      trend: [12, 14, 13, 17, 16, 19, 21, 24],
    },
    onLeaveToday: { value: onLeave.length, delta: 2, people: onLeave.map((l) => l.student) },
    avgResponseHrs: { value: round1(avg), delta: -0.5 },
    counts,
  };
}

function leaveCalendar(month: string): LeaveCalendarEntry[] {
  const [y, m] = month.split("-").map(Number);
  const daysIn = new Date(y, m, 0).getDate();
  return Array.from({ length: daysIn }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, "0")}`;
    const h = holidayOn(date);
    return {
      date,
      holiday: h?.name ?? null,
      people: myLeaves()
        .filter((l) => l.status !== "rejected" && l.from <= date && date <= l.to)
        .map((l) => l.student),
    };
  });
}

const LEAVE_TYPES: StudentLeaveType[] = ["sick", "family", "event", "other"];

function leaveByType(): LeaveTypeShare[] {
  const list = myLeaves().filter((l) => l.status !== "rejected");
  return LEAVE_TYPES.map((type) => {
    const count = list.filter((l) => l.type === type).length;
    return { type, count, pct: list.length ? Math.round((count / list.length) * 100) : 0 };
  });
}

function schoolDaysBetween(from: string, to: string): number {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (isSchoolDay(d)) n++;
  return Math.max(1, n);
}

/* ── Reports ──────────────────────────────────────────────────────────── */

const REPORT_TITLE: Record<ReportConfig["type"], string> = {
  daily: "Daily Attendance",
  monthly: "Monthly Attendance",
  "class-wise": "Class-wise Attendance",
  "student-wise": "Student-wise Attendance",
  teacher: "Teacher Attendance",
  defaulters: "Defaulters",
  "late-comers": "Late Comers",
};
const MONTH_YEAR = { format: (d: Date) => formatDate(d, { style: "monthYearLong" }) };

function reportDays(config: ReportConfig): string[] {
  const out: string[] = [];
  const end = config.to > todayIso() ? todayIso() : config.to;
  for (let d = config.from; d <= end; d = addDays(d, 1)) if (isSchoolDay(d)) out.push(d);
  return out.slice(-92);
}

function preview(config: ReportConfig): ReportPreviewData {
  const s = db();
  const days = reportDays(config);
  const sections = mySections().filter((sec) => (config.classId === "all" || sec.classId === config.classId) && (config.sectionId === "all" || sec.section === config.sectionId || sec.sectionId === config.sectionId));
  const title = `${REPORT_TITLE[config.type]} — ${config.from.slice(0, 7) === config.to.slice(0, 7) ? MONTH_YEAR.format(parseIsoDay(config.from)) : `${config.from} to ${config.to}`}`;
  const rowFor = (label: string, records: (d: string) => AttendanceRecord[], students: number): ReportRow => {
    let present = 0;
    let absent = 0;
    const weekly: number[] = [];
    let bucket: number[] = [];
    for (const d of days) {
      const c = countsOf(records(d));
      const counted = c.enrolled - c.excused - c.unmarked;
      present += c.present + c.late;
      absent += c.absent;
      bucket.push(counted ? ((c.present + c.late) / counted) * 100 : 100);
      if (bucket.length === 5) {
        weekly.push(Math.round(bucket.reduce((a, b) => a + b, 0) / bucket.length));
        bucket = [];
      }
    }
    if (bucket.length) weekly.push(Math.round(bucket.reduce((a, b) => a + b, 0) / bucket.length));
    const pct = present + absent ? round1((present / (present + absent)) * 100) : 0;
    // Days per student (what the register shows) rather than student-days.
    return { label, students, presentDays: Math.round(present / Math.max(1, students)), absentDays: Math.round(absent / Math.max(1, students)), pct, trend: weekly };
  };

  let rows: ReportRow[];
  let rowHeader = "Class";
  if (config.type === "student-wise" || config.type === "defaulters" || config.type === "late-comers") {
    rowHeader = "Student";
    const students = sections.flatMap((sec) => s.rosters[sec.sectionId] ?? []);
    rows = students.map((st) => {
      const row = rowFor(st.name, (d) => [materialise(d).get(st.id)].filter((r): r is AttendanceRecord => Boolean(r)), 1);
      const lateDays = days.filter((d) => materialise(d).get(st.id)?.status === "late").length;
      return { ...row, label: `${st.name} · ${s.sectionById.get(st.sectionId)?.label ?? ""}`, students: config.type === "late-comers" ? lateDays : 1 };
    });
    if (config.type === "defaulters") rows = rows.filter((r) => r.pct < (config.threshold ?? s.rules.atRiskThreshold)).sort((a, b) => a.pct - b.pct);
    else if (config.type === "late-comers") rows = rows.filter((r) => r.students >= 2).sort((a, b) => b.students - a.students);
    else rows = rows.sort((a, b) => a.pct - b.pct);
    rows = rows.slice(0, 60);
  } else if (config.type === "daily") {
    rowHeader = "Date";
    rows = days.map((d) => rowFor(SHORT_DATE.format(parseIsoDay(d)), (x) => (x === d ? sections.flatMap((sec) => recordsOf(d, sec.sectionId)) : []), sections.reduce((n, sec) => n + (s.rosters[sec.sectionId]?.length ?? 0), 0)));
  } else if (config.type === "teacher") {
    rowHeader = "Date";
    rows = days.map((d) => {
      const sum = getStaffFacts().daySummary(d);
      const pct = sum.total ? round1((sum.present / sum.total) * 100) : 0;
      return { label: SHORT_DATE.format(parseIsoDay(d)), students: sum.total, presentDays: sum.present, absentDays: sum.total - sum.present - sum.onLeave, pct, trend: [] };
    });
  } else {
    rows = sections.map((sec) => rowFor(sec.label, (d) => recordsOf(d, sec.sectionId), s.rosters[sec.sectionId]?.length ?? 0));
  }

  // Bars: class-wise (or per row for small reports), lowest one highlighted by the UI.
  const barRows = config.type === "class-wise" || config.type === "monthly" ? rows : sections.map((sec) => rowFor(sec.label, (d) => recordsOf(d, sec.sectionId), 0));
  const bars = barRows.map((r) => ({ label: r.label.split(" · ")[0], pct: Math.round(r.pct) }));
  const sorted = [...barRows].sort((a, b) => b.pct - a.pct);
  const avg = rows.length ? round1(rows.reduce((n, r) => n + r.pct, 0) / rows.length) : 0;
  return {
    title,
    config,
    workingDays: days.length,
    avgPct: avg,
    best: sorted[0] ? { label: sorted[0].label, pct: Math.round(sorted[0].pct) } : null,
    lowest: sorted.at(-1) ? { label: sorted.at(-1)?.label ?? "", pct: Math.round(sorted.at(-1)?.pct ?? 0) } : null,
    bars,
    rowHeader,
    rows,
  };
}

/* ── Scheduled reports ────────────────────────────────────────────────── */

/** The Reports library entry behind each attendance report type. */
const REGISTRY_REPORT: Record<ReportConfig["type"], string> = {
  daily: "attendance-summary",
  monthly: "attendance-register",
  "class-wise": "attendance-summary",
  "student-wise": "term-attendance",
  teacher: "staff-attendance",
  defaulters: "attendance-defaulters",
  "late-comers": "late-arrivals",
};
const REPORT_TYPE: Record<string, ReportConfig["type"]> = {
  "attendance-summary": "daily",
  absentees: "daily",
  "late-arrivals": "late-comers",
  "attendance-register": "monthly",
  "attendance-defaulters": "defaulters",
  "term-attendance": "student-wise",
  "annual-attendance": "student-wise",
};

const attendanceSchedules = () => scheduleStore.forModule("attendance", Object.keys(REPORT_TYPE));

function requireSchedule(id: string): ReportScheduleEntry {
  const found = attendanceSchedules().find((e) => localIdOf(e) === id);
  if (!found) throw new ServiceError("Report not found.");
  return found;
}

/** A stored schedule in the shape the Attendance pages use. */
function scheduledView(e: ReportScheduleEntry): ScheduledReport {
  const today = todayIso();
  const config = (e.meta?.config as ReportConfig | undefined) ?? {
    type: REPORT_TYPE[e.reportId] ?? "daily",
    from: `${today.slice(0, 7)}-01`,
    to: today,
    classId: e.filters.classId ?? "all",
    sectionId: e.filters.sectionId ?? "all",
    format: e.formats[0] ?? "pdf",
  };
  return {
    id: localIdOf(e),
    name: e.name,
    recipient: e.recipients.join(", "),
    scheduleLabel: e.scheduleLabel,
    schedule: e.frequency === "term" ? "monthly" : e.frequency,
    icon: e.icon,
    enabled: e.enabled,
    config,
    lastRunAt: e.lastRunAt,
  };
}

/* ── AI facts (read by aiService) ─────────────────────────────────────── */

/** Data the mock AI builds its insights from. */
export function getAttendanceFacts() {
  const s = db();
  ensureToday();
  const fridays = schoolDaysUntil(s.today, 40).filter((d) => parseIsoDay(d).getDay() === 5);
  const others = schoolDaysUntil(s.today, 40).filter((d) => parseIsoDay(d).getDay() !== 5);
  const sectionPct = (sectionId: string, days: string[]) => {
    const all = days.map((d) => countsOf(recordsOf(d, sectionId)));
    return ratePct(sum(all));
  };
  const drops = s.sections
    .map((sec) => ({ sec, drop: Math.round(sectionPct(sec.sectionId, others) - sectionPct(sec.sectionId, fridays)) }))
    .sort((a, b) => b.drop - a.drop);
  // Students absent on 3+ of the last 5 school days ("this week").
  const week = schoolDaysUntil(s.today, 5);
  const streak = [...s.students.values()].filter((st) => week.filter((d) => materialise(d).get(st.id)?.status === "absent").length >= 3);
  const lastWeek = schoolDaysUntil(s.today, 5);
  const absentAllWeek = [...s.students.values()].filter((st) => lastWeek.slice(0, 4).every((d) => materialise(d).get(st.id)?.status === "absent"));
  const offline = s.devices.filter((d) => d.status === "offline");
  const manualToday = [...materialise(s.today).values()].filter((r) => r.method === "manual").length;
  const lateTimes = [...materialise(s.today).values()].filter((r) => r.status === "late" && r.checkInAt).map((r) => toMinutes(r.checkInAt ?? "00:00"));
  const lateAfter = toMinutes(s.rules.hours.lateAfter);
  const withinFive = lateTimes.filter((t) => t <= lateAfter + 5).length;
  const risk = atRisk();
  return {
    date: s.today,
    fridayDrop: drops[0] ? { sectionId: drops[0].sec.sectionId, classId: drops[0].sec.classId, label: drops[0].sec.label, drop: drops[0].drop } : null,
    streak: streak.map(ref),
    absentAllWeek: absentAllWeek.map(ref),
    offlineDevice: offline[0] ? { id: offline[0].id, name: offline[0].name, location: offline[0].location } : null,
    manualToday,
    lateWithinFive: { count: withinFive, total: lateTimes.length, lateAfter: s.rules.hours.lateAfter },
    atRisk: risk.slice(0, 3),
    rules: s.rules,
    notMarked: allClasses(s.today).filter((c) => c.state === "not-marked"),
  };
}

export type AttendanceFacts = ReturnType<typeof getAttendanceFacts>;

/** Read-only roster facts for other modules (Exams): sections, students, holidays, attendance %. */
/**
 * Moves students between sections. Their attendance history stays with them;
 * today's record follows to the new register.
 */
export function moveRosterStudents(moves: { studentId: string; sectionId: string; roll: number }[]) {
  const s = db();
  for (const m of moves) {
    const student = s.students.get(m.studentId);
    if (!student) continue;
    if (student.sectionId !== m.sectionId) {
      s.rosters[student.sectionId] = (s.rosters[student.sectionId] ?? []).filter((x) => x.id !== m.studentId);
      (s.rosters[m.sectionId] ??= []).push(student);
      const today = s.days.get(s.today)?.get(m.studentId);
      if (today) today.sectionId = m.sectionId;
      student.sectionId = m.sectionId;
    }
    student.roll = m.roll;
  }
  for (const id of Object.keys(s.rosters)) s.rosters[id].sort((a, b) => a.roll - b.roll);
  s.version++;
}

/** Absence alerts go to the student's main contact (parents store); the admission number if none is on record. */
function parentPhoneOf(st: { id: string; guardianPhone: string }): string {
  return primaryGuardianFact(st.id)?.phone || st.guardianPhone;
}

export function getRosterFacts() {
  const s = db();
  return {
    sections: s.sections,
    students: () => [...s.students.values()],
    rosterOf: (sectionId: string) => s.rosters[sectionId] ?? [],
    student: (id: string) => s.students.get(id) ?? null,
    holidays: s.holidays,
    /** Term attendance % (from the student's attendance pattern). */
    attendancePct: (studentId: string) => Math.round(Math.min(100, Math.max(40, (s.propensity[studentId] ?? 0.92) * 100))),
  };
}

export interface AttendancePeriodStats {
  present: number;
  late: number;
  absent: number;
  excused: number;
  /** Attended ÷ days counted (excused days don't count). */
  pct: number;
}

let periodMemo: { version: number; byRange: Map<string, Map<string, AttendancePeriodStats>> } | null = null;
tenantState("attendance-periods", { init: () => null as typeof periodMemo, save: () => periodMemo, load: (s) => (periodMemo = s) });

/** Every student's attendance over a date range (memoised until something changes). */
function periodStats(from: string, to: string): Map<string, AttendancePeriodStats> {
  const s = db();
  if (!periodMemo || periodMemo.version !== s.version) periodMemo = { version: s.version, byRange: new Map() };
  const key = `${from}|${to}`;
  const cached = periodMemo.byRange.get(key);
  if (cached) return cached;
  const out = new Map<string, AttendancePeriodStats>();
  for (const st of s.students.values()) out.set(st.id, { present: 0, late: 0, absent: 0, excused: 0, pct: 0 });
  for (const date of datesBetween(from, to)) {
    for (const r of materialise(date).values()) {
      const row = out.get(r.studentId);
      if (row && r.status !== null) row[r.status]++;
    }
  }
  for (const row of out.values()) row.pct = percentAttended(row);
  periodMemo.byRange.set(key, out);
  return out;
}

const percentAttended = (c: Pick<AttendancePeriodStats, "present" | "late" | "absent">) => {
  const counted = c.present + c.late + c.absent;
  return counted ? round1(((c.present + c.late) / counted) * 100) : 100;
};

/** School days in a range, never past today. */
function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const end = to > todayIso() ? todayIso() : to;
  for (let d = from; d <= end && out.length < 400; d = addDays(d, 1)) if (isSchoolDay(d)) out.push(d);
  return out;
}

/** Read-only attendance figures for Reports. Not for UI use. */
export function getAttendanceReportFacts() {
  ensureToday();
  const s = db();
  const latest = () => (isSchoolDay(s.today) ? s.today : (previousSchoolDay(s.today) ?? s.today));
  return {
    today: s.today,
    latestSchoolDay: latest,
    rules: s.rules,
    sections: s.sections,
    students: () => [...s.students.values()],
    student: (id: string) => s.students.get(id) ?? null,
    rosterOf: (sectionId: string) => s.rosters[sectionId] ?? [],
    holidayOn,
    schoolDays: datesBetween,
    /** The last `n` school days up to today. */
    recentDays: (n: number) => schoolDaysUntil(s.today, n),
    record: (date: string, studentId: string) => materialise(date).get(studentId) ?? null,
    recordsOn: (date: string) => [...materialise(date).values()],
    counts: (date: string, sectionId?: string) => {
      const c = sectionId ? countsOf(recordsOf(date, sectionId)) : dayCounts(date);
      return { ...c, pct: ratePct(c) };
    },
    periodStats,
    /** The same window the at-risk list uses (30 school days). */
    recentStats: () => {
      const days = schoolDaysUntil(s.today, 30);
      return periodStats(days[0] ?? s.today, s.today);
    },
  };
}

export type AttendanceReportFacts = ReturnType<typeof getAttendanceReportFacts>;

/** Students marked absent today (Communication's "Absent today's parents" audience). */
export function absentTodayIds(): string[] {
  ensureToday();
  return [...materialise(todayIso()).values()].filter((r) => r.status === "absent").map((r) => r.studentId);
}

/** The dashboard's "Attendance today" reads the same store. */
export function getTodayAttendanceStats() {
  const c = dayCounts(todayIso());
  return { total: c.enrolled || seedProfile().students, present: c.present + c.late, pct: ratePct(c) };
}

/* ── Public API ───────────────────────────────────────────────────────── */

const emptyOverview = (date: string): AttendanceOverview => ({
  date,
  holiday: null,
  students: { ...EMPTY_COUNTS, pct: 0, deltaPct: 0, checkIns: 0 },
  teachers: { present: 0, total: 0, pct: 0, deltaPct: 0 },
  late: { value: 0, delta: 0, trend: [] },
  absent: { value: 0, delta: 0, trend: [], parentsNotified: 0, excused: 0 },
  devices: { online: 0, total: 0 },
});

function requireLeave(id: string): StudentLeaveRequest {
  const l = db().leaves.find((x) => x.id === id);
  if (!l) throw new ServiceError("Leave request not found.");
  return l;
}

function requireDevice(id: string): Device {
  const d = db().devices.find((x) => x.id === id);
  if (!d) throw new ServiceError("Device not found.");
  return d;
}

function requireFollowUp(id: string): FollowUp {
  const f = db().followUps.find((x) => x.id === id);
  if (!f) throw new ServiceError("Follow-up not found.");
  return f;
}

export const attendanceService = scopedService({
  /** "Today" for the module (YYYY-MM-DD). */
  today: () => todayIso(),
  clock: () => schoolNow(),

  // Hub
  getAttendanceOverview: (date: string) => mockRequest(() => overview(date), emptyOverview(date)),
  getHourlyCheckins: (date: string) => mockRequest(() => hourly(date), []),
  getMethodBreakdown: (date: string) => mockRequest(() => methodBreakdown(date), []),
  getClassHeatmap: (date: string) => mockRequest(() => allClasses(date), []),
  getNeedsAttention: (date: string) => mockRequest(() => needsAttention(date), null),

  // Student attendance
  getStudentAttendanceSummary: (q: StudentAttendanceQuery) => mockRequest(() => studentSummary(q), null),
  getAttendanceTrend: ({ range, classId, sectionId, end }: { range: TrendRange; classId?: string; sectionId?: string; end?: string }) =>
    mockRequest(() => trend(range, classId, sectionId, end), []),
  getLowestClasses: (date: string) => mockRequest(() => lowest(date), []),
  getAttendanceCalendar: ({ month, classId, sectionId }: { month: string; classId?: string; sectionId?: string }) => mockRequest(() => calendar(month, classId, sectionId), []),
  getSections: () => mockRequest(() => mySections().map((sec) => ({ ...sec, teacher: getStaffFacts().classTeacherOf(sec.sectionId) })), []),

  // Register
  getClassRegister: (classId: string, sectionId: string, date: string) => mockRequest(() => register(classId, sectionId, date), null),
  updateAttendance: (records: AttendanceUpdate[]) =>
    mockRequest(() => {
      applyUpdates(records);
      return { saved: records.length };
    }, { saved: 0 }),
  markAllPresent: (classId: string, sectionId: string, date: string) =>
    mockRequest(() => {
      const sec = requireSection(classId, sectionId);
      const changed = recordsOf(date, sec.sectionId).filter((r) => r.status === null || r.needsReview);
      applyUpdates(changed.map((r) => ({ studentId: r.studentId, sectionId: sec.sectionId, date, status: "present" })));
      return { changed: changed.map((r) => ({ studentId: r.studentId, previous: r.status })) };
    }, { changed: [] }),
  getPeriodAttendance: (sectionId: string, date: string) => mockRequest(() => periods(sectionId, date), []),
  getStudentSpotlight: (studentId: string) => mockRequest(() => spotlight(studentId), null),
  /** The student app: one student's today / month / streak (own record only). */
  getOwnAttendance: (studentId: string) => mockRequest(() => ownAttendance(studentId), null),
  getOwnMonth: (studentId: string, month: string) => mockRequest(() => ownMonth(studentId, month), null),
  requestOwnLeave: (studentId: string, input: { type: StudentLeaveRequest["type"]; from: string; to: string; reason: string; attachmentName?: string | null }) => mockRequest(() => requestOwnLeave(studentId, input), null),

  // Live monitor
  getLiveOverview: () => mockRequest(liveOverview, null),
  getLiveFeed: (limit = 30) =>
    mockRequest(() => {
      ensureToday();
      const s = db();
      const sections = sectionLimit("attendance");
      const events = sections ? s.events.filter((e) => !!e.studentId && sections.has(s.students.get(e.studentId)?.sectionId ?? "")) : s.events;
      return events.slice(0, limit).map((e) => ({ ...e }));
    }, []),
  getDevices: () => mockRequest(devicesWithCounts, []),
  restartDevice: (id: string) =>
    mockRequest(() => {
      const d = requireDevice(id);
      d.status = "online";
      d.lastSync = clockHHMM();
      touch();
      return { ...d };
    }, null),
  addDevice: (input: DeviceInput) =>
    mockRequest(() => {
      const d: Device = { id: nextId("dev"), ...input, status: "online", battery: 100, lastSync: clockHHMM(), countToday: 0, featured: false };
      db().devices.push(d);
      touch();
      return d;
    }, null),
  updateDevice: (id: string, input: DeviceInput) =>
    mockRequest(() => {
      Object.assign(requireDevice(id), input);
      touch();
      return { ok: true };
    }, { ok: false }),
  removeDevice: (id: string) =>
    mockRequest(() => {
      requireDevice(id);
      db().devices = db().devices.filter((d) => d.id !== id);
      touch();
      return { ok: true };
    }, { ok: false }),
  toggleAutoMarking: (paused: boolean) =>
    mockRequest(() => {
      db().paused = paused;
      touch();
      return { paused };
    }, { paused }),
  getArrivalsFlow: (date: string) => mockRequest(() => arrivals(date), []),
  /** Assign an unrecognised face to a student (or dismiss it with null). */
  resolveUnknownCheckin: (eventId: string, studentId: string | null) =>
    mockRequest(() => {
      const s = db();
      const ev = s.events.find((e) => e.id === eventId);
      if (!ev) throw new ServiceError("Check-in not found.");
      ev.resolved = true;
      if (studentId) {
        const st = s.students.get(studentId);
        const day = materialise(s.today);
        const cur = day.get(studentId);
        if (st && cur) {
          const hhmm = ev.time.slice(0, 5);
          const result = classifyCheckin(hhmm, rulesOn(s.today, s.rules));
          day.set(studentId, { ...cur, status: result === "late" ? "late" : "present", checkInAt: hhmm, method: "face", deviceId: ev.deviceId, markedBy: "manual", needsReview: false, note: null });
          Object.assign(ev, { studentId, studentName: st.name, photoUrl: st.photoUrl, classLabel: s.sectionById.get(st.sectionId)?.label ?? "", result });
          s.pending = s.pending.filter((id) => id !== studentId);
        }
      }
      touch();
      return { ...ev };
    }, null),
  searchStudents: (q: string) =>
    mockRequest(() => {
      const term = q.trim().toLowerCase();
      const s = db();
      return [...s.students.values()]
        .filter((st) => !term || st.name.toLowerCase().includes(term))
        .slice(0, 8)
        .map((st) => ({ ...ref(st), classLabel: s.sectionById.get(st.sectionId)?.label ?? "", sectionId: st.sectionId }));
    }, []),

  // Alerts & follow-ups
  getAlertsOverview: () => mockRequest(alertsOverview, null),
  getFollowUps: (q: FollowUpQuery = {}) => mockRequest(() => followUps(q).map((f) => ({ ...f })), []),
  resolveFollowUp: (id: string) =>
    mockRequest(() => {
      requireFollowUp(id).status = "resolved";
      touch();
      return { ok: true };
    }, { ok: false }),
  callParent: (id: string) =>
    mockRequest(() => {
      const f = requireFollowUp(id);
      if (!f.channels.some((c) => c.channel === "call")) f.channels.push({ channel: "call", status: "sent" });
      touch();
      return { phone: f.parentPhone, name: f.student.name };
    }, null),
  /** Follow-up to a class teacher (Lowest Attendance "Notify teacher", AI actions). */
  notifyTeacher: (sectionId: string, note?: string) =>
    mockRequest(() => {
      const s = db();
      const sec = s.sectionById.get(sectionId);
      const teacher = getStaffFacts().classTeacherOf(sectionId);
      if (!sec) throw new ServiceError("Class not found.");
      s.followUps.unshift({
        id: nextId("fu-t"),
        student: teacher ? { id: teacher.id, name: teacher.name, photoUrl: teacher.photoUrl } : { id: sectionId, name: `Class ${sec.label} teacher`, photoUrl: null },
        classLabel: sec.label,
        reason: "below-threshold",
        reasonLabel: note ?? `Class ${sec.label} attendance low`,
        parentPhone: "",
        channels: [{ channel: "app", status: "delivered" }],
        parentReply: null,
        status: "waiting",
        createdAt: new Date().toISOString(),
        audience: "teacher",
      });
      if (teacher) toPeople([teacher.id], { source: "attendance", trigger: "Attendance follow-up", channels: ["app"], title: note ?? `Class ${sec.label} attendance low`, body: note ?? `Attendance in Class ${sec.label} is low today. Please follow up.`, label: `Class ${sec.label} teacher` });
      touch();
      return { teacher: teacher?.name ?? `Class ${sec.label} teacher` };
    }, null),
  /** One teacher follow-up per class of these students (AI "Notify Teachers"). */
  notifyTeachersFor: (studentIds: string[], note: string) =>
    mockRequest(() => {
      const s = db();
      const sections = [...new Set(studentIds.map((id) => s.students.get(id)?.sectionId).filter((x): x is string => Boolean(x)))];
      for (const sectionId of sections) {
        const sec = s.sectionById.get(sectionId);
        const teacher = getStaffFacts().classTeacherOf(sectionId);
        if (!sec) continue;
        const count = studentIds.filter((id) => s.students.get(id)?.sectionId === sectionId).length;
        s.followUps.unshift({
          id: nextId("fu-t"),
          student: teacher ?? { id: sectionId, name: `Class ${sec.label} teacher`, photoUrl: null },
          classLabel: sec.label,
          reason: "absent-streak",
          reasonLabel: `${note} (${count})`,
          parentPhone: "",
          channels: [{ channel: "app", status: "delivered" }],
          parentReply: null,
          status: "waiting",
          createdAt: new Date().toISOString(),
          audience: "teacher",
        });
        if (teacher) toPeople([teacher.id], { source: "attendance", trigger: "Attendance follow-up", channels: ["app"], title: note, body: `${note}: ${count} student${count === 1 ? "" : "s"} in Class ${sec.label}.`, label: `Class ${sec.label} teacher` });
      }
      touch();
      return { teachers: sections.length };
    }, { teachers: 0 }),
  /** Parent follow-ups for a list of students (AI "Send", "Call parents"…). */
  notifyParentsOf: (studentIds: string[], reasonLabel = "Absent today") =>
    mockRequest(() => {
      const s = db();
      const created = notifyParents(
        studentIds.flatMap((id) => {
          const st = s.students.get(id);
          return st ? [{ student: ref(st), classLabel: s.sectionById.get(st.sectionId)?.label ?? "", parentPhone: parentPhoneOf(st) }] : [];
        }),
        s.rules.notifications.channels,
        new Date(),
        nextId("fu-p"),
      ).map((f) => ({ ...f, reasonLabel }));
      s.followUps.unshift(...created);
      toParents(studentIds, { source: "attendance", trigger: "Attendance follow-up", channels: s.rules.notifications.channels, title: reasonLabel, body: `Dear Parent, about your child: ${reasonLabel.toLowerCase()}. Please contact the class teacher. ${smsSignature()}`, label: "Parents (follow-up)" });
      touch();
      return { sent: created.length };
    }, { sent: 0 }),
  sendMessage: ({ audience, sectionIds, body }: { audience: "parents" | "teachers"; sectionIds: string[]; body: string }) =>
    mockRequest(() => {
      const s = db();
      if (!body.trim()) throw new ServiceError("Message is empty.");
      const scope = sectionIds.length ? sectionIds : s.sections.map((x) => x.sectionId);
      const recipients = audience === "parents" ? scope.reduce((n, id) => n + (s.rosters[id]?.length ?? 0), 0) : scope.length;
      const input = { source: "attendance" as const, trigger: "Attendance message", channels: s.rules.notifications.channels, title: body.slice(0, 60), body, label: audience === "parents" ? "Parents" : "Class teachers" };
      if (audience === "parents") toSections(scope, input);
      else toPeople(scope.map((id) => getStaffFacts().classTeacherOf(id)?.id).filter((x): x is string => !!x), input);
      return { recipients };
    }, { recipients: 0 }),
  /** Attendance templates from the shared template store (Templates & Automations). */
  getTemplates: () =>
    mockRequest(
      () =>
        commDb()
          .templates.filter((t) => t.source === "attendance")
          .map((t): NotificationTemplate => ({ id: t.id, name: t.name, channel: t.channel === "any" ? "sms" : toAttendanceChannel(t.channel), body: t.body.en ?? t.body.ne ?? "" })),
      [],
    ),
  saveTemplate: (t: NotificationTemplate) =>
    mockRequest(() => {
      const c = commDb();
      const existing = c.templates.find((x) => x.id === t.id);
      const channel = t.channel === "call" ? "voice" : t.channel;
      const variables = [...new Set([...t.body.matchAll(/\{([a-z_]+)\}/gi)].map((m) => m[1].toLowerCase()))];
      if (existing) Object.assign(existing, { name: t.name, channel, body: { ...existing.body, en: t.body }, variables });
      else c.templates.push({ id: `tpl-att-${Date.now().toString(36)}`, name: t.name, source: "attendance", channel, body: { en: t.body }, variables, icon: "absence", updatedAt: new Date().toISOString().slice(0, 19) });
      commTouch();
      touch();
      return { ok: true };
    }, { ok: false }),
  getAtRiskStudents: () => mockRequest(() => myAtRisk().map((r) => ({ ...r, hasPlan: db().plans.has(r.student.id) })), []),
  createPlan: (studentId: string) =>
    mockRequest(() => {
      db().plans.add(studentId);
      touch();
      return { ok: true };
    }, { ok: false }),

  // Leave
  getStudentLeaveRequests: (status: StudentLeaveStatus | "all" = "all") =>
    mockRequest(
      () =>
        myLeaves()
          .filter((l) => status === "all" || l.status === status)
          .sort((a, b) => (a.status === "pending" && b.status !== "pending" ? -1 : b.status === "pending" && a.status !== "pending" ? 1 : b.submittedAt.localeCompare(a.submittedAt)))
          .map((l) => ({ ...l })),
      [],
    ),
  getLeaveStats: () => mockRequest(leaveStats, null),
  approveStudentLeave: (id: string) =>
    mockRequest(() => {
      const s = db();
      const l = requireLeave(id);
      assertSection(l.sectionId);
      if (l.status !== "pending") throw new ServiceError("This request was already decided.");
      l.status = "approved";
      l.decidedAt = new Date().toISOString();
      decided(l, true);
      // Excuse the student on every materialised day the leave covers (others excuse on creation).
      if (s.rules.actions.excuseApprovedLeave) {
        for (const [date, day] of s.days) {
          if (date < l.from || date > l.to) continue;
          for (const r of applyApprovedLeave([...day.values()].filter((x) => x.studentId === l.student.id), { id: l.id, studentId: l.student.id, from: l.from, to: l.to })) day.set(r.studentId, r);
        }
        s.pending = s.pending.filter((pid) => pid !== l.student.id || s.today < l.from || s.today > l.to);
      }
      touch();
      return { ...l };
    }, null),
  rejectStudentLeave: (id: string, reason: string) =>
    mockRequest(() => {
      const l = requireLeave(id);
      assertSection(l.sectionId);
      if (l.status !== "pending") throw new ServiceError("This request was already decided.");
      l.status = "rejected";
      l.rejectReason = reason;
      l.decidedAt = new Date().toISOString();
      touch();
      decided(l, false);
      return { ...l };
    }, null),
  addStudentLeave: (input: StudentLeaveInput) =>
    mockRequest(() => {
      const s = db();
      const st = s.students.get(input.studentId);
      if (!st) throw new ServiceError("Student not found.");
      if (input.to < input.from) throw new ServiceError("The end date is before the start date.");
      const l: StudentLeaveRequest = {
        id: nextId("sl"),
        student: ref(st),
        classLabel: s.sectionById.get(st.sectionId)?.label ?? "",
        sectionId: st.sectionId,
        type: input.type,
        from: input.from,
        to: input.to,
        days: schoolDaysBetween(input.from, input.to),
        reason: input.reason,
        submittedBy: "Office",
        channel: "office",
        attachment: input.attachmentName ? { name: input.attachmentName, kind: /\.pdf$/i.test(input.attachmentName) ? "pdf" : "image" } : null,
        status: "pending",
        submittedAt: new Date().toISOString(),
        decidedAt: null,
        rejectReason: null,
      };
      s.leaves.unshift(l);
      touch();
      emitNotification("student-leave-requested", { id: l.id, to: { sectionIds: [l.sectionId], studentIds: [l.student.id] }, data: { person: l.student.name, className: `Class ${l.classLabel}`, dates: formatDateRange(l.from, l.to), reason: l.reason } });
      return l;
    }, null),
  getLeaveCalendar: (month: string) => mockRequest(() => leaveCalendar(month), []),
  getLeaveByType: () => mockRequest(leaveByType, []),

  // Reports
  previewReport: (config: ReportConfig) => mockRequest(() => preview(config), null),
  generateReport: (config: ReportConfig) => mockRequest(() => preview(config), null),
  // Schedules live in the one school-wide store (services/scheduleStore).
  getScheduledReports: () => mockRequest(() => attendanceSchedules().map(scheduledView), []),
  toggleScheduledReport: (id: string) =>
    mockRequest(() => {
      const e = requireSchedule(id);
      return scheduledView(scheduleStore.update(e.id, { enabled: !e.enabled })!);
    }, null),
  updateScheduledReport: (id: string, patch: Partial<Pick<ScheduledReport, "schedule" | "scheduleLabel" | "recipient">>) =>
    mockRequest(() => {
      const e = requireSchedule(id);
      return scheduledView(
        scheduleStore.update(e.id, {
          ...(patch.schedule ? { frequency: patch.schedule } : {}),
          ...(patch.scheduleLabel ? { scheduleLabel: patch.scheduleLabel } : {}),
          ...(patch.recipient !== undefined ? { recipients: patch.recipient.split(",").map((r) => r.trim()).filter(Boolean) } : {}),
        })!,
      );
    }, null),
  runScheduledReport: (id: string) => mockRequest(() => scheduledView(scheduleStore.run(requireSchedule(id).id)!), null),
  deleteScheduledReport: (id: string) =>
    mockRequest(() => {
      scheduleStore.remove(requireSchedule(id).id);
      return { ok: true };
    }, { ok: false }),
  scheduleReport: (input: Pick<ScheduledReport, "name" | "recipient" | "schedule" | "scheduleLabel" | "config">) =>
    mockRequest(() => {
      const { config } = input;
      const saved = scheduleStore.add({
        name: input.name,
        module: "attendance",
        reportId: REGISTRY_REPORT[config.type],
        filters: { classId: config.classId, ...(config.threshold ? { threshold: String(config.threshold) } : {}) },
        frequency: input.schedule,
        scheduleLabel: input.scheduleLabel,
        recipients: [input.recipient],
        formats: [config.format],
        icon: "chart",
        enabled: true,
        lastRunAt: null,
        lastStatus: null,
        meta: { localId: nextId("sr"), config },
      });
      return scheduledView(saved);
    }, null),

  // Rules
  getRules: () => mockRequest(() => structuredClone(db().rules), null),
  saveRules: (rules: AttendanceRules) =>
    mockRequest(() => {
      const s = db();
      s.rules = structuredClone(rules);
      pushRulesToComm(s.rules);
      // Re-classify every materialised day with the new late cut-off.
      for (const [date, day] of s.days) {
        const updated = reclassify([...day.values()], rulesOn(date, s.rules));
        s.days.set(date, new Map(updated.map((r) => [r.studentId, r])));
      }
      touch();
      return structuredClone(s.rules);
    }, null),
  resetRules: () =>
    mockRequest(() => {
      const s = db();
      s.rules = structuredClone(DEFAULT_RULES);
      pushRulesToComm(s.rules);
      for (const [date, day] of s.days) s.days.set(date, new Map(reclassify([...day.values()], rulesOn(date, s.rules)).map((r) => [r.studentId, r])));
      touch();
      return structuredClone(s.rules);
    }, null),
  getHolidays: () => mockRequest(() => db().holidays.filter((h) => h.to >= todayIso()).map((h) => ({ ...h })), []),
});

export type AttendanceService = typeof attendanceService;

/** Backup and restore (Settings › Data & Backup). */
export const attendanceSnapshot = {
  read: () => db(),
  write(data: unknown) {
    store = data as Store;
    commSeen = -1;
    atRiskMemo = null;
    periodMemo = null;
  },
};
