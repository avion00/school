/**
 * The school the app is working in. `TenantContext` is filled by
 * `<TenantProvider>`; outside it (printouts rendered on their own, tests) the
 * hook reads the same stores directly.
 */
import { createContext, useContext, useMemo, useSyncExternalStore } from "react";

import { currentSchoolId, subscribeTenant } from "@/lib/tenancy/context";
import { featureIncluded, moduleEnabled, pathInPlan } from "@/lib/tenancy/modules";
import { getMockSession, mockSessionVersion, subscribeMockSession } from "@/services/platform/authSession";
import { findSchool, platformVersion, subscribePlatform } from "@/services/platform/platformStore";
import { currentSupport } from "@/services/platform/supportService";
import { MOCK_AUTH } from "@/services/source";
import type { ModuleKey, PlanFeature, School, SchoolId, SupportSession } from "@/types/tenancy";

export interface Tenant {
  /** Null only if the school has just been removed. */
  school: School | null;
  schoolId: SchoolId;
  /** Signed in to the platform (not as a member of a school). */
  isPlatform: boolean;
  supportSession: SupportSession | null;
}

export const TenantContext = createContext<Tenant | null>(null);

export function useTenantState(): Tenant {
  const schoolId = useSyncExternalStore(subscribeTenant, currentSchoolId, currentSchoolId);
  const platform = useSyncExternalStore(subscribePlatform, platformVersion, platformVersion);
  const session = useSyncExternalStore(subscribeMockSession, mockSessionVersion, mockSessionVersion);
  return useMemo(() => {
    void platform;
    void session;
    return { school: findSchool(schoolId), schoolId, isPlatform: getMockSession()?.scope === "platform", supportSession: currentSupport() };
  }, [schoolId, platform, session]);
}

export function useTenant(): Tenant {
  const provided = useContext(TenantContext);
  const own = useTenantState();
  return provided ?? own;
}

/** With a real server the server decides what a school may use. */
export function useModuleEnabled(module: ModuleKey): boolean {
  const { school } = useTenant();
  return !MOCK_AUTH || !school || moduleEnabled(school, module);
}

export function useFeatureInPlan(feature: PlanFeature): boolean {
  const { school } = useTenant();
  return !MOCK_AUTH || !school || featureIncluded(school, feature);
}

/** A test for whether the school's plan includes a screen. */
export function usePlanFilter(): (path: string) => boolean {
  const { school } = useTenant();
  return useMemo(() => (path: string) => !MOCK_AUTH || !school || pathInPlan(school, path), [school]);
}
