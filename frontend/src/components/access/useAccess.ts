import { useCallback, useMemo, useSyncExternalStore } from "react";

import { can, effectiveAccess } from "@/lib/access/evaluate";
import type { Permission } from "@/lib/access/permissions";
import { canOpen, meets, type Requirement } from "@/lib/access/routes";
import type { AccessResource } from "@/lib/access/scope";
import { ACCESS_TODAY, getSession, subscribeSession } from "@/services/accessSession";
import { planAllows } from "@/services/platform/plan";

export const useSession = () => useSyncExternalStore(subscribeSession, getSession, getSession);

/** The person the app is acting as (the signed-in user, a demo user, or "view as"). */
export const useCurrentUser = () => useSession().user;

/** `check(permission, record?)` for lists of actions or rows. */
export function usePermissions() {
  const { user, roles } = useSession();
  return useMemo(() => {
    const options = { roles, now: ACCESS_TODAY };
    return {
      user,
      access: effectiveAccess(user, options),
      check: (permission: Permission, resource?: AccessResource) => can(user, permission, resource, options),
      meets: (need: Requirement) => meets(user, need, options),
      // The school's plan, then the person's access.
      canOpen: (path: string) => planAllows(path) && canOpen(user, path, options),
    };
  }, [user, roles]);
}

export function useCan(permission: Permission, resource?: AccessResource): boolean {
  return usePermissions().check(permission, resource);
}

/** True without a permission to check, so primitives can take an optional one. */
export function useMay(permission: Permission | undefined): boolean {
  const { user, roles } = useSession();
  return !permission || can(user, permission, undefined, { roles, now: ACCESS_TODAY });
}

/** Keeps the items without a `permission`, or whose permission the user has. */
export function useAllowed() {
  const { check } = usePermissions();
  return useCallback(<T extends { permission?: Permission }>(items: T[]) => items.filter((i) => !i.permission || check(i.permission)), [check]);
}
