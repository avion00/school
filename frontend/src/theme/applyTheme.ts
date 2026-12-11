import { buildAiPalette, buildPalette, buildStatusPalette, isValidHex, normalizeHex, STATUS_NAMES, type ResolvedMode } from "./color";
import { DEFAULT_THEME, FONT_SIZE_RANGE, NO_STATUS_COLORS, fontPreset, type ThemeMode, type ThemeSettings } from "./presets";

const MODES: ThemeMode[] = ["light", "dark", "system"];

const hexOr = (value: unknown, fallback: string) => (typeof value === "string" && isValidHex(value) ? normalizeHex(value) : fallback);

/** A complete, safe theme from partial or untrusted input, field by field. */
export function sanitize(input: Partial<ThemeSettings>): ThemeSettings {
  const size = Number(input.fontSizeBase);
  const status = input.statusColors ?? NO_STATUS_COLORS;
  return {
    primaryColor: hexOr(input.primaryColor, DEFAULT_THEME.primaryColor),
    aiColor: hexOr(input.aiColor, DEFAULT_THEME.aiColor),
    fontFamily: typeof input.fontFamily === "string" ? fontPreset(input.fontFamily).id : DEFAULT_THEME.fontFamily,
    fontSizeBase: Number.isFinite(size)
      ? Math.min(FONT_SIZE_RANGE.max, Math.max(FONT_SIZE_RANGE.min, Math.round(size)))
      : DEFAULT_THEME.fontSizeBase,
    mode: input.mode && MODES.includes(input.mode) ? input.mode : DEFAULT_THEME.mode,
    density: input.density === "compact" ? "compact" : "comfortable",
    corners: input.corners === "soft" || input.corners === "sharp" ? input.corners : "rounded",
    statusColors: Object.fromEntries(
      STATUS_NAMES.map((name) => {
        const hex = status[name];
        return [name, hex && isValidHex(hex) ? normalizeHex(hex) : null];
      }),
    ) as unknown as ThemeSettings["statusColors"],
  };
}

export function systemMode(): ResolvedMode {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function resolveMode(mode: ThemeMode): ResolvedMode {
  return mode === "system" ? systemMode() : mode;
}

let applied = false;
let transitionTimer = 0;

/** Colours ease over to the new theme (see `.theme-transition` in theme.css). */
function easeColors(root: HTMLElement) {
  if (!applied) return;
  root.classList.add("theme-transition");
  window.clearTimeout(transitionTimer);
  transitionTimer = window.setTimeout(() => root.classList.remove("theme-transition"), 260);
}

/** Everything switches in one frame: no element eases on its own schedule. */
function switchAtOnce(root: HTMLElement) {
  root.classList.remove("theme-transition");
  root.classList.add("theme-switching");
  window.clearTimeout(transitionTimer);
  transitionTimer = window.setTimeout(() => root.classList.remove("theme-switching"), 120);
}

/**
 * Writes every theme CSS variable onto <html>. Safe to call before React renders.
 * `instant`: no colour easing (light ↔ dark swaps, which animate as a whole page).
 */
export function applyTheme(settings: ThemeSettings, options: { instant?: boolean } = {}): ResolvedMode {
  const root = document.documentElement;
  const resolved = resolveMode(settings.mode);
  // Right after an instant swap React re-applies the same theme: leave it instant.
  if (options.instant) switchAtOnce(root);
  else if (!root.classList.contains("theme-switching")) easeColors(root);
  applied = true;

  root.classList.remove("light", "dark");
  root.classList.add(resolved);
  root.style.colorScheme = resolved;
  root.classList.toggle("density-compact", settings.density === "compact");
  root.classList.toggle("corners-soft", settings.corners === "soft");
  root.classList.toggle("corners-sharp", settings.corners === "sharp");

  const palette = { ...buildPalette(settings.primaryColor, resolved), ...buildAiPalette(settings.aiColor, resolved) };
  for (const [name, value] of Object.entries(palette)) {
    root.style.setProperty(name, value);
  }
  for (const status of STATUS_NAMES) {
    const hex = settings.statusColors[status];
    if (hex) for (const [name, value] of Object.entries(buildStatusPalette(status, hex, resolved))) root.style.setProperty(name, value);
    else for (const name of [`--color-${status}`, `--color-${status}-soft`]) root.style.removeProperty(name);
  }

  const font = fontPreset(settings.fontFamily);
  void font.load?.();
  root.style.setProperty("--font-family", font.stack);
  root.style.setProperty("--font-size-base", `${settings.fontSizeBase}px`);

  return resolved;
}
