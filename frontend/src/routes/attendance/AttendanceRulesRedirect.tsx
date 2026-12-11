import { Navigate, useSearchParams } from "react-router-dom";

import { isAttendanceSub } from "@/lib/settings/subPages";

/** `/attendance/rules?section=` moved to Settings › Attendance Settings. */
export function AttendanceRulesRedirect() {
  const [params] = useSearchParams();
  const section = params.get("section") ?? undefined;
  return <Navigate to={`/settings/attendance/${isAttendanceSub(section) ? section : "school-hours"}`} replace />;
}
