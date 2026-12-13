import { useSyncExternalStore } from "react";

import { resolveValue } from "@/lib/settings/resolve";
import { platformFlagAllows, type PlatformFlagKey } from "@/services/platformFlags";
import { subscribeOps } from "@/services/platform/platformOpsStore";
import { subscribePlatform } from "@/services/platform/platformStore";
import { getSettingsState, subscribeSettings } from "@/services/settingsStore";
import type { FeatureFlag } from "@/types/settings";

export type { PlatformFlagKey };

/**
 * Is a feature on here? Platform flags come first (a kill switch, then the
 * flag's targeting); for parent and student app features the school's Role
 * Preferences decide next (the prefix says whose app: "parent.fees").
 */
export function featureEnabled(flag: FeatureFlag | PlatformFlagKey): boolean {
  const platform = platformFlagAllows(flag);
  if (platform === false) return false;
  if (!flag.includes(".")) return platform === true;
  const role = flag.slice(0, flag.indexOf("."));
  return resolveValue(getSettingsState(), "roles.features", { roleIds: [role] })[flag as FeatureFlag] ?? true;
}

const subscribe = (listener: () => void) => {
  const off = [subscribeSettings(listener), subscribeOps(listener), subscribePlatform(listener)];
  return () => off.forEach((f) => f());
};

export function useFeature(flag: FeatureFlag | PlatformFlagKey): boolean {
  const get = () => featureEnabled(flag);
  return useSyncExternalStore(subscribe, get, get);
}
