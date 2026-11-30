import type { ReactNode } from "react";

import { useFeature } from "@/hooks/useFeature";
import { FeatureDisabledPage } from "@/routes/system/SystemRoutes";
import type { FeatureFlag } from "@/types/settings";

/** A page of the parent or student app that the school may switch off (Settings › Role Preferences). */
export function FeatureGate({ flag, children }: { flag: FeatureFlag; children: ReactNode }) {
  if (useFeature(flag)) return <>{children}</>;
  return <FeatureDisabledPage />;
}
