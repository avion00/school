/** Roll numbers for one section: by name, admission date or previous rank. Pure. */
export type RollOrder = "name" | "admission" | "rank";

export interface RollStudent {
  id: string;
  name: string;
  roll: number | null;
  admissionDate: string;
  /** Previous rank (1 = first); unranked students come last. */
  rank: number | null;
}

export interface RollChange {
  studentId: string;
  name: string;
  from: number | null;
  to: number;
}

export function renumber(students: RollStudent[], by: RollOrder): RollChange[] {
  const name = (a: RollStudent, b: RollStudent) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  const compare =
    by === "name"
      ? name
      : by === "admission"
        ? (a: RollStudent, b: RollStudent) => a.admissionDate.localeCompare(b.admissionDate) || name(a, b)
        : (a: RollStudent, b: RollStudent) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || name(a, b);
  return [...students].sort(compare).map((s, i) => ({ studentId: s.id, name: s.name, from: s.roll, to: i + 1 }));
}
