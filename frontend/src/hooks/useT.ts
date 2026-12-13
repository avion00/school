import { useCallback, useSyncExternalStore } from "react";

import { t, uiLanguage } from "@/lib/i18n/t";
import { platformSettingsVersion, subscribePlatformSettings } from "@/services/platform/platformSettingsStore";

/** `t()` for components: follows translation edits made in Platform Settings. */
export function useT(language?: string) {
  const version = useSyncExternalStore(subscribePlatformSettings, platformSettingsVersion, platformSettingsVersion);
  const lang = language ?? uiLanguage();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the version stands for the edits t() reads
  return useCallback((key: string) => t(key, lang), [lang, version]);
}
