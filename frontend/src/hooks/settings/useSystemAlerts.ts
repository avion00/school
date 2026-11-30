import { useSyncExternalStore } from "react";

import { useSettingsVersion } from "@/hooks/settings/useSettings";
import { alertsVersion, subscribeAlerts, systemAlerts } from "@/services/systemAutomation";

/** What needs attention (failing integrations, low SMS credits, failed backups, year end). */
export function useSystemAlerts(smsCredits?: number | null) {
  useSyncExternalStore(subscribeAlerts, alertsVersion, alertsVersion);
  useSettingsVersion();
  return systemAlerts(smsCredits);
}
