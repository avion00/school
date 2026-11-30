import { createContext, useContext } from "react";

import type { ResolvedMode } from "./color";
import type { ColorPreset, FontPreset, ThemeMode, ThemeSettings } from "./presets";

export interface ThemeContextValue extends ThemeSettings {
  /** The mode actually shown ("system" resolved against the OS setting). */
  resolvedMode: ResolvedMode;
  setPrimaryColor: (hex: string) => void;
  setAiColor: (hex: string) => void;
  setFontFamily: (id: string) => void;
  setFontSizeBase: (px: number) => void;
  setMode: (mode: ThemeMode) => void;
  /** Merge several settings at once (e.g. from a Settings form or the backend). */
  update: (patch: Partial<ThemeSettings>) => void;
  reset: () => void;
  /** May this person change it (their own preference, or the school setting)? */
  canChange: (field: keyof ThemeSettings) => boolean;
  presets: {
    colors: ColorPreset[];
    aiColors: ColorPreset[];
    fonts: FontPreset[];
    fontSize: { min: number; max: number; step: number };
  };
}

export const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
