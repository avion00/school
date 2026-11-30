/**
 * Sensitive actions ask for a 6-digit code once per session before they run.
 * `withTwoStep("users.edit", () => save())` from anywhere; <TwoStepHost/>
 * shows the dialog.
 */
import type { Permission } from "@/lib/access/permissions";
import { sessionNeedsCode, setVerified } from "@/services/accessSession";

export interface PendingVerification {
  permission: Permission;
  run: () => void;
}

let pending: PendingVerification | null = null;
const listeners = new Set<() => void>();

const publish = (next: PendingVerification | null) => {
  pending = next;
  listeners.forEach((l) => l());
};

export const getPendingVerification = () => pending;

export function subscribeVerification(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function withTwoStep(permission: Permission, run: () => void) {
  if (!sessionNeedsCode(permission)) run();
  else publish({ permission, run });
}

export function completeVerification() {
  const action = pending;
  publish(null);
  if (!action) return;
  setVerified(true);
  action.run();
}

export const cancelVerification = () => publish(null);
