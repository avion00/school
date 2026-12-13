/**
 * The student app's data. Always the signed-in student's own: the id comes
 * from the session (never from the page), and every read goes through the
 * module's own scoped service or facts. Unpublished things (a draft
 * timetable, notices not yet sent, unpublished results) never come out of here.
 */
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { activeYears, currentYear } from "@/lib/settings/academicYear";
import { SCHOOL_DAYS, weekStart } from "@/lib/timetable/week";
import { ACCESS_TODAY, currentSubject } from "@/services/accessSession";
import { houseOf, optionalSubjectsOf, sectionViews } from "@/services/academicsFacts";
import { academicData, classById } from "@/services/academicsStore";
import { attendanceService, type OwnAttendance } from "@/services/attendanceService";
import { db as commDb } from "@/services/commStore";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { getExamFacts } from "@/services/examService";
import { holidaysInRange, isSchoolDay } from "@/services/holidayService";
import { commOffsetDays, commOffsetWeeks, moveDate, studentToday } from "@/services/student/studentDates";
import { publishedNotices } from "@/services/noticeService";
import { emitNotification } from "@/services/notify";
import { mockRequest, ServiceError } from "@/services/source";
import { getStudentDirectory } from "@/services/student/directory";
import { studentService } from "@/services/student";
import { sectionSyllabus } from "@/services/syllabusStore";
import { timetableService, type SectionDay } from "@/services/timetableService";
import type { HouseColor } from "@/types/academics";
import type { AudienceRule, NoticeCategory } from "@/types/communication";
import type { IdCardData } from "@/types/student";
import type { ClassTimetable, SlotType } from "@/types/timetable";

export type { OwnAttendance };

export interface StudentMe {
  id: string;
  name: string;
  firstName: string;
  admissionNo: string;
  classId: string;
  /** "Class 8" */
  className: string;
  grade: number;
  sectionId: string;
  section: string;
  /** "8A" */
  label: string;
  roll: number | null;
  gender: string;
  dateOfBirth: string;
  bloodGroup: string;
  address: string;
  photoUrl: string | null;
  house: { id: string; name: string; color: HouseColor } | null;
  stream: { id: string; name: string } | null;
  optionalSubjects: string[];
  classTeacher: { id: string; name: string; photoUrl: string | null } | null;
  homeRoom: string | null;
  fatherName: string;
  motherName: string;
  guardianName: string;
  academicYear: string;
}

export interface StudentPeriod {
  id: string;
  name: string;
  start: string;
  end: string;
  type: SlotType;
  subject: { id: string; name: string; short: string; colorIndex: number } | null;
  teacher: { id: string; name: string; photoUrl: string | null } | null;
  room: string | null;
  /** What's different today. */
  change: { kind: "substitute" | "room" | "cancelled" | "swap" | "event"; note: string; usualTeacher: string | null } | null;
}

export interface StudentDay {
  date: string;
  closed: boolean;
  reason: string | null;
  examDay: boolean;
  scheduleName: string;
  periods: StudentPeriod[];
  /** Exam papers and class tests this class sits on the date. */
  exams: { id: string; title: string; subjectId: string; start: string; end: string }[];
  /** False when the class has no published timetable. */
  published: boolean;
}

export interface StudentNotice {
  id: string;
  title: string;
  body: string;
  category: NoticeCategory;
  publishAt: string;
  pinned: boolean;
  /** Published in the last three days. */
  isNew: boolean;
  attachments: { id: string; name: string; size: number }[];
  /** The school asks students to confirm they've read it. */
  requireAck: boolean;
  read: boolean;
  acknowledged: boolean;
  eventId: string | null;
  /** Who sent it ("Bikash Rai", "Exam Committee"). */
  author: string;
}

/** One line of the student's calendar: an event, an exam day or a holiday. */
export interface AgendaItem {
  id: string;
  kind: "event" | "exam" | "holiday";
  title: string;
  start: string;
  end: string;
  startTime: string | null;
  endTime: string | null;
  location: string;
  category: string;
}

export interface StudentEvent {
  id: string;
  title: string;
  category: string;
  description: string;
  start: string;
  end: string;
  startTime: string | null;
  endTime: string | null;
  location: string;
  organiser: string;
  status: "upcoming" | "today" | "past";
  daysLeft: number;
  /** Students may say whether they're going. */
  rsvpEnabled: boolean;
  myRsvp: "going" | "not-going" | null;
  /** A parent must give permission; null when not needed. */
  consent: "given" | "waiting" | null;
  reminders: { label: string; at: string }[];
}

export interface ComingUp {
  exam: { id: string; name: string; startDate: string; days: number } | null;
  event: { id: string; title: string; start: string; startTime: string | null; location: string; days: number } | null;
  houseEvent: { id: string; title: string; start: string; days: number } | null;
}

/** The signed-in student's own record id, or null for anyone else. */
export const myStudentId = (): string | null => currentSubject().links?.studentId ?? null;

const daysBetween = (from: string, to: string) => Math.round((parseIsoDay(to).getTime() - parseIsoDay(from).getTime()) / 86_400_000);

async function me(): Promise<StudentMe | null> {
  const id = myStudentId();
  if (!id) return null;
  const profile = await studentService.getStudent(id).catch(() => null);
  const dir = getStudentDirectory(ACCESS_TODAY).find((s) => s.id === id) ?? null;
  if (!profile && !dir) return null;
  const data = academicData();
  const classId = profile?.classId ?? dir!.classId;
  const sectionId = profile?.sectionId ?? dir!.sectionId;
  const sec = data.sections.find((s) => s.id === sectionId) ?? null;
  const stream = sec?.streamId ? (data.streams.find((s) => s.id === sec.streamId) ?? null) : null;
  const grade = classById(classId)?.level ?? dir?.grade ?? Number(classId.replace(/\D/g, ""));
  const view = sectionViews().find((v) => v.id === sectionId) ?? null;
  const house = houseOf(id);
  const optional = profile?.optionalSubjects?.map((s) => s.name) ?? optionalSubjectsOf(id, classId).map((x) => data.subjects.find((s) => s.id === x.subjectId)?.name ?? x.subjectId);
  const name = profile?.name ?? dir!.name;
  const section = profile?.section ?? dir?.section ?? sec?.name ?? "";
  const father = profile?.guardians.find((g) => g.relation === "father")?.name ?? dir?.fatherName ?? "";
  const mother = profile?.guardians.find((g) => g.relation === "mother")?.name ?? dir?.motherName ?? "";
  return {
    id,
    name,
    firstName: profile?.firstName ?? name.split(" ")[0],
    admissionNo: profile?.admissionNo ?? dir!.admissionNo,
    classId,
    className: profile?.className ?? dir?.className ?? `Class ${grade}`,
    grade,
    sectionId,
    section,
    label: `${grade}${section}`,
    roll: profile?.roll ?? dir?.roll ?? null,
    gender: profile?.gender ?? dir?.gender ?? "",
    dateOfBirth: profile?.dateOfBirth ?? dir?.dateOfBirth ?? "",
    bloodGroup: profile?.bloodGroup ?? "",
    address: profile?.currentAddress ?? dir?.address ?? "",
    photoUrl: profile?.photoUrl ?? dir?.photoUrl ?? null,
    house: house ? { id: house.id, name: house.name, color: house.colorToken } : null,
    stream: stream ? { id: stream.id, name: stream.name } : null,
    optionalSubjects: optional,
    classTeacher: view?.classTeacher ?? null,
    homeRoom: view?.roomName ?? null,
    fatherName: father,
    motherName: mother,
    guardianName: profile?.guardianName ?? dir?.guardianName ?? "",
    academicYear: profile?.academicYear || currentYear(activeYears())?.name || "",
  };
}

/** Where am I? The section and class of the signed-in student (sync; null for anyone else). */
function mySection(): { id: string; sectionId: string; classId: string } | null {
  const id = myStudentId();
  if (!id) return null;
  const dir = getStudentDirectory(ACCESS_TODAY).find((s) => s.id === id);
  // Classes without a daily roster (Class 11–12) are only in the Student module: see sectionOf.
  return dir ? { id, sectionId: dir.sectionId, classId: dir.classId } : null;
}

let teacherNames: Map<string, string> | null = null;
const teacherName = (id: string | null) => (id ? (teacherNames?.get(id) ?? null) : null);

function toDay(day: SectionDay, classId: string, sectionId: string): StudentDay {
  const exams = getExamFacts()
    .upcoming(day.date, day.date)
    .filter((x) => x.classId === classId && (!("sectionId" in x) || x.sectionId === sectionId))
    .map((x) => ({ id: x.id, title: x.title.replace(/^Class \d+ /, "").replace(/^\d+[A-Z] /, ""), subjectId: x.subjectId, start: x.start, end: x.end }));
  return {
    date: day.date,
    closed: day.closed,
    reason: day.reason,
    examDay: day.examDay || exams.some((x) => !x.title.endsWith(" test")),
    scheduleName: day.schedule.name,
    published: day.published,
    exams,
    periods: day.periods.map(({ slot, lesson, cancelled, event }): StudentPeriod => {
      const a = lesson?.adjustment ?? null;
      const usual = a?.originalTeacherId ? teacherName(a.originalTeacherId) : null;
      const change: StudentPeriod["change"] = event
        ? { kind: "event", note: event.reason, usualTeacher: null }
        : cancelled
          ? { kind: "cancelled", note: a?.reason || "No class this period", usualTeacher: null }
          : a?.type === "substitution" && a.newTeacherId
            ? { kind: "substitute", note: a.reason, usualTeacher: usual }
            : a?.type === "room-change"
              ? { kind: "room", note: a.reason, usualTeacher: null }
              : a?.type === "swap"
                ? { kind: "swap", note: a.reason, usualTeacher: usual }
                : null;
      return {
        id: slot.id,
        name: slot.name,
        start: slot.start,
        end: slot.end,
        type: slot.type,
        subject: lesson ? { id: lesson.subject.id, name: lesson.subject.name, short: lesson.subject.short, colorIndex: lesson.subject.colorIndex } : null,
        teacher: lesson?.teacher ? { id: lesson.teacher.id, name: lesson.teacher.name, photoUrl: lesson.teacher.photoUrl ?? null } : null,
        room: lesson?.room?.name ?? null,
        change,
      };
    }),
  };
}

async function ensureTeacherNames() {
  if (teacherNames) return;
  const ref = await timetableService.getReference();
  teacherNames = new Map(ref.teachers.map((t) => [t.id, t.name]));
}

async function sectionOf(): Promise<{ sectionId: string; classId: string } | null> {
  const quick = mySection();
  if (quick) return quick;
  const m = await me();
  return m ? { sectionId: m.sectionId, classId: m.classId } : null;
}

async function day(date: string): Promise<StudentDay | null> {
  const where = await sectionOf();
  if (!where) return null;
  await ensureTeacherNames();
  const d = await timetableService.getSectionDay(where.sectionId, date);
  return d ? toDay(d, where.classId, where.sectionId) : null;
}

async function week(anchor: string): Promise<StudentDay[]> {
  const where = await sectionOf();
  if (!where) return [];
  await ensureTeacherNames();
  const start = weekStart(parseIsoDay(anchor));
  return SCHOOL_DAYS.map((d) => toDay(timetableService.sectionDay(where.sectionId, isoDay(shift(start, { days: d }))), where.classId, where.sectionId));
}

/** The next school day after `date` with lessons: when the first bell rings. */
async function nextSchoolDay(date: string): Promise<{ date: string; start: string } | null> {
  const where = await sectionOf();
  if (!where) return null;
  for (let i = 1; i <= 30; i++) {
    const next = isoDay(shift(parseIsoDay(date), { days: i }));
    const d = timetableService.sectionDay(where.sectionId, next);
    const first = d.periods.find((p) => p.slot.type !== "break" && p.slot.type !== "lunch");
    if (!d.closed && first) return { date: next, start: first.slot.start };
  }
  return null;
}

/** Notices sent to students who include me (everyone, my class, section, house or stream). */
function reachesMe(rules: AudienceRule[], m: StudentMe): boolean {
  return rules.some((r) => {
    if (!("role" in r) || r.role !== "students") return false;
    switch (r.kind) {
      case "role":
        return true;
      case "class":
        return r.grade === m.grade;
      case "section":
        return r.sectionId === m.sectionId;
      case "house":
        return r.houseId === m.house?.id;
      case "stream":
        return r.streamId === m.stream?.id;
      case "optional":
        return (r.grade === null || r.grade === m.grade) && m.optionalSubjects.includes(r.name);
      default:
        return false;
    }
  });
}

async function notices(): Promise<StudentNotice[]> {
  const m = await me();
  if (!m) return [];
  const today = studentToday();
  const off = commOffsetDays(today);
  return publishedNotices()
    .filter((n) => reachesMe(n.audience.rules, m))
    .map((n) => ({ n, publishAt: moveDate(n.publishAt, off) }))
    .filter((x) => x.publishAt.slice(0, 10) <= today)
    .sort((a, b) => Number(b.n.pinned) - Number(a.n.pinned) || b.publishAt.localeCompare(a.publishAt))
    .map(({ n, publishAt }) => {
      const st = commState(m.id);
      return {
        id: n.id,
        title: n.title,
        body: n.body,
        category: n.category,
        publishAt,
        pinned: n.pinned,
        author: n.author,
        isNew: daysBetween(publishAt.slice(0, 10), today) <= 3,
        attachments: n.attachments.map((a) => ({ id: a.id, name: a.name, size: a.size })),
        requireAck: n.requireAck,
        read: st.read.has(n.id),
        acknowledged: st.ack.has(n.id),
        eventId: n.eventId,
      };
    });
}

/* ── Notices read / acknowledged, event RSVPs (per student, per school) ── */

interface CommState {
  read: Set<string>;
  ack: Set<string>;
  rsvp: Map<string, "going" | "not-going">;
}
let commStates = new Map<string, CommState>();
tenantState("student-comm", { init: () => new Map<string, CommState>(), save: () => commStates, load: (x) => (commStates = x) });

function commState(studentId: string): CommState {
  let st = commStates.get(studentId);
  if (!st) commStates.set(studentId, (st = { read: new Set(), ack: new Set(), rsvp: new Map() }));
  return st;
}

async function myNotice(id: string) {
  const m = await me();
  if (!m) throw new ServiceError("Only a student can do this.");
  const n = publishedNotices().find((x) => x.id === id && reachesMe(x.audience.rules, m));
  if (!n) throw new ServiceError("This notice isn't available.");
  return { m, n };
}

/** Opening a notice marks it read (once; the school's read count goes up). */
async function markNoticeRead(id: string): Promise<void> {
  const { m, n } = await myNotice(id);
  const st = commState(m.id);
  if (st.read.has(id)) return;
  st.read.add(id);
  await mockRequest(() => bumpNotice(n.id, "readCount"), undefined, [0, 0]);
}

async function acknowledgeNotice(id: string): Promise<void> {
  const { m, n } = await myNotice(id);
  if (!n.requireAck) throw new ServiceError("This notice doesn't need a reply.");
  const st = commState(m.id);
  if (st.ack.has(id)) return;
  st.ack.add(id);
  st.read.add(id);
  await mockRequest(() => bumpNotice(n.id, "ackCount"), undefined, [0, 0]);
}

function bumpNotice(id: string, field: "readCount" | "ackCount") {
  const n = commDb().notices.find((x) => x.id === id);
  if (n) n[field] = Math.min(n.recipientCount || Infinity, n[field] + 1);
}

/** Parent-teacher meetings for my class's parents: the student sees the date too. */
const forMyParents = (e: { category: string; title: string; audience: { rules: AudienceRule[] } }, grade?: number) =>
  (e.category === "meeting" || /parent.teacher/i.test(e.title)) &&
  e.audience.rules.some((r) => "role" in r && r.role === "parents" && (r.kind === "role" || (r.kind === "class" && (grade === undefined || r.grade === grade))));

const forStudents = (rules: AudienceRule[], m: StudentMe) => rules.length === 0 || reachesMe(rules, m) || rules.some((r) => "role" in r && r.role === "students" && r.kind === "role");

/** Events, exam days and holidays between two dates, for my class. */
async function agenda(from: string, to: string): Promise<AgendaItem[]> {
  const m = await me();
  if (!m) return [];
  const off = commOffsetWeeks();
  const events = commDb()
    .events.filter((e) => !e.holidayId && (forStudents(e.audience.rules, m) || forMyParents(e)))
    .map((e) => ({ id: e.id, kind: "event" as const, title: e.title, start: moveDate(e.start, off), end: moveDate(e.end, off), startTime: e.startTime, endTime: e.endTime, location: e.location, category: e.category }))
    // Exam days come from the exam store; a moved event that lands on a holiday is left out.
    .filter((e) => e.end >= from && e.start <= to && e.category !== "exams" && isSchoolDay(e.start));
  const holidays = holidaysInRange(from, to)
    .filter((h) => h.appliesTo !== "staff")
    .map((h) => ({ id: h.id, kind: "holiday" as const, title: h.name, start: h.from, end: h.to, startTime: null, endTime: null, location: "", category: "holiday" }));
  const exams = getExamFacts()
    .examDays()
    .filter((d) => d.date >= from && d.date <= to && d.grades.includes(m.grade))
    .map((d) => ({ id: `exam:${d.examId}:${d.date}`, kind: "exam" as const, title: d.name, start: d.date, end: d.date, startTime: d.start, endTime: d.end, location: "", category: "exams" }));
  return [...events, ...holidays, ...exams].sort((a, b) => a.start.localeCompare(b.start) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
}

async function studentEvent(id: string): Promise<StudentEvent | null> {
  const m = await me();
  if (!m) return null;
  const e = commDb().events.find((x) => x.id === id);
  if (!e || !(forStudents(e.audience.rules, m) || forMyParents(e, m.grade))) return null;
  const today = studentToday();
  const off = commOffsetWeeks(today);
  const start = moveDate(e.start, off);
  const end = moveDate(e.end, off);
  const unsigned = commDb().consentUnsigned.get(e.id);
  return {
    id: e.id,
    title: e.title,
    category: e.category,
    description: e.description,
    start,
    end,
    startTime: e.startTime,
    endTime: e.endTime,
    location: e.location,
    organiser: e.organiserName,
    status: end < today ? "past" : start <= today ? "today" : "upcoming",
    daysLeft: Math.max(0, daysBetween(today, start)),
    rsvpEnabled: !!e.rsvp?.enabled && end >= today && forStudents(e.audience.rules, m),
    myRsvp: commState(m.id).rsvp.get(e.id) ?? null,
    consent: e.consent?.required ? (unsigned?.includes(m.id) ? "waiting" : "given") : null,
    reminders: e.reminders.map((r) => ({ label: r.label, at: moveDate(r.at, off) })),
  };
}

async function rsvp(id: string, answer: "going" | "not-going"): Promise<StudentEvent | null> {
  const m = await me();
  if (!m) throw new ServiceError("Only a student can do this.");
  const e = commDb().events.find((x) => x.id === id);
  if (!e?.rsvp?.enabled || !forStudents(e.audience.rules, m)) throw new ServiceError("This event doesn't take replies.");
  const st = commState(m.id);
  const before = st.rsvp.get(id) ?? null;
  st.rsvp.set(id, answer);
  await mockRequest(() => {
    const r = e.rsvp!;
    if (before === "going") r.going = Math.max(0, r.going - 1);
    if (before === "not-going") r.notGoing = Math.max(0, r.notGoing - 1);
    if (!before) r.noReply = Math.max(0, r.noReply - 1);
    if (answer === "going") r.going++;
    else r.notGoing++;
  }, undefined, [0, 0]);
  return studentEvent(id);
}

async function comingUp(): Promise<ComingUp> {
  const m = await me();
  const today = studentToday();
  const next = getExamFacts().nextExam();
  const items = (await agenda(today, isoDay(shift(parseIsoDay(today), { days: 45 })))).filter((x) => x.kind === "event" && x.category !== "exams" && x.end >= today);
  const house = m?.house ? (items.find((x) => x.title.toLowerCase().includes("house") || x.title.includes(m.house!.name)) ?? null) : null;
  const event = items.find((x) => x !== house) ?? null;
  return {
    exam: next ? { id: next.id, name: next.name, startDate: next.startDate, days: Math.max(0, daysBetween(today, next.startDate)) } : null,
    event: event ? { id: event.id, title: event.title, start: event.start, startTime: event.startTime, location: event.location, days: Math.max(0, daysBetween(today, event.start)) } : null,
    houseEvent: house ? { id: house.id, title: house.title, start: house.start, days: Math.max(0, daysBetween(today, house.start)) } : null,
  };
}

/** The chapter the class is on in a subject (from syllabus progress); null when nothing is planned. */
async function currentChapter(subjectId: string): Promise<{ title: string; number: number; unit: string; done: number; total: number } | null> {
  const where = await sectionOf();
  if (!where) return null;
  const s = sectionSyllabus(where.sectionId, subjectId);
  if (!s) return null;
  const status = (id: string) => s.rows.get(id)?.status ?? "not-started";
  const chapter = s.chapters.find((c) => status(c.id) === "in-progress") ?? s.chapters.find((c) => status(c.id) !== "completed") ?? null;
  return chapter ? { title: chapter.title, number: chapter.number, unit: chapter.unit, done: s.done, total: s.total } : null;
}

async function attendance(): Promise<OwnAttendance | null> {
  const id = myStudentId();
  if (!id) return null;
  return attendanceService.getOwnAttendance(id).catch(() => null);
}

/** "Something wrong on my profile": tells the office (there is no student request flow yet). */
async function requestCorrection(detail: string): Promise<void> {
  const m = await me();
  if (!m) throw new Error("Sign in as a student first.");
  await mockRequest(() => {
    emitNotification("student-profile-correction", { id: `correction-${m.id}-${Date.now()}`, actor: { id: currentSubject().id, name: m.name }, data: { person: m.name, className: `Class ${m.label}`, detail } });
  }, undefined);
}

/** My class's published week, exactly as the Class Timetable shows it (null before one is published). */
async function classWeek(): Promise<ClassTimetable | null> {
  const where = await sectionOf();
  if (!where) return null;
  return timetableService.getClassTimetable(where.classId, where.sectionId, "view").catch(() => null);
}

/** What my ID card shows: the Student module's card data (the printed card's), else my record. */
async function idCard(): Promise<IdCardData | null> {
  const m = await me();
  if (!m) return null;
  const [card] = await studentService.getIdCardData([m.id]).catch(() => [] as IdCardData[]);
  return (
    card ?? { id: m.id, name: m.name, className: m.className, section: m.section, roll: m.roll, admissionNo: m.admissionNo, dateOfBirth: m.dateOfBirth, bloodGroup: m.bloodGroup, phone: "", emergencyPhone: "", address: m.address, photoUrl: m.photoUrl }
  );
}

export const studentAppService = {
  classWeek,
  idCard,
  me,
  day,
  week,
  nextSchoolDay,
  notices,
  comingUp,
  attendance,
  currentChapter,
  requestCorrection,
  markNoticeRead,
  acknowledgeNotice,
  agenda,
  event: studentEvent,
  rsvp,
};
