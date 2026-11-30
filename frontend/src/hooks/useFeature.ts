import { useSyncExternalStore } from "react";

import { resolveValue } from "@/lib/settings/resolve";
import { getSettingsState, subscribeSettings } from "@/services/settingsStore";
import type { FeatureFlag } from "@/types/settings";

/**
 * Is an app feature on for parents or students (Settings › Role Preferences)?
 * The flag's prefix says whose app it is: "parent.fees", "student.results".
 */
export function featureEnabled(flag: FeatureFlag): boolean {
  const role = flag.slice(0, flag.indexOf("."));
  return resolveValue(getSettingsState(), "roles.features", { roleIds: [role] })[flag] ?? true;
}

export function useFeature(flag: FeatureFlag): boolean {
  const get = () => featureEnabled(flag);
  return useSyncExternalStore(subscribeSettings, get, get);
}
