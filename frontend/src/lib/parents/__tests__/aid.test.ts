import { describe, expect, it } from "vitest";

import { aidScore, approvalProblem, budgetStatus, concessionPreview, criterionScores, DEFAULT_AID_WEIGHTS } from "@/lib/parents/aid";
import type { AidReviewer } from "@/types/parents";

const facts = { incomeBand: "below-25k" as const, members: 6, earningMembers: 1, siblings: 2, resultsPct: 80, specialCircumstances: false };
const rules = { recommendRole: "accountant", approveRole: "principal" };

describe("rubric", () => {
  it("scores each criterion from the facts, reviewer scores winning", () => {
    expect(criterionScores(facts)).toEqual({ income: 10, earners: 10, siblings: 4, results: 8, circumstances: 0 });
    expect(criterionScores(facts, { circumstances: 7, results: 14 })).toMatchObject({ circumstances: 7, results: 10 });
  });

  it("weights the scores into a 0–100 total", () => {
    expect(aidScore(criterionScores(facts)).total).toBe(35 + 20 + 6 + 12);
    expect(aidScore({ income: 10, earners: 10, siblings: 10, results: 10, circumstances: 10 }).total).toBe(100);
    expect(aidScore({ income: 10, earners: 0, siblings: 0, results: 0, circumstances: 0 }, { ...DEFAULT_AID_WEIGHTS, income: 100, earners: 0, siblings: 0, results: 0, circumstances: 0 }).total).toBe(100);
  });
});

describe("budget", () => {
  it("tracks used, left and what a decision would leave", () => {
    expect(budgetStatus(1_200_000, [500_000, 340_000], 36_000)).toMatchObject({ used: 840_000, left: 360_000, leftAfter: 324_000, pct: 70, over: false });
    expect(budgetStatus(100, [90], 20).over).toBe(true);
  });
});

describe("two-person approval", () => {
  const recommended: AidReviewer = { id: "u-acc", name: "Accountant", step: "recommend", decision: "recommended" };
  const app = (reviewers: AidReviewer[]) => ({ status: "under-review" as const, reviewers });

  it("needs a recommendation before approval", () => {
    expect(approvalProblem(app([]), "approve", "u-pr", ["principal"], rules)).toMatch(/recommend it first/);
    expect(approvalProblem(app([]), "recommend", "u-acc", ["accountant"], rules)).toBeNull();
  });

  it("won't let the recommender approve, nor a non-principal", () => {
    expect(approvalProblem(app([{ ...recommended, id: "u-pr" }]), "approve", "u-pr", ["principal"], rules)).toMatch(/second person/);
    expect(approvalProblem(app([recommended]), "approve", "u-x", ["accountant"], rules)).toMatch(/Only the principal/);
    expect(approvalProblem(app([recommended]), "approve", "u-pr", ["principal"], rules)).toBeNull();
  });

  it("refuses decided applications", () => {
    expect(approvalProblem({ status: "approved", reviewers: [] }, "approve", "u", ["principal"], rules)).toMatch(/already decided/);
  });
});

describe("concession preview", () => {
  it("shows yearly and per-invoice amounts before and after", () => {
    expect(concessionPreview({ percent: 50, amount: 0 }, 72_000)).toEqual({ percent: 50, yearly: { before: 72_000, off: 36_000, after: 36_000 }, perInvoice: { before: 6_000, off: 3_000, after: 3_000 } });
    expect(concessionPreview({ percent: 0, amount: 18_000 }, 72_000).percent).toBe(25);
  });
});
