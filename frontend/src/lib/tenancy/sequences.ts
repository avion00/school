/**
 * Human-facing numbers (admission, employee, receipt, invoice, certificate…) are
 * one sequence per school and key. In the demo they live as long as the data
 * they number; the backend keeps them in a table with a unique constraint.
 */
import type { SchoolId } from "@/types/tenancy";

const sequences = new Map<string, number>();
const slot = (schoolId: SchoolId, key: string) => {
  if (!schoolId) throw new Error("A sequence belongs to a school: schoolId is missing.");
  return `${schoolId}|${key}`;
};

/** The last number used (0: none yet). */
export const peekSequence = (schoolId: SchoolId, key: string): number => sequences.get(slot(schoolId, key)) ?? 0;

/** Uses up and returns the next number. */
export function nextSequence(schoolId: SchoolId, key: string): number {
  const next = peekSequence(schoolId, key) + 1;
  sequences.set(slot(schoolId, key), next);
  return next;
}

/** Sets the last used number (seeding existing records, restoring a backup). */
export function setSequence(schoolId: SchoolId, key: string, last: number) {
  sequences.set(slot(schoolId, key), last);
}

/** Makes sure the sequence is at least `last`. */
export function seedSequence(schoolId: SchoolId, key: string, last: number) {
  if (last > peekSequence(schoolId, key)) setSequence(schoolId, key, last);
}

/** The sequences kept per period ("receipt:2082") as `{ 2082: last }`. */
export function sequenceByPeriod(schoolId: SchoolId, prefix: string): Record<number, number> {
  const start = slot(schoolId, `${prefix}:`);
  return Object.fromEntries([...sequences].filter(([key]) => key.startsWith(start)).map(([key, last]) => [Number(key.slice(start.length)), last]));
}

/** Tests and store rebuilds: forget a school's sequences with this key prefix. */
export function resetSequences(schoolId?: SchoolId, prefix = "") {
  for (const key of [...sequences.keys()]) {
    const [school, name] = key.split("|");
    if ((!schoolId || school === schoolId) && name.startsWith(prefix)) sequences.delete(key);
  }
}
