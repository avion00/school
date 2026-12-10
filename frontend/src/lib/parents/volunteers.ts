/**
 * Volunteer matching: who suits a shift (skills, availability, background
 * check), spreading requests fairly (people asked least go first), and hours.
 */
import type { Volunteer, VolunteerShift } from "@/types/parents";

/** Roles with children that need a completed background check. */
export const CHECKED_ROLES = ["First aid", "Classroom helper", "Trip escort", "Reading buddy"];

export interface Match {
  guardianId: string;
  score: number;
  reasons: string[];
}

const isWeekend = (date: string) => {
  const d = new Date(`${date}T12:00:00`).getDay();
  // Nepal's weekend is Saturday; Sunday counts as a weekend for availability too.
  return d === 6 || d === 0;
};

/** Volunteers who can take this shift, best first. Excludes anyone already on it or busy that day. */
export function matchVolunteers(shift: VolunteerShift, volunteers: Volunteer[], busyIds: Set<string> = new Set()): Match[] {
  const taken = new Set(shift.assignedGuardianIds);
  const needsCheck = CHECKED_ROLES.includes(shift.role);
  const maxHours = Math.max(1, ...volunteers.map((v) => v.hoursLogged));
  const maxAsked = Math.max(1, ...volunteers.map((v) => v.timesAsked));
  return volunteers
    .filter((v) => !taken.has(v.guardianId) && !busyIds.has(v.guardianId))
    .filter((v) => !needsCheck || v.backgroundCheckStatus === "done")
    .filter((v) => v.availability === "events-only" || (v.availability === "weekends") === isWeekend(shift.date))
    .map((v) => {
      const reasons: string[] = [];
      let score = 0;
      if (shift.skill && v.skills.includes(shift.skill)) {
        score += 50;
        reasons.push(`Skill: ${shift.skill}`);
      }
      if (v.interests.some((i) => shift.role.toLowerCase().includes(i.toLowerCase()))) {
        score += 10;
        reasons.push("Interested in this kind of role");
      }
      // Fairness: people asked less and with fewer hours come first.
      const fresh = Math.round(25 * (1 - v.timesAsked / maxAsked) + 15 * (1 - v.hoursLogged / maxHours));
      score += fresh;
      if (v.timesAsked === 0) reasons.push("Not asked yet this term");
      if (needsCheck) reasons.push("Background check done");
      return { guardianId: v.guardianId, score, reasons };
    })
    .sort((a, b) => b.score - a.score || a.guardianId.localeCompare(b.guardianId));
}

/**
 * Proposed people for every open shift: nobody twice on the same day, and
 * each pick counts as "asked" for the next shift so requests spread out.
 */
export function autoMatch(shifts: VolunteerShift[], volunteers: Volunteer[]): Map<string, Match[]> {
  const pool = volunteers.map((v) => ({ ...v }));
  const byDate = new Map<string, Set<string>>();
  for (const s of shifts) for (const id of s.assignedGuardianIds) (byDate.get(s.date) ?? byDate.set(s.date, new Set()).get(s.date)!).add(id);
  const out = new Map<string, Match[]>();
  for (const s of [...shifts].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    const open = s.needed - s.assignedGuardianIds.length;
    if (open <= 0 || s.status === "done") continue;
    const busy = byDate.get(s.date) ?? new Set<string>();
    const picks = matchVolunteers(s, pool, busy).slice(0, open);
    for (const p of picks) {
      busy.add(p.guardianId);
      pool.find((v) => v.guardianId === p.guardianId)!.timesAsked++;
    }
    byDate.set(s.date, busy);
    out.set(s.id, picks);
  }
  return out;
}

/** Hours for each volunteer from shifts they checked in to, plus earlier logged hours. */
export function hoursTotals(volunteers: Volunteer[], shifts: VolunteerShift[]): Map<string, number> {
  const out = new Map(volunteers.map((v) => [v.guardianId, v.hoursLogged]));
  for (const s of shifts) if (s.status === "done") for (const id of s.checkedInGuardianIds) out.set(id, (out.get(id) ?? 0) + s.hours);
  return out;
}

/** People per skill, most common first. */
export function skillCounts(volunteers: Volunteer[]): { skill: string; count: number }[] {
  const m = new Map<string, number>();
  for (const v of volunteers) for (const s of v.skills) m.set(s, (m.get(s) ?? 0) + 1);
  return [...m.entries()].map(([skill, count]) => ({ skill, count })).sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill));
}
