import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";

import { usePlanFilter } from "@/hooks/useTenant";
import { NOT_IN_PLAN_MESSAGE } from "@/lib/tenancy/modules";
import { FeatureDisabledPage } from "@/routes/system/SystemRoutes";

/** A screen outside the school's plan shows why instead. */
export function PlanGuard({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const inPlan = usePlanFilter();
  return inPlan(pathname) ? <>{children}</> : <FeatureDisabledPage reason={NOT_IN_PLAN_MESSAGE} />;
}
