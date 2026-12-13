import { createContext, useContext, useMemo } from "react";

import type { SearchHit } from "@/components/settings/module/SettingsSearch";
import { searchPlatformSettings } from "@/lib/settings/platform/sections";

import { PLATFORM_SECTION_ICON } from "./meta";

export const ReviewContext = createContext<() => void>(() => {});

/** Opens the Review Changes drawer. */
export const useOpenReview = () => useContext(ReviewContext);

/** Search over platform settings, in the shape the settings search box takes. */
export function usePlatformSettingsSearch() {
  return useMemo(
    () => (query: string): SearchHit[] => searchPlatformSettings(query, { limit: 8 }).map((r) => ({ id: r.id, label: r.label, where: r.where, to: r.to, icon: PLATFORM_SECTION_ICON[r.section] })),
    [],
  );
}
