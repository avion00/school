/** Houses: balanced automatic membership (siblings together) and standings. Pure. */
import { hashSeed } from "@/lib/exams/random";
import type { HousePointEntry } from "@/types/academics";

export interface HouseStudent {
  id: string;
  classId: string;
  gender: string;
  siblingKey?: string | null;
  /** Already in a house: stays there. */
  houseId?: string | null;
}

/** New memberships for students without a house. */
export function autoAssignHouses(students: HouseStudent[], houseIds: string[], seed = 1): Map<string, string> {
  const out = new Map<string, string>();
  if (!houseIds.length) return out;
  const total = new Map(houseIds.map((h) => [h, 0]));
  const cell = new Map<string, number>();
  const family = new Map<string, string>();
  const count = (h: string, s: HouseStudent) => {
    total.set(h, (total.get(h) ?? 0) + 1);
    const key = `${h}|${s.classId}|${s.gender}`;
    cell.set(key, (cell.get(key) ?? 0) + 1);
    if (s.siblingKey) family.set(s.siblingKey, h);
  };
  for (const s of students) if (s.houseId && total.has(s.houseId)) count(s.houseId, s);

  const families = new Map<string, number>();
  for (const s of students) if (s.siblingKey) families.set(s.siblingKey, (families.get(s.siblingKey) ?? 0) + 1);
  const waiting = students
    .filter((s) => !s.houseId)
    .map((s) => ({ s, size: s.siblingKey ? (families.get(s.siblingKey) ?? 1) : 1, order: hashSeed(`${seed}:${s.id}`) }))
    .sort((a, b) => b.size - a.size || a.order - b.order);

  for (const { s } of waiting) {
    const cost = (h: string) => (total.get(h) ?? 0) * 100 + (cell.get(`${h}|${s.classId}|${s.gender}`) ?? 0) * 10;
    // Smallest house first; within one student of it, the one short of this class and gender.
    const min = Math.min(...houseIds.map((h) => total.get(h) ?? 0));
    const open = houseIds.filter((h) => (total.get(h) ?? 0) <= min + 1);
    const classCost = (h: string) => (cell.get(`${h}|${s.classId}|${s.gender}`) ?? 0) * 1000 + cost(h);
    const house = (s.siblingKey && family.get(s.siblingKey)) || open.reduce((best, h) => (classCost(h) < classCost(best) ? h : best));
    out.set(s.id, house);
    count(house, s);
  }
  return out;
}

export interface Standing {
  houseId: string;
  points: number;
  rank: number;
}

export function standings(houseIds: string[], entries: Pick<HousePointEntry, "houseId" | "points">[]): Standing[] {
  const rows = houseIds.map((houseId) => ({ houseId, points: entries.filter((e) => e.houseId === houseId).reduce((n, e) => n + e.points, 0) }));
  rows.sort((a, b) => b.points - a.points);
  return rows.map((r) => ({ ...r, rank: rows.findIndex((x) => x.points === r.points) + 1 }));
}
