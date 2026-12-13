/**
 * Seeded mock data for the Teacher module: 68 teachers across 7 departments,
 * 30 sections (Classes 1–10 × A–C), a clash-checked weekly timetable,
 * 5 weeks of attendance, leave, performance, feedback, syllabus progress
 * and change history. Deterministic (stable screenshots and tests); dates
 * are relative to `today`. Only services/teacherService.ts imports this file.
 */
import { isoDay, shift } from "@/lib/dates";
import { currentSchoolId } from "@/lib/tenancy/context";
import { stampTenant } from "@/lib/tenancy/guard";
import { levelOfClassId } from "@/lib/academics/levels";
import { academicSeed, CORE_SUBJECT_IDS } from "@/mocks/academics";
import { seedProfile } from "@/mocks/schools";
import { toMinutes } from "@/lib/attendance";
import { DEFAULT_MAX_PERIODS, DEPARTMENT_SUBJECTS, weekdayOf } from "@/lib/teachers";
import { REGULAR_SCHEDULE, STAFF_DAY_START } from "@/lib/timetable/bellDefaults";
import type {
  AttendanceStatus,
  ChangeLog,
  CheckInMethod,
  ClassAssignment,
  DepartmentId,
  EmploymentType,
  Feedback,
  Gender,
  LeaveAttachment,
  LeaveStatus,
  LeaveType,
  PerformanceScore,
  SectionRef,
  SubjectRef,
  Teacher,
  TeacherActivity,
  TeacherAttendance,
  TeacherDocument,
  Term,
} from "@/types/teacher";

/* ── Deterministic randomness ─────────────────────────────────────────── */

function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const rngFor = (key: string) => {
  const p = seedProfile();
  return mulberry32(hashSeed(p.pinned ? `teachers:${key}` : `${p.schoolId}:teachers:${key}`));
};
const pick = <T,>(rand: () => number, list: readonly T[]) => list[Math.floor(rand() * list.length)];
const between = (rand: () => number, min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const round1 = (n: number) => Math.round(n * 10) / 10;
const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/* ── Reference structure ──────────────────────────────────────────────── */

/** The core subjects (the matrix columns the seed assigns), from the academic seed. */
export const mockSubjects = (): SubjectRef[] => {
  const seed = academicSeed();
  return CORE_SUBJECT_IDS.map((id) => {
    const subject = seed.subjects.find((s) => s.id === id)!;
    const periods = seed.curriculum.find((e) => e.subjectId === id && levelOfClassId(e.classId) >= 1)?.periodsPerWeek ?? 4;
    return { id, name: subject.shortName, department: subject.departmentId as DepartmentId, periodsPerWeek: periods };
  });
};

/** The same core subjects for every school (for pure helpers and tests). */
export const MOCK_SUBJECTS: SubjectRef[] = mockSubjects();

const SECTION_LETTERS = ["A", "B", "C"] as const;

const sectionsBySchool = new Map<string, SectionRef[]>();

/** The current school's daily-operations sections, as the Teacher module sees them. */
export function mockSections(): SectionRef[] {
  const id = currentSchoolId();
  let list = sectionsBySchool.get(id);
  if (!list) {
    const school = seedProfile();
    const seed = academicSeed();
    const classes = new Map(seed.classes.filter((c) => c.dailyOps).map((c) => [c.id, c]));
    const sections = seed.sections.filter((s) => classes.has(s.classId));
    const each = Math.floor(school.students / Math.max(1, sections.length));
    list = sections.map((s) => {
      const level = classes.get(s.classId)!.level;
      const rand = rngFor(`section:${level}${s.name}`);
      return {
        id: s.id,
        className: `Class ${level}`,
        section: s.name,
        short: `${level}${s.name}`,
        label: `Class ${level}${s.name}`,
        classOrder: level,
        students: school.pinned ? between(rand, 22, 30) : each,
      };
    });
    stampTenant(list, id);
    sectionsBySchool.set(id, list);
  }
  return list;
}

/* ── People ───────────────────────────────────────────────────────────── */

interface Seed {
  first: string;
  last: string;
  gender: Gender;
  department: DepartmentId;
}

/** Named staff that appear in the designs; the rest are generated. */
const NAMED: Seed[] = [
  { first: "Shova", last: "Sharma", gender: "female", department: "mathematics" },
  { first: "Bikash", last: "Rai", gender: "male", department: "science" },
  { first: "Amit", last: "Verma", gender: "male", department: "english" },
  { first: "Neha", last: "Gupta", gender: "female", department: "social" },
  { first: "Sandeep", last: "Kumar", gender: "male", department: "computer" },
  { first: "Pooja", last: "Sharma", gender: "female", department: "nepali" },
  { first: "Rajesh", last: "Thapa", gender: "male", department: "mathematics" },
  { first: "Anjali", last: "Adhikari", gender: "female", department: "science" },
  { first: "Sita", last: "Gurung", gender: "female", department: "science" },
  { first: "Rita", last: "Sharma", gender: "female", department: "english" },
  { first: "Deepak", last: "KC", gender: "male", department: "nepali" },
  { first: "Mohan", last: "Thapa", gender: "male", department: "social" },
  { first: "Suman", last: "Adhikari", gender: "male", department: "science" },
  { first: "Anita", last: "Karki", gender: "female", department: "english" },
  { first: "Rajan", last: "Thapa", gender: "male", department: "computer" },
  { first: "Priya", last: "Sharma", gender: "female", department: "mathematics" },
  { first: "Rohan", last: "Thapa", gender: "male", department: "english" },
  { first: "Sujan", last: "Rai", gender: "male", department: "others" },
  { first: "Hari", last: "Karki", gender: "male", department: "social" },
  { first: "Sushma", last: "Karki", gender: "female", department: "others" },
];

/** Department head-count (68 in total). */
const DEPARTMENT_SIZE: Record<DepartmentId, number> = {
  science: 14,
  mathematics: 10,
  english: 9,
  nepali: 8,
  social: 7,
  computer: 5,
  others: 15,
};

/** Smaller schools: the departments for their head-count. */
const SMALL_DEPARTMENTS: Record<number, Record<DepartmentId, number>> = {
  24: { science: 5, mathematics: 4, english: 3, nepali: 3, social: 3, computer: 2, others: 4 },
  10: { science: 2, mathematics: 2, english: 2, nepali: 1, social: 1, computer: 1, others: 1 },
};
const CITIES = ["Kathmandu", "Lalitpur", "Bhaktapur"] as const;
const BLOOD = ["A+", "B+", "O+", "AB+", "A-", "O-"] as const;
const UNIVERSITIES = ["Tribhuvan University", "Kathmandu University", "Pokhara University", "Purbanchal University"];
const SCHOOLS = ["Little Angels' School", "Budhanilkantha School", "Rato Bangala School", "St. Xavier's School", "Galaxy Public School"];

const DEGREE: Record<DepartmentId, string> = {
  science: "M.Sc. Physics",
  mathematics: "M.Sc. Mathematics",
  english: "M.A. English",
  nepali: "M.A. Nepali",
  social: "M.A. Sociology",
  computer: "B.E. Computer",
  others: "B.Ed. Physical Education",
};

function buildSeeds(): Seed[] {
  const school = seedProfile();
  const seeds = school.pinned ? [...NAMED] : [];
  const rand = rngFor("people");
  const used = new Set(seeds.map((s) => `${s.first} ${s.last}`));
  const departments = school.pinned ? DEPARTMENT_SIZE : SMALL_DEPARTMENTS[school.teachers];
  for (const [dep, size] of Object.entries(departments) as [DepartmentId, number][]) {
    let have = seeds.filter((s) => s.department === dep).length;
    while (have < size) {
      const gender: Gender = rand() < 0.5 ? "female" : "male";
      const first = pick(rand, gender === "female" ? school.teacherFemale : school.teacherMale);
      const last = pick(rand, school.teacherSurnames);
      if (used.has(`${first} ${last}`)) continue;
      used.add(`${first} ${last}`);
      seeds.push({ first, last, gender, department: dep });
      have++;
    }
  }

  return seeds;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, ".");

function buildTeacher(seed: Seed, index: number, today: Date): Teacher {
  const rand = rngFor(`teacher:${seed.first}:${seed.last}`);
  const school = seedProfile();
  const id = `t${school.tag}${String(index + 1).padStart(3, "0")}`;
  // The last six joined this year, three of them this term.
  const newJoiner = index >= (school.pinned ? 62 : school.teachers - 2);
  const joinDate = newJoiner ? shift(today, { days: -(index >= 65 ? between(rand, 15, 80) : between(rand, 130, 250)) }) : null;
  const joinYear = joinDate ? joinDate.getFullYear() : index < 3 ? 2021 - index : between(rand, 2010, 2024);
  const experienceYears = today.getFullYear() - joinYear + between(rand, 0, 6);
  const employmentType: EmploymentType = index % 7 === 6 ? "part-time" : index % 23 === 11 ? "contract" : "full-time";
  const subjects = DEPARTMENT_SUBJECTS[seed.department].slice(0, between(rand, 2, 3));
  const fullName = `${seed.first} ${seed.last}`;
  const email = `${slug(seed.first)}.${slug(seed.last)}@${school.domain}`;
  const startDate = joinDate ? isoDay(joinDate) : `${joinYear}-${String(between(rand, 1, 12)).padStart(2, "0")}-${String(between(rand, 1, 28)).padStart(2, "0")}`;
  // Two contracts expire within the month ("Contracts Expiring 2").
  const contractEnd =
    employmentType === "full-time" && index !== 21 && index !== 40 ? null : isoDay(shift(today, { days: index === 21 || index === 40 ? between(rand, 8, 25) : between(rand, 90, 400) }));
  const docs: TeacherDocument[] = [
    { id: `${id}-d1`, title: "Citizenship", fileName: "citizenship.pdf", size: 412_000, uploadedAt: `${startDate}T10:00:00Z`, verified: true },
    { id: `${id}-d2`, title: "Teaching License", fileName: "teaching_license.pdf", size: 286_000, uploadedAt: `${startDate}T10:05:00Z`, verified: index % 9 !== 4, expiresOn: index === 5 || index === 30 ? isoDay(shift(today, { days: between(rand, 5, 20) })) : null },
    { id: `${id}-d3`, title: "Degree Certificate", fileName: `${slug(DEGREE[seed.department])}.pdf`, size: 1_240_000, uploadedAt: `${startDate}T10:10:00Z`, verified: true },
    { id: `${id}-d4`, title: "Employment Contract", fileName: "contract.pdf", size: 198_000, uploadedAt: `${startDate}T10:15:00Z`, verified: true, expiresOn: contractEnd },
  ];
  return {
    id,
    employeeId: `T-${joinYear}-${String(index + 1).padStart(3, "0")}`,
    title: seed.gender === "male" ? "Mr." : "Ms.",
    firstName: seed.first,
    lastName: seed.last,
    fullName,
    gender: seed.gender,
    dateOfBirth: `${between(rand, 1972, 1998)}-${String(between(rand, 1, 12)).padStart(2, "0")}-${String(between(rand, 1, 28)).padStart(2, "0")}`,
    phone: `+977 98${between(rand, 10_000_000, 99_999_999)}`,
    email,
    address: `${pick(rand, ["Baneshwor", "Kupondole", "Jawalakhel", "Thimi", "Koteshwor", "Chabahil", "Sanepa"])}, ${pick(rand, CITIES)}`,
    citizenshipNo: `${between(rand, 10, 75)}-${between(rand, 1, 9)}-${between(rand, 10_000, 99_999)}`,
    bloodGroup: pick(rand, BLOOD),
    photoUrl: null,
    department: seed.department,
    designation: index % 11 === 0 ? "Senior Teacher" : employmentType === "part-time" ? "Visiting Teacher" : "Teacher",
    subjects,
    employmentType,
    status: index === 47 || index === 61 ? "inactive" : "active",
    joinedOn: startDate,
    experienceYears,
    qualifications: [
      { degree: DEGREE[seed.department], institution: pick(rand, UNIVERSITIES), year: joinYear - between(rand, 1, 4), grade: pick(rand, ["First Division", "Distinction", "3.6 CGPA"]) },
      { degree: "B.Ed.", institution: pick(rand, UNIVERSITIES), year: joinYear - between(rand, 4, 7) },
    ],
    experience: [{ school: pick(rand, SCHOOLS), role: "Teacher", from: joinYear - between(rand, 2, 5), to: joinYear }],
    contract: { type: employmentType, startDate, endDate: contractEnd },
    salary: { basic: between(rand, 32, 68) * 1000, allowances: between(rand, 3, 9) * 1000, bankName: pick(rand, ["Nabil Bank", "NIC Asia", "Global IME"]), accountNo: String(between(rand, 1e11, 9e11)), panNo: String(between(rand, 100_000_000, 999_999_999)) },
    maxPeriods: DEFAULT_MAX_PERIODS,
    dutyPeriods: 0,
    classTeacherOf: null,
    login: { email, role: "Teacher", hasLogin: index % 13 !== 12, lastLogin: index % 13 === 12 ? null : shift(today, { hours: -between(rand, 1, 70) }).toISOString() },
    documents: docs,
  };
}

/* ── Assignments ──────────────────────────────────────────────────────── */

/** Weekly workload targets that make the demo interesting: three overloaded teachers. */
const TARGET_OVERRIDE: Record<string, number> = { "Sita Gurung": 32, "Amit Verma": 34, "Rajesh Thapa": 32 };

function buildAssignments(teachers: Teacher[]): ClassAssignment[] {
  const rand = rngFor("assignments");
  const load = new Map<string, number>(teachers.map((t) => [t.id, 0]));
  const cells: ClassAssignment[] = [];
  const active = teachers.filter((t) => t.status === "active");

  // Who teaches what (and how many periods). The timetable decides when; `slots` is filled from it.
  const sections = mockSections();
  const order = [...sections.filter((s) => s.classOrder >= 6), ...sections.filter((s) => s.classOrder < 6)];
  const subjects = mockSubjects();
  order.forEach((section) => {
    for (const subject of subjects) {
      const cell: ClassAssignment = {
        id: `${section.id}:${subject.id}`,
        sectionId: section.id,
        subjectId: subject.id,
        teacherId: null,
        periodsPerWeek: subject.periodsPerWeek,
        slots: [],
      };
      cells.push(cell);
      if (rand() < 0.045) continue; // a few open slots for "Unassigned" and auto-assign
      const chosen = active
        .filter((t) => t.department === subject.department)
        .filter((t) => (load.get(t.id) ?? 0) + subject.periodsPerWeek <= (TARGET_OVERRIDE[t.fullName] ?? 26))
        .sort((a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0))[0];
      if (!chosen) continue;
      cell.teacherId = chosen.id;
      load.set(chosen.id, (load.get(chosen.id) ?? 0) + subject.periodsPerWeek);
    }
  });

  // Non-class duties bring everyone to a realistic 18–34 periods.
  const dutyRand = rngFor("duties");
  for (const t of teachers) {
    const teaching = load.get(t.id) ?? 0;
    const target = TARGET_OVERRIDE[t.fullName] ?? between(dutyRand, 18, 29);
    t.dutyPeriods = Math.max(2, target - teaching);
  }

  // Optional Math (parallel with Computer): mathematics teachers take it in place of duties, so totals hold.
  for (const entry of academicSeed().curriculum.filter((e) => e.subjectId === "optmath")) {
    for (const section of sections.filter((s) => s.id.startsWith(`${entry.classId}-`))) {
      const chosen = active
        .filter((t) => t.department === "mathematics")
        .sort((a, b) => b.dutyPeriods - a.dutyPeriods || (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0))[0];
      cells.push({ id: `${section.id}:optmath`, sectionId: section.id, subjectId: "optmath", teacherId: chosen?.id ?? null, periodsPerWeek: entry.periodsPerWeek, slots: [] });
      if (!chosen) continue;
      load.set(chosen.id, (load.get(chosen.id) ?? 0) + entry.periodsPerWeek);
      chosen.dutyPeriods = Math.max(0, chosen.dutyPeriods - entry.periodsPerWeek);
    }
  }

  // Class teachers: the first assigned teacher of each section's first subject.
  for (const section of sections) {
    const cell = cells.find((c) => c.sectionId === section.id && c.teacherId && !teachers.find((t) => t.id === c.teacherId)?.classTeacherOf);
    const teacher = teachers.find((t) => t.id === cell?.teacherId);
    if (teacher) teacher.classTeacherOf = section.id;
  }
  return cells;
}

/* ── Attendance ───────────────────────────────────────────────────────── */

/** Staff day: due at the first bell, out after the last (minutes after midnight). */
const START = toMinutes(STAFF_DAY_START);
const END = toMinutes(REGULAR_SCHEDULE.slots[REGULAR_SCHEDULE.slots.length - 1].end);

const METHODS: { method: CheckInMethod; weight: number }[] = [
  { method: "biometric", weight: 45 },
  { method: "app-geo", weight: 18 },
  { method: "wifi", weight: 12 },
  { method: "qr", weight: 20 },
  { method: "manual", weight: 5 },
];

function pickMethod(rand: () => number): CheckInMethod {
  let r = rand() * 100;
  for (const m of METHODS) {
    if ((r -= m.weight) <= 0) return m.method;
  }
  return "biometric";
}

export interface SeedLeave {
  id: string;
  teacherId: string;
  type: LeaveType;
  from: string;
  to: string;
  reason: string;
  status: LeaveStatus;
  appliedAt: string;
  rejectReason?: string;
  attachment?: LeaveAttachment;
}

/** Teachers who will check in "live" during the demo (one never does). */
export interface PendingCheckin {
  teacherId: string;
  checkIn: string;
  method: CheckInMethod;
}

const REASONS: Record<LeaveType, string[]> = {
  sick: ["Fever and rest needed.", "Medical checkup.", "Seasonal flu."],
  casual: ["Family function.", "Personal work.", "House shifting."],
  personal: ["Medical checkup.", "Wedding in the family.", "Bank and land office work."],
  annual: ["Family trip to Pokhara.", "Dashain travel.", "Visiting parents in the village."],
};

function schoolDaysBetween(from: Date, to: Date): Date[] {
  const days: Date[] = [];
  for (let d = new Date(from); d <= to; d = shift(d, { days: 1 })) if (weekdayOf(d) !== null) days.push(new Date(d));
  return days;
}

function buildLeaves(teachers: Teacher[], today: Date): SeedLeave[] {
  let fallback = 0;
  // Schools without the design's staff: the next person along stands in.
  const byName = (name: string) => teachers.find((t) => t.fullName === name)?.id ?? teachers[++fallback % teachers.length].id;
  const d = (days: number) => isoDay(shift(today, { days }));
  const ago = (hours: number) => shift(today, { hours: -hours }).toISOString();
  const leaves: SeedLeave[] = [
    // On leave today (approved): drives substitutions and "On Leave" everywhere.
    { id: "lv-001", teacherId: byName("Shova Sharma"), type: "sick", from: d(0), to: d(0), reason: "Fever and rest needed.", status: "approved", appliedAt: ago(20), attachment: { name: "medical-note.pdf", kind: "pdf", size: 182_000 } },
    { id: "lv-002", teacherId: byName("Neha Gupta"), type: "casual", from: d(0), to: d(1), reason: "Family function.", status: "approved", appliedAt: ago(52), attachment: { name: "leave-application.pdf", kind: "pdf", size: 96_000 } },
    { id: "lv-003", teacherId: byName("Hari Karki"), type: "personal", from: d(-1), to: d(0), reason: "Bank and land office work.", status: "approved", appliedAt: ago(80) },
    // Waiting for approval.
    { id: "lv-004", teacherId: byName("Priya Sharma"), type: "sick", from: d(1), to: d(2), reason: "Fever and rest needed.", status: "pending", appliedAt: ago(3), attachment: { name: "medical-certificate.pdf", kind: "pdf", size: 214_000 } },
    { id: "lv-005", teacherId: byName("Rohan Thapa"), type: "casual", from: d(1), to: d(1), reason: "Personal work.", status: "pending", appliedAt: ago(6), attachment: { name: "leave-application.jpg", kind: "image", size: 1_240_000 } },
    { id: "lv-006", teacherId: byName("Anita Karki"), type: "personal", from: d(2), to: d(3), reason: "Medical checkup.", status: "pending", appliedAt: ago(9) },
    { id: "lv-007", teacherId: byName("Sujan Rai"), type: "annual", from: d(7), to: d(9), reason: "Family trip to Pokhara.", status: "pending", appliedAt: ago(26), attachment: { name: "annual-leave-application.pdf", kind: "pdf", size: 128_000 } },
  ];
  // History: ~45 leaves over the last six months.
  const rand = rngFor("leave-history");
  for (let i = 0; i < 45; i++) {
    const teacher = pick(rand, teachers);
    const type = pick(rand, ["sick", "casual", "personal", "annual", "sick", "casual"] as const);
    const start = shift(today, { days: -between(rand, 3, 180) });
    if (weekdayOf(start) === null) continue;
    const length = type === "annual" ? between(rand, 2, 4) : between(rand, 1, 2);
    const end = shift(start, { days: length - 1 });
    if (end >= shift(today, { days: -1 })) continue;
    leaves.push({
      id: `lv-h${String(i).padStart(3, "0")}`,
      teacherId: teacher.id,
      type,
      from: isoDay(start),
      to: isoDay(end),
      reason: pick(rand, REASONS[type]),
      status: rand() < 0.08 ? "rejected" : "approved",
      appliedAt: shift(start, { days: -between(rand, 1, 6) }).toISOString(),
      rejectReason: undefined,
    });
  }
  return leaves;
}

function buildAttendance(teachers: Teacher[], leaves: SeedLeave[], today: Date) {
  const records: TeacherAttendance[] = [];
  const onLeave = (teacherId: string, iso: string) =>
    leaves.some((l) => l.teacherId === teacherId && l.status === "approved" && l.from <= iso && iso <= l.to);
  const start = shift(today, { days: -35 });
  const days = schoolDaysBetween(start, shift(today, { days: -1 }));
  const todayIso = isoDay(today);
  const todayIsSchoolDay = weekdayOf(today) !== null;
  const pending: PendingCheckin[] = [];

  teachers.forEach((t, index) => {
    if (t.status === "inactive") return;
    const rand = rngFor(`attendance:${t.id}`);
    const reliability = 0.86 + rand() * 0.12;
    for (const day of days) {
      const iso = isoDay(day);
      if (onLeave(t.id, iso)) {
        records.push({ id: `${t.id}-${iso}`, teacherId: t.id, date: iso, status: "leave", checkIn: null, checkOut: null, method: null });
        continue;
      }
      const r = rand();
      const status: AttendanceStatus = r < reliability ? "present" : r < reliability + (1 - reliability) * 0.45 ? "late" : "absent";
      const inMin = status === "late" ? between(rand, START + 16, START + 40) : between(rand, START - 20, START + 14);
      records.push({
        id: `${t.id}-${iso}`,
        teacherId: t.id,
        date: iso,
        status,
        checkIn: status === "absent" ? null : hhmm(inMin),
        checkOut: status === "absent" ? null : hhmm(between(rand, END + 5, END + 35)),
        method: status === "absent" ? null : pickMethod(rand),
        lateMinutes: status === "late" ? inMin - START : undefined,
      });
    }
    if (!todayIsSchoolDay) return;
    // Today: approved leave, two late arrivals, four still on their way.
    if (onLeave(t.id, todayIso)) {
      records.push({ id: `${t.id}-${todayIso}`, teacherId: t.id, date: todayIso, status: "leave", checkIn: null, checkOut: null, method: null });
      return;
    }
    if ([12, 26, 39, 55].includes(index)) {
      pending.push({ teacherId: t.id, checkIn: hhmm(between(rand, START + 2, START + 25)), method: pickMethod(rand) });
      return;
    }
    const late = index === 9 || index === 33;
    const inMin = late ? START + 12 : between(rand, START - 20, START + 10);
    records.push({
      id: `${t.id}-${todayIso}`,
      teacherId: t.id,
      date: todayIso,
      status: late ? "late" : "present",
      checkIn: hhmm(inMin),
      checkOut: null,
      method: index === 9 ? "app-geo" : pickMethod(rand),
      lateMinutes: late ? 12 : undefined,
    });
  });
  return { records, pending };
}

/* ── Performance, feedback, syllabus, history ─────────────────────────── */

/** Per term, plus last year's scores (the baseline Term 1 is compared with). */
export type ScorePeriod = Term | "lastYear";
export type SeedScores = Record<ScorePeriod, Record<string, PerformanceScore>>;

function buildScores(teachers: Teacher[]): SeedScores {
  const scores: SeedScores = { term1: {}, term2: {}, year: {}, lastYear: {} };
  for (const t of teachers) {
    const rand = rngFor(`perf:${t.id}`);
    // Quality 0.35–1: a realistic spread from "needs support" to "excellent".
    const q = t.fullName === "Bikash Rai" ? 0.99 : t.fullName === "Anita Karki" ? 0.95 : t.fullName === "Rohan Thapa" ? 0.93 : 0.35 + rand() * 0.55;
    const term = (drift: number): PerformanceScore => ({
      results: Math.round(Math.min(98, 52 + q * 44 + drift * 4)),
      attendance: Math.round(Math.min(100, 80 + q * 19 + drift)),
      syllabus: Math.round(Math.min(98, 45 + q * 48 + drift * 5)),
      feedback: round1(Math.min(5, 2.6 + q * 2.4 + drift * 0.15)),
      punctuality: Math.round(Math.min(100, 70 + q * 29)),
      activities: Math.round(Math.min(96, 48 + q * 46 + drift * 3)),
    });
    const t1 = term(rand() - 0.5);
    const t2 = term(rand() - 0.2);
    scores.lastYear[t.id] = term(rand() - 1.2);
    scores.term1[t.id] = t1;
    scores.term2[t.id] = t2;
    scores.year[t.id] = {
      results: Math.round((t1.results + t2.results) / 2),
      attendance: Math.round((t1.attendance + t2.attendance) / 2),
      syllabus: Math.round((t1.syllabus + t2.syllabus) / 2),
      feedback: round1((t1.feedback + t2.feedback) / 2),
      punctuality: Math.round((t1.punctuality + t2.punctuality) / 2),
      activities: Math.round((t1.activities + t2.activities) / 2),
    };
  }
  return scores;
}

const FEEDBACK_TEXT: { text: string; rating: number }[] = [
  { text: "Excellent teaching style! Highly recommended.", rating: 5 },
  { text: "Very supportive and encouraging teacher.", rating: 5 },
  { text: "Clear explanations and helpful feedback.", rating: 4 },
  { text: "Makes difficult topics easy to follow.", rating: 5 },
  { text: "Always available after class for doubts.", rating: 4 },
  { text: "Homework load is a bit heavy, but lessons are great.", rating: 4 },
  { text: "My child looks forward to this class every day.", rating: 5 },
  { text: "Lab sessions are well organised and safe.", rating: 4 },
];

function buildFeedback(teachers: Teacher[], today: Date): Feedback[] {
  const rand = rngFor("feedback");
  return Array.from({ length: 36 }, (_, i) => {
    const t = i < 3 ? teachers[[1, 13, 16][i] % teachers.length] : pick(rand, teachers);
    const item = i < 3 ? FEEDBACK_TEXT[i] : pick(rand, FEEDBACK_TEXT);
    const parent = rand() < 0.35;
    const cls = between(rand, 6, 10);
    return {
      id: `fb-${i}`,
      teacherId: t.id,
      teacherName: t.fullName,
      author: parent ? "Parent" : "Student",
      authorRole: parent ? `Parent, Class ${cls}` : `Student, Class ${cls}${pick(rand, SECTION_LETTERS)}`,
      photoSeed: `fb-${i}`,
      rating: item.rating,
      text: item.text,
      date: isoDay(shift(today, { days: -between(rand, 1, 60) })),
    };
  });
}

export interface SeedSyllabus {
  cellId: string;
  percent: number;
  expected: number;
}

function buildSyllabus(cells: ClassAssignment[]): SeedSyllabus[] {
  return cells.map((c) => {
    const rand = rngFor(`syllabus:${c.id}`);
    const expected = 70 + between(rand, 0, 6);
    // Class 9 Math runs behind (AI insight on the hub).
    const percent = c.id === "c9-A:math" ? expected - 12 : Math.max(40, Math.min(96, expected + between(rand, -10, 8)));
    return { cellId: c.id, percent, expected };
  });
}

function buildHistory(teachers: Teacher[], today: Date): { changes: ChangeLog[]; activity: Record<string, TeacherActivity[]> } {
  const changes: ChangeLog[] = [];
  const activity: Record<string, TeacherActivity[]> = {};
  const CHANGE_TEXT = ["Phone number updated", "Address updated", "Profile picture changed", "Qualification added", "Salary revised", "Subjects updated"];
  const ACTIVITY_TEXT = ["Marked attendance for {c}", "Uploaded marks: Unit Test 2", "Posted homework: Chapter 6", "Leave approved: Casual Leave", "Shared notes with {c}", "Updated lesson plan for {c}"];
  for (const t of teachers) {
    const rand = rngFor(`history:${t.id}`);
    const n = between(rand, 3, 5);
    for (let i = 0; i < n; i++) {
      const at = i === 0 ? shift(today, { hours: -between(rand, 1, 6) }) : shift(today, { days: -between(rand, i * 6, i * 12) });
      changes.push({
        id: `${t.id}-ch${i}`,
        teacherId: t.id,
        summary: CHANGE_TEXT[(i + between(rand, 0, 5)) % CHANGE_TEXT.length],
        by: i === n - 1 ? t.fullName : seedProfile().principal.name,
        at: at.toISOString(),
      });
    }
    activity[t.id] = Array.from({ length: 5 }, (_, i) => ({
      id: `${t.id}-ac${i}`,
      message: ACTIVITY_TEXT[i].replace("{c}", `${between(rand, 6, 10)}${pick(rand, SECTION_LETTERS)}`),
      at: (i === 0 ? shift(today, { hours: -between(rand, 1, 3) }) : shift(today, { days: -(i * 2 + between(rand, 0, 2)), hours: -between(rand, 0, 6) })).toISOString(),
    }));
  }
  return { changes, activity };
}

/* ── Entry point ──────────────────────────────────────────────────────── */

export interface TeacherSeed {
  teachers: Teacher[];
  sections: SectionRef[];
  subjects: SubjectRef[];
  cells: ClassAssignment[];
  attendance: TeacherAttendance[];
  pendingCheckins: PendingCheckin[];
  leaves: SeedLeave[];
  scores: SeedScores;
  feedback: Feedback[];
  syllabus: SeedSyllabus[];
  changes: ChangeLog[];
  activity: Record<string, TeacherActivity[]>;
  /** Base leave days used this year before the seeded history (per teacher). */
  leaveUsedBase: Record<string, { sick: number; casual: number; annual: number }>;
  marksApprovals: number;
}

export function createTeacherSeed(today = new Date()): TeacherSeed {
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  if (seedProfile().empty) {
    return {
      teachers: [], sections: mockSections(), subjects: mockSubjects().filter((s) => seedProfile().templates?.subjectIds.includes(s.id) ?? true), cells: [], attendance: [], pendingCheckins: [], leaves: [],
      scores: { term1: {}, term2: {}, year: {}, lastYear: {} }, feedback: [], syllabus: [], changes: [], activity: {}, leaveUsedBase: {}, marksApprovals: 0,
    };
  }
  const teachers = buildSeeds().map((s, i) => buildTeacher(s, i, day));
  const cells = buildAssignments(teachers);
  const leaves = buildLeaves(teachers, day);
  const { records, pending } = buildAttendance(teachers, leaves, day);
  const { changes, activity } = buildHistory(teachers, day);
  const leaveUsedBase: TeacherSeed["leaveUsedBase"] = {};
  for (const t of teachers) {
    const rand = rngFor(`balance:${t.id}`);
    leaveUsedBase[t.id] = { sick: between(rand, 1, 6), casual: between(rand, 1, 6), annual: between(rand, 0, 5) };
  }
  const seed: TeacherSeed = {
    teachers,
    sections: mockSections(),
    subjects: mockSubjects(),
    cells,
    attendance: records,
    pendingCheckins: pending,
    leaves,
    scores: buildScores(teachers),
    feedback: buildFeedback(teachers, day),
    syllabus: buildSyllabus(cells),
    changes,
    activity,
    leaveUsedBase,
    marksApprovals: 6,
  };
  const { schoolId } = seedProfile();
  for (const rows of [seed.teachers, seed.cells, seed.attendance, seed.leaves, seed.feedback, seed.changes]) stampTenant<object>(rows, schoolId);
  return seed;
}
