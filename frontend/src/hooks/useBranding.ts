import { useMemo } from "react";

import { useSettingsVersion } from "@/hooks/settings/useSettings";
import { branding } from "@/services/branding";

/** The school's name, logo and contact, following Settings › School Profile. */
export function useBranding() {
  const version = useSettingsVersion();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` stands for the store
  return useMemo(() => branding(), [version]);
}
