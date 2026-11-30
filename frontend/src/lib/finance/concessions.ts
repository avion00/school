/**
 * How concessions apply:
 *  - in a fixed order (staff → scholarship → sibling → custom → early payment);
 *  - each one takes its percent of what is still owed on an eligible line, so
 *    stacked discounts compound instead of adding up;
 *  - the total on a line never exceeds the line (or `maxPercent` of it).
 */
import { percentOf, sumMoney } from "@/lib/finance/money";
import type { ConcessionKind, ConcessionRule, Paisa } from "@/types/finance";

export const CONCESSION_ORDER: Record<ConcessionKind, number> = { staff: 1, scholarship: 2, sibling: 3, custom: 4, early: 5 };

/** One discount a student is entitled to. */
export interface Grant {
  id: string;
  kind: ConcessionKind;
  label: string;
  percent: number;
  scope: "tuition" | "all";
}

export interface DiscountableLine {
  id: string;
  categoryId: string;
  amount: Paisa;
}

export interface ConcessionResult {
  lines: { id: string; concession: Paisa; labels: string[] }[];
  total: Paisa;
}

export const TUITION_CATEGORY = "tuition";

export const orderGrants = (grants: Grant[]) => [...grants].sort((a, b) => CONCESSION_ORDER[a.kind] - CONCESSION_ORDER[b.kind] || a.id.localeCompare(b.id));

export function applyConcessions(lines: DiscountableLine[], grants: Grant[], { maxPercent = 100 }: { maxPercent?: number } = {}): ConcessionResult {
  const ordered = orderGrants(grants);
  const result = lines.map((line) => {
    const cap = percentOf(line.amount, Math.min(100, maxPercent));
    let concession = 0;
    const labels: string[] = [];
    for (const g of ordered) {
      if (g.scope === "tuition" && line.categoryId !== TUITION_CATEGORY) continue;
      const take = Math.min(percentOf(line.amount - concession, g.percent), cap - concession);
      if (take <= 0) continue;
      concession += take;
      labels.push(g.label);
    }
    return { id: line.id, concession, labels };
  });
  return { lines: result, total: sumMoney(result.map((l) => l.concession)) };
}

export interface StudentDiscountFacts {
  /** 1 for the eldest (or only) child at the school. */
  childNumber: number;
  staffChild: boolean;
  classId?: string;
}

/** The grants the school's rules give a student (early payment is applied at the counter, not here). */
export function ruleGrants(facts: StudentDiscountFacts, rules: ConcessionRule[]): Grant[] {
  const grants: Grant[] = [];
  for (const rule of rules) {
    if (!rule.enabled || rule.kind === "early") continue;
    if (rule.kind === "custom") {
      if (rule.classId && rule.classId === facts.classId) grants.push({ id: rule.id, kind: "custom", label: `${rule.name} ${rule.percent}%`, percent: rule.percent, scope: rule.scope });
    } else if (rule.kind === "staff") {
      if (facts.staffChild) grants.push({ id: rule.id, kind: "staff", label: `Staff child ${rule.percent}%`, percent: rule.percent, scope: rule.scope });
    } else if (rule.kind === "sibling") {
      const tier = [...(rule.tiers ?? [])].sort((a, b) => b.child - a.child).find((t) => facts.childNumber >= t.child);
      if (tier) grants.push({ id: rule.id, kind: "sibling", label: `Sibling ${tier.percent}%`, percent: tier.percent, scope: rule.scope });
    }
  }
  return grants;
}

/** A discount worth more than the limit each month goes to approval. */
export const needsDiscountApproval = (monthly: Paisa, limit: Paisa) => monthly > limit;
