/**
 * Simulated automation: the "it just happens" logic behind substitutes,
 * auto-assign, workload balancing, conflict detection and scoring. Pure
 * functions over plain data, so the UI behaves automatically today and the
 * backend can take over later without UI changes.
 */
import { scopedService } from "@/services/tenantClient";
import { isSchoolRunning } from "@/services/platform/running";
import { currentSchoolId, captureSchool } from "@/lib/tenancy/context";
import { emailDomain } from "@/services/branding";
import type { RoleAssignment } from "@/lib/access/evaluate";
import { withinAllowedHours, type SecurityRules } from "@/lib/access/security";
import { toMinutes } from "@/lib/attendance";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { daysBetween } from "@/lib/finance/calendar";
import { isLowAttendance } from "@/lib/reports/earlyWarning";
import { slotKey, slotLabel } from "@/lib/teachers";
import { setDevClock } from "@/services/clock";
import type {
  BalanceSuggestion,
  ClassAssignment,
  Conflict,
  DepartmentId,
  Grade,
  PerformanceScore,
  SectionRef,
  SubjectRef,
  Workload,
} from "@/types/teacher";
import type { AttendanceRecord, AttendanceRules, CheckInResult, Channel, FollowUp } from "@/types/attendance";
import type { Adjustment, BellSchedule, TimetableNotification, TimetableVersion } from "@/types/timetable";
import type { Match, OpenLine, RecurringExpense, ReminderRule } from "@/types/finance";
import { diffPatch } from "@/lib/settings/diff";
import { commitSettings, getSettingsState, schoolSetting } from "@/services/settingsStore";

/** The teacher fields automation needs. */
export interface AutomationTeacher {
  id: string;
  name: string;
  department: DepartmentId;
  maxPeriods: number;
  dutyPeriods: number;
  photoUrl?: string | null;
  /** Inactive teachers are never chosen. */
  active?: boolean;
}

/* ── Workload ─────────────────────────────────────────────────────────── */

/** Teaching periods per teacher id. */
export function teachingLoad(cells: ClassAssignment[]): Map<string, number> {
  const load = new Map<string, number>();
  for (const c of cells) if (c.teacherId) load.set(c.teacherId, (load.get(c.teacherId) ?? 0) + c.periodsPerWeek);
  return load;
}

/** Teaching + duties per teacher. */
export function workloads(cells: ClassAssignment[], teachers: AutomationTeacher[]): Map<string, Workload> {
  const load = teachingLoad(cells);
  return new Map(teachers.map((t) => [t.id, { used: (load.get(t.id) ?? 0) + t.dutyPeriods, limit: t.maxPeriods }]));
}

/** Weekly slots each teacher is busy in. */
function busySlots(cells: ClassAssignment[]): Map<string, Set<string>> {
  const busy = new Map<string, Set<string>>();
  for (const c of cells) {
    if (!c.teacherId) continue;
    const set = busy.get(c.teacherId) ?? new Set<string>();
    for (const s of c.slots) set.add(slotKey(s));
    busy.set(c.teacherId, set);
  }
  return busy;
}

/* ── Conflicts ────────────────────────────────────────────────────────── */

/** Timetable clashes: one teacher in two classes in the same period. */
export function detectConflicts(cells: ClassAssignment[]): Conflict[] {
  const seen = new Map<string, { teacherId: string; slot: ClassAssignment["slots"][number]; cellIds: string[] }>();
  for (const c of cells) {
    if (!c.teacherId) continue;
    for (const slot of c.slots) {
      const key = `${c.teacherId}|${slotKey(slot)}`;
      const entry = seen.get(key) ?? { teacherId: c.teacherId, slot, cellIds: [] };
      if (!entry.cellIds.includes(c.id)) entry.cellIds.push(c.id);
      seen.set(key, entry);
    }
  }
  return [...seen.values()].filter((e) => e.cellIds.length > 1);
}

/** Cell ids involved in any conflict, with a human reason for the tooltip. */
export function conflictReasons(conflicts: Conflict[]): Map<string, string> {
  const reasons = new Map<string, string>();
  for (const c of conflicts) {
    for (const id of c.cellIds) if (!reasons.has(id)) reasons.set(id, `Clash: ${slotLabel(c.slot)}`);
  }
  return reasons;
}

/** Can `teacherId` take `cell` without a clash (ignoring the cell itself)? */
export function canTake(cells: ClassAssignment[], cell: ClassAssignment, teacherId: string): boolean {
  const others = cells.filter((c) => c.id !== cell.id && c.teacherId === teacherId);
  const busy = new Set(others.flatMap((c) => c.slots.map(slotKey)));
  return cell.slots.every((s) => !busy.has(slotKey(s)));
}

/* ── Auto-assign ──────────────────────────────────────────────────────── */

/**
 * Fills empty cells with a teacher of the subject's department who is free in
 * all of the cell's periods and stays within their weekly limit. Lightest
 * workload first. Returns the new cells and the ids that were filled.
 */
export function autoAssign(
  cells: ClassAssignment[],
  teachers: AutomationTeacher[],
  subjects: SubjectRef[],
): { cells: ClassAssignment[]; filled: string[] } {
  const next = cells.map((c) => ({ ...c }));
  const busy = busySlots(next);
  const load = workloads(next, teachers);
  const deptOf = new Map(subjects.map((s) => [s.id, s.department]));
  const filled: string[] = [];

  for (const cell of next) {
    if (cell.teacherId) continue;
    const dept = deptOf.get(cell.subjectId);
    const candidate = teachers
      .filter((t) => t.active !== false && t.department === dept)
      .filter((t) => (load.get(t.id)?.used ?? 0) + cell.periodsPerWeek <= t.maxPeriods)
      .filter((t) => cell.slots.every((s) => !busy.get(t.id)?.has(slotKey(s))))
      .sort((a, b) => (load.get(a.id)?.used ?? 0) - (load.get(b.id)?.used ?? 0))[0];
    if (!candidate) continue;
    cell.teacherId = candidate.id;
    filled.push(cell.id);
    const set = busy.get(candidate.id) ?? new Set<string>();
    for (const s of cell.slots) set.add(slotKey(s));
    busy.set(candidate.id, set);
    const w = load.get(candidate.id);
    if (w) load.set(candidate.id, { ...w, used: w.used + cell.periodsPerWeek });
  }
  return { cells: next, filled };
}

/* ── Workload balancing ───────────────────────────────────────────────── */

/**
 * Suggests moving one class from each overloaded teacher to a same-department
 * colleague with room and no clash. Suggestions are independent of each other
 * only as far as the target teacher's room allows (it is reserved per suggestion).
 */
export function autoBalanceWorkload(
  cells: ClassAssignment[],
  teachers: AutomationTeacher[],
  sections: SectionRef[],
  subjects: SubjectRef[],
): BalanceSuggestion[] {
  const load = workloads(cells, teachers);
  const byId = new Map(teachers.map((t) => [t.id, t]));
  const sectionLabel = new Map(sections.map((s) => [s.id, s.label]));
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
  const reserved = new Map<string, number>();
  const suggestions: BalanceSuggestion[] = [];

  const overloaded = teachers
    .filter((t) => (load.get(t.id)?.used ?? 0) > t.maxPeriods)
    .sort((a, b) => (load.get(b.id)?.used ?? 0) - (load.get(a.id)?.used ?? 0));

  for (const from of overloaded) {
    const own = cells.filter((c) => c.teacherId === from.id).sort((a, b) => b.periodsPerWeek - a.periodsPerWeek);
    for (const cell of own) {
      const to = teachers
        .filter((t) => t.id !== from.id && t.active !== false && t.department === from.department)
        .filter((t) => (load.get(t.id)?.used ?? 0) + (reserved.get(t.id) ?? 0) + cell.periodsPerWeek <= t.maxPeriods - 2)
        .filter((t) => canTake(cells, cell, t.id))
        .sort((a, b) => (load.get(a.id)?.used ?? 0) - (load.get(b.id)?.used ?? 0))[0];
      if (!to) continue;
      reserved.set(to.id, (reserved.get(to.id) ?? 0) + cell.periodsPerWeek);
      const fromLoad = load.get(from.id)?.used ?? 0;
      const toLoad = load.get(to.id)?.used ?? 0;
      suggestions.push({
        id: `bal-${cell.id}-${to.id}`,
        cellId: cell.id,
        fromTeacherId: from.id,
        toTeacherId: to.id,
        periods: cell.periodsPerWeek,
        text: `Move **${sectionLabel.get(cell.sectionId) ?? cell.sectionId} ${subjectName.get(cell.subjectId) ?? ""}** from ${byId.get(from.id)?.name} (${fromLoad}) to ${to.name} (${toLoad})`,
      });
      break;
    }
  }
  return suggestions;
}

/** Applies balance suggestions to a set of cells. */
export function applyBalance(cells: ClassAssignment[], suggestions: BalanceSuggestion[]): ClassAssignment[] {
  const moves = new Map(suggestions.map((s) => [s.cellId, s.toTeacherId]));
  return cells.map((c) => (moves.has(c.id) ? { ...c, teacherId: moves.get(c.id) ?? c.teacherId } : c));
}

/* ── Timetable ────────────────────────────────────────────────────────── */

/** One lesson an absent teacher would have taught on a date. */
export interface LeaveLesson {
  date: string;
  slotId: string;
  sectionId: string;
  subjectId: string;
}

/**
 * Approved teacher leave → one substitution per lesson they would teach:
 * the best free colleague (`choose`, which also reserves them), or
 * "unassigned" when nobody is free. Lessons already adjusted are skipped.
 */
export function applyLeaveToTimetable(
  leave: { id: string; teacherId: string },
  lessons: LeaveLesson[],
  existing: Adjustment[],
  choose: (lesson: LeaveLesson) => { teacherId: string; reason: string } | null,
  makeId: () => string,
  now = new Date(),
): Adjustment[] {
  const taken = new Set(existing.filter((a) => a.status !== "rejected").map((a) => `${a.date}|${a.sectionId}|${a.slotId}`));
  const out: Adjustment[] = [];
  for (const l of lessons) {
    if (taken.has(`${l.date}|${l.sectionId}|${l.slotId}`)) continue;
    const best = choose(l);
    out.push({
      id: makeId(),
      date: l.date,
      slotId: l.slotId,
      sectionId: l.sectionId,
      subjectId: l.subjectId,
      type: "substitution",
      originalTeacherId: leave.teacherId,
      newTeacherId: best?.teacherId ?? null,
      roomId: null,
      source: "auto",
      status: best ? "auto" : "unassigned",
      reason: best?.reason ?? "Nobody free this period",
      leaveId: leave.id,
      createdAt: now.toISOString(),
    });
  }
  return out;
}

/**
 * A date switches to a special schedule (exam, event): adjustments for class
 * periods that no longer run that day are dropped (they have nothing to cover).
 */
export function applySpecialDay(date: string, schedule: Pick<BellSchedule, "slots">, adjustments: Adjustment[], eventSlotIds: string[] = []): { kept: Adjustment[]; dropped: number } {
  const running = new Set(schedule.slots.filter((x) => x.type === "class" && !eventSlotIds.includes(x.id)).map((x) => x.id));
  const kept = adjustments.filter((a) => a.date !== date || running.has(a.slotId));
  return { kept, dropped: adjustments.length - kept.length };
}

/** Who hears about a newly published timetable, per audience and channel. */
export function onPublish(
  version: Pick<TimetableVersion, "number">,
  notify: { teachers: boolean; students: boolean; parents: boolean; channels: ("app" | "sms" | "email")[] },
  changes: number,
  makeId: () => string,
  now = new Date(),
): TimetableNotification[] {
  const audiences = (["teachers", "students", "parents"] as const).filter((a) => notify[a]);
  const channels = notify.channels.length ? notify.channels : (["app"] as const);
  const message = `Timetable v${version.number} published (${changes} ${changes === 1 ? "change" : "changes"})`;
  return audiences.flatMap((audience) => channels.map((channel) => ({ id: makeId(), at: now.toISOString(), audience, channel, message })));
}

/** Development: move the school clock (null = back to real time). Live views follow. */
export function simulateClock(at: { date: string; time: string } | null) {
  setDevClock(at);
}

/* ── Exams ────────────────────────────────────────────────────────────── */

/**
 * Paper setters from Teacher Assignments: for each class-subject, the teacher
 * who teaches it in the class's sections (the one with most sections wins).
 */
export function assignPaperSetters(
  papers: { classId: string; subjectId: string }[],
  sections: { id: string; classId: string }[],
  assignments: { sectionId: string; subjectId: string; teacherId: string | null }[],
): { classId: string; subjectId: string; teacherId: string | null }[] {
  return papers.map((p) => {
    const counts = new Map<string, number>();
    for (const sec of sections.filter((s) => s.classId === p.classId)) {
      const t = assignments.find((a) => a.sectionId === sec.id && a.subjectId === p.subjectId)?.teacherId;
      if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    return { ...p, teacherId: best?.[0] ?? null };
  });
}

/**
 * Reminders for question papers: 3 days and 1 day before the deadline, and an
 * overdue notice the day after. Returns what was scheduled (the caller stores it).
 */
export function schedulePaperReminders(
  papers: { id: string; setterId: string | null; deadline: string; status: string }[],
  today: string,
  nameOf: (teacherId: string) => string,
): { paperId: string; teacherId: string; at: string; kind: "before" | "overdue"; message: string }[] {
  const out: { paperId: string; teacherId: string; at: string; kind: "before" | "overdue"; message: string }[] = [];
  const day = (iso: string, n: number) => isoDay(shift(parseIsoDay(iso), { days: n }));
  for (const p of papers) {
    if (!p.setterId || p.status === "approved" || p.status === "submitted") continue;
    for (const n of [-3, -1]) {
      const at = day(p.deadline, n);
      if (at >= today) out.push({ paperId: p.id, teacherId: p.setterId, at: `${at}T09:00:00.000Z`, kind: "before", message: `Reminder for ${nameOf(p.setterId)}: paper due ${p.deadline}` });
    }
    out.push({ paperId: p.id, teacherId: p.setterId, at: `${day(p.deadline, 1)}T09:00:00.000Z`, kind: "overdue", message: `Overdue notice for ${nameOf(p.setterId)} if the paper isn't in` });
  }
  return out;
}

/** When marks entry locks (`lockAfterDays` after the last exam day); `now` locks today. */
export function lockMarksAfter(exam: { endDate: string; lockAfterDays: number }, today: string, now = false): { lockAt: string; locked: boolean } {
  const at = now ? today : isoDay(shift(parseIsoDay(exam.endDate), { days: exam.lockAfterDays }));
  return { lockAt: `${at}T17:00:00.000Z`, locked: now || at <= today };
}

/** Who hears about published results (and report cards being available). */
export function onResultsPublished(exam: { name: string }, audience: { students: boolean; parents: boolean }, withheld: number): { audience: "students" | "parents" | "teachers"; message: string }[] {
  const out: { audience: "students" | "parents" | "teachers"; message: string }[] = [{ audience: "teachers", message: `${exam.name} results published` }];
  if (audience.students) out.push({ audience: "students", message: `${exam.name} results are out — report cards are in the app` });
  if (audience.parents) out.push({ audience: "parents", message: `${exam.name} results and report cards are available${withheld ? " (held for unpaid fees where applicable)" : ""}` });
  return out;
}

/** Published exam days → "Exam Day" special days for the timetable (lessons don't run for the exam classes). */
export function applyExamDaysToTimetable(days: { date: string; name: string; grades: number[] }[]): { date: string; scheduleId: string; reason: string; eventGrades: number[]; eventSlotIds: string[]; eventPlace: string }[] {
  return days.map((d) => ({ date: d.date, scheduleId: "bell-exam", reason: d.name, eventGrades: d.grades, eventSlotIds: ["p1"], eventPlace: "Exam rooms" }));
}

/** Invigilation duties → timetable "duty" adjustments (the teacher is busy in that room). */
export function syncInvigilationToTimetable(duties: { id: string; date: string; roomId: string; roomName: string; teacherId: string | null; source: "auto" | "manual" }[], now = new Date()): Adjustment[] {
  return duties
    .filter((d) => d.teacherId)
    .map((d) => ({ id: `adj-${d.id}`, date: d.date, slotId: "p1", sectionId: "", subjectId: "", type: "duty", originalTeacherId: null, newTeacherId: d.teacherId, roomId: d.roomId, source: d.source, status: "approved", reason: `Invigilation · ${d.roomName}`, leaveId: null, createdAt: now.toISOString() }));
}

/* ── Performance ──────────────────────────────────────────────────────── */

/** Weights of the overall score (results 40%, attendance, syllabus and feedback 20% each). */
export const PERFORMANCE_WEIGHTS = { results: 0.4, attendance: 0.2, syllabus: 0.2, feedback: 0.2 } as const;

export function gradeFor(overall: number): Grade {
  if (overall >= 4.7) return "A+";
  if (overall >= 4.3) return "A";
  if (overall >= 4.0) return "B+";
  if (overall >= 3.6) return "B";
  return "C";
}

/** Weighted overall score on a 0–5 scale, plus its grade. */
export function calculatePerformance(score: PerformanceScore): { overall: number; grade: Grade } {
  const pct =
    score.results * PERFORMANCE_WEIGHTS.results +
    score.attendance * PERFORMANCE_WEIGHTS.attendance +
    score.syllabus * PERFORMANCE_WEIGHTS.syllabus +
    (score.feedback / 5) * 100 * PERFORMANCE_WEIGHTS.feedback;
  const overall = Math.round((pct / 20) * 10) / 10;
  return { overall, grade: gradeFor(overall) };
}

/* ── IDs and logins ───────────────────────────────────────────────────── */

/** Next "T-2025-069" style id: current year + the next sequence number. */
export function generateEmployeeId(existing: string[], year = new Date().getFullYear()): string {
  const max = existing.reduce((m, id) => Math.max(m, Number(/-(\d+)$/.exec(id)?.[1] ?? 0)), 0);
  return `T-${year}-${String(max + 1).padStart(3, "0")}`;
}

export const schoolEmailDomain = () => emailDomain();

const clean = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z]+/g, "");

function randomPassword(length = 10): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const values = new Uint32Array(length);
  globalThis.crypto.getRandomValues(values);
  return Array.from(values, (v) => chars[v % chars.length]).join("");
}

/** School login for a new teacher: firstname.lastname@school, unique, plus a temporary password. */
export function generateLogin(
  teacher: { firstName: string; lastName: string },
  existingEmails: string[] = [],
): { email: string; tempPassword: string } {
  const base = [clean(teacher.firstName), clean(teacher.lastName)].filter(Boolean).join(".") || "teacher";
  const taken = new Set(existingEmails.map((e) => e.toLowerCase()));
  const domain = schoolEmailDomain();
  let email = `${base}@${domain}`;
  for (let n = 2; taken.has(email); n++) email = `${base}${n}@${domain}`;
  return { email, tempPassword: randomPassword() };
}

/* ── Attendance ───────────────────────────────────────────────────────── */

/** On time up to and including "Late After"; late after it. */
export function classifyCheckin(time: string, rules: Pick<AttendanceRules, "hours">): Exclude<CheckInResult, "unknown"> {
  return toMinutes(time) > toMinutes(rules.hours.lateAfter) ? "late" : "on-time";
}

/**
 * Re-classifies arrivals after the late cut-off changed: present ↔ late by
 * check-in time. Manual marks and reviewed records keep what a person chose.
 */
export function reclassify(records: AttendanceRecord[], rules: Pick<AttendanceRules, "hours">): AttendanceRecord[] {
  return records.map((r) => {
    if (!r.checkInAt || r.markedBy === "manual" || (r.status !== "present" && r.status !== "late")) return r;
    const status = classifyCheckin(r.checkInAt, rules) === "late" ? "late" : "present";
    return status === r.status ? r : { ...r, status };
  });
}

/**
 * After "Mark Absent After", students with no check-in and no mark become
 * absent. `now` is "HH:MM". Returns the records that changed.
 */
export function autoMarkAbsent(records: AttendanceRecord[], rules: Pick<AttendanceRules, "hours" | "actions">, now: string): AttendanceRecord[] {
  if (!rules.actions.autoMarkAbsent || toMinutes(now) < toMinutes(rules.hours.absentAfter)) return [];
  return records.filter((r) => r.status === null).map((r) => ({ ...r, status: "absent" as const, markedBy: "auto" as const }));
}

export interface Absentee {
  student: { id: string; name: string; photoUrl: string | null };
  classLabel: string;
  parentPhone: string;
}

/** One follow-up per absentee, sent on the configured channels (SMS delivers first, others follow). */
export function notifyParents(absentees: Absentee[], channels: Channel[], at: Date, idPrefix = "fu"): FollowUp[] {
  const used: Channel[] = channels.length ? channels : ["sms"];
  return absentees.map((a, i) => ({
    id: `${idPrefix}-${a.student.id}-${at.getTime()}-${i}`,
    student: a.student,
    classLabel: a.classLabel,
    reason: "absent-today",
    reasonLabel: "Absent today",
    parentPhone: a.parentPhone,
    channels: used.map((channel, n) => ({ channel, status: n === 0 ? "delivered" : "sent" })),
    parentReply: null,
    status: "waiting",
    createdAt: at.toISOString(),
    audience: "parent",
  }));
}

/**
 * Approved leave excuses the student on those dates: absent or unmarked days
 * become "excused". Days they actually attended keep their status.
 */
export function applyApprovedLeave(records: AttendanceRecord[], leave: { id: string; studentId: string; from: string; to: string }): AttendanceRecord[] {
  return records.map((r) =>
    r.studentId === leave.studentId && r.date >= leave.from && r.date <= leave.to && (r.status === "absent" || r.status === null)
      ? { ...r, status: "excused" as const, leaveId: leave.id, needsReview: false, note: null }
      : r,
  );
}

/** Students whose attendance is below the threshold (%), weakest first. */
export function flagAtRisk<T extends { pct: number }>(rows: T[], threshold: number): T[] {
  // The one early-warning rule set decides what "low" means (lib/reports/earlyWarning).
  return rows.filter((r) => isLowAttendance(r.pct, threshold)).sort((a, b) => a.pct - b.pct);
}

/**
 * Dev simulation of devices sending check-ins: calls `next()` every
 * `intervalMs` and hands each event to `onEvent`. Pauses while the tab is
 * hidden or `isPaused()` is true; stops when `next()` returns null.
 * Returns a cleanup function.
 */
export function simulateCheckins<E>({
  next,
  onEvent,
  intervalMs = 6000,
  isPaused = () => false,
}: {
  next: () => E | null;
  onEvent: (event: E) => void;
  intervalMs?: number;
  isPaused?: () => boolean;
}): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const hidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";
  // A stream belongs to the school it was started in, and rests while another is in use.
  const school = currentSchoolId();
  const tick = () => {
    if (stopped) return;
    if (!hidden() && !isPaused() && currentSchoolId() === school && isSchoolRunning()) {
      const event = next();
      if (event === null) {
        stopped = true;
        return;
      }
      onEvent(event);
    }
    timer = setTimeout(tick, intervalMs);
  };
  timer = setTimeout(tick, intervalMs);
  return () => {
    stopped = true;
    if (timer !== undefined) clearTimeout(timer);
  };
}

/* ── Fees & Finance ───────────────────────────────────────────────────── */

/** Is the monthly invoice run due: on or after the billing day, for a month not yet generated? */
export function invoiceRunDue(today: string, billingDay: number, generated: ReadonlySet<string>): string | null {
  const month = today.slice(0, 7);
  return Number(today.slice(8, 10)) >= billingDay && !generated.has(month) ? month : null;
}

export interface DueReminder {
  studentId: string;
  ruleId: string;
  ruleLabel: string;
  channel: "sms" | "app";
}

/** Reminders the schedule sends today: one per student, rule and day. */
export function scheduleReminders(lines: Pick<OpenLine, "studentId" | "dueDate" | "open">[], rules: ReminderRule[], today: string, sentToday: ReadonlySet<string> = new Set()): DueReminder[] {
  const out = new Map<string, DueReminder>();
  for (const line of lines) {
    if (line.open <= 0) continue;
    const offset = daysBetween(line.dueDate, today);
    const rule = rules.find((r) => r.enabled && r.offsetDays === offset);
    if (!rule || sentToday.has(line.studentId)) continue;
    out.set(line.studentId, { studentId: line.studentId, ruleId: rule.id, ruleLabel: rule.label, channel: rule.channels.includes("sms") ? "sms" : "app" });
  }
  return [...out.values()];
}

/** Matched online payments are receipted without anyone typing them. */
export function receiptsForMatches(matches: Match[]): Match[] {
  return matches.filter((m) => m.status === "auto" && !m.receiptId && m.studentId);
}

/** Recurring expenses due within `leadDays` get a draft to review (once). */
export function recurringDraftsDue(recurring: RecurringExpense[], today: string, leadDays = 5): RecurringExpense[] {
  return recurring.filter((r) => r.active && !r.draftId && daysBetween(today, r.nextDate) <= leadDays);
}

/** Students more than `afterDays` overdue are flagged as defaulters (fee holds, follow-ups). */
export function flagDefaulters(lines: Pick<OpenLine, "studentId" | "dueDate" | "open">[], today: string, afterDays = 0): Set<string> {
  return new Set(lines.filter((l) => l.open > 0 && daysBetween(l.dueDate, today) > afterDays).map((l) => l.studentId));
}

/* ── Communication automations ────────────────────────────────────────── */
/*
 * The ONE automation rule store (in the communication store): every module's
 * rules live here (attendance alerts, fee reminders, results, timetable,
 * events, birthdays, SMS fallback). Templates & Automations and Attendance ›
 * Alerts both read and write it. The store is loaded on demand so this file
 * stays free of import cycles (other stores import the pure helpers above).
 */
export type AutomationQuery = { source?: import("@/types/communication").SourceModule | "all"; search?: string };
type AutomationRow = import("@/types/communication").Automation;

const commStore = () => import("@/services/commStore");

const FALLBACK_RULE = "auto-fallback";

/** The "app message unread" rule shows Settings › Messaging's fallback delay. */
function withSchoolFallback(a: AutomationRow): AutomationRow {
  if (a.id !== FALLBACK_RULE) return a;
  const hours = schoolSetting("messaging.fallbackHours");
  const words = `${hours} ${hours === 1 ? "hr" : "hrs"}`;
  return { ...a, threshold: hours, name: `App message unread ${words}`, triggerDetail: `App message unread after ${words}`, enabled: a.enabled && hours > 0 };
}

type CommStore = Awaited<ReturnType<typeof commStore>>;

function automationStats({ commToday, db, liveRecipients, releaseDue }: CommStore, rows: AutomationRow[]): AutomationRow[] {
  releaseDue();
  const month = commToday().slice(0, 7);
  return rows.map((a) => {
    const msgs = db().messages.filter((m) => (m.status === "sent" || m.status === "sending") && m.sentAt);
    let sent = 0;
    let last: string | null = null;
    if (a.trigger === "app-unread") {
      for (const m of msgs) for (const r of liveRecipients(m)) if (r.fallback) {
        const at = r.history[0].at;
        if (at.startsWith(month)) sent++;
        if (!last || at > last) last = at;
      }
    } else {
      for (const m of msgs) {
        if (m.automationId !== a.id) continue;
        if (m.sentAt!.startsWith(month)) sent += liveRecipients(m).filter((r) => !r.fallback).length;
        if (!last || m.sentAt! > last) last = m.sentAt;
      }
    }
    return { ...a, sentThisMonth: sent, lastRun: last };
  });
}

export const automationRules = scopedService({
  list: (q: AutomationQuery = {}) =>
    mockRequestLazy((store) => {
      const term = q.search?.trim().toLowerCase();
      const rows = store.db().automations.filter((a) => (!q.source || q.source === "all" || a.source === q.source) && (!term || `${a.name} ${a.actionLabel}`.toLowerCase().includes(term)));
      return automationStats(store, rows.map(withSchoolFallback));
    }),
  save: (a: AutomationRow) =>
    mockRequestLazy(({ db, nextId, touch }) => {
      if (!a.name.trim()) throw new Error("Give the automation a name.");
      if (!a.channels.length) throw new Error("Turn on at least one channel.");
      // The SMS fallback delay is a school setting; changing it here changes it there.
      if (a.id === FALLBACK_RULE && a.threshold !== null && a.threshold !== schoolSetting("messaging.fallbackHours")) commitSettings(diffPatch(getSettingsState(), { "messaging.fallbackHours": a.threshold }));
      const s = db();
      const i = s.automations.findIndex((x) => x.id === a.id);
      const next = { ...a, id: i >= 0 ? a.id : a.id || nextId("auto"), name: a.name.trim() };
      if (i >= 0) s.automations[i] = next;
      else s.automations.push({ ...next, builtIn: false });
      touch();
      return next;
    }),
  toggle: (id: string, enabled: boolean) =>
    mockRequestLazy(({ db, touch }) => {
      const a = db().automations.find((x) => x.id === id);
      if (!a) throw new Error("That automation no longer exists.");
      a.enabled = enabled;
      touch();
      return a;
    }),
  remove: (id: string) =>
    mockRequestLazy(({ db, touch }) => {
      const a = db().automations.find((x) => x.id === id);
      if (a?.builtIn) throw new Error("Built-in automations can be switched off but not deleted.");
      db().automations = db().automations.filter((x) => x.id !== id);
      touch();
    }),
  /** Sends the rule's message to the signed-in principal only. */
  sendTest: (id: string) =>
    mockRequestLazy(({ audienceOf, db, send }, { PRINCIPAL }, { renderTemplate, KNOWN_VARIABLES }) => {
      const a = db().automations.find((x) => x.id === id);
      if (!a) throw new Error("That automation no longer exists.");
      const tpl = a.templateId ? db().templates.find((t) => t.id === a.templateId) : null;
      const body = renderTemplate(tpl?.body.en ?? a.actionLabel, KNOWN_VARIABLES);
      send({ kind: "message", source: a.source, trigger: `Test: ${a.name}`, automationId: null, audience: audienceOf([{ kind: "people", ids: [PRINCIPAL.id] }], PRINCIPAL.name, "static"), channels: a.channels.filter((c) => c !== "voice"), content: { title: `Test: ${a.name}`, body } });
      return PRINCIPAL.email;
    }),
});

/**
 * mockRequest for the communication store, which loads on demand. `build` runs
 * in the school the call was made in.
 */
async function mockRequestLazy<T>(build: (store: CommStore, comm: typeof import("@/mocks/communication"), templates: typeof import("@/lib/communication/templates")) => T): Promise<T> {
  const here = captureSchool();
  const { mockRequest, QUICK_DELAY, ServiceError } = await import("@/services/source");
  try {
    const [store, comm, templates] = await Promise.all([commStore(), import("@/mocks/communication"), import("@/lib/communication/templates")]);
    const value = here(() => build(store, comm, templates));
    return await here(() => mockRequest(() => value, value, QUICK_DELAY));
  } catch (e) {
    throw e instanceof Error && !(e instanceof ServiceError) ? new ServiceError(e.message) : e;
  }
}

/* ── Users & access ───────────────────────────────────────────────────── */

/** Why an automatic account action happened (shown in the audit log). */
export const ACCOUNT_RULES = {
  admitted: "Student admitted → account created",
  hired: "Teacher or staff added → account created",
  guardian: "Guardian phone added → parent account created or linked",
  classTeacher: "Class teacher changed → Class Teacher role updated",
  withdrawn: "Student withdrawn → account deactivated",
  exited: "Staff exited → account deactivated",
  parentReadOnly: "No child enrolled → read-only access to past results",
  roleExpired: "Temporary role reached its end date",
  roleExpiring: "Temporary role ends soon → reminder",
  inactive: "No sign-in for too long → flagged inactive",
  notActivated: "Not activated → reminder",
  lockout: "Too many wrong passwords → locked",
  newDevice: "Sign-in from a new device → alert",
  outsideHours: "Sign-in outside allowed hours → alert",
} as const;


export interface RoleHolder {
  userId: string;
  recordId: string | null;
  roles: RoleAssignment[];
}

/** Who gains and loses the automatic Class Teacher role when the records change. */
export function classTeacherChanges(holders: RoleHolder[], classTeacherRecordIds: ReadonlySet<string>): { add: string[]; remove: string[] } {
  const add: string[] = [];
  const remove: string[] = [];
  for (const h of holders) {
    if (!h.recordId) continue;
    const held = h.roles.find((r) => r.roleId === "class-teacher");
    if (classTeacherRecordIds.has(h.recordId)) {
      if (!held) add.push(h.userId);
    } else if (held?.source === "auto") remove.push(h.userId);
  }
  return { add, remove };
}

export interface DatedRole {
  userId: string;
  roleId: string;
  validUntil: string;
}

type Dated = { id: string; roles: RoleAssignment[] };

const datedRoles = (users: Dated[]): DatedRole[] => users.flatMap((u) => u.roles.filter((r) => r.validUntil).map((r) => ({ userId: u.id, roleId: r.roleId, validUntil: r.validUntil as string })));

export const expiredRoles = (users: Dated[], today: string) => datedRoles(users).filter((r) => r.validUntil < today);

/** Temporary roles ending within `days` (today counts). */
export const expiringRoles = (users: Dated[], today: string, days: number) => datedRoles(users).filter((r) => r.validUntil >= today && daysBetween(today, r.validUntil) <= days);

export const inactiveAccounts = <T extends { status: string; lastLoginAt: string | null }>(users: T[], today: string, days: number) =>
  users.filter((u) => u.status === "active" && !!u.lastLoginAt && daysBetween(u.lastLoginAt.slice(0, 10), today) >= days);

/** Invited accounts old enough for an activation reminder. */
export const notActivatedAccounts = <T extends { status: string; createdAt: string }>(users: T[], today: string, days: number) =>
  users.filter((u) => u.status === "invited" && daysBetween(u.createdAt.slice(0, 10), today) >= days);

/** The last day a parent keeps read-only access after their last child leaves. */
export const parentReadOnlyUntil = (today: string, days: number) => isoDay(shift(parseIsoDay(today), { days }));

/** Which alert a successful sign-in raises, if any. */
export function signInAlert(event: { at: string; device: string }, knownDevices: ReadonlySet<string>, rules: SecurityRules, isStaff: boolean): "new-device" | "outside-hours" | null {
  if (knownDevices.size && !knownDevices.has(event.device)) return "new-device";
  return isStaff && !withinAllowedHours(event.at, rules.staffHours) ? "outside-hours" : null;
}

/* Settings automation (alerts, daily backup, year-end reminder) lives beside the store it reads. */
export * from "./systemAutomation";
