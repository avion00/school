import { useSyncExternalStore } from "react";

import { platformCan, type PlatformPermission } from "@/lib/access/platform";
import { getMockSession, platformUserOf } from "@/services/platform/authSession";
import { platformVersion, subscribePlatform } from "@/services/platform/platformStore";

/** Whether the signed-in platform person holds a permission (follows the platform store). */
export function usePlatformCan(permission: PlatformPermission) {
  useSyncExternalStore(subscribePlatform, platformVersion, platformVersion);
  return platformCan(platformUserOf(getMockSession()?.identityId)?.platformRoles ?? [], permission);
}
