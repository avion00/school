/** Platform feature flags for school code (Platform Settings → Feature Flags). */
import { flagAllows } from "@/lib/settings/platform/ops";
import { currentSchoolId } from "@/lib/tenancy/context";
import { platformNow } from "@/services/platform/enforcedRules";
import { opsState } from "@/services/platform/platformOpsStore";
import { findSchool } from "@/services/platform/platformStore";

/** Platform feature flags in use. */
export type PlatformFlagKey = "new-report-builder" | "parent-app-meetings" | "face-attendance" | "sms-gateway-off";

/** Does a platform flag let this school use its feature? null = no such flag. */
export function platformFlagAllows(key: string, schoolId: string = currentSchoolId()): boolean | null {
  const { flags, beta } = opsState();
  const flag = flags.find((f) => f.key === key);
  if (!flag) return null;
  const school = findSchool(schoolId);
  return flagAllows(flag, { id: schoolId, planId: school?.planId ?? null, beta: beta.includes(schoolId) }, platformNow());
}
