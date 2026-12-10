/**
 * The whole-school student directory: everyone on the attendance roster, with
 * the Student module's profile where there is one. Roster-only students (mock
 * data) get details derived from their id, so every screen agrees.
 */
import { hashSeed } from "@/lib/exams/random";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { seedProfile } from "@/mocks/schools";
import { createMockStudents } from "@/mocks/students";
import { getRosterFacts } from "@/services/attendanceService";
import { parentNamesOf, primaryGuardianFact } from "@/services/parentsStore";
import type { StudentProfile } from "@/types/student";

export interface DirectoryStudent {
  id: string;
  admissionNo: string;
  name: string;
  roll: number;
  classId: string;
  sectionId: string;
  grade: number;
  /** "8A" */
  label: string;
  className: string;
  section: string;
  gender: "Male" | "Female" | "Other";
  dateOfBirth: string;
  fatherName: string;
  motherName: string;
  guardianName: string;
  guardianRelation: "Father" | "Mother" | "Guardian";
  guardianPhone: string;
  address: string;
  admissionDate: string;
  photoUrl: string | null;
  /** True when /students/:id has a full profile. */
  hasProfile: boolean;
}

/** New students who joined during the current term (August onwards). */
const NEW_THIS_TERM = 38;
const ADDRESSES = ["Lalitpur", "Kathmandu", "Bhaktapur", "Kirtipur", "Madhyapur Thimi", "Godawari"];

const two = (n: number) => String(n).padStart(2, "0");
let profiles: Map<string, StudentProfile> | null = null;
const profileOf = (id: string) => (profiles ??= new Map(createMockStudents().map((x) => [x.id, x]))).get(id);

/** Date of birth: the Student module's record, else one that fits the class. */
export function birthDateOf(studentId: string, grade: number, on: string): string {
  const known = profileOf(studentId)?.dateOfBirth;
  if (known) return known;
  const h = hashSeed(studentId);
  return `${Number(on.slice(0, 4)) - 5 - grade - (h % 4 === 0 ? 1 : 0)}-${two(1 + (h % 12))}-${two(1 + ((h >>> 4) % 28))}`;
}

let memo: DirectoryStudent[] | null = null;
tenantState("student-directory", {
  init: () => ({ profiles: null as Map<string, StudentProfile> | null, memo: null as DirectoryStudent[] | null }),
  save: () => ({ profiles, memo }),
  load: (s) => ({ profiles, memo } = s),
});

export function getStudentDirectory(today: string): DirectoryStudent[] {
  if (memo) return memo;
  const roster = getRosterFacts();
  const sections = new Map(roster.sections.map((s) => [s.sectionId, s]));
  const year = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) >= 4 ? 0 : 1);
  const all = roster.students();
  const termStart = `${year}-08-01`;
  const profiledNew = all.filter((s) => (profileOf(s.id)?.admissionDate ?? "") >= termStart).length;
  const recent = new Set(
    all
      .filter((s) => !s.hasProfile)
      .map((s) => ({ id: s.id, h: hashSeed(`joined-${s.id}`) }))
      .sort((a, b) => a.h - b.h)
      .slice(0, Math.max(0, NEW_THIS_TERM - profiledNew))
      .map((x) => x.id),
  );
  memo = all.map((s) => {
    const sec = sections.get(s.sectionId)!;
    const p = profileOf(s.id);
    const h = hashSeed(`family-${s.id}`);
    const surname = s.name.split(" ").slice(-1)[0];
    const other = (list: readonly string[]) => `${list[h % list.length]} ${surname}`;
    // Parent details come from the parents store (one source for every module).
    const names = parentNamesOf(s.id);
    const primary = primaryGuardianFact(s.id);
    const joined = recent.has(s.id) ? `${year}-${two(8 + (h % 3))}-${two(1 + (h % 27))}` : `${year - (h % Math.max(1, Math.min(sec.grade, 5)))}-04-${two(1 + (h % 20))}`;
    return {
      id: s.id,
      admissionNo: p?.admissionNo ?? `R-${sec.label}-${String(s.roll).padStart(3, "0")}`,
      name: s.name,
      roll: s.roll,
      classId: sec.classId,
      sectionId: s.sectionId,
      grade: sec.grade,
      label: sec.label,
      className: sec.className,
      section: sec.section,
      gender: s.gender,
      dateOfBirth: birthDateOf(s.id, sec.grade, `${year}-04-01`),
      // A parent who isn't on record still has a name on certificates (derived, as before).
      fatherName: names.father ?? other(seedProfile().fatherNames),
      motherName: names.mother ?? other(seedProfile().motherNames),
      guardianName: primary?.name ?? s.guardianName,
      guardianRelation: primary?.relation ?? s.guardianRelation,
      guardianPhone: primary?.phone ?? s.guardianPhone,
      address: p?.currentAddress || `${ADDRESSES[h % ADDRESSES.length]}, Nepal`,
      admissionDate: p?.admissionDate ?? joined,
      photoUrl: s.photoUrl,
      hasProfile: s.hasProfile,
    };
  });
  return memo;
}

/** Tests: rebuild from the current roster. */
export function resetStudentDirectory() {
  memo = null;
}
