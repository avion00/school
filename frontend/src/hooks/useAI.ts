/** AI availability for React: re-renders when the platform switch, the plan or the school setting changes. */
import { useSyncExternalStore } from "react";

import type { AiFeatureId } from "@/lib/settings/platform/ops";
import { aiGloballyOn, isAIEnabled, subscribeAI } from "@/services/aiAvailability";

export function useAIEnabled(feature: AiFeatureId): boolean {
  const get = () => isAIEnabled(feature);
  return useSyncExternalStore(subscribeAI, get, get);
}

/** False while the platform's AI kill switch is on (show the "temporarily unavailable" note). */
export function useAIGloballyOn(): boolean {
  return useSyncExternalStore(subscribeAI, aiGloballyOn, aiGloballyOn);
}
