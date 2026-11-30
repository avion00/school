import { useMemo } from "react";

import { usePermissions } from "@/components/access/useAccess";
import { useSettingsVersion } from "@/hooks/settings/useSettings";
import { canOverride } from "@/lib/settings/resolve";
import { SETTING_KEYS, settingDef, type SettingKey } from "@/lib/settings/schema";
import { SECTIONS } from "@/lib/settings/sections";
import { getSettingsState, settingsContext } from "@/services/settingsStore";
import type { SettingsSectionId } from "@/types/settings";

/** The Settings sections this person may open, and the shared settings they may change for themselves. */
export function useVisibleSections() {
  const { canOpen, user } = usePermissions();
  const version = useSettingsVersion();
  return useMemo(() => {
    const sections = SECTIONS.filter((s) => canOpen(`/settings/${s.id}`));
    const state = getSettingsState();
    const context = settingsContext();
    const personal = new Set<SettingKey>(SETTING_KEYS.filter((k) => settingDef(k).personal && canOverride(state, k, context)));
    return { sections, ids: new Set<SettingsSectionId>(sections.map((s) => s.id)), personal };
    // `user` and `version` decide the answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canOpen, user, version]);
}
