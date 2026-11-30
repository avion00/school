/**
 * Theme presets for Settings › Appearance (and the dev panel).
 * Values here are data, not styling: components never read them directly,
 * they only reach the UI through the CSS variables the ThemeProvider writes.
 */
import type { CornerStyle, Density, StatusColors, TextSize } from "@/types/settings";

export type ThemeMode = "light" | "dark" | "system";

export interface ColorPreset {
  id: string;
  label: string;
  hex: string;
}

/** Each reads well with white text (checked by the settings tests). */
export const COLOR_PRESETS: ColorPreset[] = [
  { id: "emerald", label: "Emerald", hex: "#1e6b45" },
  { id: "indigo", label: "Indigo", hex: "#4338ca" },
  { id: "blue", label: "Blue", hex: "#1d4ed8" },
  { id: "teal", label: "Teal", hex: "#0f766e" },
  { id: "rose", label: "Rose", hex: "#be123c" },
  { id: "amber", label: "Amber", hex: "#b45309" },
];

/** AI accent presets (Settings › Appearance). Violet matches the reference designs. */
export const AI_COLOR_PRESETS: ColorPreset[] = [
  { id: "violet", label: "Violet", hex: "#8354d4" },
  { id: "indigo", label: "Indigo", hex: "#4f46e5" },
  { id: "fuchsia", label: "Fuchsia", hex: "#c026d3" },
  { id: "sky", label: "Sky", hex: "#0284c7" },
];

export interface FontPreset {
  id: string;
  label: string;
  /** Full CSS font-family stack. */
  stack: string;
  /** Has its own Devanagari glyphs (others use the fallback). */
  nepali?: boolean;
  /** Lazily loads the font's @font-face CSS; system fonts have none. */
  load?: () => Promise<unknown>;
}

/** Devanagari faces come before the generic family so Nepali text renders in every preset. */
const FALLBACK =
  "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', 'Noto Sans Devanagari Variable', 'Noto Sans Devanagari', 'Nirmala UI', Mangal, sans-serif";

export const FONT_PRESETS: FontPreset[] = [
  { id: "inter", label: "Inter", stack: `'Inter Variable', Inter, ${FALLBACK}` },
  {
    id: "plus-jakarta-sans",
    label: "Plus Jakarta Sans",
    stack: `'Plus Jakarta Sans Variable', ${FALLBACK}`,
    load: () => import("@fontsource-variable/plus-jakarta-sans"),
  },
  {
    id: "mukta",
    label: "Mukta",
    nepali: true,
    stack: `'Mukta', ${FALLBACK}`,
    load: () => Promise.all([import("@fontsource/mukta/400.css"), import("@fontsource/mukta/500.css"), import("@fontsource/mukta/600.css"), import("@fontsource/mukta/700.css")]),
  },
  {
    id: "noto-sans-devanagari",
    label: "Noto Sans Devanagari",
    nepali: true,
    stack: `'Noto Sans Devanagari Variable', ${FALLBACK}`,
    load: () => import("@fontsource-variable/noto-sans-devanagari"),
  },
  {
    id: "hind",
    label: "Hind",
    nepali: true,
    stack: `'Hind', ${FALLBACK}`,
    load: () => Promise.all([import("@fontsource/hind/400.css"), import("@fontsource/hind/500.css"), import("@fontsource/hind/600.css"), import("@fontsource/hind/700.css")]),
  },
  {
    id: "manrope",
    label: "Manrope",
    stack: `'Manrope Variable', ${FALLBACK}`,
    load: () => import("@fontsource-variable/manrope"),
  },
  {
    id: "dm-sans",
    label: "DM Sans",
    stack: `'DM Sans Variable', ${FALLBACK}`,
    load: () => import("@fontsource-variable/dm-sans"),
  },
  { id: "system", label: "System", stack: FALLBACK },
];

/** Root font size in px. Every rem-based size (type scale, spacing) scales with it. */
export const FONT_SIZE_RANGE = { min: 13, max: 18, step: 1 } as const;

/** The S / M / L / XL text sizes as root px. */
export const TEXT_SIZE_PX: Record<TextSize, number> = { s: 14, m: 16, l: 17, xl: 18 };

export const textSizeFor = (px: number): TextSize => (px <= 14 ? "s" : px <= 16 ? "m" : px === 17 ? "l" : "xl");

export interface ThemeSettings {
  primaryColor: string;
  /** AI accent colour (AI cards, ✨ buttons, auto-filled tags). */
  aiColor: string;
  fontFamily: string;
  fontSizeBase: number;
  mode: ThemeMode;
  density: Density;
  corners: CornerStyle;
  /** null = the design's own status colour. */
  statusColors: StatusColors;
}

export const NO_STATUS_COLORS: StatusColors = { success: null, warning: null, danger: null, info: null };

/** Matches the reference designs: emerald brand, Inter, 16px root, light mode. */
export const DEFAULT_THEME: ThemeSettings = {
  primaryColor: COLOR_PRESETS[0].hex,
  aiColor: AI_COLOR_PRESETS[0].hex,
  fontFamily: "inter",
  fontSizeBase: 16,
  mode: "light",
  density: "comfortable",
  corners: "rounded",
  statusColors: NO_STATUS_COLORS,
};

export function fontPreset(id: string): FontPreset {
  return FONT_PRESETS.find((f) => f.id === id) ?? FONT_PRESETS[0];
}
