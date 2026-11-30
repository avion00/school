/**
 * Maker–checker: whoever asks for a refund, void, large discount or large
 * expense can never approve it; someone in a different role has to.
 */
import type { ApprovalKind, ApprovalRequest, ApprovalRule, ApprovalRuleKind, FinanceRole, FinanceUser, Paisa } from "@/types/finance";

export const ROLE_LABEL: Record<FinanceRole, string> = { principal: "Principal", accountant: "Accountant", cashier: "Cashier" };

/** Late-fee waivers follow the discount rule. */
export const ruleKindOf = (kind: ApprovalKind): ApprovalRuleKind => (kind === "waiver" ? "discount" : kind);

export const ruleFor = (rules: ApprovalRule[], kind: ApprovalKind) => rules.find((r) => r.kind === ruleKindOf(kind));

/** Does this action have to wait for approval? (A threshold of 0 means always.) */
export function requiresApproval(rules: ApprovalRule[], kind: ApprovalKind, amount: Paisa): boolean {
  const rule = ruleFor(rules, kind);
  return Boolean(rule?.enabled) && amount > (rule?.threshold ?? 0);
}

/** The role that should decide a request made by `maker`. */
export function approverFor(rules: ApprovalRule[], kind: ApprovalKind, maker: FinanceRole): "principal" | "accountant" {
  const set = ruleFor(rules, kind)?.approver ?? "principal";
  if (set !== maker) return set;
  return set === "principal" ? "accountant" : "principal";
}

export type Decision = { ok: true } | { ok: false; reason: string };

export function canDecide(request: Pick<ApprovalRequest, "kind" | "status" | "requestedBy">, user: FinanceUser, rules: ApprovalRule[]): Decision {
  if (request.status !== "pending") return { ok: false, reason: "This request has already been decided." };
  if (user.id === request.requestedBy.id) return { ok: false, reason: "You can't approve your own request." };
  if (user.role === request.requestedBy.role) return { ok: false, reason: "It needs someone in a different role." };
  if (user.role === "cashier") return { ok: false, reason: "Cashiers can't approve." };
  const needed = approverFor(rules, request.kind, request.requestedBy.role);
  // The principal may decide anything they didn't ask for.
  if (user.role !== needed && user.role !== "principal") return { ok: false, reason: `Needs the ${ROLE_LABEL[needed]}.` };
  return { ok: true };
}
