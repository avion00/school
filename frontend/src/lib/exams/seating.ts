/**
 * Seating engine (pure, seeded): fill exam rooms so students of the same
 * class never sit side by side or front-to-back, with an optional empty seat
 * between students, siblings in different rooms, and ground-floor rooms
 * first for students with special needs.
 */
import { mulberry32 } from "@/lib/exams/random";
import type { ExamRoom, SeatingRules } from "@/types/exam";

export interface SeatStudent {
  id: string;
  classId: string;
  /** Same key = siblings (guardian phone). */
  siblingKey?: string;
  specialNeeds?: boolean;
}

export interface Seat {
  roomId: string;
  row: number;
  col: number;
  studentId: string;
  classId: string;
}

export interface SeatingResult {
  seats: Seat[];
  unseated: string[];
}

/** Seats of a room in fill order; with a gap seat only every other column is used. */
export function usableSeats(room: ExamRoom, gapSeat: boolean): { row: number; col: number }[] {
  const out: { row: number; col: number }[] = [];
  for (let r = 0; r < room.rows; r++) for (let c = 0; c < room.cols; c++) if (!gapSeat || c % 2 === 0) out.push({ row: r, col: c });
  return out;
}

export const adjacent = (a: Pick<Seat, "roomId" | "row" | "col">, b: Pick<Seat, "roomId" | "row" | "col">) => a.roomId === b.roomId && Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;

export function generateSeating(students: SeatStudent[], rooms: ExamRoom[], rules: SeatingRules, seed = 1): SeatingResult {
  const rand = mulberry32(seed);
  const shuffle = <T,>(list: T[]) => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  // Pools by class; special-needs students go first so they land on the ground floor.
  const pools = new Map<string, SeatStudent[]>();
  for (const s of shuffle(students)) pools.set(s.classId, [...(pools.get(s.classId) ?? []), s]);
  for (const [k, list] of pools) pools.set(k, rules.groundFloorSpecialNeeds ? [...list.filter((s) => s.specialNeeds), ...list.filter((s) => !s.specialNeeds)] : list);
  const orderedRooms = [...rooms].sort((a, b) => a.floor - b.floor || a.name.localeCompare(b.name));
  const seats: Seat[] = [];

  const take = (classId: string, siblingsInRoom: Set<string>): SeatStudent | null => {
    const list = pools.get(classId) ?? [];
    const i = rules.separateSiblings ? list.findIndex((s) => !s.siblingKey || !siblingsInRoom.has(s.siblingKey)) : list.length ? 0 : -1;
    if (i < 0) return null;
    const [s] = list.splice(i, 1);
    return s;
  };
  const largest = (exclude: string | null) =>
    [...pools.entries()].filter(([k, l]) => l.length && k !== exclude).sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? null;

  for (const room of orderedRooms) {
    // Two classes per room on a checkerboard: no same-class neighbours.
    const a = largest(null);
    if (!a) break;
    const b = rules.mixClasses ? largest(a) : a;
    const siblings = new Set<string>();
    for (const pos of usableSeats(room, rules.gapSeat)) {
      const want = (pos.row + (rules.gapSeat ? pos.col / 2 : pos.col)) % 2 === 0 ? a : (b ?? a);
      // A class without students left leaves the seat empty rather than seating neighbours of one class.
      const s = take(want, siblings) ?? (!rules.mixClasses ? null : null);
      if (!s) continue;
      if (s.siblingKey) siblings.add(s.siblingKey);
      seats.push({ roomId: room.id, row: pos.row, col: pos.col, studentId: s.id, classId: s.classId });
    }
  }
  const unseated = [...pools.values()].flat().map((s) => s.id);
  return { seats, unseated };
}

/** Same-class neighbours in a plan (should be none when classes are mixed). */
export function sameClassNeighbours(seats: Seat[]): [Seat, Seat][] {
  const at = new Map(seats.map((s) => [`${s.roomId}|${s.row}|${s.col}`, s]));
  const out: [Seat, Seat][] = [];
  for (const s of seats) {
    for (const [dr, dc] of [[0, 1], [1, 0]]) {
      const n = at.get(`${s.roomId}|${s.row + dr}|${s.col + dc}`);
      if (n && n.classId === s.classId) out.push([s, n]);
    }
  }
  return out;
}

/** Can two students trade seats without seating classmates side by side? */
export function validateSeatSwap(seats: Seat[], aId: string, bId: string): { ok: boolean; reason: string | null } {
  const a = seats.find((s) => s.studentId === aId);
  const b = seats.find((s) => s.studentId === bId);
  if (!a || !b) return { ok: false, reason: "Student not seated" };
  const swapped = seats.map((s) => (s.studentId === aId ? { ...s, studentId: b.studentId, classId: b.classId } : s.studentId === bId ? { ...s, studentId: a.studentId, classId: a.classId } : s));
  const clash = sameClassNeighbours(swapped).find(([x, y]) => [x.studentId, y.studentId].some((id) => id === aId || id === bId));
  return clash ? { ok: false, reason: "Two students of the same class would sit side by side" } : { ok: true, reason: null };
}
