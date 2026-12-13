/** The platform's upload limits (Platform Settings → Limits & Quotas), live. */
import { useSyncExternalStore } from "react";

import type { UploadLimits } from "@/lib/settings/platform/ops";
import { PLATFORM_DEFAULTS } from "@/lib/settings/platform/schema";
import { enforcedVersion, platformSetting, subscribeEnforced } from "@/services/platform/enforcedRules";

let cache: { version: number; value: UploadLimits } | null = null;

export function uploadLimits(): UploadLimits {
  const version = enforcedVersion();
  if (cache?.version === version) return cache.value;
  const value = {
    imageMb: platformSetting("limits.imageMb", PLATFORM_DEFAULTS["limits.imageMb"]),
    documentMb: platformSetting("limits.documentMb", PLATFORM_DEFAULTS["limits.documentMb"]),
    importMb: platformSetting("limits.importMb", PLATFORM_DEFAULTS["limits.importMb"]),
    allowedTypes: platformSetting("limits.allowedTypes", PLATFORM_DEFAULTS["limits.allowedTypes"]),
  };
  cache = { version, value };
  return value;
}

export function useUploadLimits(): UploadLimits {
  return useSyncExternalStore(subscribeEnforced, uploadLimits, uploadLimits);
}
