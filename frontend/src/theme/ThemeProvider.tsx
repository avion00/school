import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

import { diffPatch } from "@/lib/settings/diff";
import { canOverride } from "@/lib/settings/resolve";
import type { SettingKey } from "@/lib/settings/schema";
import { sessionCan } from "@/services/accessSession";
import { commitSettings, getSettingsState, getSettingsVersion, settingsContext, subscribeSettings } from "@/services/settingsStore";

import { applyTheme, resolveMode } from "./applyTheme";
import { switchMode } from "./modeSwitch";
import type { ResolvedMode } from "./color";
import { themeFromSettings } from "./fromSettings";
import { toast } from "sonner";
import { AI_COLOR_PRESETS, COLOR_PRESETS, FONT_PRESETS, FONT_SIZE_RANGE, textSizeFor, type ThemeSettings } from "./presets";
import { getThemePreview, subscribeThemePreview } from "./preview";
import { ThemeContext, type ThemeContextValue } from "./useTheme";

const KEYS = {
  primaryColor: "appearance.primaryColor",
  aiColor: "appearance.aiColor",
  fontFamily: "appearance.fontFamily",
  fontSizeBase: "appearance.fontSize",
  mode: "appearance.mode",
  density: "appearance.density",
  corners: "appearance.corners",
  statusColors: "appearance.statusColors",
} satisfies Record<keyof ThemeSettings, SettingKey>;

/**
 * Where a quick theme change is stored: the person's own preference when the
 * school allows it, otherwise the school's setting for those who may edit it.
 */
function write(patch: Partial<ThemeSettings>) {
  const context = settingsContext();
  const state = getSettingsState();
  const changes = (Object.entries(patch) as [keyof ThemeSettings, unknown][]).flatMap(([field, raw]) => {
    const key = KEYS[field];
    const value = field === "fontSizeBase" ? textSizeFor(Number(raw)) : raw;
    if (canOverride(state, key, context)) return diffPatch(state, { [key]: value }, "user", context.userId ?? null);
    return sessionCan("settings.appearance.edit") ? diffPatch(state, { [key]: value }, "school") : [];
  });
  try {
    commitSettings(changes);
  } catch (error) {
    // Refused during a read-only support session.
    toast.error(error instanceof Error ? error.message : "The theme couldn't be changed.");
  }
}

/**
 * Applies the theme the settings resolve to (school → role → user), writes it
 * as CSS variables on <html>, and offers quick setters.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const version = useSyncExternalStore(subscribeSettings, getSettingsVersion, getSettingsVersion);
  const preview = useSyncExternalStore(subscribeThemePreview, getThemePreview, getThemePreview);
  // The theme as a string: other settings changing must not restart the colour transition.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- themeFromSettings reads the store `version` stands for
  const signature = useMemo(() => JSON.stringify(preview?.settings ?? themeFromSettings()), [version, preview]);
  const settings = useMemo(() => JSON.parse(signature) as ThemeSettings, [signature]);
  // main.tsx already applied the saved theme before the first render.
  const [resolvedMode, setResolvedMode] = useState<ResolvedMode>(() => resolveMode(settings.mode));

  useEffect(() => {
    setResolvedMode(applyTheme(settings));
  }, [settings]);

  // Follow the OS while in "system" mode.
  useEffect(() => {
    if (settings.mode !== "system") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setResolvedMode(applyTheme(settings));
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [settings]);

  const update = useCallback((patch: Partial<ThemeSettings>) => write(patch), []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      ...settings,
      resolvedMode,
      update,
      setPrimaryColor: (primaryColor) => update({ primaryColor }),
      setAiColor: (aiColor) => update({ aiColor }),
      setFontFamily: (fontFamily) => update({ fontFamily }),
      setFontSizeBase: (fontSizeBase) => update({ fontSizeBase }),
      setMode: (mode) => (mode === settings.mode ? undefined : switchMode(settings, mode, () => update({ mode }))),
      canChange: (field) => sessionCan("settings.appearance.edit") || canOverride(getSettingsState(), KEYS[field], settingsContext()),
      // Back to what the school (or role) chose.
      reset: () => {
        const cleared = Object.fromEntries(Object.values(KEYS).map((k) => [k, undefined]));
        commitSettings(diffPatch(getSettingsState(), cleared, "user", settingsContext().userId ?? null));
      },
      presets: { colors: COLOR_PRESETS, aiColors: AI_COLOR_PRESETS, fonts: FONT_PRESETS, fontSize: FONT_SIZE_RANGE },
    }),
    // `version`: who may change what can differ even when the theme is the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings, resolvedMode, update, version],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
