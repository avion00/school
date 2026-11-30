/**
 * Reading and editing settings in React. `useSetting(key)` re-renders only when
 * that key's value in force changes (values keep their identity until saved).
 */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useMutation } from "@tanstack/react-query";

import { canOverride, resolveSetting, storedValue } from "@/lib/settings/resolve";
import { sameValue } from "@/lib/settings/diff";
import { sectionKeys, settingDef, type SettingKey, type SettingValue, type SettingsPatch } from "@/lib/settings/schema";
import { checkSettings, previewChanges, settingsService } from "@/services/settingsService";
import { getSettingsState, getSettingsVersion, readSetting, resolve, schoolSetting, settingsContext, subscribeSettings } from "@/services/settingsStore";
import type { SettingLevel, SettingsSectionId, SettingSource } from "@/types/settings";
import { useDraftSnapshot } from "@/hooks/useDraftSnapshot";

/** The value in force for the person using the app. */
export function useSetting<K extends SettingKey>(key: K): SettingValue<K> {
  const get = () => readSetting(key);
  return useSyncExternalStore(subscribeSettings, get, get);
}

/** The school's own value, ignoring role and personal choices (documents, branding). */
export function useSchoolSetting<K extends SettingKey>(key: K): SettingValue<K> {
  const get = () => schoolSetting(key);
  return useSyncExternalStore(subscribeSettings, get, get);
}

export function useSettingSource(key: SettingKey): SettingSource {
  const get = () => resolve(key).source;
  return useSyncExternalStore(subscribeSettings, get, get);
}

/** Whether the person may change this for themselves. */
export function useCanPersonalise(key: SettingKey): boolean {
  const get = () => canOverride(getSettingsState(), key, settingsContext());
  return useSyncExternalStore(subscribeSettings, get, get);
}

/** Re-renders on any settings change (for views that derive from many settings). */
export const useSettingsVersion = () => useSyncExternalStore(subscribeSettings, getSettingsVersion, getSettingsVersion);

export interface DraftOptions {
  level?: SettingLevel;
  /** roleId for role level (user level always means the acting person). */
  target?: string | null;
}

/**
 * An editable copy of some settings: values with the draft applied, what
 * changed, problems, and save / discard.
 */
export function useSettingsDraft<const K extends SettingKey>(section: SettingsSectionId, keys: readonly K[], { level = "school", target = null }: DraftOptions = {}) {
  const version = useSettingsVersion();
  const [patch, setPatch] = useState<SettingsPatch>({});
  const owner = level === "user" ? (settingsContext().userId ?? null) : target;

  const saved = useMemo(() => {
    const state = getSettingsState();
    const context = level === "school" ? {} : level === "role" ? { roleIds: [owner ?? ""] } : settingsContext();
    return Object.fromEntries(keys.map((k) => [k, resolveSetting(state, k, context).value])) as { [P in K]: SettingValue<P> };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` stands for the store; `keys` is a literal list
  }, [version, level, owner, keys.join()]);

  // Switching role (or person) starts a fresh draft.
  useEffect(() => setPatch({}), [level, owner]);
  // Unsaved choices survive being signed out (declared after the reset above, so they win).
  useDraftSnapshot<SettingsPatch>(`settings:${section}:${level}:${keys.join()}`, Object.keys(patch).length ? patch : null, setPatch);

  const values = useMemo(() => {
    const next = { ...saved } as Record<string, unknown>;
    for (const k of keys) {
      if (!(k in patch)) continue;
      next[k] = patch[k] === undefined ? resolveSetting({ ...getSettingsState(), ...cleared(level, owner, k) }, k, level === "school" ? {} : level === "role" ? { roleIds: [owner ?? ""] } : settingsContext()).value : patch[k];
    }
    return next as { [P in K]: SettingValue<P> };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved, patch]);

  const set = useCallback(
    <P extends K>(key: P, value: SettingValue<P> | undefined) =>
      setPatch((current) => {
        const next = { ...current } as Record<string, unknown>;
        const stored = storedValue(getSettingsState(), key, level, owner);
        const same = value === undefined ? stored === undefined : sameValue(value, stored === undefined ? saved[key] : stored);
        if (same) delete next[key];
        else next[key] = value;
        return next as SettingsPatch;
      }),
    [level, owner, saved],
  );

  const changes = useMemo(() => previewChanges(patch, level, owner), [patch, level, owner, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const issues = useMemo(() => {
    const defined = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as SettingsPatch;
    return checkSettings(defined);
  }, [patch, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const mutation = useMutation({
    mutationFn: () =>
      level === "school" ? settingsService.saveSection(section, patch) : level === "role" ? settingsService.setRoleDefault(owner ?? "", patch) : settingsService.setUserPreference(patch, section),
    onSuccess: () => setPatch({}),
  });

  return {
    saved,
    values,
    patch,
    set,
    discard: useCallback(() => setPatch({}), []),
    dirty: changes.length > 0,
    changes,
    issues,
    errors: issues.filter((i) => i.severity === "error"),
    issueFor: (key: K) => issues.find((i) => i.key === key),
    save: mutation.mutateAsync,
    saving: mutation.isPending,
    /** True when any changed key asks for confirmation. */
    needsConfirm: changes.some((c) => settingDef(c.key as SettingKey).requiresConfirm),
    sensitive: changes.some((c) => settingDef(c.key as SettingKey).sensitive),
  };
}

export type SettingsDraft<K extends SettingKey = SettingKey> = ReturnType<typeof useSettingsDraft<K>>;

/** A draft of every setting in a section. */
export const useSettingsSection = (section: SettingsSectionId, options?: DraftOptions) => useSettingsDraft(section, sectionKeys(section), options);

/** The stored bags without one key at one level (to preview "reset to default"). */
function cleared(level: SettingLevel, owner: string | null, key: string) {
  const state = getSettingsState();
  const without = (bag: Record<string, unknown> = {}) => Object.fromEntries(Object.entries(bag).filter(([k]) => k !== key));
  if (level === "school") return { school: without(state.school) };
  return { [level]: { ...state[level], [owner ?? ""]: without(state[level][owner ?? ""]) } };
}
