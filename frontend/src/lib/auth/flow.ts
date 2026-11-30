/** The steps between a right password and being signed in. Pure. */
import { mustUseTwoStep, type SecurityRules } from "@/lib/access/security";

import type { Account } from "./accounts";

export type SignInStep = "two-step" | "new-password" | "offer-two-step" | "done";

export interface FlowState {
  /** The 2-step code was entered. */
  verified: boolean;
  /** The new password was set. */
  passwordSet: boolean;
  /** The offer to turn 2-step on was answered. */
  offered: boolean;
}

export const NEW_FLOW: FlowState = { verified: false, passwordSet: false, offered: false };

/** Does this account have to give a code? Its role requires it, or the person turned it on. */
export const needsTwoStep = (account: Pick<Account, "twoStep">, roleIds: string[], rules: Pick<SecurityRules, "twoStepRoles">) => account.twoStep || mustUseTwoStep(roleIds, rules);

export function nextStep(account: Pick<Account, "twoStep" | "mustChangePassword">, roleIds: string[], rules: Pick<SecurityRules, "twoStepRoles">, state: FlowState): SignInStep {
  if (needsTwoStep(account, roleIds, rules) && !state.verified) return "two-step";
  if (account.mustChangePassword && !state.passwordSet) return "new-password";
  // After a first sign-in, someone without 2-step is asked once (it can be skipped).
  if (state.passwordSet && !state.offered && !needsTwoStep(account, roleIds, rules)) return "offer-two-step";
  return "done";
}
