/** Platform Settings for React: values, drafts and who may change what. Reads are instant (local store). */
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

import { platformCan, type PlatformPermission } from "@/lib/access/platform";
import type { PlatformKey, PlatformSectionId, PlatformValues } from "@/lib/settings/platform/schema";
import { getMockSession, platformUserOf } from "@/services/platform/authSession";
import { canEditSection } from "@/services/platform/platformSettingsService";
import { platformSettingsVersion, platformValues, settingsState, subscribePlatformSettings } from "@/services/platform/platformSettingsStore";
import { platformVersion, subscribePlatform } from "@/services/platform/platformStore";

/** Re-renders when platform settings change. */
export function usePlatformSettingsVersion() {
  return useSyncExternalStore(subscribePlatformSettings, platformSettingsVersion, platformSettingsVersion);
}

export function usePlatformSettingsState() {
  usePlatformSettingsVersion();
  return settingsState();
}

/** The values in force now. */
export function usePlatformValues(): PlatformValues {
  usePlatformSettingsVersion();
  return platformValues();
}

/** A setting as the editor sees it: the draft if there is one, else the value in force. */
export function usePlatformField<K extends PlatformKey>(key: K) {
  usePlatformSettingsVersion();
  const state = settingsState();
  const current = platformValues()[key];
  const edited = Object.prototype.hasOwnProperty.call(state.drafts, key);
  const value = (edited ? state.drafts[key] : current) as PlatformValues[K];
  return { value, current, edited, pushExisting: state.pushExisting.includes(key) };
}

/** The platform roles of the person signed in. */
export function usePlatformRoles(): string[] {
  useSyncExternalStore(subscribePlatform, platformVersion, platformVersion);
  return platformUserOf(getMockSession()?.identityId)?.platformRoles ?? [];
}

export function useCanEditPlatformSection(section: PlatformSectionId) {
  return canEditSection(usePlatformRoles(), section);
}

export function usePlatformPermission() {
  const roles = usePlatformRoles();
  return useCallback((permission: PlatformPermission) => platformCan(roles, permission), [roles]);
}

/**
 * A value worked out right after render, before paint. For reads that visit
 * other schools' data (impact), which must not happen while React renders.
 */
export function useAfterRender<T>(compute: () => T, key: string): T | null {
  const [state, setState] = useState<{ key: string; value: T } | null>(null);
  const latest = useRef(compute);
  latest.current = compute;
  useLayoutEffect(() => {
    setState({ key, value: latest.current() });
  }, [key]);
  return state?.value ?? null;
}
