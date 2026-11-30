import { daysBetween } from "@/lib/finance/calendar";
import { shareOf } from "@/lib/finance/money";
import type { AgingBucketId, OpenLine, Paisa } from "@/types/finance";

export const AGING_BUCKETS: { id: AgingBucketId; label: string; max: number }[] = [
  { id: "0-15", label: "0–15 days", max: 15 },
  { id: "16-30", label: "16–30 days", max: 30 },
  { id: "31-60", label: "31–60 days", max: 60 },
  { id: "60+", label: "60+ days", max: Infinity },
];

/** Days past the due date; 0 when not yet due. */
export const daysOverdue = (dueDate: string, today: string) => Math.max(0, daysBetween(dueDate, today));

/** Anything not yet due counts in the first bucket. */
export const bucketOf = (days: number): AgingBucketId => AGING_BUCKETS.find((b) => days <= b.max)!.id;

/** Open amounts by how overdue each line is. A student can appear in several buckets. */
export function agingSummary(lines: Pick<OpenLine, "studentId" | "dueDate" | "open">[], today: string) {
  const amounts = new Map<AgingBucketId, { amount: Paisa; students: Set<string> }>(AGING_BUCKETS.map((b) => [b.id, { amount: 0, students: new Set() }]));
  let total = 0;
  for (const line of lines) {
    if (line.open <= 0) continue;
    const slot = amounts.get(bucketOf(daysOverdue(line.dueDate, today)))!;
    slot.amount += line.open;
    slot.students.add(line.studentId);
    total += line.open;
  }
  return AGING_BUCKETS.map((b) => {
    const slot = amounts.get(b.id)!;
    return { bucket: b.id, label: b.label, amount: slot.amount, students: slot.students.size, percent: shareOf(slot.amount, total) };
  });
}
