/**
 * Seeded mock data for the Student module (~60 students). Deterministic, so
 * screenshots and tests are stable; dates are relative to "now" so "new this
 * month", "today" and countdowns always look right. Only the mock data source
 * (services/student/mockSource.ts) imports this file.
 */
import { shift } from "@/lib/dates";
import { formatMoney, formatDate } from "@/lib/format";
import { currentSchoolId } from "@/lib/tenancy/context";
import { stampTenant } from "@/lib/tenancy/guard";
import { academicSeed } from "@/mocks/academics";
import { seedProfile } from "@/mocks/schools";
import type {
  AcademicOptions,
  AttendanceMonthSummary,
  AttendanceRecord,
  FeeRecord,
  Guardian,
  StudentActivity,
  StudentAttendance,
  StudentDocument,
  StudentProfile,
} from "@/types/student";

/* ── Deterministic randomness ─────────────────────────────────────────── */

function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Deterministic randomness; every school but the design one draws differently. */
export const rngFor = (key: string) => {
  const p = seedProfile();
  return mulberry32(hashSeed(p.pinned ? key : `${p.schoolId}:${key}`));
};
export const pick = <T,>(rand: () => number, list: readonly T[]) => list[Math.floor(rand() * list.length)];
export const between = (rand: () => number, min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/* ── Academic structure ───────────────────────────────────────────────── */

const academics = new Map<string, AcademicOptions>();

/** The current school's years, classes and sections. */
export function mockAcademics(): AcademicOptions {
  const id = currentSchoolId();
  let value = academics.get(id);
  if (!value) {
    // Only the classes with daily operations hold students in the seed.
    const seed = academicSeed();
    const classes = seed.classes.filter((c) => c.dailyOps);
    value = {
      years: [
        { id: "y-2025", name: "2025–26", isCurrent: true },
        { id: "y-2026", name: "2026–27", isCurrent: false },
      ],
      classes: classes.map((c) => ({ id: c.id, name: c.name, order: c.level })),
      sections: classes.flatMap((c) => seed.sections.filter((s) => s.classId === c.id).map((s) => ({ id: s.id, name: s.name, classId: c.id, className: c.name, capacity: s.capacity }))),
    };
    academics.set(id, value);
  }
  return value;
}

/* ── People ───────────────────────────────────────────────────────────── */
const OCCUPATIONS = ["Businessman", "Teacher", "Engineer", "Farmer", "Doctor", "Civil Servant", "Shopkeeper", "Driver"];
const MOTHER_OCCUPATIONS = ["Housewife", "Teacher", "Nurse", "Businesswoman", "Banker", "Tailor"];
const CITIES = ["Kathmandu", "Lalitpur", "Bhaktapur"] as const;
const OTHER_PREVIOUS = ["Saraswati Vidyalaya", "Gyan Jyoti School", "Peace Garden School", ""];
const BLOOD = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+"] as const;
const RELIGIONS = ["Hindu", "Buddhist", "Hindu", "Hindu", "Christian", "Kirat"] as const;

/** Nepali mobile: 10 digits starting 98… / 984… */
const phone = (rand: () => number, prefix = "98") => {
  const rest = 10 - prefix.length;
  return `+977 ${prefix}${String(between(rand, 10 ** (rest - 1), 10 ** rest - 1))}`;
};

/** Students named in the designs, pinned to the classes/rolls the images show. */
const FEATURED: { first: string; last: string; gender: "Male" | "Female"; cls: number; section: string; roll: number; status?: StudentProfile["status"]; newAdmission?: boolean }[] = [
  { first: "Aarav", last: "Thapa", gender: "Male", cls: 8, section: "A", roll: 12 },
  { first: "Aashish", last: "Sharma", gender: "Male", cls: 8, section: "A", roll: 1 },
  { first: "Diya", last: "Thapa", gender: "Female", cls: 8, section: "A", roll: 2 },
  { first: "Rohan", last: "Karki", gender: "Male", cls: 8, section: "A", roll: 3 },
  { first: "Anita", last: "Gupta", gender: "Female", cls: 8, section: "A", roll: 4 },
  { first: "Vivek", last: "Singh", gender: "Male", cls: 8, section: "A", roll: 5 },
  { first: "Sita", last: "Sharma", gender: "Female", cls: 8, section: "A", roll: 6 },
  { first: "Kunal", last: "Pandey", gender: "Male", cls: 8, section: "A", roll: 7 },
  { first: "Aarav", last: "Sharma", gender: "Male", cls: 10, section: "A", roll: 1 },
  { first: "Saanvi", last: "Gupta", gender: "Female", cls: 7, section: "B", roll: 4 },
  { first: "Vivaan", last: "Singh", gender: "Male", cls: 6, section: "A", roll: 5 },
  { first: "Meera", last: "Joshi", gender: "Female", cls: 6, section: "B", roll: 6, status: "inactive" },
  { first: "Aryan", last: "Patel", gender: "Male", cls: 5, section: "A", roll: 7 },
  { first: "Anika", last: "Lama", gender: "Female", cls: 5, section: "B", roll: 8 },
  { first: "Riya", last: "Sharma", gender: "Female", cls: 6, section: "A", roll: 14, newAdmission: true },
  { first: "Diya", last: "Sharma", gender: "Female", cls: 6, section: "C", roll: 9, newAdmission: true },
  { first: "Rohan", last: "Thapa", gender: "Male", cls: 7, section: "A", roll: 10, newAdmission: true },
  { first: "Sujan", last: "Rai", gender: "Male", cls: 5, section: "C", roll: 11, newAdmission: true },
  { first: "Anita", last: "Karki", gender: "Female", cls: 8, section: "B", roll: 12, newAdmission: true },
];


function buildGuardians(rand: () => number, last: string): Guardian[] {
  return [
    { relation: "father", name: `${pick(rand, seedProfile().fatherNames)} ${last}`, phone: phone(rand, "984"), email: "", occupation: pick(rand, OCCUPATIONS), isPrimary: true },
    { relation: "mother", name: `${pick(rand, seedProfile().motherNames)} ${last}`, phone: phone(rand, "984"), email: "", occupation: pick(rand, MOTHER_OCCUPATIONS), isPrimary: false },
  ];
}

function buildStudent(index: number, now: Date): StudentProfile {
  const rand = rngFor(`student-${index}`);
  const school = seedProfile();
  const featured = school.pinned ? FEATURED[index] : undefined;
  const gender = featured?.gender ?? (rand() < 0.52 ? "Male" : "Female");
  const first = featured?.first ?? pick(rand, gender === "Male" ? school.boyNames : school.girlNames);
  const last = featured?.last ?? pick(rand, school.surnames);
  const cls = featured?.cls ?? between(rand, 1, Math.min(10, mockAcademics().classes.length));
  const section = featured?.section ?? pick(rand, school.sectionLetters);
  const birthYear = now.getFullYear() - 5 - cls - (rand() < 0.3 ? 1 : 0);
  const dob = new Date(birthYear, between(rand, 0, 11), between(rand, 1, 28));
  const city = school.pinned ? pick(rand, CITIES) : school.city;
  const guardians = buildGuardians(rand, last);
  const newAdmission = featured?.newAdmission ?? rand() < 0.12;
  const admission = shift(now, { days: newAdmission ? -between(rand, 0, 25) : -between(rand, 60, 2400) });
  // Featured students are active unless the design says otherwise.
  const status = featured ? (featured.status ?? "active") : rand() < 0.05 ? "inactive" : rand() < 0.02 ? "left" : "active";
  // Kept clear of the design's numbers (e.g. A2025-1032 for the profile student).
  const seq = 1040 + index;

  const s: StudentProfile = {
    id: `stu-${school.tag}${String(index + 1).padStart(4, "0")}`,
    admissionNo: `A${admission.getFullYear()}-${seq}`,
    firstName: first,
    lastName: last,
    name: `${first} ${last}`,
    gender,
    dateOfBirth: isoDate(dob),
    academicYearId: "y-2025",
    academicYear: "2025–26",
    classId: `c${cls}`,
    className: `Class ${cls}`,
    sectionId: `c${cls}-${section}`,
    section,
    roll: featured?.roll ?? between(rand, 13, 40),
    guardianName: guardians[0].name,
    guardianPhone: guardians[0].phone,
    phone: phone(rand),
    email: `${first}.${last}`.toLowerCase() + "@school.com",
    attendancePct: null,
    feeStatus: null,
    status,
    photoUrl: null,
    admissionDate: isoDate(admission),
    bloodGroup: pick(rand, BLOOD),
    religion: pick(rand, RELIGIONS),
    nationality: "Nepali",
    currentAddress: `${city}, Nepal`,
    permanentAddress: `${city}, Nepal`,
    previousSchool: cls > 1 ? pick(rand, school.pinned ? ["Little Angels School", "Bright Future Academy", "Everest English School", ""] : OTHER_PREVIOUS) : "",
    guardians,
    emergencyContactName: guardians[1].name,
    emergencyContactPhone: guardians[1].phone,
    updatedAt: shift(now, { days: -between(rand, 0, 30), hours: -between(rand, 0, 8) }).toISOString(),
    updatedBy: school.principal.name,
  };

  // Rohan Thapa (7A) is Aarav's brother: the same guardians, so one parent account.
  if (school.pinned && s.id === "stu-0017") {
    const parents: Guardian[] = [
      { relation: "father", name: "Ramesh Thapa", phone: "+977 9841000001", email: "ramesh.thapa@mail.com", occupation: "Businessman", isPrimary: true },
      { relation: "mother", name: "Sita Thapa", phone: "+977 9841000002", email: "", occupation: "Housewife", isPrimary: false },
    ];
    Object.assign(s, { guardians: parents, guardianName: parents[0].name, guardianPhone: parents[0].phone } satisfies Partial<StudentProfile>);
  }
  // The design's profile student keeps the exact details shown in the images.
  if (school.pinned && index === 0) {
    Object.assign(s, {
      admissionNo: "A2025-1032",
      dateOfBirth: `${now.getFullYear() - 14}-03-14`,
      bloodGroup: "B+",
      religion: "Hindu",
      phone: "+977 9841234567",
      email: "aarav.thapa@school.com",
      currentAddress: "Lalitpur, Nepal",
      permanentAddress: "Lalitpur, Nepal",
      guardians: [
        { relation: "father", name: "Ramesh Thapa", phone: "+977 9841000001", email: "ramesh.thapa@mail.com", occupation: "Businessman", isPrimary: true },
        { relation: "mother", name: "Sita Thapa", phone: "+977 9841000002", email: "", occupation: "Housewife", isPrimary: false },
      ],
      guardianName: "Ramesh Thapa",
      guardianPhone: "+977 9841000001",
      emergencyContactName: "Sita Thapa",
      emergencyContactPhone: "+977 9809876543",
    } satisfies Partial<StudentProfile>);
  }
  return s;
}

export function createMockStudents(now = new Date()): StudentProfile[] {
  const school = seedProfile();
  const pinned = school.pinned ? FEATURED.length : 0;
  const list = Array.from({ length: school.profiledStudents }, (_, i) => buildStudent(i, now));
  // Roll numbers are unique per section: keep the designs' rolls, number the rest after them.
  const taken = new Map<string, Set<number>>();
  list.forEach((s, i) => {
    if (i < pinned && s.roll !== null) taken.set(s.sectionId ?? "", (taken.get(s.sectionId ?? "") ?? new Set()).add(s.roll));
  });
  list.forEach((s, i) => {
    if (i < pinned) return;
    const used = taken.get(s.sectionId ?? "") ?? new Set<number>();
    let roll = school.pinned ? 13 : 1;
    while (used.has(roll)) roll++;
    used.add(roll);
    taken.set(s.sectionId ?? "", used);
    s.roll = roll;
  });
  // A school with a +2 (Class 11–12): one Science student, for the student app's senior view.
  if (school.tag === "h") list.push(seniorStudent(school.profiledStudents, now));
  stampTenant(list, school.schoolId);
  return list;
}

/** Class 11 Science, Section A (the stream is the section's): Class 11 has no daily roster or timetable yet. */
function seniorStudent(index: number, now: Date): StudentProfile {
  const s = buildStudent(index, now);
  const dob = new Date(now.getFullYear() - 17, 5, 9);
  return { ...s, classId: "c11", className: "Class 11", sectionId: "c11-A", section: "A", roll: 1, status: "active", dateOfBirth: isoDate(dob), previousSchool: "Shree Janata Secondary School" };
}

/* ── Per-student records ──────────────────────────────────────────────── */

/** Base ability (0–1) per student; drives attendance. */
function ability(id: string): number {
  if (id === "stu-0009") return 0.985; // Aarav Sharma, top student
  if (id === "stu-0005") return 0.5; // Anita Gupta
  return 0.62 + rngFor(`ability-${id}`)() * 0.33;
}

export function mockAttendanceFor(student: StudentProfile, now = new Date()): StudentAttendance {
  const rand = rngFor(`attendance-${student.id}`);
  const base = Math.min(0.99, 0.6 + ability(student.id) * 0.38);
  const records: AttendanceRecord[] = [];
  const months: AttendanceMonthSummary[] = [];
  for (let m = 5; m >= 0; m--) {
    const first = new Date(now.getFullYear(), now.getMonth() - m, 1);
    const last = m === 0 ? now : new Date(first.getFullYear(), first.getMonth() + 1, 0);
    let present = 0;
    let absent = 0;
    let leave = 0;
    for (let d = new Date(first); d <= last; d.setDate(d.getDate() + 1)) {
      if (d.getDay() === 6) continue; // Saturday: no school
      const r = rand();
      const status = r < base ? "present" : r < base + 0.02 ? "late" : r < base + 0.06 ? "leave" : "absent";
      records.push({ date: isoDate(d), status });
      if (status === "present" || status === "late") present++;
      else if (status === "leave") leave++;
      else absent++;
    }
    const days = present + absent + leave;
    months.push({
      month: `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}`,
      label: formatDate(first, { style: "month" }),
      present,
      absent,
      leave,
      percent: days ? Math.round((present / days) * 1000) / 10 : null,
    });
  }
  const totals = months.reduce((s, m) => ({ p: s.p + m.present, d: s.d + m.present + m.absent + m.leave }), { p: 0, d: 0 });
  return { percent: totals.d ? Math.round((totals.p / totals.d) * 1000) / 10 : 0, months, records: records.reverse() };
}

export function mockDocumentsFor(student: StudentProfile, now = new Date()): StudentDocument[] {
  const rand = rngFor(`docs-${student.id}`);
  const kinds = ["Birth Certificate", "Transfer Certificate", "Passport Photo", "Previous Marksheet"];
  return kinds
    .filter((_, i) => i < 2 || rand() < 0.7)
    .map((kind, i) => ({
      id: `${student.id}-doc${i}`,
      kind,
      fileName: `${kind.toLowerCase().replace(/\s+/g, "-")}.${i === 2 ? "jpg" : "pdf"}`,
      size: between(rand, 80, 900) * 1024,
      uploadedAt: shift(now, { days: -between(rand, 5, 300) }).toISOString(),
      verified: rand() < 0.75,
      url: null,
    }));
}

/** `lastPayment`: the student's latest receipt, from the finance store. */
export function mockActivityFor(student: StudentProfile, lastPayment: FeeRecord | undefined, now = new Date()): StudentActivity[] {
  const today = new Date(now);
  today.setHours(9, 2, 0, 0);
  const list: StudentActivity[] = [
    { id: `${student.id}-a1`, kind: "attendance", title: "Marked present", detail: `${student.className} - ${student.section ?? ""}`, at: today.toISOString() },
  ];
  if (lastPayment) {
    list.push({
      id: `${student.id}-a2`,
      kind: "fee",
      title: `Fee paid ${formatMoney(lastPayment.amount)}`,
      detail: lastPayment.method === "cash" ? "Cash at counter" : "Online Payment",
      at: new Date(lastPayment.date).toISOString(),
    });
  }
  list.push(
    { id: `${student.id}-a3`, kind: "result", title: "Result published — Mid Term", detail: `${student.className} - ${student.section ?? ""}`, at: shift(now, { days: -25 }).toISOString() },
    { id: `${student.id}-a4`, kind: "library", title: "Library book issued", detail: "Science Encyclopedia", at: shift(now, { days: -21 }).toISOString() },
    { id: `${student.id}-a5`, kind: "admission", title: "Admitted", detail: `Admission no. ${student.admissionNo}`, at: new Date(student.admissionDate).toISOString() },
  );
  return list.sort((a, b) => b.at.localeCompare(a.at));
}

/** Seed for the hub's school-wide activity feed. */
export function mockSchoolActivity(now = new Date()): StudentActivity[] {
  const school = seedProfile();
  if (school.empty) return [];
  const ago = (h: number) => shift(now, { hours: -h }).toISOString();
  const newest = school.pinned ? null : createMockStudents(now)[0];
  return [
    { id: "sa-1", kind: "admission", title: `New student admission: ${newest?.name ?? "Riya Sharma"}`, detail: newest ? `${newest.className} · Section ${newest.section}` : "Class 6 · Section A", at: ago(2) },
    { id: "sa-2", kind: "attendance", title: "Attendance updated for Class 6A", detail: school.pinned ? "32 present · 2 absent" : "15 present · 1 absent", at: ago(3) },
    { id: "sa-4", kind: "status", title: "Notice published: Winter Break", detail: "All students", at: ago(5) },
  ];
}
