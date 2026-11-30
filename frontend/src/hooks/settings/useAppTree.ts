import { useAuth } from "@/lib/auth";
import type { AppTree } from "@/lib/settings/homePages";

/** Which app this person uses: its home pages are the ones they can choose. */
export function useAppTree(): AppTree {
  const { user } = useAuth();
  if (user?.is_student) return "student";
  const roles = user?.roles ?? [];
  const staff = roles.some((r) => r !== "Parent" && r !== "Student") || !!user?.is_superuser || !!user?.is_platform_admin;
  if (user?.is_guardian && !staff) return "parent";
  return roles.includes("Teacher") ? "teacher" : "staff";
}
