/**
 * Financial aid: a weighted rubric (0–100), the aid budget, the two-person
 * approval rule and what an approved decision does to the family's fees.
 */
import type { AidApplication, AidCriterion, AidDecision, AidRules, IncomeBand } from "@/types/parents";

export const AID_CRITERIA: { id: AidCriterion; label: string; help: string }[] = [
  { id: "income", label: "Household income", help: "Lower income scores higher." },
  { id: "earners", label: "Earning members", help: "Fewer earners for the household's size scores higher." },
  { id: "siblings", label: "Siblings at school", help: "More children at the school scores higher." },
  { id: "results", label: "Previous results", help: "Better recent results score higher." },
  { id: "circumstances", label: "Special circumstances", help: "Illness, loss of a parent, disaster and similar." },
];

export const DEFAULT_AID_WEIGHTS: Record<AidCriterion, number> = { income: 35, earners: 20, siblings: 15, results: 15, circumstances: 15 };

const INCOME_SCORE: Record<IncomeBand, number> = { "below-25k": 10, "25k-50k": 7, "50k-100k": 4, "above-100k": 1 };

export interface AidFacts {
  incomeBand: IncomeBand;
  members: number;
  earningMembers: number;
  /** Children of the family at the school. */
  siblings: number;
  /** Average result, percent; null when there are none yet. */
  resultsPct: number | null;
  specialCircumstances: boolean;
}

/** Each criterion scored 0–10 from the facts; a reviewer's score replaces the computed one. */
export function criterionScores(facts: AidFacts, overrides: Partial<Record<AidCriterion, number>> = {}): Record<AidCriterion, number> {
  const perEarner = facts.members / Math.max(1, facts.earningMembers);
  const computed: Record<AidCriterion, number> = {
    income: INCOME_SCORE[facts.incomeBand],
    earners: facts.earningMembers === 0 ? 10 : Math.min(10, Math.round(perEarner * 2)),
    siblings: Math.min(10, Math.max(0, (facts.siblings - 1) * 4)),
    results: facts.resultsPct === null ? 5 : Math.round(Math.min(100, Math.max(0, facts.resultsPct)) / 10),
    circumstances: facts.specialCircumstances ? 10 : 0,
  };
  const out = { ...computed };
  for (const [k, v] of Object.entries(overrides) as [AidCriterion, number][]) out[k] = Math.min(10, Math.max(0, Math.round(v)));
  return out;
}

/** Weighted total, 0–100, and each criterion's share of it. */
export function aidScore(scores: Record<AidCriterion, number>, weights: Record<AidCriterion, number> = DEFAULT_AID_WEIGHTS) {
  const total = Object.values(weights).reduce((n, w) => n + w, 0) || 1;
  const parts = AID_CRITERIA.map((c) => ({ ...c, score: scores[c.id], weight: weights[c.id], points: (scores[c.id] / 10) * (weights[c.id] / total) * 100 }));
  return { total: Math.round(parts.reduce((n, p) => n + p.points, 0)), parts: parts.map((p) => ({ ...p, points: Math.round(p.points * 10) / 10 })) };
}

/** Rupees per year a decision costs, given the family's yearly fees. */
export const decisionCost = (d: Pick<AidDecision, "percent" | "amount">, yearlyFees: number) => (d.amount > 0 ? Math.min(d.amount, yearlyFees) : Math.round((yearlyFees * d.percent) / 100));

/** Used and left of the year's aid budget, after `extra` more (a decision being considered). */
export function budgetStatus(budget: number, committed: number[], extra = 0) {
  const used = committed.reduce((n, x) => n + x, 0);
  const after = used + extra;
  return { budget, used, left: budget - used, after, leftAfter: budget - after, pct: budget ? Math.round((used / budget) * 100) : 0, over: after > budget };
}

export type AidStep = "recommend" | "approve";

/**
 * The two-person rule: someone recommends, then a different person with the
 * approving role approves. Returns why `userId` can't take `step`, or null.
 */
export function approvalProblem(app: Pick<AidApplication, "status" | "reviewers">, step: AidStep, userId: string, userRoles: string[], rules: Pick<AidRules, "recommendRole" | "approveRole">): string | null {
  if (app.status === "approved" || app.status === "partially-approved" || app.status === "rejected") return "This application is already decided.";
  if (app.status === "draft") return "The application hasn't been submitted yet.";
  const recommended = app.reviewers.find((r) => r.step === "recommend" && r.decision === "recommended");
  if (step === "recommend") {
    if (recommended) return "It has already been recommended.";
    if (!userRoles.includes(rules.recommendRole) && !userRoles.includes(rules.approveRole)) return "You can't review aid applications.";
    return null;
  }
  if (!recommended) return "Someone has to recommend it first.";
  if (recommended.id === userId) return "A second person has to approve what you recommended.";
  if (!userRoles.includes(rules.approveRole)) return "Only the principal can give the final approval.";
  return null;
}

/** What the family pays before and after a decision, per invoice and per year. */
export function concessionPreview(decision: Pick<AidDecision, "percent" | "amount">, yearlyFees: number, invoicesPerYear = 12) {
  const off = decisionCost(decision, yearlyFees);
  const percent = yearlyFees ? Math.round((off / yearlyFees) * 1000) / 10 : 0;
  return {
    percent,
    yearly: { before: yearlyFees, off, after: yearlyFees - off },
    perInvoice: { before: Math.round(yearlyFees / invoicesPerYear), off: Math.round(off / invoicesPerYear), after: Math.round((yearlyFees - off) / invoicesPerYear) },
  };
}
