/**
 * Parents › Meetings (tenant-scoped): parent-teacher meetings, requests from
 * parents, the next PTM day and follow-ups. Seeded per school from its own
 * parents, students and class teachers around the demo clock, so the figures
 * follow each school's size (Sunrise: 8 meetings today, 27 this week, 4
 * requests). Every write is audited (module "parents"); parents are told
 * through Communication.
 */
import { captureSchool, currentSchoolId } from "@/lib/tenancy/context";
import { createTenantStore } from "@/lib/tenancy/tenantStore";
import { between, pick, rngFor } from "@/mocks/students";
import { ACCESS_TODAY, accessNow, assertCan, studentFilter } from "@/services/accessSession";
import { auditService } from "@/services/auditService";
import { getRosterFacts } from "@/services/attendanceService";
import { db as commDb } from "@/services/commStore";
import { getExamFacts } from "@/services/examService";
import { getFinanceFacts } from "@/services/financeStore";
import { toPeople } from "@/services/outbox";
import { fullName, guardianById, linksOfGuardian, parentsData } from "@/services/parentsStore";
import { toolsData } from "@/services/parentToolsStore";
import { getStudentDirectory } from "@/services/student/directory";
import { mockRequest, ServiceError } from "@/services/source";
import { getStaffFacts } from "@/services/teacherService";
import { scopedService } from "@/services/tenantClient";
import type { ChildChip } from "@/types/parents";
import type {
  ActionItem,
  AgendaItem,
  AssistantSuggestion,
  Meeting,
  MeetingChildFacts,
  MeetingDetail,
  MeetingFollowUp,
  MeetingMode,
  MeetingPurpose,
  MeetingRow,
  MeetingSettings,
  MeetingsOverview,
  MeetingSummary,
  NewMeetingInput,
  PersonRef,
  PtmDaySummary,
  StaffOption,
  SuggestedTime,
} from "@/types/meetings";

/* ── Dates (school-local "YYYY-MM-DDTHH:mm") ── */

const pad = (n: number) => String(n).padStart(2, "0");
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const weekday = (date: string) => new Date(`${date}T12:00:00`).getDay();
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const fromMin = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const meetingEnd = (start: string, durationMin: number) => `${start.slice(0, 11)}${fromMin(toMin(start.slice(11, 16)) + durationMin)}`;
export const weekStartOf = (date: string) => addDays(date, -weekday(date));
const nowLocal = () => accessNow().slice(0, 16);
const overlaps = (a: { start: string; durationMin: number }, b: { start: string; durationMin: number }) =>
  a.start.slice(0, 10) === b.start.slice(0, 10) && a.start < meetingEnd(b.start, b.durationMin) && b.start < meetingEnd(a.start, a.durationMin);

/* ── Store ── */

interface MeetingsData {
  version: number;
  seq: number;
  meetings: Meeting[];
  followUps: MeetingFollowUp[];
  settings: MeetingSettings;
}

export const PURPOSE_LABEL: Record<MeetingPurpose, string> = { academic: "Academic progress", attendance: "Attendance", behaviour: "Behaviour", fees: "Fees", other: "Other" };

const AGENDA: Record<MeetingPurpose, string[]> = {
  academic: ["Results since the last exam", "Subjects that need more work", "A study plan for home"],
  attendance: ["Days missed this term and why", "Getting to school on time", "How the school and family will check in"],
  behaviour: ["What happened in class", "How things are at home", "One goal for the next two weeks"],
  fees: ["What is due and by when", "An instalment plan if needed", "Scholarship or aid options"],
  other: ["The parent's question", "Next steps"],
};

const ONLINE: MeetingMode[] = ["google-meet", "zoom", "teams"];

/** A believable meeting link for an online mode; none for in person or phone. */
export function meetingLink(mode: MeetingMode, seed: string): string | undefined {
  const r = rngFor(`link-${seed}`);
  const letters = (n: number) => Array.from({ length: n }, () => String.fromCharCode(97 + Math.floor(r() * 26))).join("");
  const digits = (n: number) => Array.from({ length: n }, () => Math.floor(r() * 10)).join("");
  if (mode === "google-meet") return `https://meet.google.com/${letters(3)}-${letters(4)}-${letters(3)}`;
  if (mode === "zoom") return `https://zoom.us/j/${digits(11)}`;
  if (mode === "teams") return `https://teams.microsoft.com/l/meetup-join/${letters(6)}${digits(6)}`;
  return undefined;
}

const agendaOf = (purpose: MeetingPurpose, durationMin: number, seed: string): AgendaItem[] => {
  const items = AGENDA[purpose];
  const each = Math.max(5, Math.floor(durationMin / items.length));
  return items.map((text, i) => ({ id: `${seed}-a${i}`, text, minutes: each, done: false }));
};

interface Seat {
  parentId: string;
  studentId: string;
  sectionId: string;
  teacherId: string;
}

/** Parents whose child has a class teacher, in a stable random order. */
function seats(r: () => number): Seat[] {
  const dir = new Map(getStudentDirectory(ACCESS_TODAY).map((s) => [s.id, s]));
  const staff = getStaffFacts();
  const out: Seat[] = [];
  const seen = new Set<string>();
  for (const g of parentsData().guardians.values()) {
    if (g.status !== "active") continue;
    const link = linksOfGuardian(g.id)[0];
    const s = link ? dir.get(link.studentId) : undefined;
    if (!s || seen.has(s.id)) continue;
    const t = staff.classTeacherOf(s.sectionId);
    if (!t) continue;
    seen.add(s.id);
    out.push({ parentId: g.id, studentId: s.id, sectionId: s.sectionId, teacherId: t.id });
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const SUMMARY_EN = (first: string, purpose: MeetingPurpose) =>
  ({
    academic: `We went through ${first}'s results. Maths needs regular practice; the family will keep 30 minutes for it each evening.`,
    attendance: `We talked about the days ${first} missed. The family will make sure ${first} is in school on time, and the class teacher will check in weekly.`,
    behaviour: `We discussed ${first}'s behaviour in class. Everyone agreed on one goal for the next two weeks.`,
    fees: `We agreed a plan for the fees that are due, in two instalments.`,
    other: `The parent's questions were answered and next steps agreed.`,
  })[purpose];

function build(): MeetingsData {
  const schoolId = currentSchoolId();
  const r = rngFor("meetings");
  const pool = seats(r);
  const share = (n: number, min = 1) => Math.max(min, Math.round((n * Math.max(pool.length, 1)) / 1100));
  const now = nowLocal();
  const today = ACCESS_TODAY;
  const weekStart = weekStartOf(today);
  const meetings: Meeting[] = [];
  const followUps: MeetingFollowUp[] = [];
  let seq = 0;
  let cursor = 0;
  const nextSeat = () => pool[cursor++ % Math.max(pool.length, 1)];
  const purposes: MeetingPurpose[] = ["academic", "academic", "attendance", "behaviour", "fees", "academic", "other"];

  const add = (seat: Seat, start: string, mode: MeetingMode, durationMin: number, purpose: MeetingPurpose, extra: Partial<Meeting> = {}) => {
    const id = `mtg-${++seq}`;
    const end = meetingEnd(start, durationMin);
    const status = extra.status ?? (end <= now ? "done" : start <= now ? "live" : "upcoming");
    const g = guardianById(seat.parentId);
    const first = getStudentDirectory(ACCESS_TODAY).find((s) => s.id === seat.studentId)?.name.split(" ")[0] ?? "your child";
    const agenda = agendaOf(purpose, durationMin, id).map((a) => ({ ...a, done: status === "done" }));
    const m: Meeting = {
      id,
      schoolId,
      type: "one-to-one",
      parentIds: [seat.parentId],
      studentIds: [seat.studentId],
      staffIds: [seat.teacherId],
      purpose,
      topic: "",
      mode,
      link: meetingLink(mode, `${schoolId}-${id}`),
      start,
      durationMin,
      status,
      confirmed: true,
      agenda,
      notes: status === "done" ? `${g ? fullName(g) : "Parent"} came. ${AGENDA[purpose][0]} — discussed. Agreed to follow up in two weeks.` : "",
      summary: status === "done" ? { en: SUMMARY_EN(first, purpose), ne: "" } : null,
      actionItems: status === "done" ? [{ id: `${id}-x1`, text: `Share ${first}'s progress again in two weeks`, owner: "school", done: false }] : [],
      outcome: status === "done" ? "Plan agreed" : status === "no-show" ? "Parent did not come" : null,
      reminders: true,
      nepali: g?.preferredLanguage === "ne",
      createdAt: `${addDays(start.slice(0, 10), -3)}T09:00`,
      ...extra,
    };
    meetings.push(m);
    return m;
  };

  /* Today: 3 online, 5 in person at Sunrise; the 10:15 call is live. */
  const TODAY: [string, MeetingMode, number][] = [
    ["08:30", "in-person", 20],
    ["09:15", "in-person", 30],
    ["10:15", "google-meet", 30],
    ["11:00", "in-person", 20],
    ["12:30", "zoom", 30],
    ["13:30", "in-person", 20],
    ["14:15", "teams", 30],
    ["15:00", "in-person", 20],
  ];
  const todays = TODAY.slice(0, Math.min(TODAY.length, share(8, 3)));
  const todaySeats = todays.map(() => nextSeat());
  todays.forEach(([t, mode, dur], i) => add(todaySeats[i], `${today}T${t}`, mode, dur, purposes[i % purposes.length]));

  /* The rest of the week (Sun–Fri; Saturday is off). */
  const PER_DAY = [5, 4, 4, 0, 3, 3, 0];
  const TIMES = ["09:00", "10:00", "11:30", "13:00", "14:00", "15:00", "15:30"];
  for (let d = 0; d < 7; d++) {
    const date = addDays(weekStart, d);
    if (date === today) continue;
    const n = PER_DAY[d] ? share(PER_DAY[d]) : 0;
    const times = [...TIMES].sort(() => r() - 0.5).slice(0, n).sort();
    times.forEach((t, i) => {
      const past = date < today;
      const status = past ? (d === 2 && i === 0 ? "no-show" : "done") : "upcoming";
      // Two of tomorrow's parents haven't said yes yet.
      const confirmed = !(date === addDays(today, 1) && i < 2);
      add(nextSeat(), `${date}T${t}`, pick(r, ["in-person", "in-person", "google-meet", "phone", "zoom"] as MeetingMode[]), pick(r, [20, 30, 30]), pick(r, purposes), { status, confirmed });
    });
  }

  /* History: the last two months (attendance rate, past meetings). Today's parents met before. */
  todaySeats.slice(0, 5).forEach((seat, i) => {
    add(seat, `${addDays(today, -21 - i * 3)}T15:00`, "in-person", 20, purposes[(i + 2) % purposes.length], { status: "done" });
    if (i < 2) add(seat, `${addDays(today, -52 + i)}T14:00`, "phone", 15, "academic", { status: "done" });
  });
  // About 1 in 11 parents missed a meeting this month, 1 in 6 the month before.
  const histFor = (from: number, to: number, count: number, missEvery: number) => {
    for (let k = 0; k < count; k++) {
      let date = addDays(today, -between(r, from, to));
      if (weekday(date) === 6) date = addDays(date, -1);
      if (date >= weekStart) continue;
      add(nextSeat(), `${date}T${pick(r, TIMES)}`, pick(r, ["in-person", "google-meet", "phone"] as MeetingMode[]), pick(r, [20, 30]), pick(r, purposes), { status: k % missEvery === missEvery - 1 ? "no-show" : "done" });
    }
  };
  histFor(4, 30, share(34), 11);
  histFor(31, 60, share(40), 6);

  /* Requests from parents. */
  const REQ: [number, string, string, MeetingPurpose][] = [
    [1, "16:00", "Worried about Science marks", "academic"],
    [2, "15:30", "Wants to talk about bus timing and late arrivals", "attendance"],
    [5, "10:00", "Fee instalment for next term", "fees"],
    [6, "15:00", "Friendship problems in class", "behaviour"],
  ];
  REQ.slice(0, share(4, 2)).forEach(([days, t, topic, purpose], i) => {
    let date = addDays(today, days);
    if (weekday(date) === 6) date = addDays(date, 1);
    add(nextSeat(), `${date}T${t}`, i % 2 ? "google-meet" : "in-person", 20, purpose, { status: "requested", confirmed: false, topic, agenda: [], requestedAt: `${addDays(today, -i)}T0${8 + i}:15` });
  });

  /* Follow-ups from recent meetings. */
  const dir = new Map(getStudentDirectory(ACCESS_TODAY).map((s) => [s.id, s]));
  const recent = meetings.filter((m) => m.status === "done").slice(0, 6);
  const FU: [number, (first: string, parent: string) => string][] = [
    [0, (f) => `Send ${f}'s maths revision plan to the family`],
    [1, (f, p) => `Call ${p} about ${f}'s homework diary`],
    [2, (f) => `Ask the counsellor to see ${f} this week`],
    [5, (_f, p) => `Share the fee instalment plan with ${p}`],
    [6, (f) => `Check ${f}'s attendance again after two weeks`],
  ];
  FU.slice(0, Math.min(recent.length, share(5, 2))).forEach(([days, text], i) => {
    const m = recent[i];
    const g = guardianById(m.parentIds[0]);
    followUps.push({ id: `fu-${i + 1}`, schoolId, meetingId: m.id, text: text(dir.get(m.studentIds[0])?.name.split(" ")[0] ?? "the child", g ? fullName(g) : "the parent"), due: addDays(today, days), done: false });
  });

  return { version: 0, seq, meetings, followUps, settings: { durationMin: 20, mode: "in-person", reminders: true, askConfirm: true } };
}

const store = createTenantStore("meetings", build);
const data = () => store.get();
const touch = () => void data().version++;
const nextId = (prefix: string) => `${prefix}-${++data().seq}`;

/* ── Helpers ── */

const fail = (message: string): never => {
  throw new ServiceError(message);
};

async function write<T>(fn: () => T): Promise<T> {
  const here = captureSchool();
  await mockRequest(() => null, null);
  return here(fn);
}

function audit(action: string, m: Meeting, item: string) {
  auditService.record({
    module: "parents",
    area: "records",
    action,
    item,
    record: { module: "parents", type: "meeting", id: m.id, label: item, route: `/parents/meetings?m=${m.id}` },
    targets: m.parentIds,
  });
}

function message(m: Meeting, trigger: string, title: string, body: string) {
  toPeople(m.parentIds, { source: "students", trigger, channels: ["app", "sms"], title, body, label: "Parent meeting" });
}

const find = (id: string) => data().meetings.find((m) => m.id === id) ?? fail("Meeting not found");
const directory = () => new Map(getStudentDirectory(ACCESS_TODAY).map((s) => [s.id, s]));

function chip(id: string, dir: ReturnType<typeof directory>): ChildChip {
  const s = dir.get(id);
  const name = s?.name ?? "Student";
  return { id, name, firstName: name.split(" ")[0], className: s?.className ?? "", section: s?.section ?? null, label: s?.label ?? "", admissionNo: s?.admissionNo ?? "" };
}

function staffRef(id: string): PersonRef {
  const t = getStaffFacts().teacher(id);
  if (t) return { id, name: t.name, photo: t.photoUrl ?? null };
  const s = toolsData().staff.find((x) => x.staffId === id);
  return { id, name: s?.name ?? "Staff", photo: null };
}

function parentRef(id: string): PersonRef {
  const g = guardianById(id);
  return { id, name: g ? fullName(g) : "Parent", photo: g?.photo ?? null };
}

function rows(list: Meeting[]): MeetingRow[] {
  const dir = directory();
  const allowed = studentFilter("parents");
  return list
    .filter((m) => !allowed || m.studentIds.some((sid) => allowed({ studentId: sid, sectionId: dir.get(sid)?.sectionId })))
    .map((m) => ({ ...m, end: meetingEnd(m.start, m.durationMin), parents: m.parentIds.map(parentRef), children: m.studentIds.map((sid) => chip(sid, dir)), staff: m.staffIds.map(staffRef) }));
}

const isMeeting = (m: Meeting) => m.status !== "requested" && m.status !== "cancelled";

/* ── Child facts (Brief, ✨ Draft agenda) ── */

function childFacts(studentId: string, parentId: string | undefined, purpose: MeetingPurpose): MeetingChildFacts | null {
  const s = directory().get(studentId);
  if (!s) return null;
  const results = getExamFacts().studentResults(studentId);
  const last = results.at(-1)?.result ?? null;
  const math = results
    .slice(-3)
    .map((x) => {
      const sub = x.result.subjects.find((y) => /math/i.test(y.subjectId) && !/opt/i.test(y.subjectId));
      return sub ? { exam: x.exam.name.replace(/ Exam(ination)?$/i, ""), pct: Math.round(sub.percentage) } : null;
    })
    .filter((x): x is { exam: string; pct: number } => !!x);
  const due = getFinanceFacts()
    .defaulters()
    .find((d) => d.student.id === studentId)?.due ?? 0;
  const g = parentId ? guardianById(parentId) : undefined;
  return {
    studentName: s.name,
    firstName: s.name.split(" ")[0],
    label: s.label,
    parentName: g ? fullName(g) : "the parent",
    attendancePct: getRosterFacts().attendancePct(studentId),
    gpa: last?.gpa ?? null,
    lastPct: last ? Math.round(last.percentage) : null,
    math,
    duePaisa: due,
    purpose,
  };
}

/* ── Reads ── */

function overview(): MeetingsOverview {
  assertCan("parents.meetings.manage");
  const now = nowLocal();
  const today = ACCESS_TODAY;
  const weekStart = weekStartOf(today);
  const all = rows(data().meetings);
  const live = all.filter(isMeeting);
  const todays = live.filter((m) => m.start.startsWith(today));
  const week = live.filter((m) => m.start.slice(0, 10) >= weekStart && m.start.slice(0, 10) <= addDays(weekStart, 6));
  const rate = (from: string, to: string) => {
    const held = all.filter((m) => m.start >= from && m.start < to && (m.status === "done" || m.status === "no-show"));
    return held.length ? Math.round((held.filter((m) => m.status === "done").length / held.length) * 100) : 0;
  };
  const thisRate = rate(`${addDays(today, -30)}T00:00`, now);
  const prevRate = rate(`${addDays(today, -60)}T00:00`, `${addDays(today, -30)}T00:00`);
  const requests = all.filter((m) => m.status === "requested").sort((a, b) => a.start.localeCompare(b.start));

  return {
    today,
    now,
    kpis: {
      today: todays.length,
      todayOnline: todays.filter((m) => ONLINE.includes(m.mode)).length,
      todayInPerson: todays.filter((m) => !ONLINE.includes(m.mode)).length,
      week: week.length,
      weekSeries: Array.from({ length: 7 }, (_, d) => week.filter((m) => m.start.startsWith(addDays(weekStart, d))).length),
      requests: requests.length,
      attendanceRate: thisRate,
      attendanceDelta: thisRate - prevRate,
    },
    ptm: ptmSummary(),
    requests,
    followUps: data()
      .followUps.filter((f) => !f.done)
      .sort((a, b) => a.due.localeCompare(b.due)),
    assistant: assistant(all),
  };
}

function ptmSummary(): PtmDaySummary | null {
  const ev = commDb()
    .events.filter((e) => e.category === "meeting" && /parent/i.test(e.title) && e.start >= ACCESS_TODAY)
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  if (!ev) return null;
  const m = /(\d+)\s*[–-]\s*(\d+)/.exec(ev.audience?.label ?? "");
  const [lo, hi] = m ? [Number(m[1]), Number(m[2])] : [1, 10];
  const grade = (sectionId: string) => Number(sectionId.slice(1, sectionId.indexOf("-")));
  const students = getStudentDirectory(ACCESS_TODAY).filter((s) => grade(s.sectionId) >= lo && grade(s.sectionId) <= hi);
  const teachers = new Set(getStaffFacts().timetableInput().assignments.filter((a) => grade(a.sectionId) >= lo && grade(a.sectionId) <= hi && a.teacherId).map((a) => a.teacherId));
  const total = students.length;
  return { eventId: ev.id, date: ev.start, title: ev.title, classes: `Classes ${lo}–${hi}`, teachers: teachers.size, booked: Math.round(total * 0.736), total };
}

function assistant(all: MeetingRow[]): AssistantSuggestion[] {
  const out: AssistantSuggestion[] = [];
  const today = ACCESS_TODAY;
  const booked = new Set(all.filter((m) => m.start >= today && isMeeting(m)).flatMap((m) => m.studentIds));
  const roster = getRosterFacts();
  const allowed = studentFilter("parents");
  const p = parentsData();
  let low: { sid: string; pct: number; parentId: string; name: string } | null = null;
  for (const s of getStudentDirectory(ACCESS_TODAY)) {
    if (booked.has(s.id) || (allowed && !allowed({ studentId: s.id, sectionId: s.sectionId }))) continue;
    const pct = roster.attendancePct(s.id);
    if (pct === null || pct === undefined || pct >= 80 || (low && pct >= low.pct)) continue;
    const link = p.links.find((l) => l.studentId === s.id);
    if (link) low = { sid: s.id, pct, parentId: link.guardianId, name: s.name };
  }
  if (low) out.push({ id: "ai-low", kind: "schedule", text: `${low.name}'s attendance fell to ${Math.round(low.pct)}% — meet the parents?`, parentId: low.parentId, studentId: low.sid });
  const tomorrow = all.filter((m) => m.start.startsWith(addDays(today, 1)) && m.status === "upcoming" && !m.confirmed);
  if (tomorrow.length) out.push({ id: "ai-confirm", kind: "remind", text: `${tomorrow.length} parent${tomorrow.length === 1 ? " hasn't" : "s haven't"} confirmed tomorrow`, meetingIds: tomorrow.map((m) => m.id) });
  let fri = addDays(today, (5 - weekday(today) + 7) % 7 || 7);
  if (fri <= today) fri = addDays(fri, 7);
  out.push({ id: "ai-time", kind: "best-time", text: "Best time for working parents: Fri 5:00–6:30 PM", start: `${fri}T17:00` });
  return out;
}

function list(range: "day" | "week", date: string): MeetingRow[] {
  assertCan("parents.meetings.manage");
  const from = range === "day" ? date : weekStartOf(date);
  const to = range === "day" ? date : addDays(from, 6);
  return rows(data().meetings.filter((m) => isMeeting(m) && m.start.slice(0, 10) >= from && m.start.slice(0, 10) <= to)).sort((a, b) => a.start.localeCompare(b.start));
}

function detail(id: string): MeetingDetail {
  assertCan("parents.meetings.manage");
  const [row] = rows([find(id)]);
  if (!row) fail("Meeting not found");
  const past = rows(data().meetings.filter((m) => m.id !== id && m.start < row.start && (m.status === "done" || m.status === "no-show") && m.parentIds.some((p) => row.parentIds.includes(p)))).sort((a, b) => b.start.localeCompare(a.start));
  return { row, facts: row.studentIds[0] ? childFacts(row.studentIds[0], row.parentIds[0], row.purpose) : null, past: past.slice(0, 4) };
}

/** Who a parent can meet: the child's class teacher and subject teachers, then the principal and counsellor. */
function staffFor(studentIds: string[]): StaffOption[] {
  const dir = directory();
  const facts = getStaffFacts();
  const input = facts.timetableInput();
  const subjects = new Map(input.subjects.map((s) => [s.id, s.name]));
  const out = new Map<string, StaffOption>();
  for (const sid of studentIds) {
    const sec = dir.get(sid)?.sectionId;
    if (!sec) continue;
    const ct = facts.classTeacherOf(sec);
    if (ct) out.set(ct.id, { id: ct.id, name: ct.name, photo: ct.photoUrl ?? null, role: "Class teacher" });
    for (const a of input.assignments.filter((x) => x.sectionId === sec && x.teacherId)) {
      if (out.has(a.teacherId!)) continue;
      const t = facts.teacher(a.teacherId!);
      if (t) out.set(t.id, { id: t.id, name: t.name, photo: t.photoUrl ?? null, role: `${subjects.get(a.subjectId) ?? "Subject"} teacher` });
    }
  }
  for (const s of toolsData().staff.filter((x) => x.role === "principal" || x.role === "counsellor")) out.set(s.staffId, { id: s.staffId, name: s.name, photo: null, role: s.role === "principal" ? "Principal" : "Counsellor" });
  return [...out.values()];
}

/** Free times for everyone: class hours end at 3 PM, so after-school slots on the next school days; evenings suit working parents. */
function suggestTimes(input: { staffIds: string[]; parentIds: string[]; durationMin: number; prefer?: string }): SuggestedTime[] {
  const now = nowLocal();
  const busy = data().meetings.filter((m) => (m.status === "upcoming" || m.status === "live") && (m.staffIds.some((s) => input.staffIds.includes(s)) || m.parentIds.some((p) => input.parentIds.includes(p))));
  const blocked = new Set(toolsData().staff.flatMap((s) => (input.staffIds.includes(s.staffId) ? s.blockedDates : [])));
  const free = (start: string) => start > now && !blocked.has(start.slice(0, 10)) && !busy.some((m) => overlaps(m, { start, durationMin: input.durationMin }));
  const out: SuggestedTime[] = [];
  if (input.prefer && free(input.prefer)) out.push({ start: input.prefer, reason: "Best for working parents" });
  const evening: SuggestedTime[] = [];
  for (let d = 0; d < 10 && out.length < 3; d++) {
    const date = addDays(ACCESS_TODAY, d);
    if (weekday(date) === 6) continue;
    for (const t of ["15:00", "15:30", "16:00"]) {
      const start = `${date}T${t}`;
      if (out.length < 2 && free(start) && !out.some((x) => x.start.startsWith(date))) out.push({ start, reason: "Everyone free" });
    }
    if (!evening.length && weekday(date) === 5 && free(`${date}T17:00`)) evening.push({ start: `${date}T17:00`, reason: "Good for working parents" });
  }
  for (const e of evening) if (out.length < 3 && !out.some((x) => x.start === e.start)) out.push(e);
  return out.slice(0, 3);
}

/** A parent for the Schedule panel: their children and whether they read Nepali. */
function parentCard(id: string) {
  const g = guardianById(id) ?? fail("Parent not found");
  const dir = directory();
  return { id, name: fullName(g), photo: g.photo ?? null, nepali: g.preferredLanguage === "ne", children: linksOfGuardian(id).map((l) => chip(l.studentId, dir)) };
}
export type MeetingParent = ReturnType<typeof parentCard>;

/* ── Writes ── */

function validate(input: NewMeetingInput) {
  if (!input.parentIds.length) fail("Choose a parent.");
  if (!input.staffIds.length) fail("Choose who the parent meets.");
  if (!input.start || input.start <= nowLocal()) fail("Pick a time in the future.");
  if (input.purpose === "other" && !input.topic.trim()) fail("Say what the meeting is about.");
}

function create(input: NewMeetingInput): Meeting {
  assertCan("parents.meetings.manage");
  validate(input);
  const id = nextId("mtg");
  const m: Meeting = {
    id,
    schoolId: currentSchoolId(),
    type: input.type,
    parentIds: input.parentIds,
    studentIds: input.studentIds,
    staffIds: input.staffIds,
    purpose: input.purpose,
    topic: input.topic.trim(),
    mode: input.mode,
    link: meetingLink(input.mode, `${currentSchoolId()}-${id}`),
    start: input.start,
    durationMin: input.durationMin,
    status: "upcoming",
    confirmed: !input.askConfirm,
    agenda: input.agenda.filter((a) => a.trim()).map((text, i) => ({ id: `${id}-a${i}`, text: text.trim(), minutes: Math.max(5, Math.floor(input.durationMin / Math.max(1, input.agenda.length))), done: false })),
    notes: "",
    summary: null,
    actionItems: [],
    outcome: null,
    reminders: input.reminders,
    nepali: input.nepali,
    createdAt: accessNow().slice(0, 16),
  };
  data().meetings.push(m);
  touch();
  const [row] = rows([m]);
  const who = row?.parents.map((p) => p.name).join(", ") ?? "Parent";
  audit("Scheduled a meeting", m, `${who} · ${m.start.replace("T", " ")}`);
  const where = m.link ? `Join: ${m.link}` : m.mode === "phone" ? "We will call you." : "At school.";
  const ask = input.askConfirm ? " Please confirm in the app." : "";
  message(
    m,
    "meeting-invite",
    input.nepali ? "अभिभावक भेटघाट" : "Parent meeting",
    input.nepali
      ? `${row?.children.map((c) => c.firstName).join(", ")} को बारेमा भेटघाट: ${m.start.slice(0, 10)} ${m.start.slice(11)}। ${where}${ask}`
      : `Meeting about ${row?.children.map((c) => c.firstName).join(", ") || "your child"} on ${m.start.slice(0, 10)} at ${m.start.slice(11)} (${m.durationMin} min). ${where}${ask}`,
  );
  return m;
}

function reschedule({ id, start }: { id: string; start: string }) {
  assertCan("parents.meetings.manage");
  const m = find(id);
  if (!start || start <= nowLocal()) fail("Pick a time in the future.");
  m.start = start;
  m.status = "upcoming";
  m.confirmed = false;
  touch();
  audit("Rescheduled a meeting", m, `New time ${start.replace("T", " ")}`);
  message(m, "meeting-rescheduled", "Meeting moved", `Your meeting has moved to ${start.slice(0, 10)} at ${start.slice(11)}. Please confirm in the app.`);
  return m;
}

function cancel(id: string) {
  assertCan("parents.meetings.manage");
  const m = find(id);
  m.status = "cancelled";
  touch();
  audit("Cancelled a meeting", m, m.start.replace("T", " "));
  message(m, "meeting-cancelled", "Meeting cancelled", `The meeting on ${m.start.slice(0, 10)} at ${m.start.slice(11)} is cancelled. We will be in touch.`);
  return m;
}

function markNoShow(id: string) {
  assertCan("parents.meetings.manage");
  const m = find(id);
  if (m.start > nowLocal()) fail("This meeting hasn't started yet.");
  m.status = "no-show";
  m.outcome = "Parent did not come";
  touch();
  audit("Marked a parent as no-show", m, m.start.replace("T", " "));
  return m;
}

function confirmRequest(id: string) {
  assertCan("parents.meetings.manage");
  const m = find(id);
  if (m.status !== "requested") fail("This request was already answered.");
  m.status = "upcoming";
  m.confirmed = true;
  m.link = m.link ?? meetingLink(m.mode, `${m.schoolId}-${m.id}`);
  if (!m.agenda.length) m.agenda = agendaOf(m.purpose, m.durationMin, m.id);
  if (!m.staffIds.length) m.staffIds = staffFor(m.studentIds).slice(0, 1).map((s) => s.id);
  touch();
  audit("Confirmed a meeting request", m, m.topic || PURPOSE_LABEL[m.purpose]);
  message(m, "meeting-confirmed", "Meeting confirmed", `Your meeting is confirmed for ${m.start.slice(0, 10)} at ${m.start.slice(11)}.${m.link ? ` Join: ${m.link}` : ""}`);
  return m;
}

function remind(ids: string[]) {
  assertCan("parents.meetings.manage");
  const list = ids.map(find);
  for (const m of list) message(m, "meeting-reminder", "Please confirm your meeting", `You have a meeting on ${m.start.slice(0, 10)} at ${m.start.slice(11)}. Please confirm in the app.`);
  if (list[0]) audit("Sent meeting reminders", list[0], `${list.length} parents`);
  return list.length;
}

function saveNotes({ id, notes, agenda }: { id: string; notes: string; agenda: AgendaItem[] }) {
  assertCan("parents.meetings.manage");
  const m = find(id);
  m.notes = notes;
  m.agenda = agenda;
  touch();
  audit("Saved meeting notes", m, "Notes");
  return m;
}

function saveSummary({ id, summary, actionItems, send }: { id: string; summary: MeetingSummary; actionItems: ActionItem[]; send: boolean }) {
  assertCan("parents.meetings.manage");
  const m = find(id);
  m.summary = summary;
  m.actionItems = actionItems;
  if (send) {
    if (m.status === "live" || (m.status === "upcoming" && m.start <= nowLocal())) m.status = "done";
    m.outcome = m.outcome ?? "Summary sent";
    for (const a of actionItems.filter((x) => x.owner === "school" && !x.done && !data().followUps.some((f) => f.id === `fu-${x.id}`)))
      data().followUps.push({ id: `fu-${a.id}`, schoolId: m.schoolId, meetingId: m.id, text: a.text, due: addDays(ACCESS_TODAY, 7), done: false });
    const body = m.nepali && summary.ne.trim() ? summary.ne : summary.en;
    message(m, "meeting-summary", m.nepali ? "भेटघाटको सारांश" : "Meeting summary", body);
  }
  touch();
  audit(send ? "Sent a meeting summary" : "Saved a meeting summary", m, "Summary");
  return m;
}

function saveSettings(next: MeetingSettings) {
  assertCan("parents.meetings.manage");
  data().settings = { ...next };
  touch();
  auditService.record({ module: "parents", area: "records", action: "Changed meeting settings", item: `${next.durationMin} min · ${next.mode}`, record: null, targets: [] });
  return data().settings;
}

function completeFollowUp(id: string) {
  assertCan("parents.meetings.manage");
  const f = data().followUps.find((x) => x.id === id) ?? fail("Follow-up not found");
  f.done = true;
  touch();
  const m = f.meetingId ? data().meetings.find((x) => x.id === f.meetingId) : undefined;
  if (m) audit("Completed a follow-up", m, f.text);
  return f;
}

export const meetingsService = scopedService({
  overview: () => mockRequest(overview, null as unknown as MeetingsOverview),
  list: (range: "day" | "week", date: string) => mockRequest(() => list(range, date), []),
  detail: (id: string) => mockRequest(() => detail(id), null as unknown as MeetingDetail),
  parent: (id: string) => mockRequest(() => parentCard(id), null),
  settings: () => mockRequest(() => ({ ...data().settings }), null as unknown as MeetingSettings),
  saveSettings: (next: MeetingSettings) => write(() => saveSettings(next)),
  staffFor: (studentIds: string[]) => mockRequest(() => staffFor(studentIds), []),
  suggestTimes: (input: { staffIds: string[]; parentIds: string[]; durationMin: number; prefer?: string }) => mockRequest(() => suggestTimes(input), []),
  childFacts: (studentId: string, parentId: string | undefined, purpose: MeetingPurpose) => mockRequest(() => childFacts(studentId, parentId, purpose), null),
  create: (input: NewMeetingInput) => write(() => create(input)),
  reschedule: (input: { id: string; start: string }) => write(() => reschedule(input)),
  cancel: (id: string) => write(() => cancel(id)),
  markNoShow: (id: string) => write(() => markNoShow(id)),
  confirmRequest: (id: string) => write(() => confirmRequest(id)),
  remind: (ids: string[]) => write(() => remind(ids)),
  saveNotes: (input: { id: string; notes: string; agenda: AgendaItem[] }) => write(() => saveNotes(input)),
  saveSummary: (input: { id: string; summary: MeetingSummary; actionItems: ActionItem[]; send: boolean }) => write(() => saveSummary(input)),
  completeFollowUp: (id: string) => write(() => completeFollowUp(id)),
});
