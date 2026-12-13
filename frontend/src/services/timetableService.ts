/**
 * Timetable data service (mock-only for now) — the single source for bell
 * schedules, lessons, versions, availability, rules and daily adjustments
 * (substitutions, swaps, room changes). The Teacher, Attendance and
 * Dashboard modules read it through `getTimetableFacts()`.
 *
 * One in-memory store seeded from mocks/timetable.ts (built on the Teacher
 * seed). Staff, classes, subjects and teaching assignments stay owned by the
 * Teacher module and are read lazily (`getStaffFacts().timetableInput()`).
 * Every public call goes through `mockRequest` (400–1000 ms, dev scenarios).
 */
import { currentSchoolId } from "@/lib/tenancy/context";
import { idTag } from "@/lib/tenancy/ids";
import { scopedService } from "@/services/tenantClient";
import { seedProfile, seedSection } from "@/mocks/schools";
import { tenantState, tenantMap } from "@/lib/tenancy/tenantStore";
import { formatTime, toMinutes } from "@/lib/attendance";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { detectConflicts, suggestFixes, validateMove, validateSwap } from "@/lib/scheduler/conflicts";
import { indexLessons, type SchedulerContext } from "@/lib/scheduler/context";
import { scoreTimetable } from "@/lib/scheduler/score";
import { findSubstitutes } from "@/lib/scheduler/substitutes";
import { effectiveOn, impactOfChange, scheduleForDate } from "@/lib/scheduler/bell";
import { classSlots, DEFAULT_SCHEDULES } from "@/lib/timetable/bellDefaults";
import { buildContext, mergeParallel, scheduleForDay } from "@/lib/timetable/buildContext";
import type { SchedAssignment } from "@/lib/scheduler/context";
import { DEFAULT_TIMETABLE_RULES } from "@/lib/timetable/rulesDefaults";
import { DEFAULT_SUBJECT_COLORS } from "@/lib/timetable/subjectColors";
import { DAY_LONG, SCHOOL_DAYS, schoolDayOf, weekStart } from "@/lib/timetable/week";
import { createTimetableSeed, type TimetableSeed } from "@/mocks/timetable";
import { rngFor } from "@/mocks/students";
import { schoolNow } from "@/services/clock";
import { applyExamDaysToTimetable, applyLeaveToTimetable, applySpecialDay, onPublish, syncInvigilationToTimetable, type LeaveLesson } from "@/services/automationService";
import { auditService } from "@/services/auditService";
import { emitNotification } from "@/services/notify";
import { toPeople, toRoles } from "@/services/outbox";
import { formatDate } from "@/lib/format";
import { mockRequest, ServiceError } from "@/services/source";
import { calendarEventDays, calendarVersion } from "@/services/calendarService";
import { holidayOnDate } from "@/services/holidayService";
import { getExamFacts } from "@/services/examService";
import { getStaffFacts } from "@/services/teacherService";
import type { Period, Slot as TeacherSlot, SubstitutePlanItem, Substitution } from "@/types/teacher";
import type {
  Adjustment,
  AdjustmentInput,
  AdjustmentsDay,
  AdjustmentView,
  BellSchedule,
  CellRef,
  ClassTimetable,
  Conflict,
  DraftChange,
  FreeBusyRow,
  GenerationConfig,
  HappeningNow,
  Lesson,
  LessonView,
  MasterBy,
  MasterGrid,
  MasterRow,
  MasterTimetable,
  MoveCheck,
  Room,
  RoomUsage,
  SchoolDay,
  SectionInfo,
  Slot,
  SpecialDay,
  SubjectInfo,
  SubstituteChoice,
  TeacherAvailability,
  TeacherInfo,
  TeacherStats,
  TeacherWeek,
  TimetableMetrics,
  TimetableNotification,
  TimetableOverview,
  TimetableReference,
  TimetableRules,
  TimetableVersion,
} from "@/types/timetable";
import { assertCan } from "@/services/accessSession";
import { teachersOf } from "@/lib/scheduler/context";
import { academicData, academicsVersion, operationalSections, subjectById } from "@/services/academicsStore";
import { activeYears, termTitle } from "@/lib/settings/academicYear";

/* ── Store ────────────────────────────────────────────────────────────── */

type StoredChange = TimetableSeed["draftChanges"][number];

interface Store {
  today: string;
  schedules: BellSchedule[];
  rooms: Room[];
  availability: TeacherAvailability[];
  rules: TimetableRules;
  versions: TimetableVersion[];
  lessons: Record<string, Lesson[]>;
  changes: StoredChange[];
  redo: StoredChange[];
  specialDays: SpecialDay[];
  /** Sections whose timetable needs a look after a bell schedule change (cleared on publish). */
  review: string[];
  adjustments: Adjustment[];
  notifications: TimetableNotification[];
  subjectColors: Record<string, number>;
  term: string;
  lastConfig: GenerationConfig | null;
  /** Dates already given their demo adjustments (mock only). */
  demoDays: string[];
  stamp: number;
  seq: number;
}

let store: Store | null = null;
/** Never repeats, even across store resets (other modules cache by it). */
let stampCounter = 0;

function db(): Store {
  if (store) {
    if (calendarSeen !== calendarVersion()) syncCalendar(store);
    return store;
  }
  const now = new Date();
  const input = getStaffFacts().timetableInput();
  const seed = createTimetableSeed({ now, ...input });
  store = {
    today: isoDay(now),
    schedules: seed.schedules,
    rooms: seed.rooms,
    availability: seed.availability,
    rules: seed.rules,
    versions: seed.versions,
    lessons: seed.lessons,
    changes: seed.draftChanges,
    redo: [],
    specialDays: seed.specialDays,
    review: [],
    adjustments: seed.adjustments,
    notifications: seed.notifications,
    subjectColors: { ...DEFAULT_SUBJECT_COLORS },
    term: seed.term,
    lastConfig: null,
    demoDays: [],
    stamp: ++stampCounter,
    seq: 1,
  };
  syncExams(store);
  syncCalendar(store);
  return store;
}

/* ── Calendar (event days, from the communication calendar) ───────────── */

let calendarSeen = -1;
tenantState("timetable", {
  init: () => ({ store: null as Store | null, calendarSeen: -1 }),
  save: () => ({ store, calendarSeen }),
  load: (s) => ({ store, calendarSeen } = s),
});

/** Event days (Sports Day, Science Exhibition…) come from the calendar; re-read when it changes. */
function syncCalendar(s: Store) {
  calendarSeen = calendarVersion();
  const from = isoDay(shift(parseIsoDay(s.today), { days: -400 }));
  const to = isoDay(shift(parseIsoDay(s.today), { days: 400 }));
  const days: SpecialDay[] = [];
  for (const e of calendarEventDays(from, to)) {
    for (let d = e.start; d <= e.end; d = isoDay(shift(parseIsoDay(d), { days: 1 }))) {
      if (s.specialDays.some((x) => x.date === d && x.scheduleId === "bell-exam")) continue;
      days.push({ date: d, scheduleId: e.scheduleId, reason: e.title, eventGrades: e.grades, eventSlotIds: e.slotIds, eventPlace: e.location, eventId: e.id });
    }
  }
  const taken = new Set(days.map((d) => d.date));
  s.specialDays = [...s.specialDays.filter((d) => !d.eventId && !(taken.has(d.date) && d.scheduleId === "bell-event")), ...days].sort((a, b) => a.date.localeCompare(b.date));
}

/** The timetable's event day on a date (Event Details › Effects on other modules). */
export function timetableEventDay(date: string): { reason: string; scheduleName: string; slots: string[]; grades: number[] } | null {
  const s = db();
  const d = s.specialDays.find((x) => x.date === date && x.eventId);
  if (!d) return null;
  const sched = s.schedules.find((x) => x.id === d.scheduleId);
  return { reason: d.reason, scheduleName: sched?.name ?? "Event Day", slots: d.eventSlotIds ?? [], grades: d.eventGrades ?? [] };
}

/* ── Exams (exam days + invigilation duties, from the exam store) ──────── */

const EXAM_REASON = /exam/i;

/** Exam days → "Exam Day" special days; duties → "duty" adjustments. Replaces earlier exam entries. */
function syncExams(s: Store) {
  const facts = getExamFacts();
  const days = facts.examDays();
  const dates = new Set(days.map((d) => d.date));
  s.specialDays = [...s.specialDays.filter((d) => !(d.scheduleId === "bell-exam" && EXAM_REASON.test(d.reason)) && !dates.has(d.date)), ...applyExamDaysToTimetable(days)].sort((a, b) => a.date.localeCompare(b.date));
  s.adjustments = [...s.adjustments.filter((a) => a.type !== "duty"), ...syncInvigilationToTimetable(facts.duties())];
}

/** Tests: start again from the seed. */
export function resetTimetableStore() {
  store = null;
  academicsSeen = -1;
  refCache = null;
  ctxCache = null;
  conflictsCache.clear();
}

const touch = () => {
  db().stamp = ++stampCounter;
  ctxCache = null;
};
const nextId = (p: string) => `${p}-${idTag(currentSchoolId())}${Date.now().toString(36)}-${db().seq++}`;

/* ── Reference (staff, classes, subjects) ─────────────────────────────── */

interface Ref {
  teachers: TeacherInfo[];
  teacherBy: Map<string, TeacherInfo>;
  sections: SectionInfo[];
  sectionBy: Map<string, SectionInfo>;
  subjects: SubjectInfo[];
  subjectBy: Map<string, SubjectInfo>;
  roomBy: Map<string, Room>;
  input: Omit<ReturnType<ReturnType<typeof getStaffFacts>["timetableInput"]>, "assignments"> & { assignments: SchedAssignment[] };
}

let refCache: Ref | null = null;
let ctxCache: SchedulerContext | null = null;
tenantState("timetable-context", {
  init: () => ({ refCache: null as Ref | null, ctxCache: null as SchedulerContext | null }),
  save: () => ({ refCache, ctxCache }),
  load: (s) => ({ refCache, ctxCache } = s),
});

const initials = (name: string) =>
  name
    .replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
const SUBJECT_SHORT: Record<string, string> = { math: "Math", science: "Sci", english: "Eng", nepali: "Nep", social: "Soc", computer: "Comp", hpe: "PE" };

/** Home rooms and lessons follow the academic master (sections and their rooms). */
let academicsSeen = -1;
tenantState("timetable-academics", { init: () => -1, save: () => academicsSeen, load: (v) => (academicsSeen = v) });
function followAcademics() {
  const version = academicsVersion();
  if (academicsSeen === version) return;
  academicsSeen = version;
  refCache = null;
  ctxCache = null;
  const s = db();
  const sections = operationalSections();
  const home = new Map(sections.filter((x) => x.roomId).reverse().map((x) => [x.roomId as string, x.id]));
  for (const room of s.rooms) if (room.type === "classroom") room.homeSectionId = home.get(room.id);
  const live = new Set(sections.map((x) => x.id));
  for (const id of Object.keys(s.lessons)) s.lessons[id] = id === publishedVersion()?.id || id === "draft" ? s.lessons[id].filter((l) => live.has(l.sectionId)) : s.lessons[id];
  s.stamp = ++stampCounter;
}

function ref(): Ref {
  followAcademics();
  if (refCache) return refCache;
  const raw = getStaffFacts().timetableInput();
  const input = { ...raw, assignments: mergeParallel(raw.assignments, academicData().groups) };
  const s = db();
  const teachers: TeacherInfo[] = input.teachers.map((t) => ({ id: t.id, name: t.name, photoUrl: t.photoUrl, department: t.department, initials: initials(t.fullName), maxPerWeek: t.maxPerWeek, partTime: t.partTime, classTeacherOf: t.classTeacherOf }));
  const sections: SectionInfo[] = input.sections.map((x) => ({ id: x.id, classId: x.classId, className: x.className, section: x.section, short: x.short, grade: x.grade }));
  const subjects: SubjectInfo[] = input.subjects.map((x) => ({ id: x.id, name: x.name, short: SUBJECT_SHORT[x.id] ?? x.name.slice(0, 4), colorIndex: subjectById(x.id)?.colorIndex ?? s.subjectColors[x.id] ?? 10, department: x.department, periodsPerWeek: x.periodsPerWeek }));
  refCache = {
    teachers,
    teacherBy: new Map(teachers.map((t) => [t.id, t])),
    sections,
    sectionBy: new Map(sections.map((x) => [x.id, x])),
    subjects,
    subjectBy: new Map(subjects.map((x) => [x.id, x])),
    roomBy: new Map(s.rooms.map((r) => [r.id, r])),
    input,
  };
  return refCache;
}

/** Staff / assignments / leave changed in the Teacher module: rebuild what depends on them. */
export function invalidateTimetableReference() {
  refCache = null;
  ctxCache = null;
  if (store) store.stamp = ++stampCounter;
}

function ctx(): SchedulerContext {
  followAcademics();
  if (ctxCache) return ctxCache;
  const s = db();
  const r = ref();
  ctxCache = buildContext({ schedules: forwardSchedules(), rules: s.rules, rooms: s.rooms, availability: s.availability, teachers: r.input.teachers, sections: r.input.sections, subjects: r.input.subjects, assignments: r.input.assignments });
  return ctxCache;
}

/* ── Versions & lessons ───────────────────────────────────────────────── */

const publishedVersion = () => db().versions.find((v) => v.status === "published") ?? null;
const publishedLessons = (): Lesson[] => {
  const v = publishedVersion();
  return v ? (db().lessons[v.id] ?? []) : [];
};
const hasDraft = () => Boolean(db().lessons.draft);

function draftVersion(): TimetableVersion {
  const p = publishedVersion();
  return { id: "draft", number: (p?.number ?? 0) + 1, status: "draft", createdAt: new Date().toISOString(), createdBy: seedProfile().principal.name, publishedAt: null, note: "Unpublished changes" };
}

function ensureDraft(): Lesson[] {
  const s = db();
  if (!s.lessons.draft) s.lessons.draft = publishedLessons().map((l) => ({ ...l, id: l.id.replace(/^v\d+-/, "d-"), versionId: "draft" }));
  return s.lessons.draft;
}

/* ── Bell schedules & days ────────────────────────────────────────────── */

const specialDayOn = (date: string) => db().specialDays.find((d) => d.date === date) ?? null;

/** Schedules as they will run once saved changes take effect (weekly views, the generator). */
function forwardSchedules(): BellSchedule[] {
  return db().schedules.map((x) => (x.pending ? effectiveOn(x, x.pending.effectiveFrom) : x));
}

function resolveDate(date: string) {
  const s = db();
  return scheduleForDate(date, schoolDayOf(parseIsoDay(date)), { schedules: s.schedules, specialDays: s.specialDays });
}

/** Holidays and days marked Closed: no lessons. */
function closedOn(date: string): boolean {
  return Boolean(holidayOnDate(date)) || specialDayOn(date)?.scheduleId === "closed";
}

/** The bell schedule a date runs on: special day → seasonal → weekday default (see lib/scheduler/bell). */
function scheduleFor(date: string): BellSchedule {
  const res = resolveDate(date);
  if (!res.closed) return res.schedule;
  const s = db();
  return scheduleForDay(s.schedules.map((x) => effectiveOn(x, date)), schoolDayOf(parseIsoDay(date)) ?? 0) ?? s.schedules[0];
}

let slotsCache: { stamp: number; store: Store; value: Record<SchoolDay, Slot[]> } | null = null;
tenantState("timetable-slots", { init: () => null as typeof slotsCache, save: () => slotsCache, load: (s) => (slotsCache = s) });
function slotsByDay(): Record<SchoolDay, Slot[]> {
  const s = db();
  if (slotsCache && slotsCache.stamp === s.stamp && slotsCache.store === s) return slotsCache.value;
  const forward = forwardSchedules();
  const value = Object.fromEntries(SCHOOL_DAYS.map((d) => [d, classSlots(scheduleForDay(forward, d) ?? { slots: [] })])) as Record<SchoolDay, Slot[]>;
  slotsCache = { stamp: s.stamp, store: s, value };
  return value;
}

/**
 * Lessons of a weekday mapped onto a date's schedule. Special schedules keep
 * lessons by class-slot order (an exam day with 4 slots keeps P1–P4); event
 * slots replace the lessons of the classes taking part.
 */
function lessonsOnDate(date: string, source: Lesson[]): { lesson: Lesson; slot: Slot; event: SpecialDay | null }[] {
  const day = schoolDayOf(parseIsoDay(date));
  if (day === null) return [];
  // Holidays (Communication › Holidays) and days marked Closed have no lessons.
  if (closedOn(date)) return [];
  const sched = scheduleFor(date);
  const target = classSlots(sched);
  // Lessons are stored against the weekly (forward) schedule's periods; map them by order.
  const normal = classSlots(scheduleForDay(forwardSchedules(), day) ?? sched);
  const special = specialDayOn(date);
  const r = ref();
  const out: { lesson: Lesson; slot: Slot; event: SpecialDay | null }[] = [];
  for (const l of source) {
    if (l.day !== day) continue;
    const order = normal.findIndex((x) => x.id === l.slotId);
    const slot = target[order];
    if (!slot) continue;
    const grade = r.sectionBy.get(l.sectionId)?.grade ?? 0;
    const isEvent = special?.eventSlotIds?.includes(slot.id) && (!special.eventGrades?.length || special.eventGrades.includes(grade));
    out.push({ lesson: l, slot, event: isEvent ? special : null });
  }
  return out;
}

/* ── Views ────────────────────────────────────────────────────────────── */

const teaches = (l: Pick<Lesson, "teacherId" | "parallel">, teacherId: string) => teachersOf(l).includes(teacherId);

/** A parallel block as the given co-teacher takes it: their subject. */
const asTaughtBy = (l: Lesson, teacherId: string): Lesson => {
  const co = l.parallel?.find((x) => x.teacherId === teacherId);
  return co ? { ...l, teacherId, subjectId: co.subjectId } : l;
};

const FALLBACK_SUBJECT: SubjectInfo = { id: "?", name: "Lesson", short: "—", colorIndex: 10, department: "", periodsPerWeek: 0 };

function viewOf(l: Lesson, extra: Partial<LessonView> = {}): LessonView {
  const r = ref();
  const section = r.sectionBy.get(l.sectionId) ?? { id: l.sectionId, classId: l.classId, className: l.classId, section: "", short: l.sectionId, grade: 0 };
  let subject = r.subjectBy.get(l.subjectId) ?? FALLBACK_SUBJECT;
  if (l.parallel?.length) {
    // A parallel block names every subject taught in the period.
    const others = l.parallel.map((x) => r.subjectBy.get(x.subjectId) ?? FALLBACK_SUBJECT);
    subject = { ...subject, name: [subject, ...others].map((x) => x.name).join(" | "), short: [subject, ...others].map((x) => x.short).join(" | ") };
  }
  return { ...l, subject, teacher: l.teacherId ? (r.teacherBy.get(l.teacherId) ?? null) : null, room: l.roomId ? (r.roomBy.get(l.roomId) ?? null) : null, section, ...extra };
}

/** Adjustments of a date, by "section|slotId". */
const adjustmentsOn = (date: string) => new Map(db().adjustments.filter((a) => a.date === date && a.status !== "rejected").map((a) => [`${a.sectionId}|${a.slotId}`, a]));

/** A lesson with today's adjustment applied (substitute teacher / room). */
function adjustedView(l: Lesson, adj: Adjustment | undefined): LessonView {
  if (!adj) return viewOf(l);
  const r = ref();
  const patch: Partial<LessonView> = { adjustment: adj };
  // A parallel subject's substitute does not replace the lesson's main teacher.
  if (adj.type === "substitution" && adj.newTeacherId && adj.originalTeacherId === l.teacherId) patch.teacher = r.teacherBy.get(adj.newTeacherId) ?? null;
  if (adj.type === "room-change" && adj.roomId) patch.room = r.roomBy.get(adj.roomId) ?? null;
  return viewOf(l, patch);
}

const conflictsCache = tenantMap<string, { stamp: number; conflicts: Conflict[] }>("timetable-conflicts");
function conflictsFor(versionId: string, scope?: string[]): Conflict[] {
  const key = `${versionId}|${scope?.join(",") ?? "*"}`;
  const hit = conflictsCache.get(key);
  if (hit && hit.stamp === db().stamp) return hit.conflicts;
  const conflicts = detectConflicts(db().lessons[versionId] ?? [], ctx(), scope);
  conflictsCache.set(key, { stamp: db().stamp, conflicts });
  return conflicts;
}

function requireSection(classId: string, sectionId: string): SectionInfo {
  const sec = ref().sections.find((x) => x.classId === classId && (x.id === sectionId || x.section === sectionId));
  if (!sec) throw new ServiceError("Class not found.");
  return sec;
}

function classTimetable(classId: string, sectionKey: string, mode: "view" | "edit"): ClassTimetable {
  const sec = requireSection(classId, sectionKey);
  const published = publishedVersion();
  if (!published) throw new ServiceError("No published timetable yet.");
  const editing = mode === "edit";
  // Editors see the draft's ids; the draft itself is only created by the first edit.
  const drafting = editing && hasDraft();
  const asDraftId = (id: string) => id.replace(/^v\d+-/, "d-");
  const source = drafting ? ensureDraft() : editing ? publishedLessons().map((l) => ({ ...l, id: asDraftId(l.id), versionId: "draft" })) : publishedLessons();
  const versionId = drafting ? "draft" : published.id;
  const lessons = source.filter((l) => l.sectionId === sec.id);
  const conflicts = conflictsFor(versionId)
    .map((c) => (editing && !drafting ? { ...c, lessonIds: c.lessonIds.map(asDraftId) } : c))
    .filter((c) => c.sectionId === sec.id || c.lessonIds.some((id) => lessons.some((l) => l.id === id)));
  const conflictOf = new Map<string, string>();
  for (const c of conflicts) if (c.severity === "error") for (const id of c.lessonIds) conflictOf.set(id, c.message);
  const r = ref();
  const required = r.input.assignments.filter((a) => a.sectionId === sec.id);
  const sched = scheduleForDay(forwardSchedules(), 0) ?? db().schedules[0];
  const classTeacher = r.teachers.find((t) => t.classTeacherOf === sec.id) ?? null;
  return {
    section: sec,
    classTeacher: classTeacher ? { id: classTeacher.id, name: classTeacher.name, photoUrl: classTeacher.photoUrl } : null,
    version: drafting ? draftVersion() : published,
    published,
    isDraft: drafting,
    schedule: sched,
    needsReview: db().review.includes(sec.id),
    slotsByDay: slotsByDay(),
    lessons: lessons.map((l) => viewOf(l, { conflict: conflictOf.get(l.id) ?? null })),
    conflicts,
    changes: db().changes.filter((c) => c.sectionId === sec.id).map(({ id, label, kind, at }) => ({ id, label, kind, at })),
    subjectCounts: required.map((a) => ({ subject: r.subjectBy.get(a.subjectId) ?? FALLBACK_SUBJECT, placed: lessons.filter((l) => l.subjectId === a.subjectId).length, required: a.periodsPerWeek })),
    autoFilled: lessons.filter((l) => !l.locked).length,
  };
}

function overview(date: string): TimetableOverview {
  const s = db();
  const r = ref();
  const pub = publishedVersion();
  const lessons = publishedLessons();
  const adj = s.adjustments.filter((a) => a.date === date && a.status !== "rejected");
  const day = schoolDayOf(parseIsoDay(date));
  const at = schoolNow();
  const today = lessonsOnDate(date, lessons);
  const busyNow = new Set<string>();
  const slot = currentSlot(at, date);
  const free: TimetableOverview["freeNow"] = [];
  if (slot?.type === "class" && day !== null) {
    for (const x of today) if (x.slot.id === slot.id && x.lesson.teacherId) busyNow.add(x.lesson.teacherId);
    for (const a of adj) if (a.slotId === slot.id && a.newTeacherId) busyNow.add(a.newTeacherId);
    const absent = absentOn(date);
    const later = classSlots(scheduleFor(date)).filter((x) => toMinutes(x.start) > toMinutes(slot.start));
    for (const t of r.teachers) {
      if (!r.input.teachers.find((x) => x.id === t.id)?.active || busyNow.has(t.id) || absent.has(t.id)) continue;
      const next = later.find((x) => today.some((y) => y.slot.id === x.id && y.lesson.teacherId === t.id));
      free.push({ teacher: t, freeUntil: next ? next.start : null });
    }
  }
  const people = adj.flatMap((a) => (a.newTeacherId ? [r.teacherBy.get(a.newTeacherId)] : [])).filter((t): t is TeacherInfo => Boolean(t));
  const seen = new Set<string>();
  return {
    date,
    // The term and year in force on that date (Settings › Academic Year).
    term: termTitle(activeYears(), date) || s.term,
    published: pub,
    sections: r.sections.length,
    teachers: r.teachers.filter((t) => r.input.teachers.find((x) => x.id === t.id)?.active).length,
    periodsThisWeek: lessons.length,
    periodsTrend: [1032, 1040, 1048, 1056, 1050, 1064, 1072, lessons.length],
    periodsDelta: 2,
    conflicts: conflictsFor(pub?.id ?? "").filter((c) => c.severity === "error").length,
    todaysChanges: {
      total: adj.length,
      substitutions: adj.filter((a) => a.type === "substitution").length,
      roomChanges: adj.filter((a) => a.type === "room-change" || a.type === "swap").length,
      people: people.filter((p) => !seen.has(p.id) && seen.add(p.id)).map((t) => ({ id: t.id, name: t.name, photoUrl: t.photoUrl })),
    },
    subjectLoad: r.subjects.map((sub) => ({ subject: sub, perWeek: sub.periodsPerWeek })),
    schedule: scheduleFor(date),
    freeNow: free.sort((a, b) => (b.freeUntil ?? "99").localeCompare(a.freeUntil ?? "99")).slice(0, 8),
    hasDraft: hasDraft() && s.changes.length > 0,
  };
}

/** The slot running at `at` on its date (class, break, lunch, assembly), or null. */
function currentSlot(at: Date, date = isoDay(at)): Slot | null {
  if (schoolDayOf(at) === null) return null;
  const m = at.getHours() * 60 + at.getMinutes();
  return scheduleFor(date).slots.find((x) => m >= toMinutes(x.start) && m < toMinutes(x.end)) ?? null;
}

function happeningNow(): HappeningNow {
  const at = schoolNow();
  const date = isoDay(at);
  const sched = scheduleFor(date);
  const slot = currentSlot(at, date);
  const m = at.getHours() * 60 + at.getMinutes() + at.getSeconds() / 60;
  const sorted = [...sched.slots].sort((a, b) => a.order - b.order);
  const next = sorted.find((x) => toMinutes(x.start) > m) ?? null;
  const adj = adjustmentsOn(date);
  const lessons = slot?.type === "class" ? lessonsOnDate(date, publishedLessons()).filter((x) => x.slot.id === slot.id && !x.event) : [];
  return {
    date,
    slot,
    next,
    progress: slot ? Math.min(1, Math.max(0, (m - toMinutes(slot.start)) / Math.max(1, toMinutes(slot.end) - toMinutes(slot.start)))) : 0,
    minutesLeft: slot ? Math.max(0, Math.ceil(toMinutes(slot.end) - m)) : 0,
    lessons: lessons
      .map((x) => adjustedView(x.lesson, adj.get(`${x.lesson.sectionId}|${x.lesson.slotId}`)))
      .filter((l) => l.adjustment?.type !== "cancelled")
      .sort((a, b) => a.section.grade - b.section.grade || a.section.section.localeCompare(b.section.section)),
    schedule: sched,
    isSchoolDay: schoolDayOf(at) !== null,
  };
}

/** One period of a class's day as it will really run (for the student and parent apps). */
export interface SectionDayPeriod {
  slot: Slot;
  /** With today's substitute / room change applied; null for breaks and free periods. */
  lesson: LessonView | null;
  /** The period was called off today. */
  cancelled: boolean;
  /** An event (sports day, assembly) replaces the lesson. */
  event: SpecialDay | null;
}

export interface SectionDay {
  date: string;
  /** No school: a holiday, a day marked closed, or the weekly day off. */
  closed: boolean;
  reason: string | null;
  /** True when the date runs the exam bell schedule. */
  examDay: boolean;
  schedule: { id: string; name: string; type: BellSchedule["type"] };
  periods: SectionDayPeriod[];
  /** False until a timetable is published (or the class has none yet). */
  published: boolean;
}

/** A class's day as it runs: the date's bell schedule, its lessons, substitutions, cancellations and events. */
function sectionDay(sectionId: string, date: string): SectionDay {
  const day = schoolDayOf(parseIsoDay(date));
  const sched = scheduleFor(date);
  const schedule = { id: sched.id, name: sched.name, type: sched.type };
  const holiday = holidayOnDate(date);
  const res = resolveDate(date);
  const special = specialDayOn(date);
  const examDay = sched.type === "exam" || special?.source === "exam";
  const reason = holiday ? holiday.name : res.closed ? res.reason : day === null ? "Weekly holiday" : (special?.reason ?? null);
  if (day === null || holiday || res.closed) return { date, closed: true, reason, examDay: false, schedule, periods: [], published: Boolean(publishedVersion()) };
  ensureDemoDay(date);
  const adj = adjustmentsOn(date);
  const running = new Map(lessonsOnDate(date, publishedLessons()).filter((x) => x.lesson.sectionId === sectionId).map((x) => [x.slot.id, x]));
  const periods = [...sched.slots]
    .sort((a, b) => a.order - b.order)
    .map((slot): SectionDayPeriod => {
      const x = running.get(slot.id);
      if (!x) return { slot, lesson: null, cancelled: false, event: null };
      const a = adj.get(`${sectionId}|${x.lesson.slotId}`);
      return { slot, lesson: adjustedView(x.lesson, a), cancelled: a?.type === "cancelled", event: x.event };
    });
  return { date, closed: false, reason, examDay, schedule, periods, published: running.size > 0 };
}

function absentOn(date: string): Set<string> {
  return new Set(ref().input.approvedLeaves.filter((l) => l.from <= date && date <= l.to).map((l) => l.teacherId));
}

function teacherWeek(teacherId: string, anchor: string): TeacherWeek {
  const r = ref();
  const teacher = r.teacherBy.get(teacherId);
  if (!teacher) throw new ServiceError("Teacher not found.");
  const pub = publishedVersion();
  if (!pub) throw new ServiceError("No published timetable yet.");
  const lessons = publishedLessons().filter((l) => teaches(l, teacherId));
  const start = weekStart(parseIsoDay(anchor));
  const weekDates = SCHOOL_DAYS.map((d) => isoDay(shift(start, { days: d })));
  const covering: TeacherWeek["covering"] = [];
  const byKey = new Map(publishedLessons().map((l) => [`${l.sectionId}|${l.day}|${l.slotId}`, l]));
  for (const a of db().adjustments) {
    if (a.newTeacherId !== teacherId || a.type !== "substitution" || !weekDates.includes(a.date)) continue;
    const day = schoolDayOf(parseIsoDay(a.date));
    if (day === null) continue;
    const l = byKey.get(`${a.sectionId}|${day}|${a.slotId}`);
    if (l) covering.push({ date: a.date, day, lesson: adjustedView(l, a) });
  }
  const slots = slotsByDay();
  const total = SCHOOL_DAYS.reduce<number>((n, d) => n + slots[d].length, 0);
  const leaveDays = r.input.approvedLeaves
    .filter((l) => l.teacherId === teacherId)
    .flatMap((l) => weekDates.flatMap((date, day) => (l.from <= date && date <= l.to ? [{ date, day: day as SchoolDay, type: l.type }] : [])));
  return {
    teacher,
    limit: teacher.maxPerWeek,
    weekDates,
    leaveDays,
    version: pub,
    slotsByDay: slots,
    schedule: scheduleForDay(forwardSchedules(), 0) ?? db().schedules[0],
    lessons: lessons.map((l) => {
      const date = weekDates[l.day];
      const adj = db().adjustments.find((a) => a.date === date && a.sectionId === l.sectionId && a.slotId === l.slotId && a.status !== "rejected");
      return adjustedView(l, adj);
    }),
    covering,
    periodsPerWeek: lessons.length,
    freePeriods: total - lessons.length,
    classes: new Set(lessons.map((l) => l.sectionId)).size,
    substitutionsThisWeek: covering.length,
    workloadByDay: SCHOOL_DAYS.map((d) => ({ day: d, periods: lessons.filter((l) => l.day === d).length + covering.filter((c) => c.day === d).length })),
  };
}

function freeBusy(date: string): { slots: Slot[]; rows: FreeBusyRow[] } {
  const r = ref();
  const sched = scheduleFor(date);
  const slots = classSlots(sched);
  const today = lessonsOnDate(date, publishedLessons());
  const adj = db().adjustments.filter((a) => a.date === date && a.status !== "rejected");
  const absent = absentOn(date);
  const taught = new Map<string, Set<string>>();
  for (const l of publishedLessons()) {
    for (const t of teachersOf(l)) {
      const set = taught.get(t) ?? new Set<string>();
      set.add(r.subjectBy.get(l.subjectId)?.name ?? l.subjectId);
      taught.set(t, set);
    }
  }
  const rows: FreeBusyRow[] = r.teachers
    .filter((t) => r.input.teachers.find((x) => x.id === t.id)?.active)
    .map((t) => ({
      teacher: t,
      cells: slots.map((slot) => {
        if (absent.has(t.id)) return { slotId: slot.id, state: "leave" as const, label: "On leave" };
        const tag = (sectionId: string, subjectId: string) => ({ sectionShort: r.sectionBy.get(sectionId)?.short ?? "", subject: r.subjectBy.get(subjectId)?.name ?? "", colorIndex: r.subjectBy.get(subjectId)?.colorIndex ?? 0 });
        const duty = adj.find((a) => a.slotId === slot.id && a.newTeacherId === t.id && a.type === "duty");
        if (duty) return { slotId: slot.id, state: "duty" as const, label: duty.reason };
        const cover = adj.find((a) => a.slotId === slot.id && a.newTeacherId === t.id && a.type === "substitution");
        if (cover) return { slotId: slot.id, state: "covering" as const, label: `${r.sectionBy.get(cover.sectionId)?.short ?? ""} · cover`, ...tag(cover.sectionId, cover.subjectId) };
        const l = today.find((x) => x.slot.id === slot.id && x.lesson.teacherId === t.id && !x.event);
        return l ? { slotId: slot.id, state: "busy" as const, label: `${r.sectionBy.get(l.lesson.sectionId)?.short ?? ""} · ${r.subjectBy.get(l.lesson.subjectId)?.short ?? ""}`, ...tag(l.lesson.sectionId, l.lesson.subjectId) } : { slotId: slot.id, state: "free" as const, label: null };
      }),
      onLeave: absent.has(t.id),
      subjects: [...(taught.get(t.id) ?? [])].sort(),
    }))
    .sort((a, b) => a.teacher.name.localeCompare(b.teacher.name));
  return { slots, rows };
}

function master(by: MasterTimetable["by"], day: SchoolDay): MasterTimetable {
  const r = ref();
  const slots = slotsByDay()[day];
  const lessons = publishedLessons().filter((l) => l.day === day);
  const cell = (pred: (l: Lesson) => boolean) => Object.fromEntries(slots.map((s) => [s.id, (() => {
    const l = lessons.find((x) => x.slotId === s.id && pred(x));
    return l ? viewOf(l) : null;
  })()]));
  const rows =
    by === "class"
      ? r.sections.map((sec) => ({ id: sec.id, label: sec.short, sub: sec.className, cells: cell((l) => l.sectionId === sec.id) }))
      : by === "teacher"
        ? r.teachers.filter((t) => lessons.some((l) => teaches(l, t.id))).map((t) => ({ id: t.id, label: t.name, sub: t.department, cells: cell((l) => teaches(l, t.id)) }))
        : db().rooms.filter((room) => lessons.some((l) => l.roomId === room.id)).map((room) => ({ id: room.id, label: room.name, sub: room.type, cells: cell((l) => l.roomId === room.id) }));
  return { by, day, slots: classSlots(scheduleForDay(forwardSchedules(), day) ?? { slots: [] }), rows };
}

function roomUsage(date: string): RoomUsage[] {
  const slots = classSlots(scheduleFor(date)).length || 1;
  const entries = dayEntries(date, publishedLessons()).filter((e) => !e.cancelled);
  return db()
    .rooms.filter((room) => !room.homeSectionId)
    .map((room) => {
      const used = new Set(entries.filter((e) => e.roomId === room.id).map((e) => e.slot.id)).size + (room.type === "hall" ? db().specialDays.filter((d) => d.date === date && d.eventPlace === room.name).reduce((n, d) => n + (d.eventSlotIds?.length ?? 0), 0) : 0);
      return { room, used, total: slots, pct: Math.round((Math.min(used, slots) / slots) * 100) };
    })
    .filter((u) => u.room.type !== "classroom" || u.used > 0)
    .sort((a, b) => b.pct - a.pct);
}

/* ── Master grid (a date: its bell schedule + adjustments) ─────────── */

interface DayEntry {
  lesson: Lesson;
  view: LessonView;
  slot: Slot;
  adj: Adjustment | undefined;
  /** Who actually teaches it this date (substitutes in, absent teacher out). */
  teacherIds: string[];
  roomId: string | null;
  cancelled: boolean;
}

/** A date's lessons as they happen: the date's slots, substitutes and room changes applied. */
function dayEntries(date: string, source: Lesson[]): DayEntry[] {
  const adj = adjustmentsOn(date);
  return lessonsOnDate(date, source)
    .filter((x) => !x.event)
    .map(({ lesson, slot }) => {
      const a = adj.get(`${lesson.sectionId}|${slot.id}`) ?? adj.get(`${lesson.sectionId}|${lesson.slotId}`);
      const cancelled = a?.type === "cancelled" || a?.type === "event";
      const view = adjustedView({ ...lesson, slotId: slot.id }, a);
      let teacherIds = teachersOf(lesson);
      if (a?.type === "substitution" && a.originalTeacherId) teacherIds = [...teacherIds.filter((t) => t !== a.originalTeacherId), ...(a.newTeacherId ? [a.newTeacherId] : [])];
      return { lesson, view, slot, adj: a, teacherIds: cancelled ? [] : teacherIds, roomId: cancelled ? null : (view.room?.id ?? null), cancelled };
    });
}

const DAY_CONFLICTS = new Set<Conflict["type"]>(["teacher-clash", "room-clash", "class-clash", "unavailable"]);

/** Clashes as the date runs (each teacher / room once per period) + the week's teacher limits touching it. */
function dayConflicts(entries: DayEntry[], day: SchoolDay, versionId: string): Conflict[] {
  const lessons: Lesson[] = entries
    .filter((e) => !e.cancelled)
    .map((e) => {
      // The substitute takes the absent teacher's place (main teacher or a parallel co-teacher).
      const a = e.adj?.type === "substitution" ? e.adj : undefined;
      const swap = (t: string | null) => (a && t === a.originalTeacherId ? a.newTeacherId : t);
      return {
        ...e.lesson,
        day,
        slotId: e.slot.id,
        teacherId: swap(e.lesson.teacherId),
        roomId: e.roomId,
        parallel: e.lesson.parallel?.flatMap((p) => {
          const t = swap(p.teacherId);
          return t ? [{ ...p, teacherId: t }] : [];
        }),
      };
    });
  const clashes = detectConflicts(lessons, ctx()).filter((c) => DAY_CONFLICTS.has(c.type));
  const todays = new Set(entries.map((e) => e.lesson.id));
  const limits = versionId === "draft" ? [] : conflictsFor(versionId).filter((c) => c.type === "over-limit" && c.lessonIds.some((id) => todays.has(id)));
  return [...clashes, ...limits];
}

function masterGrid(by: MasterBy, date: string, source: "published" | "draft"): MasterGrid {
  const r = ref();
  const day = schoolDayOf(parseIsoDay(date)) ?? 0;
  const useDraft = source === "draft" && hasDraft();
  const pool = useDraft ? ensureDraft() : publishedLessons();
  const schedule = scheduleFor(date);
  const slots = classSlots(schedule);
  const entries = dayEntries(date, pool);
  const events = new Set(lessonsOnDate(date, pool).filter((x) => x.event).map((x) => `${x.lesson.sectionId}|${x.slot.id}`));
  // An event day also closes its periods for the classes taking part, lesson or not.
  const special = specialDayOn(date);
  if (special?.eventSlotIds?.length)
    for (const sec of r.sections) if (!special.eventGrades?.length || special.eventGrades.includes(sec.grade)) for (const id of special.eventSlotIds) if (slots.some((x) => x.id === id)) events.add(`${sec.id}|${id}`);
  const conflicts = dayConflicts(entries, day, useDraft ? "draft" : (publishedVersion()?.id ?? ""));
  const flagged = new Map<string, string>();
  for (const c of conflicts) for (const id of c.lessonIds) if (!flagged.has(id) || c.severity === "error") flagged.set(id, c.message);
  const viewFor = (e: DayEntry, teacherId?: string) => {
    const conflict = flagged.get(e.lesson.id) ?? null;
    if (teacherId && e.lesson.parallel?.some((x) => x.teacherId === teacherId)) return adjustedView({ ...asTaughtBy(e.lesson, teacherId), slotId: e.slot.id }, e.adj);
    return conflict ? { ...e.view, conflict } : e.view;
  };
  const cells = (pick: (e: DayEntry) => boolean, teacherId?: string) => {
    const out: Record<string, LessonView | null> = {};
    for (const s of slots) {
      const e = entries.find((x) => x.slot.id === s.id && pick(x));
      out[s.id] = e ? viewFor(e, teacherId) : null;
    }
    return out;
  };
  const subjectsOf = (pick: (e: DayEntry) => boolean) => [...new Set(entries.filter(pick).flatMap((e) => [e.lesson.subjectId, ...(e.lesson.parallel?.map((x) => x.subjectId) ?? [])]))];
  const absent = absentOn(date);
  const active = new Set(r.input.teachers.filter((t) => t.active).map((t) => t.id));
  const taught = new Map<string, Set<string>>();
  for (const l of pool) for (const t of teachersOf(l)) taught.set(t, (taught.get(t) ?? new Set<string>()).add(l.subjectId));
  const ROOM_ORDER: Record<string, number> = { lab: 0, "computer-lab": 1, hall: 2, library: 3, classroom: 4 };

  const rows: MasterRow[] =
    by === "class"
      ? r.sections.map((sec) => {
          const own = (e: DayEntry) => e.lesson.sectionId === sec.id;
          return {
            id: sec.id,
            label: sec.short,
            sub: sec.className,
            grade: sec.grade,
            teacher: r.teachers.find((t) => t.classTeacherOf === sec.id) ?? null,
            subjectIds: subjectsOf(own),
            cells: cells(own),
            eventSlots: slots.filter((s) => events.has(`${sec.id}|${s.id}`)).map((s) => s.id),
          };
        })
      : by === "teacher"
        ? r.teachers
            .filter((t) => active.has(t.id))
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((t) => {
              const own = (e: DayEntry) => e.teacherIds.includes(t.id);
              return { id: t.id, label: t.name, sub: t.department, teacher: t, onLeave: absent.has(t.id), subjectIds: [...(taught.get(t.id) ?? [])], cells: cells(own, t.id) };
            })
        : [...db().rooms]
            .sort((a, b) => (ROOM_ORDER[a.type] ?? 9) - (ROOM_ORDER[b.type] ?? 9) || a.name.localeCompare(b.name, undefined, { numeric: true }))
            .map((room) => {
              const own = (e: DayEntry) => e.roomId === room.id;
              return { id: room.id, label: room.name, sub: room.type, room, teacher: null, subjectIds: subjectsOf(own), cells: cells(own) };
            });

  const teaching = entries.filter((e) => !e.cancelled).length;
  const roomBookings: Record<string, number> = {};
  for (const e of entries) if (e.roomId) roomBookings[`${e.roomId}|${e.slot.id}`] = (roomBookings[`${e.roomId}|${e.slot.id}`] ?? 0) + 1;
  return {
    by,
    date,
    day,
    schedule,
    special: specialDayOn(date),
    holiday: closedOn(date),
    source: useDraft ? "draft" : "published",
    hasDraft: hasDraft(),
    rows,
    conflicts,
    roomBookings,
    summary: {
      teaching,
      free: Math.max(0, r.sections.length * slots.length - teaching - events.size),
      substitutions: db().adjustments.filter((a) => a.date === date && a.type === "substitution" && a.status !== "rejected").length,
    },
  };
}

/* ── Draft edits (undo / redo by class snapshots) ──────────────────── */

const DAY3 = (d: SchoolDay) => DAY_LONG[d].slice(0, 3);
const posOf = (day: SchoolDay, slotId: string) => slotsByDay()[day].findIndex((s) => s.id === slotId) + 1;
const sectionSnapshot = (sectionId: string) => ensureDraft().filter((l) => l.sectionId === sectionId).map((l) => ({ ...l }));

function setSection(sectionId: string, lessons: Lesson[]) {
  const s = db();
  s.lessons.draft = [...ensureDraft().filter((l) => l.sectionId !== sectionId), ...lessons.map((l) => ({ ...l }))];
}

/** Runs an edit on the draft and records it with the class's state before it. */
function withChange<T>(sectionId: string, kind: DraftChange["kind"], label: () => string, edit: () => T): T {
  const s = db();
  const before = sectionSnapshot(sectionId);
  const result = edit();
  s.changes.push({ id: nextId("chg"), kind, label: label(), at: new Date().toISOString(), sectionId, before });
  s.redo = s.redo.filter((x) => x.sectionId !== sectionId);
  touch();
  return result;
}

function draftLesson(id: string): Lesson {
  const l = ensureDraft().find((x) => x.id === id);
  if (!l) throw new ServiceError("Lesson not found.");
  return l;
}

function checkMove(lessonId: string, target: CellRef): MoveCheck {
  const draft = ensureDraft();
  const l = draftLesson(lessonId);
  if (l.locked) return { verdict: "blocked", reason: "This lesson is locked" };
  const occupant = draft.find((x) => x.sectionId === l.sectionId && x.day === target.day && x.slotId === target.slotId && x.id !== l.id);
  if (occupant) {
    if (occupant.locked) return { verdict: "blocked", reason: "The lesson here is locked" };
    const swap = validateSwap(l, occupant, ctx(), indexLessons(draft));
    return swap.verdict === "ok" ? { verdict: "warning", reason: `Swaps with ${ref().subjectBy.get(occupant.subjectId)?.name ?? "the lesson here"}` } : swap;
  }
  return validateMove(l, target, ctx(), indexLessons(draft));
}

/** Can a new lesson of `subjectId` go into this free period of the class (palette drag)? */
function checkAdd(sectionId: string, subjectId: string, target: CellRef): MoveCheck {
  const draft = ensureDraft();
  const r = ref();
  const sec = r.sectionBy.get(sectionId);
  if (!sec) return { verdict: "blocked", reason: "Class not found." };
  if (draft.some((l) => l.sectionId === sectionId && l.day === target.day && l.slotId === target.slotId)) return { verdict: "blocked", reason: "That period is already taken — drop on a free one." };
  const teacherId = r.input.assignments.find((a) => a.sectionId === sectionId && a.subjectId === subjectId)?.teacherId ?? null;
  const roomId = db().rooms.find((x) => x.homeSectionId === sectionId)?.id ?? null;
  // Placed "from" another day so the per-day checks (teacher limit, subject twice) run.
  const probe: Lesson = { id: "probe", versionId: "draft", classId: sec.classId, sectionId, day: target.day === 0 ? 1 : 0, slotId: "probe", subjectId, teacherId, roomId };
  return validateMove(probe, target, ctx(), indexLessons(draft));
}

function moveLesson(lessonId: string, target: CellRef): { check: MoveCheck } {
  const draft = ensureDraft();
  const l = draftLesson(lessonId);
  if (l.locked) throw new ServiceError("This lesson is locked.");
  const occupant = draft.find((x) => x.sectionId === l.sectionId && x.day === target.day && x.slotId === target.slotId && x.id !== l.id);
  if (occupant) return swapLessons(l.id, occupant.id);
  const check = validateMove(l, target, ctx(), indexLessons(draft));
  if (check.verdict === "blocked") throw new ServiceError(check.reason ?? "This move is not possible.");
  const from = { day: l.day, slotId: l.slotId };
  const subject = ref().subjectBy.get(l.subjectId)?.name ?? "Lesson";
  return withChange(l.sectionId, "move", () => `Moved ${subject} ${DAY3(from.day)} P${posOf(from.day, from.slotId)} → ${DAY3(target.day)} P${posOf(target.day, target.slotId)}`, () => {
    Object.assign(l, target);
    return { check };
  });
}

function swapLessons(aId: string, bId: string): { check: MoveCheck } {
  const a = draftLesson(aId);
  const b = draftLesson(bId);
  if (a.locked || b.locked) throw new ServiceError("A locked lesson cannot move.");
  const check = validateSwap(a, b, ctx(), indexLessons(ensureDraft()));
  if (check.verdict === "blocked") throw new ServiceError(check.reason ?? "This swap is not possible.");
  const r = ref();
  const label = `Swapped ${r.subjectBy.get(a.subjectId)?.name} ↔ ${r.subjectBy.get(b.subjectId)?.name} (${DAY3(a.day)} P${posOf(a.day, a.slotId)} ↔ ${DAY3(b.day)} P${posOf(b.day, b.slotId)})`;
  return withChange(a.sectionId, "swap", () => label, () => {
    const pa = { day: a.day, slotId: a.slotId };
    Object.assign(a, { day: b.day, slotId: b.slotId });
    Object.assign(b, pa);
    return { check };
  });
}

function addLesson(data: { sectionId: string; subjectId: string; day: SchoolDay; slotId: string; teacherId?: string | null; roomId?: string | null }): Lesson {
  const draft = ensureDraft();
  const r = ref();
  const sec = r.sectionBy.get(data.sectionId);
  if (!sec) throw new ServiceError("Class not found.");
  if (draft.some((l) => l.sectionId === data.sectionId && l.day === data.day && l.slotId === data.slotId)) throw new ServiceError("That period is already taken.");
  const assignment = r.input.assignments.find((a) => a.sectionId === data.sectionId && a.subjectId === data.subjectId);
  const home = db().rooms.find((x) => x.homeSectionId === data.sectionId)?.id ?? null;
  const l: Lesson = { id: nextId("L"), versionId: "draft", classId: sec.classId, sectionId: sec.id, day: data.day, slotId: data.slotId, subjectId: data.subjectId, teacherId: data.teacherId === undefined ? (assignment?.teacherId ?? null) : data.teacherId, roomId: data.roomId ?? home };
  const check = validateMove(l, data, ctx(), indexLessons(draft));
  if (check.verdict === "blocked") throw new ServiceError(check.reason ?? "This period is not possible.");
  return withChange(sec.id, "add", () => `Added ${r.subjectBy.get(l.subjectId)?.name} on ${DAY3(l.day)} P${posOf(l.day, l.slotId)}`, () => {
    ensureDraft().push(l);
    return l;
  });
}

function removeLesson(id: string) {
  const l = draftLesson(id);
  if (l.locked) throw new ServiceError("Unlock the lesson first.");
  withChange(l.sectionId, "remove", () => `Removed ${ref().subjectBy.get(l.subjectId)?.name} on ${DAY3(l.day)} P${posOf(l.day, l.slotId)}`, () => {
    db().lessons.draft = ensureDraft().filter((x) => x.id !== id);
  });
}

function editLesson(id: string, patch: { teacherId?: string | null; roomId?: string | null; subjectId?: string }) {
  const l = draftLesson(id);
  const r = ref();
  if (patch.teacherId) {
    const clash = ensureDraft().find((x) => x.id !== l.id && x.teacherId === patch.teacherId && x.day === l.day && x.slotId === l.slotId);
    if (clash) throw new ServiceError(`${r.teacherBy.get(patch.teacherId)?.name ?? "That teacher"} already teaches ${r.sectionBy.get(clash.sectionId)?.short} then.`);
  }
  if (patch.roomId) {
    const busy = ensureDraft().find((x) => x.id !== l.id && x.roomId === patch.roomId && x.day === l.day && x.slotId === l.slotId);
    if (busy) throw new ServiceError(`${r.roomBy.get(patch.roomId)?.name ?? "That room"} is used by ${r.sectionBy.get(busy.sectionId)?.short} then.`);
  }
  withChange(l.sectionId, "edit", () => `Changed ${r.subjectBy.get(patch.subjectId ?? l.subjectId)?.name} on ${DAY3(l.day)} P${posOf(l.day, l.slotId)}`, () => {
    Object.assign(l, patch);
  });
}

function lockLesson(id: string, locked: boolean) {
  const l = draftLesson(id);
  withChange(l.sectionId, "lock", () => `${locked ? "Locked" : "Unlocked"} ${ref().subjectBy.get(l.subjectId)?.name} on ${DAY3(l.day)} P${posOf(l.day, l.slotId)}`, () => {
    l.locked = locked;
  });
}

/** Undo the class's last change, or a given change (and everything after it). */
function undoChange(sectionId: string, changeId?: string) {
  const s = db();
  const own = s.changes.filter((c) => c.sectionId === sectionId);
  const target = changeId ? own.find((c) => c.id === changeId) : own.at(-1);
  if (!target) return;
  const dropped = own.slice(own.indexOf(target));
  const after = sectionSnapshot(sectionId);
  setSection(sectionId, target.before);
  s.changes = s.changes.filter((c) => !dropped.includes(c));
  // Ctrl+Z on the last change can be redone; undoing an older change clears redo.
  if (dropped.length === 1) s.redo.push({ ...target, before: after });
  else s.redo = s.redo.filter((c) => c.sectionId !== sectionId);
  touch();
}

function redoChange(sectionId: string) {
  const s = db();
  const next = [...s.redo].reverse().find((c) => c.sectionId === sectionId);
  if (!next) return;
  s.redo = s.redo.filter((c) => c !== next);
  const before = sectionSnapshot(sectionId);
  setSection(sectionId, next.before);
  s.changes.push({ ...next, before });
  touch();
}

function discardDraft(sectionId?: string) {
  const s = db();
  if (!s.lessons.draft) return;
  const pub = publishedLessons();
  if (!sectionId) {
    delete s.lessons.draft;
    s.changes = [];
    s.redo = [];
  } else {
    setSection(sectionId, pub.filter((l) => l.sectionId === sectionId).map((l) => ({ ...l, id: l.id.replace(/^v\d+-/, "d-"), versionId: "draft" })));
    s.changes = s.changes.filter((c) => c.sectionId !== sectionId);
    s.redo = s.redo.filter((c) => c.sectionId !== sectionId);
  }
  touch();
}

/* ── Publishing & versions ────────────────────────────────────────────── */

export interface PublishInput {
  /** Classes to publish; empty = every class with changes (the whole draft). */
  sectionIds: string[];
  notify: { teachers: boolean; students: boolean; parents: boolean; channels: ("app" | "sms" | "email")[] };
  note?: string;
}

function publish(input: PublishInput): TimetableVersion {
  const s = db();
  const pub = publishedVersion();
  const draft = s.lessons.draft;
  if (!draft) throw new ServiceError("There are no changes to publish.");
  const scope = input.sectionIds.length ? new Set(input.sectionIds) : null;
  const number = (pub?.number ?? 0) + 1;
  const id = `v${number}`;
  const base = publishedLessons();
  const merged = scope ? [...base.filter((l) => !scope.has(l.sectionId)), ...draft.filter((l) => scope.has(l.sectionId))] : draft;
  s.lessons[id] = merged.map((l, i) => ({ ...l, id: `${id}-${i + 1}`, versionId: id }));
  for (const v of s.versions) if (v.status === "published") v.status = "archived";
  s.review = scope ? s.review.filter((id) => !scope.has(id)) : [];
  const changed = scope ? s.changes.filter((c) => scope.has(c.sectionId)) : s.changes;
  const version: TimetableVersion = { id, number, status: "published", createdAt: new Date().toISOString(), createdBy: seedProfile().principal.name, publishedAt: new Date().toISOString(), note: input.note ?? `${changed.length} ${changed.length === 1 ? "change" : "changes"}` };
  s.versions.unshift(version);
  // Other classes keep their unpublished changes in the draft.
  s.changes = scope ? s.changes.filter((c) => !scope.has(c.sectionId)) : [];
  if (!s.changes.length) delete s.lessons.draft;
  s.redo = [];
  const published = onPublish(version, input.notify, changed.length, () => nextId("ntf"));
  s.notifications.unshift(...published);
  const roles = [...new Set(published.map((n) => n.audience))];
  if (roles.length) toRoles(roles, { source: "timetable", trigger: "Timetable changed", automationId: "auto-timetable", channels: input.notify.channels.length ? input.notify.channels : ["app"], title: `Timetable v${version.number} published`, body: published[0]?.message ?? `Timetable version ${version.number} is live.`, kind: "announcement", label: roles.map((r) => r[0].toUpperCase() + r.slice(1)).join(", ") });
  touch();
  auditService.record({ module: "timetable", area: "versions", action: "published", item: `Timetable version ${version.number} published`, record: { module: "timetable", type: "timetable", id: version.id, label: `version ${version.number}`, route: "/timetable" }, changes: [{ field: "version", label: "Live version", before: pub ? `Version ${pub.number}` : null, after: `Version ${version.number}` }] });
  emitNotification("timetable-published", { id: version.id, to: { teacherIds: [...new Set(merged.flatMap((l) => (l.teacherId ? [l.teacherId] : [])))] }, data: { version: version.number, note: version.note } });
  return version;
}

function restoreVersion(id: string) {
  const s = db();
  const lessons = s.lessons[id];
  if (!lessons) throw new ServiceError("This version's lessons aren't kept any more.");
  const v = s.versions.find((x) => x.id === id);
  s.lessons.draft = lessons.map((l, i) => ({ ...l, id: `d-r${i + 1}`, versionId: "draft" }));
  s.changes = ref().sections.map((sec) => ({ id: nextId("chg"), kind: "edit" as const, label: `Restored v${v?.number ?? "?"}`, at: new Date().toISOString(), sectionId: sec.id, before: publishedLessons().filter((l) => l.sectionId === sec.id) }));
  touch();
}

function metricsOf(versionId: string): TimetableMetrics {
  return scoreTimetable(db().lessons[versionId] ?? [], ctx());
}

/* ── Adjustments ──────────────────────────────────────────────────────── */

function adjustmentView(a: Adjustment): AdjustmentView {
  const r = ref();
  const slot = scheduleFor(a.date).slots.find((x) => x.id === a.slotId) ?? null;
  return {
    ...a,
    slot,
    section: r.sectionBy.get(a.sectionId) ?? null,
    subject: r.subjectBy.get(a.subjectId) ?? null,
    originalTeacher: a.originalTeacherId ? (r.teacherBy.get(a.originalTeacherId) ?? null) : null,
    newTeacher: a.newTeacherId ? (r.teacherBy.get(a.newTeacherId) ?? null) : null,
    room: a.roomId ? (r.roomBy.get(a.roomId) ?? null) : null,
  };
}

function substituteState(date: string, exceptAdjustmentId?: string) {
  const covering = new Map<string, Set<string>>();
  for (const a of db().adjustments) {
    if (a.date !== date || !a.newTeacherId || (a.type !== "substitution" && a.type !== "duty") || a.id === exceptAdjustmentId || a.status === "rejected") continue;
    const set = covering.get(a.newTeacherId) ?? new Set<string>();
    set.add(a.slotId);
    covering.set(a.newTeacherId, set);
  }
  return { lessons: publishedLessons(), absent: absentOn(date), covering };
}

function substituteChoices(date: string, slotId: string, sectionId: string, subjectId: string, exceptId?: string): SubstituteChoice[] {
  const day = schoolDayOf(parseIsoDay(date));
  if (day === null) return [];
  const r = ref();
  return findSubstitutes({ day, slotId, sectionId, subjectId }, ctx(), substituteState(date, exceptId), 5).flatMap((x) => {
    const t = r.teacherBy.get(x.teacherId);
    return t ? [{ teacher: t, score: x.score, reason: x.reason }] : [];
  });
}

/** Approved teacher leave → one adjustment per affected lesson (auto substitute, or unassigned). */
function applyLeave(leave: { id: string; teacherId: string; from: string; to: string }): Adjustment[] {
  const s = db();
  invalidateTimetableReference();
  const lessons: LeaveLesson[] = [];
  const start = leave.from > s.today ? leave.from : s.today;
  for (let d = parseIsoDay(start); isoDay(d) <= leave.to; d = shift(d, { days: 1 })) {
    const date = isoDay(d);
    for (const { lesson, slot } of lessonsOnDate(date, publishedLessons()).filter((x) => teaches(x.lesson, leave.teacherId) && !x.event).map((x) => ({ ...x, lesson: asTaughtBy(x.lesson, leave.teacherId) }))) {
      lessons.push({ date, slotId: slot.id, sectionId: lesson.sectionId, subjectId: lesson.subjectId });
    }
  }
  const choose = (l: LeaveLesson) => {
    const best = substituteChoices(l.date, l.slotId, l.sectionId, l.subjectId)[0];
    return best ? { teacherId: best.teacher.id, reason: best.reason } : null;
  };
  // One lesson at a time, so each pick sees the cover already given that day.
  const created: Adjustment[] = [];
  for (const l of lessons) {
    for (const a of applyLeaveToTimetable(leave, [l], s.adjustments, choose, () => nextId("adj"))) {
      s.adjustments.push(a);
      created.push(a);
    }
  }
  touch();
  // All of this leave's cover, not only what was added now: the store may have applied it while loading.
  s.adjustments.filter((a) => a.leaveId === leave.id).forEach(tellSubstitute);
  return created;
}

/** Lessons that really run on a date (not replaced by an exam or event), keyed section|slot. */
function runningKeys(date: string): Set<string> {
  return new Set(lessonsOnDate(date, publishedLessons()).filter((x) => !x.event).map((x) => `${x.lesson.sectionId}|${x.slot.id}`));
}

/** Changes that apply on a date: duties always; lesson changes only where the lesson still runs. */
function liveAdjustments(date: string): Adjustment[] {
  const keys = runningKeys(date);
  return db().adjustments.filter((a) => a.date === date && (a.type === "duty" || a.type === "event" || keys.has(`${a.sectionId}|${a.slotId}`)));
}

const AWAY_REASONS = ["At a CDC training", "Exam paper setting", "District sports meet duty", "Board meeting at the district office", "Science fair judging"];
const ROOM_REASONS = ["Projector repair in the home room", "Painting work in the classroom", "Smart board installation"];
const CANCEL_REASONS = ["Class trip to the museum", "Health check-up camp", "Guest talk in the hall"];

/**
 * Mock only: give a school day a realistic set of changes the first time it's
 * opened — a teacher away (auto cover, one waiting for approval), a period
 * nobody covers yet, a room change to approve, a swap and a cancelled period.
 * Only lessons that run that day are touched, so exam and event days stay right.
 */
function ensureDemoDay(date: string) {
  const s = db();
  if (s.demoDays.includes(date)) return;
  s.demoDays.push(date);
  if (seedProfile().empty) return;
  const offset = Math.round((parseIsoDay(date).getTime() - parseIsoDay(s.today).getTime()) / 86_400_000);
  if (offset < -14 || offset > 21) return;
  const running = lessonsOnDate(date, publishedLessons()).filter((x) => !x.event);
  if (!running.length) return;
  const existing = liveAdjustments(date).filter((a) => a.type !== "duty");
  if (existing.length >= 6) return;

  const rand = rngFor(`demo-adj:${currentSchoolId()}:${date}`);
  const pick = <T,>(list: T[]): T | undefined => list[Math.floor(rand() * list.length)];
  const absent = absentOn(date);
  const taken = new Set(existing.map((a) => `${a.sectionId}|${a.slotId}`));
  const busyTeachers = new Set(existing.flatMap((a) => [a.originalTeacherId, a.newTeacherId]).filter((x): x is string => !!x));
  const open = () => running.filter((x) => !taken.has(`${x.lesson.sectionId}|${x.slot.id}`) && x.lesson.teacherId && !x.lesson.parallel?.length && !absent.has(x.lesson.teacherId) && !busyTeachers.has(x.lesson.teacherId));
  const at = (hoursAgo: number) => (offset < 0 ? `${date}T08:${String(Math.floor(rand() * 50) + 10)}:00.000Z` : shift(new Date(), { hours: -hoursAgo }).toISOString());
  const add = (a: Omit<Adjustment, "id" | "date" | "createdAt" | "schoolId">) => {
    const full: Adjustment = { ...a, id: nextId("adj"), date, createdAt: at(1 + rand() * 20), schoolId: currentSchoolId() };
    s.adjustments.push(full);
    taken.add(`${a.sectionId}|${a.slotId}`);
    for (const t of [a.originalTeacherId, a.newTeacherId]) if (t) busyTeachers.add(t);
    return full;
  };
  const past = offset < 0;

  // 1. A teacher away for the day: every lesson covered, the last cover waiting for approval.
  const byTeacher = new Map<string, typeof running>();
  for (const x of open()) byTeacher.set(x.lesson.teacherId!, [...(byTeacher.get(x.lesson.teacherId!) ?? []), x]);
  const candidates = [...byTeacher.entries()].filter(([, l]) => l.length >= 2 && l.length <= 4);
  const away = pick(candidates);
  if (away) {
    const reason = pick(AWAY_REASONS) ?? AWAY_REASONS[0];
    const lessons = away[1].sort((a, b) => a.slot.order - b.slot.order);
    lessons.forEach((x, i) => {
      const best = substituteChoices(date, x.slot.id, x.lesson.sectionId, x.lesson.subjectId)[0];
      const last = i === lessons.length - 1;
      add({ slotId: x.slot.id, sectionId: x.lesson.sectionId, subjectId: x.lesson.subjectId, type: "substitution", originalTeacherId: away[0], newTeacherId: best?.teacher.id ?? null, roomId: null, source: "auto", status: !best ? "unassigned" : last && !past ? "pending" : past ? "approved" : "auto", reason, leaveId: null });
    });
  }
  // 2. One period nobody has covered yet.
  const gap = pick(open());
  if (gap) add({ slotId: gap.slot.id, sectionId: gap.lesson.sectionId, subjectId: gap.lesson.subjectId, type: "substitution", originalTeacherId: gap.lesson.teacherId, newTeacherId: null, roomId: null, source: "manual", status: past ? "rejected" : "unassigned", reason: "Called in for a parents' meeting", leaveId: null });
  // 3. A room change waiting for approval.
  const mover = pick(open().filter((x) => !x.lesson.roomId?.startsWith("room-lab")));
  if (mover) {
    const used = new Set(running.filter((x) => x.slot.id === mover.slot.id).map((x) => x.lesson.roomId));
    const room = pick(s.rooms.filter((r) => (r.type === "library" || r.type === "hall" || r.type === "classroom") && !used.has(r.id) && r.id !== mover.lesson.roomId));
    if (room) add({ slotId: mover.slot.id, sectionId: mover.lesson.sectionId, subjectId: mover.lesson.subjectId, type: "room-change", originalTeacherId: mover.lesson.teacherId, newTeacherId: mover.lesson.teacherId, roomId: room.id, source: "manual", status: past ? "approved" : "pending", reason: pick(ROOM_REASONS) ?? ROOM_REASONS[0], leaveId: null });
  }
  // 4. A swap of two lessons in one class (only when it's valid).
  const all = publishedLessons();
  const idx = indexLessons(all);
  for (const first of open().sort(() => rand() - 0.5).slice(0, 12)) {
    const other = open().find((y) => y.lesson.sectionId === first.lesson.sectionId && y.slot.id !== first.slot.id && y.lesson.teacherId !== first.lesson.teacherId);
    if (!other || validateSwap(first.lesson, other.lesson, ctx(), idx).verdict !== "ok") continue;
    const p = (id: string) => `P${periodOf(date, id)?.number ?? "?"}`;
    add({ slotId: first.slot.id, sectionId: first.lesson.sectionId, subjectId: first.lesson.subjectId, type: "swap", originalTeacherId: first.lesson.teacherId, newTeacherId: first.lesson.teacherId, roomId: null, source: "manual", status: "approved", reason: `Swapped with ${p(other.slot.id)}`, leaveId: null });
    add({ slotId: other.slot.id, sectionId: other.lesson.sectionId, subjectId: other.lesson.subjectId, type: "swap", originalTeacherId: other.lesson.teacherId, newTeacherId: other.lesson.teacherId, roomId: null, source: "manual", status: "approved", reason: `Swapped with ${p(first.slot.id)}`, leaveId: null });
    break;
  }
  // 5. A cancelled period.
  const cancel = pick(open());
  if (cancel) add({ slotId: cancel.slot.id, sectionId: cancel.lesson.sectionId, subjectId: cancel.lesson.subjectId, type: "cancelled", originalTeacherId: cancel.lesson.teacherId, newTeacherId: null, roomId: null, source: "manual", status: "approved", reason: pick(CANCEL_REASONS) ?? CANCEL_REASONS[0], leaveId: null });

  // Notifications already sent for that day (today and earlier).
  if (offset <= 0) {
    const r = ref();
    for (const a of s.adjustments.filter((x) => x.date === date && x.newTeacherId && x.status !== "unassigned" && x.status !== "pending")) {
      const name = r.teacherBy.get(a.newTeacherId!)?.name;
      if (name) s.notifications.push({ id: nextId("ntf"), at: at(1 + rand() * 3), audience: "teachers", channel: rand() < 0.5 ? "app" : "sms", message: `${name}: ${r.sectionBy.get(a.sectionId)?.short ?? ""} change`, schoolId: currentSchoolId() });
    }
  }
}

/** The school-local day a notification went out. */
const sentOn = (iso: string) => isoDay(new Date(iso));

function adjustmentsDay(date: string): AdjustmentsDay {
  ensureDemoDay(date);
  const s = db();
  const r = ref();
  const list = liveAdjustments(date).map(adjustmentView);
  const sched = scheduleFor(date);
  const order = new Map(sched.slots.map((x) => [x.id, x.order]));
  const leaves = r.input.approvedLeaves.filter((l) => l.from <= date && date <= l.to);
  const onLeave: AdjustmentsDay["onLeave"] = leaves.flatMap((l) => {
    const t = r.teacherBy.get(l.teacherId);
    if (!t) return [];
    const own = list.filter((a) => a.status !== "rejected" && (a.leaveId === l.id || (a.originalTeacherId === l.teacherId && a.type === "substitution")));
    return [{ teacher: t, leaveType: l.type, covered: own.filter((a) => a.newTeacherId).length, total: own.length }];
  });
  // Away for the day without leave (training, official duty): grouped by teacher.
  const awayBy = new Map<string, AdjustmentView[]>();
  for (const a of list) if (a.type === "substitution" && !a.leaveId && a.originalTeacherId && a.status !== "rejected" && !leaves.some((l) => l.teacherId === a.originalTeacherId)) awayBy.set(a.originalTeacherId, [...(awayBy.get(a.originalTeacherId) ?? []), a]);
  for (const [id, own] of awayBy) {
    const t = r.teacherBy.get(id);
    if (t) onLeave.push({ teacher: t, leaveType: "", note: own[0].reason, covered: own.filter((a) => a.newTeacherId).length, total: own.length });
  }
  const events = s.specialDays.filter((d) => d.date === date);
  const first = list.find((a) => a.type === "substitution")?.sectionId ?? seedSection("c8-A");
  const timeline = lessonsOnDate(date, publishedLessons())
    .filter((x) => x.lesson.sectionId === first)
    .map((x) => adjustedView(x.lesson, s.adjustments.find((a) => a.date === date && a.sectionId === first && a.slotId === x.lesson.slotId && a.status !== "rejected")));
  return {
    date,
    schedule: sched,
    adjustments: list.sort((a, b) => (order.get(a.slotId) ?? 0) - (order.get(b.slotId) ?? 0) || a.sectionId.localeCompare(b.sectionId)),
    onLeave,
    events,
    notificationsSent: s.notifications.filter((n) => sentOn(n.at) === date).length,
    timeline: { sectionId: first, lessons: timeline },
  };
}

function requireAdjustment(id: string): Adjustment {
  const a = db().adjustments.find((x) => x.id === id);
  if (!a) throw new ServiceError("Adjustment not found.");
  return a;
}

/** The lesson(s) an adjustment changes, after every check; throws a plain reason when it can't be done. */
function prepareAdjustment(input: AdjustmentInput): { lesson: Lesson; partner: Lesson | null } {
  const r = ref();
  const day = schoolDayOf(parseIsoDay(input.date));
  if (day === null) throw new ServiceError("No school on that day.");
  const lesson = lessonsOnDate(input.date, publishedLessons()).find((x) => x.lesson.sectionId === input.sectionId && !x.event && x.slot.id === input.slotId)?.lesson;
  if (!lesson) throw new ServiceError("That class has no lesson in this period.");
  if (input.type === "substitution" && input.newTeacherId) {
    const st = substituteState(input.date);
    const busy = st.lessons.some((l) => l.day === day && l.slotId === input.slotId && l.teacherId === input.newTeacherId) || st.covering.get(input.newTeacherId)?.has(input.slotId);
    if (busy) throw new ServiceError(`${r.teacherBy.get(input.newTeacherId)?.name ?? "That teacher"} isn't free then.`);
  }
  if (input.type === "room-change" && input.roomId) {
    const used = lessonsOnDate(input.date, publishedLessons()).some((x) => x.slot.id === input.slotId && x.lesson.roomId === input.roomId);
    if (used) throw new ServiceError(`${r.roomBy.get(input.roomId)?.name ?? "That room"} is in use then.`);
  }
  // Swap: both periods must work after the exchange (teachers free, rooms free).
  let partner: Lesson | null = null;
  if (input.type === "swap") {
    if (!input.swapWithSlotId || input.swapWithSlotId === input.slotId) throw new ServiceError("Pick the other period to swap with.");
    partner = lessonsOnDate(input.date, publishedLessons()).find((x) => x.lesson.sectionId === input.sectionId && !x.event && x.slot.id === input.swapWithSlotId)?.lesson ?? null;
    if (!partner) throw new ServiceError("That class has no lesson in the other period.");
    const all = publishedLessons();
    const check = validateSwap(lesson, partner, ctx(), indexLessons(all));
    if (check.verdict === "blocked") throw new ServiceError(check.reason ?? "Those two lessons can't be swapped.");
  }
  return { lesson, partner };
}

/** Why an adjustment can't be made (null = fine). For live checks in the form. */
function checkAdjustment(input: AdjustmentInput): string | null {
  try {
    prepareAdjustment(input);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "That change isn't possible.";
  }
}

function createAdjustment(input: AdjustmentInput): Adjustment {
  const s = db();
  const r = ref();
  const { lesson, partner } = prepareAdjustment(input);
  // Replace any earlier adjustment of the period(s).
  const touched = new Set([input.slotId, ...(partner ? [partner.slotId] : [])]);
  s.adjustments = s.adjustments.filter((a) => !(a.date === input.date && a.sectionId === input.sectionId && touched.has(a.slotId)));
  const a: Adjustment = {
    id: nextId("adj"),
    date: input.date,
    slotId: input.slotId,
    sectionId: input.sectionId,
    subjectId: lesson.subjectId,
    type: input.type,
    originalTeacherId: lesson.teacherId,
    newTeacherId: input.type === "substitution" ? (input.newTeacherId ?? null) : input.type === "cancelled" ? null : lesson.teacherId,
    roomId: input.type === "room-change" ? (input.roomId ?? null) : null,
    source: "manual",
    status: input.type === "substitution" && !input.newTeacherId ? "unassigned" : "approved",
    reason: input.reason?.trim() || (input.type === "swap" ? `Swapped with ${input.swapWithSlotId ?? "another period"}` : "Added by the office"),
    leaveId: null,
    createdAt: new Date().toISOString(),
  };
  s.adjustments.push(a);
  const posLabel = (slotId: string) => `P${periodOf(input.date, slotId)?.number ?? "?"}`;
  if (partner) {
    a.reason = input.reason?.trim() || `Swapped with ${posLabel(partner.slotId)}`;
    s.adjustments.push({ ...a, id: nextId("adj"), slotId: partner.slotId, subjectId: partner.subjectId, originalTeacherId: partner.teacherId, newTeacherId: partner.teacherId, reason: input.reason?.trim() || `Swapped with ${posLabel(input.slotId)}` });
  }
  touch();
  const sectionShort = r.sectionBy.get(a.sectionId)?.short ?? a.sectionId;
  auditService.record({ module: "timetable", area: "adjustments", action: "created", item: `${ADJ_LABEL[a.type]} for Class ${sectionShort}, ${posLabel(a.slotId)} on ${formatDate(a.date)}`, record: { module: "timetable", type: "adjustment", id: a.id, label: `Class ${sectionShort} ${posLabel(a.slotId)}`, route: `/timetable/adjustments?date=${a.date}` } });
  tellSubstitute(a);
  if (partner?.teacherId && partner.teacherId !== a.originalTeacherId) emitNotification("timetable-changed", { id: `${a.id}-b`, to: { teacherIds: [partner.teacherId] }, data: { when: formatDate(a.date), change: "Periods swapped" } });
  if (a.type !== "substitution" && a.originalTeacherId) {
    const changes = { cancelled: "Lesson cancelled", "room-change": "Room changed", swap: "Periods swapped" } as Record<string, string>;
    emitNotification("timetable-changed", { id: a.id, to: { teacherIds: [a.originalTeacherId] }, data: { when: formatDate(a.date), change: changes[a.type] ?? "Lesson changed" } });
  }
  return a;
}

const ADJ_LABEL: Record<Adjustment["type"], string> = { substitution: "Substitution", swap: "Swap", "room-change": "Room change", cancelled: "Cancelled period", event: "Event", duty: "Exam duty" };

/** An adjustment decision in the audit log. */
function auditDecision(a: Adjustment, action: "approved" | "rejected") {
  const r = ref();
  const short = r.sectionBy.get(a.sectionId)?.short ?? a.sectionId;
  const p = `P${periodOf(a.date, a.slotId)?.number ?? "?"}`;
  auditService.record({ module: "timetable", area: "adjustments", action, item: `${ADJ_LABEL[a.type]} for Class ${short}, ${p} on ${formatDate(a.date)} ${action}`, record: { module: "timetable", type: "adjustment", id: a.id, label: `Class ${short} ${p}`, route: `/timetable/adjustments?date=${a.date}` } });
}

/** The teacher asked to cover a period hears about it. */
function tellSubstitute(a: Adjustment) {
  if (a.type !== "substitution" || !a.newTeacherId || a.date < db().today) return;
  const r = ref();
  const period = periodOf(a.date, a.slotId);
  const away = a.originalTeacherId ? r.teacherBy.get(a.originalTeacherId)?.name : undefined;
  emitNotification("substitution-assigned", {
    id: a.id,
    member: a.newTeacherId,
    to: { teacherIds: [a.newTeacherId] },
    data: { className: `Class ${r.sectionBy.get(a.sectionId)?.short ?? a.sectionId}`, when: `${formatDate(a.date)}${period ? `, Period ${period.number}` : ""}`, subject: r.subjectBy.get(a.subjectId)?.name ?? "", for: away ?? "" },
  });
}

/* ── Facts for other modules (sync) ───────────────────────────────────── */

/** Teacher module "Period" for a class slot (P{n} by order). */
function periodOf(date: string, slotId: string): Period | null {
  const slots = classSlots(scheduleFor(date));
  const i = slots.findIndex((x) => x.id === slotId);
  return i < 0 ? null : { number: i + 1, start: slots[i].start, end: slots[i].end };
}

function toSubstitution(a: Adjustment): Substitution | null {
  if (a.type !== "substitution") return null;
  const r = ref();
  const absent = a.originalTeacherId ? r.teacherBy.get(a.originalTeacherId) : undefined;
  const sub = a.newTeacherId ? r.teacherBy.get(a.newTeacherId) : undefined;
  const period = periodOf(a.date, a.slotId);
  if (!period) return null;
  const strip = (n?: string) => n?.replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "") ?? null;
  return {
    id: a.id,
    date: a.date,
    period,
    sectionId: a.sectionId,
    sectionShort: r.sectionBy.get(a.sectionId)?.short ?? a.sectionId,
    subjectId: a.subjectId,
    subjectName: r.subjectBy.get(a.subjectId)?.name ?? a.subjectId,
    absentTeacherId: a.originalTeacherId ?? "",
    absentTeacherName: strip(absent?.name) ?? "",
    absentPhotoUrl: absent?.photoUrl ?? null,
    substituteId: a.newTeacherId,
    substituteName: strip(sub?.name),
    substitutePhotoUrl: sub?.photoUrl ?? null,
    status: a.newTeacherId ? "notified" : "pending",
    leaveId: a.leaveId,
  };
}

/**
 * Synchronous reads for the Teacher, Attendance and Dashboard services.
 * (Callers wrap them in their own requests.)
 */
export function getTimetableFacts() {
  return {
    stamp: () => db().stamp,
    /** The published version, and whether unpublished changes are waiting. */
    status: () => ({ published: publishedVersion(), hasDraft: hasDraft() }),
    /** Weekly slots of every class/subject in the published timetable, by "sectionId|subjectId" (Teacher "assignments" view). */
    slotsByCell: (): Map<string, TeacherSlot[]> => {
      const out = new Map<string, TeacherSlot[]>();
      for (const l of publishedLessons()) {
        for (const subjectId of [l.subjectId, ...(l.parallel?.map((x) => x.subjectId) ?? [])]) {
          const k = `${l.sectionId}|${subjectId}`;
          const list = out.get(k) ?? [];
          list.push({ day: l.day, period: posOf(l.day, l.slotId) });
          out.set(k, list);
        }
      }
      return out;
    },
    /**
     * Minutes a date's first bell is later (+) or earlier (−) than that
     * weekday's usual first bell: winter timing, exam days. Attendance moves
     * its gate / late / absent cut-offs by this so they follow the day.
     */
    dayStartShift: (date: string): number => {
      const day = schoolDayOf(parseIsoDay(date));
      if (day === null || closedOn(date)) return 0;
      const first = (x: BellSchedule) => Math.min(...x.slots.map((y) => toMinutes(y.start)));
      const usual = scheduleForDay(db().schedules.map((x) => effectiveOn(x, date)), day);
      return usual ? first(scheduleFor(date)) - first(usual) : 0;
    },
    /** Class periods of a date (by its bell schedule). */
    periodsFor: (date: string): Period[] => classSlots(scheduleFor(date)).map((x, i) => ({ number: i + 1, start: x.start, end: x.end })),
    /** Default class periods of a weekday. */
    periodsOfDay: (day: SchoolDay): Period[] => slotsByDay()[day].map((x, i) => ({ number: i + 1, start: x.start, end: x.end })),
    /** The class period running at `at`, or null (breaks, before / after school). */
    periodAt: (at: Date): Period | null => {
      const slot = currentSlot(at);
      return slot?.type === "class" ? periodOf(isoDay(at), slot.id) : null;
    },
    /** What a teacher teaches at a date/period, today's adjustments applied. */
    teacherAt: (teacherId: string, date: string, period: number): { sectionId: string; subjectId: string; covering: boolean; duty?: string } | null => {
      const slotId = classSlots(scheduleFor(date))[period - 1]?.id;
      if (!slotId) return null;
      const adj = db().adjustments.filter((a) => a.date === date && a.slotId === slotId && a.status !== "rejected");
      const duty = adj.find((a) => a.newTeacherId === teacherId && a.type === "duty");
      if (duty) return { sectionId: "", subjectId: "", covering: false, duty: duty.reason };
      const cover = adj.find((a) => a.newTeacherId === teacherId && a.type === "substitution");
      if (cover) return { sectionId: cover.sectionId, subjectId: cover.subjectId, covering: true };
      const own = lessonsOnDate(date, publishedLessons()).find((x) => x.slot.id === slotId && teaches(x.lesson, teacherId) && !x.event);
      if (!own) return null;
      const replaced = adj.find((a) => a.sectionId === own.lesson.sectionId && (a.type === "cancelled" || (a.type === "substitution" && a.originalTeacherId === teacherId)));
      return replaced ? null : { sectionId: own.lesson.sectionId, subjectId: own.lesson.subjectId, covering: false };
    },
    /**
     * A teacher's periods on a date (that date's bell, adjustments applied):
     * their own lesson, who replaced it (leave / cancelled) and what they cover.
     */
    teacherDay: (teacherId: string, date: string) => {
      const r = ref();
      const on = lessonsOnDate(date, publishedLessons());
      const adj = db().adjustments.filter((a) => a.date === date && a.status !== "rejected");
      return classSlots(scheduleFor(date)).map((slot, i) => {
        const period: Period = { number: i + 1, start: slot.start, end: slot.end };
        const hit = on.find((x) => x.slot.id === slot.id && teaches(x.lesson, teacherId));
        const own = hit && !hit.event ? { sectionId: hit.lesson.sectionId, subjectId: hit.lesson.subjectId } : null;
        const replaced = own ? adj.find((a) => a.slotId === slot.id && a.sectionId === own.sectionId && (a.type === "cancelled" || (a.type === "substitution" && a.originalTeacherId === teacherId))) : undefined;
        const cover = adj.find((a) => a.slotId === slot.id && a.type === "substitution" && a.newTeacherId === teacherId);
        const duty = adj.find((a) => a.slotId === slot.id && a.type === "duty" && a.newTeacherId === teacherId);
        const coverName = replaced?.type === "substitution" && replaced.newTeacherId ? (r.teacherBy.get(replaced.newTeacherId)?.name ?? null) : null;
        return {
          period,
          own,
          /** The adjustment that took the teacher's own lesson (substitute or cancelled). */
          replaced: replaced ? { type: replaced.type, by: coverName?.replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "") ?? null } : null,
          covering: cover ? { sectionId: cover.sectionId, subjectId: cover.subjectId } : null,
          event: hit?.event ? { name: hit.event.reason } : null,
          /** Exam invigilation ("Invigilation · Room 204"). */
          duty: duty ? duty.reason : null,
        };
      });
    },
    /** A teacher's regular week: (day, period) → class/subject. */
    weekOf: (teacherId: string) =>
      publishedLessons()
        .filter((l) => teaches(l, teacherId))
        .map((l) => ({ day: l.day, period: posOf(l.day, l.slotId), sectionId: l.sectionId, subjectId: l.subjectId, roomId: l.roomId })),
    substitutions: (date?: string): Substitution[] =>
      db()
        .adjustments.filter((a) => (!date || a.date === date) && a.status !== "rejected")
        .map(toSubstitution)
        .filter((x): x is Substitution => Boolean(x))
        .sort((a, b) => a.date.localeCompare(b.date) || a.period.number - b.period.number),
    /** Preview of the substitute plan for a leave (nothing is saved). */
    planLeave: (leave: { teacherId: string; from: string; to: string }): SubstitutePlanItem[] => {
      const r = ref();
      const out: SubstitutePlanItem[] = [];
      const start = leave.from > db().today ? leave.from : db().today;
      const covering = new Map<string, Set<string>>();
      for (let d = parseIsoDay(start); isoDay(d) <= leave.to; d = shift(d, { days: 1 })) {
        const date = isoDay(d);
        const day = schoolDayOf(d);
        if (day === null) continue;
        const st = substituteState(date);
        st.absent.add(leave.teacherId);
        for (const [k, v] of covering) if (k.startsWith(`${date}|`)) st.covering.set(k.split("|")[1], v);
        for (const { lesson, slot } of lessonsOnDate(date, publishedLessons()).filter((x) => teaches(x.lesson, leave.teacherId) && !x.event).map((x) => ({ ...x, lesson: asTaughtBy(x.lesson, leave.teacherId) })).sort((a, b) => a.slot.order - b.slot.order)) {
          const best = findSubstitutes({ day, slotId: lesson.slotId, sectionId: lesson.sectionId, subjectId: lesson.subjectId }, ctx(), st, 1)[0];
          if (best) {
            const k = `${date}|${best.teacherId}`;
            const set = covering.get(k) ?? new Set<string>();
            set.add(lesson.slotId);
            covering.set(k, set);
            st.covering.set(best.teacherId, set);
          }
          const t = best ? r.teacherBy.get(best.teacherId) : undefined;
          out.push({
            date,
            period: { number: posOf(day, lesson.slotId), start: slot.start, end: slot.end },
            sectionId: lesson.sectionId,
            sectionShort: r.sectionBy.get(lesson.sectionId)?.short ?? lesson.sectionId,
            subjectId: lesson.subjectId,
            subjectName: r.subjectBy.get(lesson.subjectId)?.name ?? lesson.subjectId,
            substituteId: t?.id ?? null,
            substituteName: t?.name.replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "") ?? null,
            substitutePhotoUrl: t?.photoUrl ?? null,
            reason: best?.reason ?? "Nobody free this period",
          });
        }
      }
      return out;
    },
    /** The best free teacher for an open substitution (adjustment id), or null. */
    bestSubstitute: (adjustmentId: string): string | null => {
      const a = db().adjustments.find((x) => x.id === adjustmentId);
      return a ? (substituteChoices(a.date, a.slotId, a.sectionId, a.subjectId, a.id)[0]?.teacher.id ?? null) : null;
    },
    /** Approved leave → adjustments (one store with the Adjustments page). */
    applyLeave: (leave: { id: string; teacherId: string; from: string; to: string }) => applyLeave(leave),
    /** Assign (or auto-pick) a substitute for an open substitution. */
    assignSubstitute: (adjustmentId: string, teacherId?: string, opts: { notify?: boolean; reason?: string } = {}): Substitution => {
      const a = requireAdjustment(adjustmentId);
      const pick = teacherId ?? substituteChoices(a.date, a.slotId, a.sectionId, a.subjectId, a.id)[0]?.teacher.id;
      if (!pick) throw new ServiceError("Nobody is free in this period.");
      Object.assign(a, { newTeacherId: pick, status: "approved", source: a.source, reason: opts.reason?.trim() || "Assigned by the principal" });
      touch();
      const sub = toSubstitution(a);
      if (!sub) throw new ServiceError("Not a substitution.");
      if (opts.notify !== false) tellSubstitute(a);
      return sub;
    },
    /** A teacher left: their lessons become unassigned; adjustments they cover reopen. */
    teacherRemoved: (teacherId: string) => {
      const s = db();
      invalidateTimetableReference();
      for (const list of Object.values(s.lessons)) for (const l of list) {
        if (l.teacherId === teacherId) l.teacherId = null;
        for (const co of l.parallel ?? []) if (co.teacherId === teacherId) co.teacherId = null;
      }
      for (const a of s.adjustments) if (a.newTeacherId === teacherId && a.date >= s.today) Object.assign(a, { newTeacherId: null, status: "unassigned" });
      s.adjustments = s.adjustments.filter((a) => !(a.originalTeacherId === teacherId && a.date >= s.today && a.type === "substitution" && !a.newTeacherId));
      touch();
    },
    /** Teaching assignments changed: lessons of those class/subjects follow the new teacher. */
    assignmentsChanged: (cells: { sectionId: string; subjectId: string; teacherId: string | null }[]) => {
      const s = db();
      invalidateTimetableReference();
      const by = new Map(cells.map((c) => [`${c.sectionId}|${c.subjectId}`, c.teacherId]));
      for (const id of [publishedVersion()?.id, "draft"]) {
        if (!id) continue;
        for (const l of s.lessons[id] ?? []) {
          const k = `${l.sectionId}|${l.subjectId}`;
          if (by.has(k)) l.teacherId = by.get(k) ?? null;
          for (const co of l.parallel ?? []) {
            const ck = `${l.sectionId}|${co.subjectId}`;
            if (by.has(ck)) co.teacherId = by.get(ck) ?? null;
          }
        }
      }
      touch();
    },
    /** Exams changed (routine published, duties confirmed): re-read exam days and duties. */
    examsChanged: () => {
      syncExams(db());
      touch();
    },
    /** Staff list / leave changed in the Teacher module. */
    staffChanged: () => invalidateTimetableReference(),
  };
}

/**
 * Sections whose published lessons no longer match the curriculum (new section,
 * changed periods per week): they need regenerating.
 */
export function periodMismatches(): { sectionId: string; short: string; subject: string; placed: number; required: number }[] {
  const r = ref();
  const placed = new Map<string, number>();
  for (const l of publishedLessons()) placed.set(`${l.sectionId}|${l.subjectId}`, (placed.get(`${l.sectionId}|${l.subjectId}`) ?? 0) + 1);
  return r.input.assignments
    .map((a) => ({ sectionId: a.sectionId, short: r.sectionBy.get(a.sectionId)?.short ?? a.sectionId, subject: r.subjectBy.get(a.subjectId)?.name ?? a.subjectId, placed: placed.get(`${a.sectionId}|${a.subjectId}`) ?? 0, required: a.periodsPerWeek }))
    .filter((x) => x.placed !== x.required);
}

/** Class periods the bell schedules offer in a week. */
export const weeklySlots = () => SCHOOL_DAYS.reduce<number>((n, d) => n + slotsByDay()[d].length, 0);

/** The school's rooms (sections pick their home room from these). */
export const roomList = () => db().rooms.map((r) => ({ ...r }));

/** Lessons in the published timetable, by section. */
export const publishedLessonsOf = (sectionId: string) => publishedLessons().filter((l) => l.sectionId === sectionId).length;

/** Students of an optional block moved or the block changed: re-attach parallel subjects to lessons. */
export function refreshParallelLessons() {
  const r = ref();
  const alongside = new Map(r.input.assignments.map((a) => [`${a.sectionId}|${a.subjectId}`, a.alongside]));
  for (const id of [publishedVersion()?.id, "draft"]) {
    if (!id) continue;
    for (const l of db().lessons[id] ?? []) {
      const co = alongside.get(`${l.sectionId}|${l.subjectId}`);
      if (co) l.parallel = co.map((x) => ({ ...x }));
      else delete l.parallel;
    }
  }
  touch();
}

export type TimetableFacts = ReturnType<typeof getTimetableFacts>;

/* ── Facts for the AI service (mock) ──────────────────────────────────── */

/** Read-only timetable facts the mock AI turns into suggestions. Not for UI use. */
export function getTimetableAiFacts() {
  const s = db();
  const r = ref();
  const c = ctx();
  const published = publishedLessons();
  const working = hasDraft() ? ensureDraft() : published;
  return {
    rules: s.rules,
    ctx: c,
    ref: r,
    /** The draft when there is one, else the published lessons. */
    working,
    /** Id of a lesson in the draft (what moves act on). */
    draftId: (id: string) => id.replace(/^v\d+-/, "d-"),
    conflicts: (): Conflict[] => conflictsFor(hasDraft() ? "draft" : (publishedVersion()?.id ?? "")),
    fixes: (lesson: Lesson, limit = 3) => suggestFixes(lesson, c, working, limit),
    slotLabel: (day: SchoolDay, slotId: string) => `${DAY_LONG[day]} P${posOf(day, slotId)}`,
    lastSlotOf: (day: SchoolDay) => slotsByDay()[day].at(-1)?.id ?? null,
    position: (day: SchoolDay, slotId: string) => posOf(day, slotId),
    openAdjustments: (date: string) =>
      s.adjustments
        .filter((a) => a.date === date && a.status === "unassigned")
        .map((a) => ({ adjustment: adjustmentView(a), best: substituteChoices(a.date, a.slotId, a.sectionId, a.subjectId, a.id)[0] ?? null })),
    schedule: (id: string) => s.schedules.find((x) => x.id === id) ?? null,
  };
}

export type TimetableAiFacts = ReturnType<typeof getTimetableAiFacts>;

/* ── Generation input / apply ─────────────────────────────────────────── */

function generationInput(config: GenerationConfig) {
  return { config, ctx: ctx(), base: hasDraft() ? ensureDraft() : publishedLessons() };
}

function applyGenerated(lessons: Lesson[], config: GenerationConfig) {
  const s = db();
  s.lessons.draft = lessons.map((l, i) => ({ ...l, id: `d-g${i + 1}`, versionId: "draft" }));
  const scope = config.sectionIds.length ? config.sectionIds : ref().sections.map((x) => x.id);
  s.changes = s.changes.filter((c) => !scope.includes(c.sectionId));
  const pub = publishedLessons();
  for (const sectionId of scope) s.changes.push({ id: nextId("chg"), kind: "edit", label: "Generated automatically", at: new Date().toISOString(), sectionId, before: pub.filter((l) => l.sectionId === sectionId) });
  s.redo = [];
  s.lastConfig = config;
  touch();
  auditService.record({ module: "timetable", area: "versions", action: "generated", item: `Timetable generated for ${scope.length} ${scope.length === 1 ? "class" : "classes"} (draft)`, record: { module: "timetable", type: "timetable", id: "draft", label: "draft", route: "/timetable/class?mode=edit" } });
}

/* ── Public API ───────────────────────────────────────────────────────── */

const EMPTY_REF: TimetableReference = { subjects: [], sections: [], teachers: [], rooms: [] };

export const timetableService = scopedService({
  today: () => db().today,
  getReference: (): Promise<TimetableReference> =>
    mockRequest(() => {
      const r = ref();
      return { subjects: r.subjects, sections: r.sections, teachers: r.teachers, rooms: db().rooms };
    }, EMPTY_REF),
  getOverview: (date: string) => mockRequest(() => (publishedVersion() ? overview(date) : null), null),
  getHappeningNow: () => mockRequest(() => (publishedVersion() ? happeningNow() : null), null),
  /** A class's day as it really runs (holidays, the date's bells, substitutions). Callers scope the section. */
  getSectionDay: (sectionId: string, date: string) => mockRequest(() => sectionDay(sectionId, date), null),
  /** Sync version of getSectionDay (offline cache fills, tests). */
  sectionDay: (sectionId: string, date: string) => sectionDay(sectionId, date),
  /** Sections whose published week no longer matches the curriculum. */
  getPeriodMismatches: () => mockRequest(() => (publishedVersion() ? periodMismatches() : []), []),
  getClassTimetable: (classId: string, sectionId: string, mode: "view" | "edit" = "view") => mockRequest(() => (publishedVersion() ? classTimetable(classId, sectionId, mode) : null), null),
  getTeacherTimetable: (teacherId: string, weekOf: string) => mockRequest(() => (publishedVersion() ? teacherWeek(teacherId, weekOf) : null), null),
  getTeachersFreeBusy: (date: string) => mockRequest(() => freeBusy(date), { slots: [], rows: [] }),
  getMasterTimetable: ({ by, day }: { by: MasterTimetable["by"]; day: SchoolDay }) => mockRequest(() => (publishedVersion() ? master(by, day) : null), null),
  getMasterGrid: ({ by, date, source = "published" }: { by: MasterBy; date: string; source?: "published" | "draft" }) =>
    mockRequest(() => (publishedVersion() ? masterGrid(by, date, source) : null), null),
  getRoomUsage: (date: string) => mockRequest(() => roomUsage(date), []),
  getConflicts: (versionId?: string) => mockRequest(() => conflictsFor(versionId ?? publishedVersion()?.id ?? ""), []),
  /** Sync check while dragging (no delay). */
  checkMove: (lessonId: string, target: CellRef) => checkMove(lessonId, target),
  /** Sync check for a palette subject dropped on a free period. */
  checkAdd: (sectionId: string, subjectId: string, target: CellRef) => checkAdd(sectionId, subjectId, target),
  /** Sync: the draft's lookup context for client-side drag validation. */
  dragContext: () => ({ ctx: ctx(), lessons: ensureDraft() }),
  suggestFixes: (lessonId: string) => mockRequest(() => suggestFixes(draftLesson(lessonId), ctx(), ensureDraft()), []),

  moveLesson: (lessonId: string, target: CellRef) => mockRequest(() => moveLesson(lessonId, target), { check: { verdict: "ok" as const, reason: null } }),
  swapLessons: (a: string, b: string) => mockRequest(() => swapLessons(a, b), { check: { verdict: "ok" as const, reason: null } }),
  addLesson: (data: Parameters<typeof addLesson>[0]) => mockRequest(() => addLesson(data), null),
  removeLesson: (id: string) => mockRequest(() => removeLesson(id), undefined),
  editLesson: (id: string, patch: Parameters<typeof editLesson>[1]) => mockRequest(() => editLesson(id, patch), undefined),
  lockLesson: (id: string, locked: boolean) => mockRequest(() => lockLesson(id, locked), undefined),
  undoChange: (sectionId: string, changeId?: string) => mockRequest(() => undoChange(sectionId, changeId), undefined),
  redoChange: (sectionId: string) => mockRequest(() => redoChange(sectionId), undefined),
  canRedo: (sectionId: string) => db().redo.some((c) => c.sectionId === sectionId),
  /** Unpublished changes in the whole draft / classes they touch (sync, for the publish dialog). */
  draftChangeCount: () => db().changes.length,
  draftClassCount: () => new Set(db().changes.map((c) => c.sectionId)).size,
  getDraftChanges: (sectionId: string) => mockRequest(() => db().changes.filter((c) => c.sectionId === sectionId).map(({ id, label, kind, at }) => ({ id, label, kind, at })), []),
  discardDraft: (sectionId?: string) => mockRequest(() => discardDraft(sectionId), undefined),
  /** A draft copy of the published timetable to prepare changes in (keeps an existing draft). */
  copyAsDraft: () =>
    mockRequest(() => {
      assertCan("timetable.edit");
      ensureDraft();
      touch();
    }, undefined),
  publish: (input: PublishInput) => mockRequest(() => publish(input), null),
  getVersions: () => mockRequest(() => db().versions.map((v) => ({ ...v, restorable: Boolean(db().lessons[v.id]) && v.status !== "published" })), []),
  restoreVersion: (id: string) => mockRequest(() => restoreVersion(id), undefined),
  compareVersions: (a: string, b: string) => mockRequest(() => ({ a: metricsOf(a), b: metricsOf(b) }), null),

  getBellSchedules: () => mockRequest(() => db().schedules.map((x) => structuredClone(x)), []),
  /** What saving this version of a schedule would change (sync, for the confirm dialog). */
  bellImpact: (schedule: BellSchedule) => {
    const current = db().schedules.find((x) => x.id === schedule.id);
    const before = current ? (current.pending ? effectiveOn(current, current.pending.effectiveFrom) : current) : { ...schedule, slots: [] };
    return impactOfChange(before, schedule, publishedLessons());
  },
  /** The schedule a date runs on, or why it's closed (sync). */
  scheduleOnDate: (date: string): { closed: boolean; reason: string | null; scheduleId: string | null; source: SpecialDay["source"] | "weekday" | "seasonal" } => {
    const h = holidayOnDate(date);
    if (h) return { closed: true, reason: h.name, scheduleId: null, source: "holiday" };
    const res = resolveDate(date);
    if (res.closed) return { closed: true, reason: res.reason, scheduleId: null, source: "manual" };
    return { closed: false, reason: res.special?.reason ?? null, scheduleId: res.schedule.id, source: res.special ? (res.special.source ?? (res.special.eventId ? "event" : res.special.scheduleId === "bell-exam" ? "exam" : "manual")) : res.seasonal ? "seasonal" : "weekday" };
  },
  saveBellSchedule: (schedule: BellSchedule, opts: { effectiveFrom?: string; flag?: boolean } = {}) =>
    mockRequest(() => {
      const s = db();
      const i = s.schedules.findIndex((x) => x.id === schedule.id);
      const current = i >= 0 ? s.schedules[i] : null;
      const before = current ? (current.pending ? effectiveOn(current, current.pending.effectiveFrom) : current) : null;
      const impact = before ? impactOfChange(before, schedule, publishedLessons()) : null;
      const from = opts.effectiveFrom && opts.effectiveFrom > s.today ? opts.effectiveFrom : s.today;
      const clean: BellSchedule = { ...structuredClone(schedule), pending: undefined };
      // A weekday belongs to one (non-seasonal) schedule only.
      if (clean.type !== "seasonal") for (const other of s.schedules) if (other.id !== clean.id && other.type !== "seasonal") other.appliesToDays = other.appliesToDays.filter((d) => !clean.appliesToDays.includes(d));
      if (!current) s.schedules.push({ ...clean, effectiveFrom: from });
      else if (from > s.today) s.schedules[i] = { ...current, name: clean.name, type: clean.type, shift: clean.shift, pending: { slots: clean.slots, appliesToDays: clean.appliesToDays, dateRange: clean.dateRange, effectiveFrom: from } };
      else s.schedules[i] = { ...clean, effectiveFrom: from };
      const flagged = opts.flag !== false && impact ? [...new Set(publishedLessons().filter((l) => impact.removedSlots.some((x) => x.id === l.slotId) || impact.retimedSlots.some((x) => x.id === l.slotId)).map((l) => l.sectionId))] : [];
      s.review = [...new Set([...s.review, ...flagged])];
      auditService.record({
        module: "timetable",
        area: "bell-schedule",
        action: current ? "updated" : "created",
        item: `${clean.name} bell schedule ${current ? "changed" : "created"}${from > s.today ? `, from ${formatDate(from)}` : ""}`,
        record: { module: "timetable", type: "bell-schedule", id: clean.id, label: clean.name, route: `/timetable/bell-schedule?schedule=${clean.id}` },
      });
      if (impact?.changed) {
        const teacherIds = [...ref().teacherBy.keys()];
        if (teacherIds.length)
          toPeople(teacherIds, { source: "timetable", trigger: "Bell schedule changed", automationId: "auto-timetable", channels: ["app"], title: `${clean.name} times changed`, body: `New bell times${from > s.today ? ` from ${formatDate(from)}` : " from today"}. Open Timetable to see them.`, label: clean.name });
        s.notifications.unshift({ id: nextId("ntf"), at: new Date().toISOString(), audience: "teachers", channel: "app", message: `${clean.name}: bell times changed` });
      }
      touch();
      return { schedule: structuredClone(s.schedules.find((x) => x.id === clean.id) ?? clean), flagged: flagged.length, effectiveFrom: from };
    }, null),
  createBellSchedule: (name: string, type: BellSchedule["type"] = "custom", from: { kind: "template" | "duplicate" | "empty"; sourceId?: string } = { kind: "template" }) =>
    mockRequest(() => {
      const s = db();
      const src = from.kind === "duplicate" ? s.schedules.find((x) => x.id === from.sourceId) : DEFAULT_SCHEDULES.find((x) => x.type === (type === "seasonal" || type === "custom" ? "regular" : type)) ?? DEFAULT_SCHEDULES[0];
      const slots = from.kind === "empty" ? [{ id: "p1", name: "Period 1", start: "09:00", end: "09:45", type: "class" as const, order: 1 }] : (src?.slots ?? []).map((x) => ({ ...x }));
      const sched: BellSchedule = { id: nextId("bell"), name, type, appliesToDays: [], slots, status: "active", effectiveFrom: s.today };
      s.schedules.push(sched);
      auditService.record({ module: "timetable", area: "bell-schedule", action: "created", item: `${name} bell schedule created`, record: { module: "timetable", type: "bell-schedule", id: sched.id, label: name, route: `/timetable/bell-schedule?schedule=${sched.id}` } });
      touch();
      return structuredClone(sched);
    }, null),
  duplicateBellSchedule: (id: string) =>
    mockRequest(() => {
      const src = db().schedules.find((x) => x.id === id);
      if (!src) throw new ServiceError("Schedule not found.");
      const base = src.pending ? effectiveOn(src, src.pending.effectiveFrom) : src;
      const copy: BellSchedule = { ...structuredClone(base), id: nextId("bell"), name: `${src.name} (copy)`, type: src.type === "regular" ? "custom" : src.type, appliesToDays: [], status: "active", pending: undefined };
      db().schedules.push(copy);
      auditService.record({ module: "timetable", area: "bell-schedule", action: "created", item: `${copy.name} bell schedule created`, record: { module: "timetable", type: "bell-schedule", id: copy.id, label: copy.name, route: `/timetable/bell-schedule?schedule=${copy.id}` } });
      touch();
      return copy;
    }, null),
  /** Why a schedule can't be archived (null = it can). */
  bellInUse: (id: string): string | null => {
    const s = db();
    const sched = s.schedules.find((x) => x.id === id);
    if (!sched) return null;
    if (sched.type === "regular") return "The regular day is always in use.";
    if (sched.type !== "seasonal" && sched.appliesToDays.length) return "It runs on some weekdays. Move those days to another schedule first.";
    if (sched.type === "seasonal" && sched.dateRange && sched.dateRange.to >= s.today) return "Its season hasn't ended yet.";
    const upcoming = s.specialDays.filter((d) => d.scheduleId === id && d.date >= s.today).length;
    if (upcoming) return `${upcoming} upcoming special ${upcoming === 1 ? "day uses" : "days use"} it.`;
    return null;
  },
  archiveBellSchedule: (id: string) =>
    mockRequest(() => {
      const s = db();
      const sched = s.schedules.find((x) => x.id === id);
      if (!sched) throw new ServiceError("Schedule not found.");
      const why = timetableService.bellInUse(id);
      if (why) throw new ServiceError(`Can't archive ${sched.name}: ${why}`);
      sched.status = "archived";
      auditService.record({ module: "timetable", area: "bell-schedule", action: "archived", item: `${sched.name} bell schedule archived`, record: { module: "timetable", type: "bell-schedule", id, label: sched.name, route: "/timetable/bell-schedule" } });
      touch();
      return { ok: true };
    }, { ok: false }),
  restoreBellSchedule: (id: string) =>
    mockRequest(() => {
      const sched = db().schedules.find((x) => x.id === id);
      if (!sched) throw new ServiceError("Schedule not found.");
      sched.status = "active";
      touch();
      return { ok: true };
    }, { ok: false }),
  deleteBellSchedule: (id: string) => timetableService.archiveBellSchedule(id),
  /** How many lessons use a class slot (warn before deleting it). */
  lessonsUsingSlot: (slotId: string) => publishedLessons().filter((l) => l.slotId === slotId).length,
  getSpecialDays: (month: string) => mockRequest(() => db().specialDays.filter((d) => d.date.startsWith(month)).map((d) => ({ ...d })), []),
  setSpecialDay: (date: string, day: Omit<SpecialDay, "date"> | null) =>
    mockRequest(() => {
      const s = db();
      s.specialDays = s.specialDays.filter((d) => d.date !== date);
      if (day) s.specialDays.push({ source: "manual", ...day, date });
      auditService.record({ module: "timetable", area: "bell-schedule", action: day ? "updated" : "removed", item: day ? `${formatDate(date)}: ${day.scheduleId === "closed" ? "closed" : (s.schedules.find((x) => x.id === day.scheduleId)?.name ?? "special day")}${day.reason ? ` (${day.reason})` : ""}` : `${formatDate(date)}: back to the usual schedule`, record: { module: "timetable", type: "bell-schedule", id: date, label: formatDate(date), route: "/timetable/bell-schedule" } });
      // Changes for periods that no longer run that day go away.
      const { kept, dropped } = day?.scheduleId === "closed" ? { kept: s.adjustments.filter((a) => a.date !== date), dropped: s.adjustments.filter((a) => a.date === date).length } : applySpecialDay(date, scheduleFor(date), s.adjustments, day?.eventSlotIds ?? []);
      s.adjustments = kept;
      touch();
      return { ok: true, dropped };
    }, { ok: false, dropped: 0 }),

  getAdjustments: (date: string) => mockRequest(() => adjustmentsDay(date), null),
  getSubstituteChoices: (adjustmentId: string) =>
    mockRequest(() => {
      const a = requireAdjustment(adjustmentId);
      return substituteChoices(a.date, a.slotId, a.sectionId, a.subjectId, a.id);
    }, []),
  getSubstituteChoicesFor: (date: string, slotId: string, sectionId: string) =>
    mockRequest(() => {
      const lesson = lessonsOnDate(date, publishedLessons()).find((x) => x.lesson.sectionId === sectionId && x.slot.id === slotId)?.lesson;
      return lesson ? substituteChoices(date, slotId, sectionId, lesson.subjectId) : [];
    }, []),
  createAdjustment: (input: AdjustmentInput) => mockRequest(() => createAdjustment(input), null),
  /** Live check for the New Adjustment form (sync). */
  checkAdjustment: (input: AdjustmentInput) => checkAdjustment(input),
  /** The class's lessons on a date, by period (the New Adjustment form). */
  lessonsOfDay: (date: string, sectionId: string) => {
    const r = ref();
    return lessonsOnDate(date, publishedLessons())
      .filter((x) => x.lesson.sectionId === sectionId && !x.event)
      .sort((a, b) => a.slot.order - b.slot.order)
      .map((x) => ({ slotId: x.slot.id, subject: r.subjectBy.get(x.lesson.subjectId)?.name ?? x.lesson.subjectId, teacher: x.lesson.teacherId ? (r.teacherBy.get(x.lesson.teacherId)?.name ?? null) : null, roomId: x.lesson.roomId }));
  },
  assignAdjustment: (id: string, teacherId: string, opts?: { notify?: boolean; reason?: string }) => mockRequest(() => getTimetableFacts().assignSubstitute(id, teacherId, opts), null),
  /** Periods, free periods, classes and cover for one teacher's week. */
  getTeacherStats: (teacherId: string, weekOf: string) =>
    mockRequest((): TeacherStats | null => {
      if (!publishedVersion()) return null;
      const { periodsPerWeek, limit, freePeriods, classes, substitutionsThisWeek, workloadByDay } = teacherWeek(teacherId, weekOf);
      return { periodsPerWeek, limit, freePeriods, classes, substitutionsThisWeek, workloadByDay };
    }, null),
  /** Messages the teacher their timetable (in-app). */
  sendTeacherTimetable: (teacherId: string) =>
    mockRequest(() => {
      const t = ref().teacherBy.get(teacherId);
      if (!t) throw new ServiceError("Teacher not found.");
      toPeople([teacherId], { source: "timetable", trigger: "Timetable shared", automationId: "auto-timetable", channels: ["app"], title: "Your timetable", body: "The office shared your weekly timetable. Open Timetable to see it.", label: t.name });
      db().notifications.unshift({ id: nextId("ntf"), at: new Date().toISOString(), audience: "teachers", channel: "app", message: `${t.name}: weekly timetable shared` });
      touch();
      return { ok: true };
    }, { ok: false }),
  approveAdjustment: (id: string) =>
    mockRequest(() => {
      const a = requireAdjustment(id);
      a.status = "approved";
      touch();
      auditDecision(a, "approved");
      return { ...a };
    }, null),
  rejectAdjustment: (id: string) =>
    mockRequest(() => {
      const a = requireAdjustment(id);
      a.status = "rejected";
      touch();
      auditDecision(a, "rejected");
      return { ...a };
    }, null),
  /** Undo a change: the usual lesson runs again. */
  removeAdjustment: (id: string) =>
    mockRequest(() => {
      const s = db();
      const a = requireAdjustment(id);
      const r = ref();
      const short = r.sectionBy.get(a.sectionId)?.short ?? a.sectionId;
      const p = `P${periodOf(a.date, a.slotId)?.number ?? "?"}`;
      // A swap is two rows: undo both halves.
      const partner = a.type === "swap" ? s.adjustments.find((x) => x.id !== a.id && x.type === "swap" && x.date === a.date && x.sectionId === a.sectionId && x.reason.endsWith(p)) : undefined;
      s.adjustments = s.adjustments.filter((x) => x.id !== a.id && x.id !== partner?.id);
      touch();
      auditService.record({ module: "timetable", area: "adjustments", action: "removed", item: `${ADJ_LABEL[a.type]} for Class ${short}, ${p} on ${formatDate(a.date)} undone`, record: { module: "timetable", type: "adjustment", id: a.id, label: `Class ${short} ${p}`, route: `/timetable/adjustments?date=${a.date}` } });
      const told = [a.newTeacherId, a.originalTeacherId].filter((x, i, l): x is string => !!x && l.indexOf(x) === i);
      if (told.length) emitNotification("timetable-changed", { id: `${a.id}-undo`, to: { teacherIds: told }, data: { when: formatDate(a.date), change: "Change undone — usual lesson" } });
      return { ok: true };
    }, { ok: false }),
  /** Approve every change waiting on a date. */
  approveAllAdjustments: (date: string) =>
    mockRequest(() => {
      const waiting = liveAdjustments(date).filter((a) => a.status === "pending");
      for (const a of waiting) {
        a.status = "approved";
        auditDecision(a, "approved");
      }
      touch();
      return { approved: waiting.length };
    }, { approved: 0 }),
  /** Remind one teacher about a change. */
  remindAdjustment: (id: string) =>
    mockRequest(() => {
      const a = requireAdjustment(id);
      const teacherId = a.newTeacherId ?? a.originalTeacherId;
      const r = ref();
      const t = teacherId ? r.teacherBy.get(teacherId) : null;
      if (!t) throw new ServiceError("Nobody to remind yet.");
      const short = r.sectionBy.get(a.sectionId)?.short ?? "";
      toPeople([t.id], { source: "timetable", trigger: "Timetable changed", automationId: "auto-timetable", channels: ["app"], title: "Reminder: timetable change", body: `${ADJ_LABEL[a.type]} for Class ${short}, P${periodOf(a.date, a.slotId)?.number ?? "?"} on ${formatDate(a.date)}.`, label: t.name });
      db().notifications.unshift({ id: nextId("ntf"), at: new Date().toISOString(), audience: "teachers", channel: "app", message: `${t.name}: reminder` });
      touch();
      return { name: t.name };
    }, { name: "" }),
  notifyAdjustments: (date: string) =>
    mockRequest(() => {
      const s = db();
      const list = liveAdjustments(date).filter((a) => a.status !== "rejected");
      const r = ref();
      const out: TimetableNotification[] = list.flatMap((a) => {
        const who = a.newTeacherId ? r.teacherBy.get(a.newTeacherId)?.name : null;
        return [
          ...(who ? [{ id: nextId("ntf"), at: new Date().toISOString(), audience: "teachers" as const, channel: "app" as const, message: `${who}: ${r.sectionBy.get(a.sectionId)?.short} ${formatTime(scheduleFor(date).slots.find((x) => x.id === a.slotId)?.start ?? "")}` }] : []),
          { id: nextId("ntf"), at: new Date().toISOString(), audience: "students" as const, channel: "app" as const, message: `Class ${r.sectionBy.get(a.sectionId)?.short}: today's change` },
        ];
      });
      s.notifications.unshift(...out);
      const teacherIds = [...new Set(list.map((a) => a.newTeacherId).filter((x): x is string => !!x))];
      if (teacherIds.length) toPeople(teacherIds, { source: "timetable", trigger: "Timetable changed", automationId: "auto-timetable", channels: ["app"], title: "Substitution today", body: "You have a substitution period today. Check the timetable in the app.", label: "Substitute teachers" });
      touch();
      return { sent: out.length };
    }, { sent: 0 }),

  getRules: () => mockRequest(() => structuredClone(db().rules), null),
  saveRules: (rules: TimetableRules) =>
    mockRequest(() => {
      db().rules = structuredClone(rules);
      touch();
      auditService.record({ module: "timetable", area: "rules", action: "updated", item: "Timetable rules and limits", record: { module: "timetable", type: "rules", id: "rules", label: "Timetable Rules", route: "/settings/timetable" } });
      const errors = conflictsFor(publishedVersion()?.id ?? "").filter((c) => c.severity === "error");
      const warnings = conflictsFor(publishedVersion()?.id ?? "").filter((c) => c.severity === "warning");
      const first: Conflict | null = errors[0] ?? warnings[0] ?? null;
      return { errors: errors.length, warnings: warnings.length, first };
    }, { errors: 0, warnings: 0, first: null as Conflict | null }),
  resetRules: () =>
    mockRequest(() => {
      db().rules = structuredClone(DEFAULT_TIMETABLE_RULES);
      touch();
      auditService.record({ module: "timetable", area: "rules", action: "reset", item: "Timetable rules back to the defaults", record: { module: "timetable", type: "rules", id: "rules", label: "Timetable Rules", route: "/settings/timetable" } });
      return structuredClone(db().rules);
    }, null),
  getAvailability: (teacherId: string) => mockRequest(() => db().availability.filter((a) => a.teacherId === teacherId).map((a) => ({ ...a })), []),
  saveAvailability: (teacherId: string, cells: TeacherAvailability[]) =>
    mockRequest(() => {
      const s = db();
      s.availability = [...s.availability.filter((a) => a.teacherId !== teacherId), ...cells.filter((c) => c.state !== "available").map((c) => ({ ...c, teacherId }))];
      touch();
      const flagged = conflictsFor(publishedVersion()?.id ?? "").filter((c) => c.type === "unavailable" && c.teacherId === teacherId);
      return { conflicts: flagged.length };
    }, { conflicts: 0 }),
  getRooms: () => mockRequest(() => db().rooms.map((r) => ({ ...r })), []),
  saveRoom: (room: Room) =>
    mockRequest(() => {
      const s = db();
      const i = s.rooms.findIndex((x) => x.id === room.id);
      if (!room.name.trim()) throw new ServiceError("Give the room a name.");
      if (s.rooms.some((x) => x.id !== room.id && x.name.trim().toLowerCase() === room.name.trim().toLowerCase())) throw new ServiceError(`There is already a room called ${room.name.trim()}.`);
      if (i >= 0) s.rooms[i] = { ...room, name: room.name.trim() };
      else s.rooms.push({ ...room, name: room.name.trim(), id: nextId("room"), schoolId: currentSchoolId() });
      refCache = null;
      touch();
      auditService.record({ module: "timetable", area: "rooms", action: i >= 0 ? "updated" : "created", item: room.name.trim(), record: { module: "timetable", type: "room", id: room.id || room.name, label: room.name.trim(), route: "/settings/timetable/rooms" } });
      return { ok: true };
    }, { ok: false }),
  /** Remove a room nobody's lessons use. */
  deleteRoom: (id: string) =>
    mockRequest(() => {
      const s = db();
      const room = s.rooms.find((x) => x.id === id);
      if (!room) throw new ServiceError("Room not found.");
      const used = publishedLessons().filter((l) => l.roomId === id).length;
      if (used) throw new ServiceError(`${room.name} is used by ${used} ${used === 1 ? "lesson" : "lessons"}. Move them to another room first.`);
      s.rooms = s.rooms.filter((x) => x.id !== id);
      refCache = null;
      touch();
      auditService.record({ module: "timetable", area: "rooms", action: "removed", item: room.name, record: { module: "timetable", type: "room", id, label: room.name, route: "/settings/timetable/rooms" } });
      return { ok: true };
    }, { ok: false }),
  /** Lessons per room in the published timetable (Rules › Rooms). */
  roomLoad: () => {
    const out: Record<string, number> = {};
    for (const l of publishedLessons()) if (l.roomId) out[l.roomId] = (out[l.roomId] ?? 0) + 1;
    return out;
  },
  getNotifications: () => mockRequest(() => db().notifications.slice(0, 50), []),

  getGenerationInput: (config: GenerationConfig) => generationInput(config),
  getLastConfig: () => mockRequest(() => db().lastConfig, null),
  getMetrics: (versionId?: string) => mockRequest(() => metricsOf(versionId ?? publishedVersion()?.id ?? ""), null),
  applyGenerated: (lessons: Lesson[], config: GenerationConfig) => mockRequest(() => applyGenerated(lessons, config), undefined),
});

export type TimetableService = typeof timetableService;

/** Backup and restore (Settings › Data & Backup). */
export const timetableSnapshot = {
  read: () => db(),
  write(data: unknown) {
    store = data as Store;
    refCache = null;
    ctxCache = null;
    slotsCache = null;
    calendarSeen = -1;
    conflictsCache.clear();
    touch();
  },
};
