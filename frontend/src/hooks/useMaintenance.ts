import { useSyncExternalStore } from "react";

import { useSession } from "@/components/access/useAccess";
import { useSchoolSetting } from "@/hooks/settings/useSettings";
import { useTenant } from "@/hooks/useTenant";
import { DEFAULT_MAINTENANCE, maintenanceState, type MaintenanceWindow } from "@/lib/settings/platform/ops";
import { platformLocalMinute, platformSetting, subscribeEnforced } from "@/services/platform/enforcedRules";

const platformWindow = (): MaintenanceWindow => platformSetting("maintenance.window", DEFAULT_MAINTENANCE);

/** Re-checks every 30 seconds too, so a window starts and ends on time. */
function subscribeClock(listener: () => void) {
  const off = subscribeEnforced(listener);
  const timer = window.setInterval(listener, 30_000);
  return () => {
    off();
    window.clearInterval(timer);
  };
}

/**
 * Is maintenance on here, and is the acting person shut out by it? The
 * platform's window (Platform Settings → Maintenance) comes first; then the
 * school's own maintenance mode (Settings › System).
 */
export function useMaintenance() {
  const { schoolId, isPlatform, supportSession } = useTenant();
  const win = useSyncExternalStore(subscribeEnforced, platformWindow, platformWindow);
  const minute = useSyncExternalStore(subscribeClock, platformLocalMinute, platformLocalMinute);
  const schoolOn = useSchoolSetting("system.maintenance");
  const allowed = useSchoolSetting("system.maintenanceRoles");
  const schoolMessage = useSchoolSetting("system.maintenanceMessage");
  const schoolUntil = useSchoolSetting("system.maintenanceUntil");
  const { user } = useSession();
  const roles = user.roles.map((r) => r.roleId);

  const platformLive = maintenanceState(win, schoolId, minute) === "live";
  if (platformLive) {
    // The platform team (and anyone it lets through) keeps working.
    const exempt = isPlatform || !!supportSession || roles.some((r) => win.roles.includes(r));
    return { on: true, blocked: !exempt, byPlatform: true, message: win.message, until: win.until };
  }
  const exempt = roles.some((r) => r === "school-admin" || allowed.includes(r));
  return { on: schoolOn, blocked: schoolOn && !exempt, byPlatform: false, message: schoolMessage, until: schoolUntil };
}
