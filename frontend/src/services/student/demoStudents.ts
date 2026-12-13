/**
 * Development: the students the dev panel signs in as, one per case the
 * student app handles (full app, junior mode, too young to sign in, a senior
 * in a stream). Picked from the school's own records, so each school differs.
 */
import { createMockStudents } from "@/mocks/students";
import type { StudentProfile } from "@/types/student";

export type DemoStudentCase = "full" | "junior" | "blocked" | "senior";

export const DEMO_STUDENT_LABEL: Record<DemoStudentCase, string> = {
  full: "Student · Class 8",
  junior: "Student · Class 5 (junior)",
  blocked: "Student · Class 3 (no login)",
  senior: "Student · Class 11 Science",
};

const grade = (s: StudentProfile) => Number(s.classId.replace(/\D/g, ""));

/**
 * The current school's demo student for each case it has (ids of Student
 * module records). `canSignIn` keeps to students whose account is active.
 */
export function demoStudentIds(canSignIn: (studentId: string) => boolean = () => true): Partial<Record<DemoStudentCase, string>> {
  const active = createMockStudents().filter((s) => s.status === "active" && s.sectionId && canSignIn(s.id));
  const first = (g: number, preferId?: string) => active.find((s) => s.id === preferId && grade(s) === g) ?? active.find((s) => grade(s) === g && s.section === "A") ?? active.find((s) => grade(s) === g);
  const out: Partial<Record<DemoStudentCase, string>> = {
    full: first(8, "stu-0001")?.id,
    junior: first(5)?.id,
    blocked: first(3)?.id,
    senior: first(11)?.id,
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v)) as Partial<Record<DemoStudentCase, string>>;
}
