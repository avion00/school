/** How much of a plan limit the current school has used. The data loads on demand. */
import { captureSchool } from "@/lib/tenancy/context";

export async function planUsage(kind: "students" | "smsPerMonth"): Promise<number> {
  const here = captureSchool();
  if (kind === "students") {
    const { studentCount } = await import("@/services/student/mockSource");
    return here(studentCount);
  }
  const { smsUsedThisMonth } = await import("@/services/commStore");
  return here(smsUsedThisMonth);
}
