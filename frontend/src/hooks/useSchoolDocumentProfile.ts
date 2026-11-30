import { useQuery } from "@tanstack/react-query";

import { useSettingsVersion } from "@/hooks/settings/useSettings";
import { schoolProfileNow, schoolProfileService } from "@/services/schoolProfileService";
import { USE_MOCKS } from "@/services/source";

/** The school's letterhead details. On its own, so printing pages don't load the Reports services. */
export function useSchoolDocumentProfile() {
  // A settings change is a new profile: previews never show an outdated letterhead.
  const version = useSettingsVersion();
  return useQuery({
    queryKey: ["reports", "school", version],
    queryFn: schoolProfileService.getProfile,
    initialData: USE_MOCKS ? () => schoolProfileNow() : undefined,
    staleTime: 10 * 60_000,
  });
}
