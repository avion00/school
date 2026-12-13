/** Platform Settings Part B for React: the ops lists, plans and schools to choose from, and a toast-wrapped action helper. */
import { useMemo, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { billingState, billingVersion, subscribeBilling } from "@/services/platform/billingStore";
import { opsState, opsVersion, subscribeOps } from "@/services/platform/platformOpsStore";
import { platformState, platformVersion, subscribePlatform } from "@/services/platform/platformStore";

export function useOps() {
  useSyncExternalStore(subscribeOps, opsVersion, opsVersion);
  return opsState();
}

export interface Choice {
  value: string;
  label: string;
}

/** Plans from Plans & Billing, for "which plans" chips. */
export function usePlanChoices(): Choice[] {
  const v = useSyncExternalStore(subscribeBilling, billingVersion, billingVersion);
  return useMemo(() => {
    void v;
    return billingState().plans.filter((p) => p.status !== "archived").map((p) => ({ value: p.id, label: p.name }));
  }, [v]);
}

/** Schools that aren't closed, for "which schools" chips. */
export function useSchoolChoices(): Choice[] {
  const v = useSyncExternalStore(subscribePlatform, platformVersion, platformVersion);
  return useMemo(() => {
    void v;
    return platformState()
      .schools.filter((s) => s.status !== "archived")
      .map((s) => ({ value: s.id, label: s.name }));
  }, [v]);
}

/** Runs a service call; shows its plain error as a toast. Returns whether it worked. */
export function act(run: () => unknown, success?: string): boolean {
  try {
    run();
    if (success) toast.success(success);
    return true;
  } catch (e) {
    toast.error((e as Error).message);
    return false;
  }
}
