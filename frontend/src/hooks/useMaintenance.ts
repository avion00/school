import { useSession } from "@/components/access/useAccess";
import { useSchoolSetting } from "@/hooks/settings/useSettings";

/** Is maintenance mode on, and is the acting person shut out by it? */
export function useMaintenance() {
  const on = useSchoolSetting("system.maintenance");
  const allowed = useSchoolSetting("system.maintenanceRoles");
  const { user } = useSession();
  const exempt = user.roles.some((r) => r.roleId === "school-admin" || allowed.includes(r.roleId));
  return { on, blocked: on && !exempt };
}
