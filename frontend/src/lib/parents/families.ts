import type { Family, Guardian, GuardianLink, Relation } from "@/types/parents";

/** Students who share any guardian belong to one family (union–find over links). */
export function deriveFamilies(links: Pick<GuardianLink, "guardianId" | "studentId">[]): { guardianIds: string[]; studentIds: string[] }[] {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let c = x;
    while (parent.get(c) !== r) {
      const next = parent.get(c)!;
      parent.set(c, r);
      c = next;
    }
    return r;
  };
  const add = (x: string) => !parent.has(x) && parent.set(x, x);
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  for (const l of links) {
    const g = `g:${l.guardianId}`;
    const s = `s:${l.studentId}`;
    add(g);
    add(s);
    union(g, s);
  }
  const groups = new Map<string, { guardianIds: string[]; studentIds: string[] }>();
  for (const key of parent.keys()) {
    const root = find(key);
    const group = groups.get(root) ?? { guardianIds: [], studentIds: [] };
    (key.startsWith("g:") ? group.guardianIds : group.studentIds).push(key.slice(2));
    groups.set(root, group);
  }
  return [...groups.values()].map((g) => ({ guardianIds: g.guardianIds.sort(), studentIds: g.studentIds.sort() }));
}

const PAYER_ORDER: Relation[] = ["father", "mother", "guardian", "grandparent", "sibling", "other"];

/** Who pays for the family: a fee-payer link first, then the primary contact, then father → mother → others. */
export function pickPrimaryPayer(guardianIds: string[], links: GuardianLink[]): string | null {
  const mine = links.filter((l) => guardianIds.includes(l.guardianId));
  const payer = mine.find((l) => l.isFeePayer) ?? mine.find((l) => l.isPrimaryContact);
  if (payer) return payer.guardianId;
  const ranked = [...mine].sort((a, b) => PAYER_ORDER.indexOf(a.relation) - PAYER_ORDER.indexOf(b.relation));
  return ranked[0]?.guardianId ?? guardianIds[0] ?? null;
}

/** "Thapa family": the surname most of the family's guardians share. */
export function familyName(guardians: Pick<Guardian, "lastName">[]): string {
  const counts = new Map<string, number>();
  for (const g of guardians) if (g.lastName) counts.set(g.lastName, (counts.get(g.lastName) ?? 0) + 1);
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return best ? `${best} family` : "Family";
}

/** What Finance needs to add up a family's dues: whose fees, and who is asked to pay. */
export interface FamilyDuesInput {
  familyId: string;
  studentIds: string[];
  payerGuardianId: string | null;
}

export function familyDuesInput(family: Pick<Family, "id" | "studentIds" | "primaryPayerGuardianId">): FamilyDuesInput {
  return { familyId: family.id, studentIds: [...family.studentIds], payerGuardianId: family.primaryPayerGuardianId };
}

/** Adds up dues per family from per-student dues (rupees). */
export function familyDues(families: FamilyDuesInput[], duesByStudent: Map<string, { amount: number; overdue: boolean }>) {
  return families.map((f) => {
    let amount = 0;
    let overdue = false;
    for (const id of f.studentIds) {
      const d = duesByStudent.get(id);
      if (!d) continue;
      amount += d.amount;
      overdue ||= d.overdue;
    }
    return { familyId: f.familyId, amount, overdue };
  });
}

/** 1 for the eldest-enrolled child, 2 for the next… (sibling discounts). */
export function childNumber(studentId: string, family: Pick<Family, "studentIds"> | null): number {
  if (!family) return 1;
  const i = family.studentIds.indexOf(studentId);
  return i < 0 ? 1 : i + 1;
}
