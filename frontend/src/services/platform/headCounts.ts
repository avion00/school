/** Head-counts of one school, read inside its partition. Nothing else leaves it. */
import { withTenant } from "@/lib/tenancy/context";
import { getRosterFacts } from "@/services/attendanceService";
import { db as accessDb } from "@/services/accessStore";
import { getStaffFacts } from "@/services/teacherService";
import { asSystem } from "@/services/platform/accessPolicy";

export function headCounts(schoolId: string) {
  return asSystem(() =>
    withTenant(schoolId, () => {
      const users = accessDb().users;
      const signIns = users.map((u) => u.lastLoginAt).filter((x): x is string => !!x).sort();
      return {
        students: getRosterFacts().students().length,
        // Teachers and non-teaching staff on the rolls.
        staff: getStaffFacts().timetableInput().teachers.filter((t) => t.active).length + accessDb().staff.filter((s) => s.active).length,
        activeUsers: users.filter((u) => u.status === "active").length,
        lastActivity: signIns[signIns.length - 1] ?? null,
      };
    }),
  );
}

