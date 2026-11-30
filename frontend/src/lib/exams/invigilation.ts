/**
 * Invigilation engine (pure): one teacher per room per exam day, never a
 * teacher of a subject written in that room that day, never someone on leave
 * or busy, with duties spread evenly.
 */
export interface DutySlot {
  date: string;
  roomId: string;
  /** Subjects written in the room that day. */
  subjectIds: string[];
}

export interface InvigilatorCandidate {
  id: string;
  name: string;
  /** Subjects the teacher teaches. */
  subjectIds: string[];
  unavailable: (date: string) => boolean;
}

export interface AssignedDuty extends DutySlot {
  teacherId: string | null;
}

export interface RankedInvigilator {
  teacherId: string;
  name: string;
  duties: number;
  reason: string;
}

const eligible = (t: InvigilatorCandidate, slot: DutySlot, takenToday: Set<string>) =>
  !t.unavailable(slot.date) && !takenToday.has(t.id) && !t.subjectIds.some((s) => slot.subjectIds.includes(s));

/** Assigns every slot to the eligible teacher with the fewest duties so far (stable by id). `skip` leaves slots open on purpose. */
export function assignInvigilators(slots: DutySlot[], teachers: InvigilatorCandidate[], skip: (slot: DutySlot, i: number) => boolean = () => false): AssignedDuty[] {
  const load = new Map<string, number>();
  const byDay = new Map<string, Set<string>>();
  // Teachers free on fewer exam days are used first, so the load evens out.
  const dates = [...new Set(slots.map((s) => s.date))];
  const freeDays = new Map(teachers.map((t) => [t.id, dates.filter((d) => !t.unavailable(d)).length]));
  return slots.map((slot, i) => {
    const today = byDay.get(slot.date) ?? new Set<string>();
    byDay.set(slot.date, today);
    if (skip(slot, i)) return { ...slot, teacherId: null };
    const pick = teachers.filter((t) => eligible(t, slot, today)).sort((a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0) || (freeDays.get(a.id) ?? 0) - (freeDays.get(b.id) ?? 0) || a.id.localeCompare(b.id))[0];
    if (!pick) return { ...slot, teacherId: null };
    load.set(pick.id, (load.get(pick.id) ?? 0) + 1);
    today.add(pick.id);
    return { ...slot, teacherId: pick.id };
  });
}

/** Ranked choices for one open slot. */
export function suggestInvigilators(slot: DutySlot, teachers: InvigilatorCandidate[], duties: AssignedDuty[], limit = 3): RankedInvigilator[] {
  const today = new Set(duties.filter((d) => d.date === slot.date && d.teacherId).map((d) => d.teacherId as string));
  const load = new Map<string, number>();
  for (const d of duties) if (d.teacherId) load.set(d.teacherId, (load.get(d.teacherId) ?? 0) + 1);
  return teachers
    .filter((t) => eligible(t, slot, today))
    .map((t) => ({ teacherId: t.id, name: t.name, duties: load.get(t.id) ?? 0 }))
    .sort((a, b) => a.duties - b.duties || a.teacherId.localeCompare(b.teacherId))
    .slice(0, limit)
    .map((x) => ({ ...x, reason: `Free that day · ${x.duties} ${x.duties === 1 ? "duty" : "duties"} so far` }));
}

/** A teacher booked twice on one day, or invigilating their own subject. */
export function dutyConflicts(duties: AssignedDuty[], teachers: InvigilatorCandidate[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const byId = new Map(teachers.map((t) => [t.id, t]));
  for (const d of duties) {
    if (!d.teacherId) continue;
    const k = `${d.teacherId}|${d.date}`;
    if (seen.has(k)) out.push(`${byId.get(d.teacherId)?.name ?? d.teacherId} has two rooms on ${d.date}`);
    seen.add(k);
    const t = byId.get(d.teacherId);
    if (t?.subjectIds.some((s) => d.subjectIds.includes(s))) out.push(`${t.name} invigilates their own subject on ${d.date}`);
    if (t?.unavailable(d.date)) out.push(`${t.name} is not available on ${d.date}`);
  }
  return out;
}
