/**
 * "Help" in the main app: the school's office answers requests (Help Desk);
 * everyone else — students, parents, teachers and other staff — asks for help
 * (Help Center for their role).
 */
import { useCurrentUser } from "@/components/access/useAccess";
import { HelpCenter, type HelpRole } from "@/components/support/HelpCenter";

import { HelpDeskPage } from "./HelpDeskPage";

const DESK_ROLES = new Set(["school-admin", "principal"]);

export function HelpPage() {
  const user = useCurrentUser();
  const roles = user.roles.map((r) => r.roleId);
  if (roles.some((r) => DESK_ROLES.has(r))) return <HelpDeskPage />;
  const role: HelpRole = roles.includes("student") ? "student" : roles.includes("parent") ? "parent" : "teacher";
  return <HelpCenter role={role} />;
}
