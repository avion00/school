/**
 * Splits the students of a class into sections: even sizes first, then gender
 * and previous-result band, optionally keeping siblings together. Deterministic
 * for a given seed; students keep their section when it is as good as any.
 */
import { hashSeed } from "@/lib/exams/random";

export interface BalanceStudent {
  id: string;
  gender: string;
  /** Previous result band, 0 = strongest. */
  band: number;
  siblingKey?: string | null;
  sectionId: string | null;
}

export interface BalanceRules {
  byGender: boolean;
  byResult: boolean;
  keepSiblings: boolean;
  seed?: number;
}

export interface Move {
  studentId: string;
  from: string | null;
  to: string;
}

export interface BalanceResult {
  assignment: Map<string, string>;
  moves: Move[];
  counts: { sectionId: string; total: number; boys: number; girls: number }[];
}

export function balanceSections(students: BalanceStudent[], sectionIds: string[], rules: BalanceRules): BalanceResult {
  const assignment = new Map<string, string>();
  if (!sectionIds.length) return { assignment, moves: [], counts: [] };
  const seed = rules.seed ?? 1;
  const order = (id: string) => hashSeed(`${seed}:${id}`);

  const units = new Map<string, BalanceStudent[]>();
  for (const s of students) {
    const key = rules.keepSiblings && s.siblingKey ? `f:${s.siblingKey}` : `s:${s.id}`;
    units.set(key, [...(units.get(key) ?? []), s]);
  }
  const sorted = [...units.values()].sort(
    (a, b) =>
      b.length - a.length ||
      (rules.byGender ? a[0].gender.localeCompare(b[0].gender) : 0) ||
      (rules.byResult ? a[0].band - b[0].band : 0) ||
      order(a[0].id) - order(b[0].id),
  );

  const stats = sectionIds.map((sectionId) => ({ sectionId, members: [] as BalanceStudent[] }));
  const cap = Math.ceil(students.length / sectionIds.length);
  for (const unit of sorted) {
    const cost = (m: (typeof stats)[number]) => {
      const overflow = Math.max(0, m.members.length + unit.length - cap);
      let value = overflow * 1000 + m.members.length * 10;
      if (rules.byGender) value += m.members.filter((x) => x.gender === unit[0].gender).length * 6;
      if (rules.byResult) value += m.members.filter((x) => x.band === unit[0].band).length * 4;
      // Moving someone needs a reason.
      value -= unit.filter((x) => x.sectionId === m.sectionId).length * 3;
      return value;
    };
    const target = stats.reduce((best, m) => (cost(m) < cost(best) ? m : best));
    target.members.push(...unit);
    for (const s of unit) assignment.set(s.id, target.sectionId);
  }

  const moves = students
    .map((s) => ({ studentId: s.id, from: s.sectionId, to: assignment.get(s.id) as string }))
    .filter((m) => m.from !== m.to);
  const counts = stats.map((m) => ({
    sectionId: m.sectionId,
    total: m.members.length,
    boys: m.members.filter((x) => x.gender === "Male").length,
    girls: m.members.filter((x) => x.gender === "Female").length,
  }));
  return { assignment, moves, counts };
}
