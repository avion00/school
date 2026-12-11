/**
 * Seeded mock data for the Timetable module, built on the Teacher seed
 * (same teachers, sections, subjects and teaching assignments).
 * Deterministic; dates are relative to today.
 *
 * The published v12 is produced by the real generator (lib/scheduler), so it
 * starts with zero hard conflicts. Only services/timetableService.ts imports
 * this file.
 */
import { generateTimetable } from "@/lib/scheduler/generate";
import { findSubstitutes } from "@/lib/scheduler/substitutes";
import { validateMove, validateSwap } from "@/lib/scheduler/conflicts";
import { indexLessons, teachersOf, type SchedAssignment } from "@/lib/scheduler/context";
import { isoDay, shift } from "@/lib/dates";
import { DEFAULT_SCHEDULES, WINTER_SCHEDULE, winterRange } from "@/lib/timetable/bellDefaults";
import { academicSeed } from "@/mocks/academics";
import { buildContext, mergeParallel, type ContextSection, type ContextSubject, type ContextTeacher } from "@/lib/timetable/buildContext";
import { DEFAULT_PREFERENCES, DEFAULT_TIMETABLE_RULES } from "@/lib/timetable/rulesDefaults";
import { DAY_LONG, SCHOOL_DAYS, schoolDayOf } from "@/lib/timetable/week";
import { stampTenant } from "@/lib/tenancy/guard";
import { seedProfile } from "@/mocks/schools";
import { rngFor } from "@/mocks/students";
import type {
  Adjustment,
  BellSchedule,
  DraftChange,
  Lesson,
  Room,
  SpecialDay,
  TeacherAvailability,
  TimetableNotification,
  TimetableRules,
  TimetableVersion,
} from "@/types/timetable";

export interface TimetableSeedInput {
  now: Date;
  teachers: (ContextTeacher & { partTime: boolean })[];
  sections: (ContextSection & { short: string })[];
  subjects: ContextSubject[];
  assignments: SchedAssignment[];
  /** Approved teacher leave (for today's substitutions). */
  approvedLeaves: { id: string; teacherId: string; from: string; to: string }[];
}

export interface TimetableSeed {
  schedules: BellSchedule[];
  rooms: Room[];
  availability: TeacherAvailability[];
  rules: TimetableRules;
  versions: TimetableVersion[];
  /** versionId → lessons. "draft" holds the working copy. */
  lessons: Record<string, Lesson[]>;
  /** Unpublished changes; `before` is the class's draft lessons just before the change (for undo). */
  draftChanges: (DraftChange & { sectionId: string; before: Lesson[] })[];
  specialDays: SpecialDay[];
  adjustments: Adjustment[];
  notifications: TimetableNotification[];
  term: string;
}

/* ── Rooms ────────────────────────────────────────────────────────────── */

/** The school's rooms (also the Exams module's exam rooms). */
export function buildRooms(sections: Pick<TimetableSeedInput["sections"][number], "id" | "grade">[]): Room[] {
  const home: Room[] = sections.map((s) => ({
    id: `room-${s.id}`,
    name: `R-${s.grade <= 5 ? 1 : 2}${String(((s.grade - 1) % 5) * 3 + "ABC".indexOf(s.id.slice(-1)) + 1).padStart(2, "0")}`,
    type: "classroom",
    capacity: 40,
    features: ["Projector"],
    requiredFor: [],
    homeSectionId: s.id,
  }));
  const shared: Room[] = [
    { id: "room-lab1", name: "Lab 1", type: "lab", capacity: 30, features: ["Gas", "Sinks"], requiredFor: ["science"] },
    { id: "room-lab2", name: "Lab 2", type: "lab", capacity: 28, features: ["Sinks"], requiredFor: ["science"] },
    { id: "room-comp1", name: "Computer Lab", type: "computer-lab", capacity: 25, features: ["25 PCs"], requiredFor: ["computer"] },
    { id: "room-comp2", name: "Computer Lab 2", type: "computer-lab", capacity: 25, features: ["25 PCs"], requiredFor: ["computer"] },
    { id: "room-hall", name: "Hall", type: "hall", capacity: 200, features: ["Stage", "PA"], requiredFor: ["events"] },
    { id: "room-ground", name: "Ground", type: "ground", capacity: 300, features: [], requiredFor: ["hpe"] },
    { id: "room-library", name: "Library", type: "library", capacity: 40, features: [], requiredFor: [] },
    { id: "room-301", name: "R-301", type: "classroom", capacity: 40, features: [], requiredFor: [] },
    { id: "room-302", name: "R-302", type: "classroom", capacity: 40, features: [], requiredFor: [] },
    { id: "room-303", name: "R-303", type: "classroom", capacity: 35, features: [], requiredFor: [] },
  ];
  return [...home, ...shared];
}

/* ── Availability ─────────────────────────────────────────────────────── */

function buildAvailability(teachers: TimetableSeedInput["teachers"]): TeacherAvailability[] {
  const out: TeacherAvailability[] = [];
  const slots = ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"];
  for (const t of teachers) {
    const rand = rngFor(`avail:${t.id}`);
    if (t.partTime) {
      // Part-time: Sunday to Wednesday only.
      for (const day of [4, 5] as const) for (const slotId of slots) out.push({ teacherId: t.id, day, slotId, state: "unavailable" });
    } else if (rand() < 0.15) {
      out.push({ teacherId: t.id, day: Math.floor(rand() * 6) as TeacherAvailability["day"], slotId: slots[5 + Math.floor(rand() * 3)], state: "unavailable" });
    }
    // A few preferred morning slots.
    for (let i = 0; i < 3; i++) out.push({ teacherId: t.id, day: Math.floor(rand() * 6) as TeacherAvailability["day"], slotId: slots[Math.floor(rand() * 4)], state: "preferred" });
  }
  // Keep one cell per (teacher, day, slot): unavailable beats preferred.
  const seen = new Map<string, TeacherAvailability>();
  for (const a of out) {
    const k = `${a.teacherId}|${a.day}|${a.slotId}`;
    const prev = seen.get(k);
    if (!prev || a.state === "unavailable") seen.set(k, a);
  }
  return [...seen.values()];
}

/* ── Special days ─────────────────────────────────────────────────────── */

/** Exam days come from the exam store and event days from the communication calendar, so the seed has none. */
function buildSpecialDays(today: Date): SpecialDay[] {
  void today;
  return [];
}

/* ── Seed ─────────────────────────────────────────────────────────────── */

export function createTimetableSeed(input: TimetableSeedInput): TimetableSeed {
  const { now } = input;
  const today = isoDay(now);
  const schedules = [...DEFAULT_SCHEDULES.map((s) => structuredClone(s)), { ...structuredClone(WINTER_SCHEDULE), dateRange: winterRange(now) }];
  const rules = structuredClone(DEFAULT_TIMETABLE_RULES);
  const rooms = buildRooms(input.sections);
  const school = seedProfile();
  stampTenant(rooms, school.schoolId);
  if (school.empty) {
    const created: TimetableVersion = { id: "v1", number: 1, status: "published", createdAt: now.toISOString(), createdBy: school.principal.name, publishedAt: now.toISOString(), note: "Empty timetable" };
    return { schedules, rooms, availability: [], rules, versions: [created], lessons: { v1: [], draft: [] }, draftChanges: [], specialDays: [], adjustments: [], notifications: [], term: "Term 2 · 2025–26" };
  }
  const availability = buildAvailability(input.teachers);
  const assignments = mergeParallel(input.assignments, academicSeed().groups);
  const ctx = buildContext({ schedules, rules, rooms, availability, teachers: input.teachers, sections: input.sections, subjects: input.subjects, assignments });
  const gen = (seed: number, versionId: string) =>
    generateTimetable({ sectionIds: [], keepLocked: true, scheduleId: "bell-regular", days: SCHOOL_DAYS, preferences: DEFAULT_PREFERENCES, timeBudgetMs: 0, seed }, ctx, []).lessons.map((l, i) => ({ ...l, id: `${versionId}-${i + 1}`, versionId }));

  const v12 = gen(12, "v12");
  const v11 = gen(11, "v11");
  const ago = (days: number) => shift(now, { days: -days }).toISOString();
  const versions: TimetableVersion[] = [
    { id: "v12", number: 12, status: "published", createdAt: ago(3), createdBy: school.principal.name, publishedAt: ago(2), note: "Rebalanced Grade 9–10 science labs" },
    { id: "v11", number: 11, status: "archived", createdAt: ago(30), createdBy: school.principal.name, publishedAt: ago(29), note: "New teachers for Computer" },
    { id: "v10", number: 10, status: "archived", createdAt: ago(62), createdBy: school.pinned ? "Rita Thapa" : school.schoolAdmin.name, publishedAt: ago(60), note: "Term 2 start" },
  ];

  // Class 8A draft: two unpublished changes (a move and a swap), both valid.
  const draft = v12.map((l) => ({ ...l, id: l.id.replace("v12-", "d-"), versionId: "draft" }));
  const draftChanges: TimetableSeed["draftChanges"] = [];
  const idx = indexLessons(draft);
  const mine = draft.filter((l) => l.sectionId === "c8-A");
  const snapshot = () => mine.map((l) => ({ ...l }));
  const freeCells = SCHOOL_DAYS.flatMap((day) => (ctx.slotsByDay[day] ?? []).map((slotId) => ({ day, slotId }))).filter((c) => !mine.some((l) => l.day === c.day && l.slotId === c.slotId));
  const math = mine.filter((l) => l.subjectId === "math" && !l.isDouble);
  for (const m of math) {
    const target = freeCells.find((c) => c.day === m.day && validateMove(m, c, ctx, idx).verdict === "ok") ?? freeCells.find((c) => validateMove(m, c, ctx, idx).verdict === "ok");
    if (!target) continue;
    const from = { day: m.day, slotId: m.slotId };
    const pos = (slotId: string, day: Lesson["day"]) => (ctx.slotsByDay[day]?.indexOf(slotId) ?? 0) + 1;
    draftChanges.push({ id: "chg-1", kind: "move", label: `Moved Math P${pos(from.slotId, from.day)} → P${pos(target.slotId, target.day)} on ${DAY_LONG[target.day].slice(0, 3)}`, at: ago(0.05), sectionId: "c8-A", before: snapshot() });
    Object.assign(m, target);
    break;
  }
  const idx2 = indexLessons(draft);
  outer: for (const day of SCHOOL_DAYS) {
    const eng = mine.find((l) => l.day === day && l.subjectId === "english" && !l.isDouble);
    const nep = mine.find((l) => l.day === day && l.subjectId === "nepali" && !l.isDouble);
    if (eng && nep && validateSwap(eng, nep, ctx, idx2).verdict === "ok") {
      draftChanges.push({ id: "chg-2", kind: "swap", label: `Swapped English ↔ Nepali on ${DAY_LONG[day].slice(0, 3)}`, at: ago(0.02), sectionId: "c8-A", before: snapshot() });
      const a = { day: eng.day, slotId: eng.slotId };
      Object.assign(eng, { day: nep.day, slotId: nep.slotId });
      Object.assign(nep, a);
      break outer;
    }
  }

  // Today's adjustments: approved leave → substitutes; plus a swap, a room change and a cancelled period.
  const adjustments: Adjustment[] = [];
  const day = schoolDayOf(now);
  let seq = 1;
  const mk = (a: Omit<Adjustment, "id" | "createdAt" | "date">): Adjustment => ({ ...a, id: `adj-${seq++}`, date: today, createdAt: shift(now, { hours: -2 }).toISOString() });
  if (day !== null) {
    const absent = new Set(input.approvedLeaves.filter((l) => l.from <= today && today <= l.to).map((l) => l.teacherId));
    const covering = new Map<string, Set<string>>();
    for (const leave of input.approvedLeaves.filter((l) => l.from <= today && today <= l.to)) {
      const theirs = v12.filter((x) => x.day === day && teachersOf(x).includes(leave.teacherId)).map((x) => ({ ...x, subjectId: x.parallel?.find((c) => c.teacherId === leave.teacherId)?.subjectId ?? x.subjectId }));
      for (const l of theirs.sort((a, b) => a.slotId.localeCompare(b.slotId))) {
        const best = findSubstitutes({ day, slotId: l.slotId, sectionId: l.sectionId, subjectId: l.subjectId }, ctx, { lessons: v12, absent, covering })[0];
        if (best) {
          const set = covering.get(best.teacherId) ?? new Set<string>();
          set.add(l.slotId);
          covering.set(best.teacherId, set);
        }
        adjustments.push(mk({ slotId: l.slotId, sectionId: l.sectionId, subjectId: l.subjectId, type: "substitution", originalTeacherId: leave.teacherId, newTeacherId: best?.teacherId ?? null, roomId: null, source: "auto", status: best ? "auto" : "unassigned", reason: best?.reason ?? "Nobody free this period", leaveId: leave.id }));
      }
    }
    // Leave one open for the "Suggest" demo.
    const open = adjustments.filter((a) => a.type === "substitution").at(-1);
    if (open) Object.assign(open, { newTeacherId: null, status: "unassigned", reason: "Nobody free yet" });

    const rand = rngFor(`adj:${today}`);
    const todays = v12.filter((l) => l.day === day && !absent.has(l.teacherId ?? ""));
    const pickLesson = (pred: (l: Lesson) => boolean) => todays.filter(pred)[Math.floor(rand() * Math.max(1, todays.filter(pred).length))];
    const computer = pickLesson((l) => l.subjectId === "computer" && !l.roomId?.startsWith("room-comp"));
    if (computer) adjustments.push(mk({ slotId: computer.slotId, sectionId: computer.sectionId, subjectId: computer.subjectId, type: "room-change", originalTeacherId: computer.teacherId, newTeacherId: computer.teacherId, roomId: "room-library", source: "manual", status: "pending", reason: "Projector repair in the home room", leaveId: null }));
    // A deliberate clash for the Master view: a class moved into a lab another class is using then.
    const inLab = todays.find((l) => l.roomId?.startsWith("room-lab") && !adjustments.some((a) => a.sectionId === l.sectionId && a.slotId === l.slotId));
    const intruder = inLab && todays.find((l) => l.slotId === inLab.slotId && l.sectionId !== inLab.sectionId && !l.roomId?.startsWith("room-lab") && !adjustments.some((a) => a.sectionId === l.sectionId && a.slotId === l.slotId));
    if (inLab && intruder) adjustments.push(mk({ slotId: intruder.slotId, sectionId: intruder.sectionId, subjectId: intruder.subjectId, type: "room-change", originalTeacherId: intruder.teacherId, newTeacherId: intruder.teacherId, roomId: inLab.roomId, source: "manual", status: "approved", reason: "Moved for a demonstration", leaveId: null }));
    const cancelled = pickLesson((l) => l.subjectId === "hpe");
    if (cancelled) adjustments.push(mk({ slotId: cancelled.slotId, sectionId: cancelled.sectionId, subjectId: cancelled.subjectId, type: "cancelled", originalTeacherId: cancelled.teacherId, newTeacherId: null, roomId: null, source: "manual", status: "approved", reason: "Ground being prepared for Sports Day", leaveId: null }));
  }

  const notifications: TimetableNotification[] = Array.from({ length: 18 }, (_, i) => ({
    id: `ntf-${i + 1}`,
    at: shift(now, { minutes: -15 * (i + 1) }).toISOString(),
    audience: i % 3 === 0 ? "parents" : "teachers",
    channel: i % 2 ? "sms" : "app",
    message: i % 3 === 0 ? "Today's timetable changes for your child's class" : "You have a substitution today",
  }));

  for (const rows of [availability, versions, v12, v11, draft, adjustments, notifications]) stampTenant<object>(rows, school.schoolId);
  return {
    schedules,
    rooms,
    availability,
    rules,
    versions,
    lessons: { v12, v11, draft },
    draftChanges,
    specialDays: buildSpecialDays(now),
    adjustments,
    notifications,
    term: "Term 2 · 2025–26",
  };
}
