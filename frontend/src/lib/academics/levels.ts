/** Class levels: grouping, ordering and short labels. Pure. */
import type { LevelGroup } from "@/types/academics";

export const LEVEL_GROUPS: { id: LevelGroup; label: string; short: string }[] = [
  { id: "pre-primary", label: "Pre-primary", short: "Pre-primary" },
  { id: "basic-lower", label: "Basic 1–5", short: "Basic 1–5" },
  { id: "basic-upper", label: "Basic 6–8", short: "Basic 6–8" },
  { id: "secondary", label: "Secondary 9–10", short: "Secondary 9–10" },
  { id: "higher-secondary", label: "11–12", short: "11–12" },
];

export const levelGroupOf = (level: number): LevelGroup =>
  level < 1 ? "pre-primary" : level <= 5 ? "basic-lower" : level <= 8 ? "basic-upper" : level <= 10 ? "secondary" : "higher-secondary";

export const levelGroupLabel = (id: LevelGroup) => LEVEL_GROUPS.find((g) => g.id === id)?.label ?? id;

const PRE: Record<number, [id: string, name: string, short: string]> = {
  [-2]: ["cnur", "Nursery", "Nur"],
  [-1]: ["clkg", "LKG", "LKG"],
  0: ["cukg", "UKG", "UKG"],
};

export const classIdFor = (level: number) => PRE[level]?.[0] ?? `c${level}`;
export const classNameFor = (level: number) => PRE[level]?.[1] ?? `Class ${level}`;

/** The level a class id stands for ("c8" → 8, "cnur" → −2). */
export function levelOfClassId(classId: string): number {
  const pre = Object.entries(PRE).find(([, v]) => v[0] === classId);
  if (pre) return Number(pre[0]);
  return Number(/^c(\d+)/.exec(classId)?.[1] ?? 0);
}

/** "8A", "NurA" */
export const sectionShort = (classId: string, section: string) => {
  const level = levelOfClassId(classId);
  return `${PRE[level]?.[2] ?? level}${section}`;
};
