/** Optional subject allocation: by choice (with a waitlist), by merit or first come. Pure. */
import type { AllocationRule } from "@/types/academics";

export interface ChoiceRequest {
  studentId: string;
  /** Subjects in order of preference. */
  preferences: string[];
  /** Previous marks (%), for merit. */
  score: number;
  /** When the request arrived, for first come. */
  requestedAt: string;
}

export interface Allocation {
  studentId: string;
  subjectId: string;
  /** Which preference was met (1 = first). */
  rank: number;
  status: "allocated" | "waitlisted";
}

export function allocate(requests: ChoiceRequest[], subjectIds: string[], capacity: number | null, rule: AllocationRule): Allocation[] {
  const byId = (a: ChoiceRequest, b: ChoiceRequest) => a.studentId.localeCompare(b.studentId);
  const ordered = [...requests].sort((a, b) =>
    rule === "merit" ? b.score - a.score || byId(a, b) : a.requestedAt.localeCompare(b.requestedAt) || byId(a, b),
  );
  const used = new Map(subjectIds.map((s) => [s, 0]));
  const free = (s: string) => capacity === null || (used.get(s) ?? 0) < capacity;
  return ordered.map((r) => {
    const wanted = r.preferences.filter((p) => used.has(p));
    // "Student choice" waits for the first preference; merit and first come take the next free one.
    const options = rule === "student-choice" ? wanted.slice(0, 1) : wanted;
    const got = options.find(free);
    if (got) {
      used.set(got, (used.get(got) ?? 0) + 1);
      return { studentId: r.studentId, subjectId: got, rank: wanted.indexOf(got) + 1, status: "allocated" as const };
    }
    return { studentId: r.studentId, subjectId: wanted[0] ?? subjectIds[0], rank: 1, status: "waitlisted" as const };
  });
}
