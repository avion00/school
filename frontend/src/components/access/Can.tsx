import type { ReactNode } from "react";

import { usePermissions } from "@/components/access/useAccess";
import type { Permission } from "@/lib/access/permissions";
import type { Requirement } from "@/lib/access/routes";
import type { AccessResource } from "@/lib/access/scope";

/**
 * Shows its children only to users with the permission (for this record, or
 * for a whole class / the whole school with `level`). A courtesy for the user:
 * the server enforces the same rule.
 */
export function Can({ permission, resource, level, fallback = null, children }: { permission: Permission; resource?: AccessResource; level?: Requirement["level"]; fallback?: ReactNode; children: ReactNode }) {
  const { check, meets } = usePermissions();
  const allowed = level ? meets({ permission, level }) : check(permission, resource);
  return <>{allowed ? children : fallback}</>;
}
