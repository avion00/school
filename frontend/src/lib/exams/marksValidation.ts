/**
 * Marks checks (pure): entry validation, and anomalies worth a second look —
 * sudden jumps against the previous exam, marks above full marks, a whole
 * class far above normal, and likely digit swaps (89 typed as 98).
 */
import type { ExamSubjectSetup, MarksEntry, MarksFlag } from "@/types/exam";

export function validateEntry(entry: Pick<MarksEntry, "theory" | "practical" | "absent">, setup: Pick<ExamSubjectSetup, "theoryFM" | "practicalFM">): string[] {
  if (entry.absent) return [];
  const errors: string[] = [];
  const check = (v: number | null, max: number, label: string) => {
    if (v === null) return;
    if (!Number.isFinite(v) || v < 0) errors.push(`${label} must be a number from 0`);
    else if (v > max) errors.push(`${label} is above full marks (${max})`);
    else if (Math.round(v * 2) !== v * 2) errors.push(`${label} can only use halves`);
  };
  check(entry.theory, setup.theoryFM, "Theory");
  if (setup.practicalFM) check(entry.practical, setup.practicalFM, "Practical");
  else if (entry.practical) errors.push("This subject has no practical");
  return errors;
}

export interface AnomalyInput {
  entries: Pick<MarksEntry, "studentId" | "sectionId" | "subjectId" | "theory" | "practical" | "absent">[];
  setups: Map<string, Pick<ExamSubjectSetup, "theoryFM" | "practicalFM">>;
  /** Previous exam's % per "studentId|subjectId". */
  previous: Map<string, number>;
  /** Whole class average above this % is flagged. */
  classThreshold?: number;
}

const swapDigits = (n: number) => {
  const s = String(Math.round(n));
  return s.length === 2 ? Number(s[1] + s[0]) : null;
};

export function detectAnomalies({ entries, setups, previous, classThreshold = 95 }: AnomalyInput): Omit<MarksFlag, "id" | "resolved">[] {
  const flags: Omit<MarksFlag, "id" | "resolved">[] = [];
  const groups = new Map<string, number[]>();
  for (const e of entries) {
    const setup = setups.get(e.subjectId);
    if (!setup || e.absent) continue;
    const base = { studentId: e.studentId, sectionId: e.sectionId, subjectId: e.subjectId };
    if (e.theory === null && (setup.practicalFM === 0 || e.practical === null)) {
      flags.push({ ...base, type: "missing", message: "No marks entered" });
      continue;
    }
    if ((e.theory ?? 0) > setup.theoryFM) flags.push({ ...base, type: "above-full-marks", message: `Theory > full marks (${setup.theoryFM})` });
    if (setup.practicalFM && (e.practical ?? 0) > setup.practicalFM) flags.push({ ...base, type: "above-full-marks", message: "Practical > full marks" });
    const full = setup.theoryFM + setup.practicalFM;
    const total = (e.theory ?? 0) + (e.practical ?? 0);
    const pct = full ? (total / full) * 100 : 0;
    const k = `${e.sectionId}|${e.subjectId}`;
    groups.set(k, [...(groups.get(k) ?? []), pct]);
    const prev = previous.get(`${e.studentId}|${e.subjectId}`);
    if (prev === undefined) continue;
    const swapped = swapDigits(total);
    const swappedPct = swapped !== null && full ? (swapped / full) * 100 : null;
    if (swapped !== null && swapped !== total && swappedPct !== null && swapped <= full && Math.abs(swappedPct - prev) <= 5 && Math.abs(pct - prev) >= 8) {
      flags.push({ ...base, type: "possible-typo", message: `Looks like ${swapped} entered as ${total}`, suggested: swapped });
    } else if (pct - prev >= 40) {
      flags.push({ ...base, type: "sudden-jump", message: `Jumped from ${Math.round(prev)} to ${Math.round(pct)}` });
    }
  }
  for (const [k, list] of groups) {
    const avg = list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
    if (list.length >= 5 && avg >= classThreshold) {
      const [sectionId, subjectId] = k.split("|");
      flags.push({ studentId: null, sectionId, subjectId, type: "class-outlier", message: `Whole class above ${classThreshold}%` });
    }
  }
  return flags;
}
