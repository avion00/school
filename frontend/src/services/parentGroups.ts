/**
 * Parent groups Communication can send to, from Parents › Visits, Volunteers
 * and Financial Aid. Contact ids are guardian ids. Read at send / count time.
 */
import { dateOf, holdsSlot } from "@/lib/parents/appointments";
import { ACCESS_TODAY } from "@/services/accessSession";
import { toolsData } from "@/services/parentToolsStore";
import { parentsData } from "@/services/parentsStore";
import type { ParentGroup } from "@/types/communication";

const nextDay = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

export const parentGroupKey = (group: ParentGroup, skill?: string) => (skill ? `${group}:${skill}` : group);

/** Every group's members, keyed by `parentGroupKey`. */
export function parentGroupIds(): Record<string, string[]> {
  const t = toolsData();
  const volunteers = [...t.volunteers.values()];
  const out: Record<string, string[]> = { volunteers: volunteers.map((v) => v.guardianId) };
  for (const skill of new Set(volunteers.flatMap((v) => v.skills))) out[parentGroupKey("volunteers", skill)] = volunteers.filter((v) => v.skills.includes(skill)).map((v) => v.guardianId);
  const families = parentsData().families;
  out["aid-recipients"] = [...new Set(t.aid.filter((a) => a.status === "approved" || a.status === "partially-approved").flatMap((a) => families.get(a.familyId)?.guardianIds ?? [a.guardianId]))];
  const tomorrow = nextDay(ACCESS_TODAY);
  out["appointments-tomorrow"] = [...new Set(t.appointments.filter((a) => holdsSlot(a) && a.status !== "requested" && dateOf(a.start) === tomorrow).map((a) => a.guardianId))];
  return out;
}

/** Skills volunteers listed, most common first (the audience picker offers one group per skill). */
export function volunteerSkills(): string[] {
  const counts = new Map<string, number>();
  for (const v of toolsData().volunteers.values()) for (const s of v.skills) counts.set(s, (counts.get(s) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([s]) => s);
}
