/**
 * Read-only academic facts joined with people (students, teachers, rooms).
 * Academics pages, reports and search read these; nothing here is stored twice.
 */
import { shortOf, academicData, activeClasses, activeSections, academicsToday, choiceOf, currentAcademicYearId, curriculumOf, groupsOf, operationalSections, SEED_YEAR_ID } from "@/services/academicsStore";
import { behindSections, progressData } from "@/services/syllabusStore";
import { getRosterFacts } from "@/services/attendanceService";
import { getStaffFacts } from "@/services/teacherService";
import { roomList, weeklySlots } from "@/services/timetableService";
import { validateAcademics } from "@/lib/academics/validate";
import { autoAssignHouses } from "@/lib/academics/houses";
import { currentSchoolId } from "@/lib/tenancy/context";
import { stampTenant } from "@/lib/tenancy/guard";
import { seedProfile } from "@/mocks/schools";
import type { AcademicClass, AcademicIssue, AcademicYearData, House, Section } from "@/types/academics";
import { siblingKeyOf } from "@/services/parentsStore";
import { volunteerSkills } from "@/services/parentGroups";

/* ── Houses: the demo's memberships and points, written once per store ── */

const seededHouses = new WeakSet<AcademicYearData>();
const dayBefore = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

/** [days ago, house, points, reason, event] */
const LEDGER: [number, number, number, string, string | null][] = [
  [96, 0, 40, "Won the inter-house quiz", null],
  [88, 1, 25, "Cleanest corridor of the month", null],
  [61, 2, 50, "First place, Deusi Bhailo programme", null],
  [47, 3, 35, "Best wall magazine", null],
  [30, 1, 40, "Science exhibition: best project", null],
  [9, 0, 20, "Football trials: first match won", "ev-football"],
  [7, 3, 30, "Football trials: group winners", "ev-football"],
  [4, 2, 25, "Sports Day march-past rehearsal", "ev-sports"],
  [3, 0, 15, "Sports Day registrations completed first", "ev-sports"],
  [2, 1, -10, "Late for assembly (house duty week)", null],
];

export function houseData(yearId = currentAcademicYearId()): AcademicYearData {
  const data = academicData(yearId);
  if (seededHouses.has(data)) return data;
  seededHouses.add(data);
  if (yearId !== SEED_YEAR_ID || !data.houses.length || data.members.length) return data;

  const roster = getRosterFacts().students();
  const classOf = new Map(data.sections.map((s) => [s.id, s.classId]));
  const assigned = autoAssignHouses(
    roster.map((s) => ({ id: s.id, classId: classOf.get(s.sectionId) ?? "", gender: s.gender, siblingKey: siblingKeyOf(s.id) })),
    data.houses.map((h) => h.id),
    3,
  );
  data.members = [...assigned].map(([studentId, houseId]) => ({ studentId, houseId, assignedBy: "auto" as const }));

  const teachers = getStaffFacts().timetableInput().teachers.filter((t) => t.active);
  const seniors = roster.filter((s) => classOf.get(s.sectionId) === "c10" || classOf.get(s.sectionId) === "c8");
  data.houses.forEach((h, i) => {
    const mine = seniors.filter((s) => assigned.get(s.id) === h.id).sort((a, b) => (classOf.get(b.sectionId) === "c10" ? 1 : 0) - (classOf.get(a.sectionId) === "c10" ? 1 : 0));
    h.houseMasterIds = teachers.filter((_, n) => n % data.houses.length === i).slice(0, 2).map((t) => t.id);
    h.captainIds = mine.slice(0, 1).map((s) => s.id);
    h.viceCaptainIds = mine.slice(1, 2).map((s) => s.id);
  });

  const today = academicsToday();
  const linkEvents = seedProfile().tag === "";
  data.points = LEDGER.map(([ago, house, points, reason, eventId], i) => ({
    id: `hp-${i + 1}`,
    houseId: data.houses[house % data.houses.length].id,
    points,
    reason,
    eventId: linkEvents ? eventId : null,
    awardedBy: seedProfile().principal.name,
    date: dayBefore(today, ago),
  }));
  stampTenant([...data.members, ...data.points], currentSchoolId());
  return data;
}

export function houseOf(studentId: string, yearId?: string): House | null {
  const data = houseData(yearId);
  const id = data.members.find((m) => m.studentId === studentId)?.houseId;
  return data.houses.find((h) => h.id === id) ?? null;
}

/** studentId → house, for lists. */
export function houseMap(yearId?: string): Map<string, House> {
  const data = houseData(yearId);
  const byId = new Map(data.houses.map((h) => [h.id, h]));
  return new Map(data.members.flatMap((m) => (byId.has(m.houseId) ? [[m.studentId, byId.get(m.houseId) as House] as const] : [])));
}

/** The optional subjects a student takes. */
export function optionalSubjectsOf(studentId: string, classId: string): { groupId: string; subjectId: string }[] {
  return groupsOf(classId).flatMap((g) => {
    const subjectId = choiceOf(studentId, g);
    return subjectId ? [{ groupId: g.id, subjectId }] : [];
  });
}

/* ── Sections and classes with their people ───────────────────────────── */

export interface SectionView extends Section {
  /** "8A" */
  short: string;
  /** "Class 8 · Section A" */
  title: string;
  className: string;
  level: number;
  dailyOps: boolean;
  streamName: string | null;
  students: number;
  boys: number;
  girls: number;
  classTeacher: { id: string; name: string; photoUrl: string | null } | null;
  roomName: string | null;
}

/** Enrolment is kept for the current year only; other years show structure with no head counts. */
export const isCurrentYear = (yearId?: string) => !yearId || yearId === currentAcademicYearId();

export function sectionViews(yearId?: string): SectionView[] {
  const data = academicData(yearId);
  const live = isCurrentYear(yearId);
  const roster = getRosterFacts();
  const staff = getStaffFacts();
  const rooms = new Map(roomList().map((r) => [r.id, r.name]));
  const classes = new Map(data.classes.filter((c) => c.status === "active").map((c) => [c.id, c]));
  return data.sections
    .filter((s) => s.status === "active" && classes.has(s.classId))
    .map((s) => {
      const cls = classes.get(s.classId) as AcademicClass;
      const list = live ? roster.rosterOf(s.id) : [];
      const stream = data.streams.find((x) => x.id === s.streamId) ?? null;
      return {
        ...s,
        short: shortOf(s),
        title: `${cls.name} · Section ${s.name}`,
        className: cls.name,
        level: cls.level,
        dailyOps: cls.dailyOps,
        streamName: stream?.name ?? null,
        students: list.length,
        boys: list.filter((x) => x.gender === "Male").length,
        girls: list.filter((x) => x.gender === "Female").length,
        classTeacher: live ? staff.classTeacherOf(s.id) : null,
        roomName: s.roomId ? (rooms.get(s.roomId) ?? s.roomId) : null,
      };
    })
    .sort((a, b) => a.level - b.level || a.order - b.order);
}

/* ── Setup checks ─────────────────────────────────────────────────────── */

export function academicIssues(): AcademicIssue[] {
  const data = progressData();
  const roster = getRosterFacts();
  const input = getStaffFacts().timetableInput();
  const rooms = new Map(roomList().map((r) => [r.id, r.name]));
  const operational = new Set(operationalSections().map((s) => s.id));
  const classes = activeClasses();
  const live = new Set(classes.map((c) => c.id));

  const missingChoices = data.groups
    .map((g) => ({
      groupId: g.id,
      count: activeSections()
        .filter((s) => s.classId === g.classId && (!g.streamId || s.streamId === g.streamId))
        .flatMap((s) => roster.rosterOf(s.id))
        .filter((st) => !choiceOf(st.id, g)).length,
    }))
    .filter((x) => x.count > 0);

  const behind = behindSections().map((b) => ({ classId: b.classId, subjectId: b.subjectId, section: b.short }));

  return validateAcademics({
    classes,
    sections: sectionViews().map((s) => ({ ...s, classTeacherId: s.classTeacher?.id ?? null, operational: operational.has(s.id) })),
    subjects: data.subjects,
    curriculum: data.curriculum.filter((e) => live.has(e.classId)),
    groups: data.groups,
    chapters: data.chapters,
    assignments: input.assignments,
    slotsPerWeek: weeklySlots(),
    roomName: (id) => rooms.get(id) ?? id,
    missingChoices,
    behind,
  });
}

/** What the setup checklist and the dashboard read. */
export function academicsCompleteness() {
  const data = academicData();
  const sections = activeSections();
  const classes = activeClasses();
  const withCurriculum = classes.filter((c) => curriculumOf(c.id).length > 0);
  const core = operationalSections().filter((s) => s.cls.level >= 6);
  const syllabusClasses = [...new Set(core.map((s) => s.classId))];
  const planned = syllabusClasses.filter((id) => data.chapters.some((c) => c.classId === id && c.status === "active"));
  const incomplete = classes.filter((c) => !sections.some((s) => s.classId === c.id));
  return {
    classes: classes.length,
    sections: sections.length,
    classesWithoutSections: incomplete.length,
    subjects: data.subjects.filter((s) => s.status === "active").length,
    curriculum: { done: withCurriculum.length, total: classes.length },
    syllabus: { done: planned.length, total: syllabusClasses.length },
  };
}

/** Class, section, house, stream and optional-subject groups the audience picker offers. */
export function audienceGroups() {
  const d = academicData();
  const classes = activeClasses();
  const subject = (id: string) => d.subjects.find((s) => s.id === id)?.name ?? id;
  return {
    grades: classes.filter((c) => c.dailyOps).map((c) => c.level),
    sections: operationalSections().map((s) => ({ id: s.id, short: shortOf(s) })),
    houses: houseData().houses.map((h) => ({ id: h.id, name: `${h.name} House` })),
    streams: d.streams.flatMap((s) => {
      const cls = classes.find((c) => c.id === s.classId);
      return cls?.dailyOps ? [{ id: s.id, name: `${s.name} (${cls.name})` }] : [];
    }),
    optional: d.groups.flatMap((g) => {
      const cls = classes.find((c) => c.id === g.classId);
      return cls?.dailyOps ? g.subjectIds.map((subjectId) => ({ subjectId, grade: cls.level, name: `${subject(subjectId)} students` })) : [];
    }),
    volunteerSkills: volunteerSkills(),
  };
}
