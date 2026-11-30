import type { ReactNode } from "react";
import { useLocation, useParams } from "react-router-dom";

import { usePermissions } from "@/components/access/useAccess";
import { ForbiddenView } from "@/components/system/ForbiddenView";
import { routeRequirement, type Requirement } from "@/lib/access/routes";
import type { Permission } from "@/lib/access/permissions";

/** The 403 page, shown where the content would have been. */
export function NoAccess({ need }: { need?: Requirement }) {
  return <ForbiddenView need={need} />;
}

/** Route guard for one requirement. */
export function RequirePermission({ need, children }: { need: Requirement | null; children: ReactNode }) {
  const { meets } = usePermissions();
  return !need || meets(need) ? <>{children}</> : <NoAccess need={need} />;
}

/** Guards whatever page is showing, from the one route table (lib/access/routes). */
export function RouteGuard({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <RequirePermission need={routeRequirement(pathname)}>{children}</RequirePermission>;
}

/** For pages about one class (…/:classId/:sectionId): the user's data scope must include it. */
export function RequireClass({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { classId = "", sectionId = "" } = useParams();
  const { check } = usePermissions();
  const id = sectionId.includes("-") ? sectionId : `${classId}-${sectionId}`;
  return !sectionId || check(permission, { sectionId: id }) ? <>{children}</> : <NoAccess need={{ permission }} />;
}
