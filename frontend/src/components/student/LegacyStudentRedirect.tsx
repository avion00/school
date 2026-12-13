import { Navigate, useLocation } from "react-router-dom";

import { studentPathFrom } from "@/lib/student/paths";

/** Old student app links (`/s/*`) open the same page under `/student/*`, keeping the query and hash. */
export function LegacyStudentRedirect() {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={`${studentPathFrom(pathname)}${search}${hash}`} replace />;
}
