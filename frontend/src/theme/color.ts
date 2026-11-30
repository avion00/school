/**
 * Color math for the runtime theme. Every theme color is stored as an HSL
 * channel string ("150 56% 27%") so Tailwind can add alpha with
 * `hsl(var(--color-x) / <alpha-value>)`.
 *
 * `buildPalette(primaryHex, mode)` derives every hue-dependent token (primary
 * tints, tinted neutrals, chart ramp) from one brand color, so changing the
 * primary color in Settings re-tints the whole UI consistently.
 */

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

export type ResolvedMode = "light" | "dark";

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isValidHex(value: string): boolean {
  return HEX_RE.test(value.trim());
}

export function normalizeHex(value: string): string {
  const match = HEX_RE.exec(value.trim());
  if (!match) throw new Error(`Invalid hex color: ${value}`);
  const raw = match[1].length === 3 ? match[1].split("").map((c) => c + c).join("") : match[1];
  return `#${raw.toLowerCase()}`;
}

export function hexToHsl(hex: string): Hsl {
  const n = normalizeHex(hex);
  const r = parseInt(n.slice(1, 3), 16) / 255;
  const g = parseInt(n.slice(3, 5), 16) / 255;
  const b = parseInt(n.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function hslToHex({ h, s, l }: Hsl): string {
  const sat = s / 100;
  const lig = l / 100;
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lig - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** "h s% l%" channel string, clamped to valid ranges. */
export function channels({ h, s, l }: Hsl): string {
  return `${Math.round(h)} ${Math.round(clamp(s, 0, 100))}% ${Math.round(clamp(l, 0, 100))}%`;
}

/** WCAG relative luminance of an HSL color. */
export function luminance(color: Hsl): number {
  const hex = hslToHex(color);
  const lin = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function contrastRatio(a: Hsl, b: Hsl): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const WHITE: Hsl = { h: 0, s: 0, l: 100 };

/** Text color to place on top of `bg`: white when it reads well, otherwise a deep tint of the same hue. */
export function foregroundFor(bg: Hsl): Hsl {
  return contrastRatio(bg, WHITE) >= 3 ? WHITE : { h: bg.h, s: clamp(bg.s, 0, 40), l: 10 };
}

/** CSS custom property name → HSL channel string. */
export type Palette = Record<`--color-${string}`, string>;

/**
 * Every hue-dependent token for one brand color and mode. Status colors
 * (success/warning/danger/info) are not hue-dependent and live in theme.css.
 */
export function buildPalette(primaryHex: string, mode: ResolvedMode): Palette {
  const base = hexToHsl(primaryHex);
  const { h, s } = base;

  if (mode === "light") {
    const primary = { h, s, l: clamp(base.l, 18, 45) };
    const primaryLight = { h, s: s * 0.75, l: 70 };
    return {
      "--color-primary": channels(primary),
      "--color-primary-foreground": channels(foregroundFor(primary)),
      "--color-primary-dark": channels({ h, s: s + 4, l: primary.l - 9 }),
      "--color-primary-mid": channels({ h, s: s * 0.85, l: primary.l + 17 }),
      "--color-primary-light": channels(primaryLight),
      "--color-primary-soft": channels({ h, s: s * 0.7, l: 93 }),
      "--color-primary-glow": channels({ h, s: s * 0.6, l: 88 }),
      "--color-shell": channels({ h, s: 14, l: 96.5 }),
      "--color-surface": channels({ h, s: 0, l: 100 }),
      "--color-surface-muted": channels({ h, s: 16, l: 95.5 }),
      "--color-border": channels({ h, s: 12, l: 90.5 }),
      "--color-text": channels({ h, s: 25, l: 9 }),
      "--color-text-muted": channels({ h, s: 6, l: 40 }),
      "--color-hatch": channels({ h, s: 14, l: 78 }),
      "--color-chart-1": channels({ h, s: s + 4, l: primary.l - 9 }),
      "--color-chart-2": channels(primary),
      "--color-chart-3": channels({ h, s: s * 0.85, l: primary.l + 17 }),
      "--color-chart-4": channels(primaryLight),
      "--color-chart-5": channels({ h: (h + 70) % 360, s: 60, l: 60 }),
    };
  }

  const primary = { h, s: s * 0.85, l: clamp(base.l + 15, 38, 55) };
  return {
    "--color-primary": channels(primary),
    "--color-primary-foreground": channels(foregroundFor(primary)),
    "--color-primary-dark": channels({ h, s, l: clamp(base.l, 18, 32) }),
    "--color-primary-mid": channels({ h, s: s * 0.7, l: 44 }),
    "--color-primary-light": channels({ h, s: s * 0.5, l: 33 }),
    "--color-primary-soft": channels({ h, s: s * 0.45, l: 16 }),
    "--color-primary-glow": channels({ h, s: s * 0.5, l: 14 }),
    "--color-shell": channels({ h, s: 12, l: 7.5 }),
    "--color-surface": channels({ h, s: 10, l: 10.5 }),
    "--color-surface-muted": channels({ h, s: 9, l: 14 }),
    "--color-border": channels({ h, s: 8, l: 18 }),
    "--color-text": channels({ h, s: 12, l: 94 }),
    "--color-text-muted": channels({ h, s: 6, l: 63 }),
    "--color-hatch": channels({ h, s: 8, l: 30 }),
    "--color-chart-1": channels({ h, s: s * 0.85, l: 60 }),
    "--color-chart-2": channels(primary),
    "--color-chart-3": channels({ h, s: s * 0.7, l: 44 }),
    "--color-chart-4": channels({ h, s: s * 0.5, l: 33 }),
    "--color-chart-5": channels({ h: (h + 70) % 360, s: 55, l: 62 }),
  };
}

/**
 * The AI accent (violet by default): used only for AI / automation features
 * (AI cards, ✨ buttons, "auto-filled" tags). Kept separate from the brand
 * colour so schools can tune it independently in Settings.
 */
export function buildAiPalette(aiHex: string, mode: ResolvedMode): Palette {
  const { h, s, l } = hexToHsl(aiHex);
  if (mode === "light") {
    const ai = { h, s, l: clamp(l, 40, 60) };
    return {
      "--color-ai": channels(ai),
      "--color-ai-foreground": channels(foregroundFor(ai)),
      "--color-ai-light": channels({ h, s: Math.min(s, 85), l: 95 }),
      "--color-ai-gradient-from": channels({ h: (h + 350) % 360, s: Math.min(s + 10, 90), l: 97 }),
      "--color-ai-gradient-to": channels({ h: (h + 15) % 360, s: Math.min(s + 10, 90), l: 94 }),
      "--color-ai-glow": channels({ h, s: Math.min(s + 10, 95), l: clamp(l + 12, 55, 75) }),
    };
  }
  const ai = { h, s: s * 0.9, l: clamp(l + 15, 62, 75) };
  return {
    "--color-ai": channels(ai),
    "--color-ai-foreground": channels(foregroundFor(ai)),
    "--color-ai-light": channels({ h, s: 35, l: 19 }),
    "--color-ai-gradient-from": channels({ h: (h + 350) % 360, s: 30, l: 13 }),
    "--color-ai-gradient-to": channels({ h: (h + 15) % 360, s: 32, l: 17 }),
    "--color-ai-glow": channels({ h, s: 70, l: 60 }),
  };
}

export const STATUS_NAMES = ["success", "warning", "danger", "info"] as const;

/** A custom status colour with its soft chip background. */
export function buildStatusPalette(name: (typeof STATUS_NAMES)[number], hex: string, mode: ResolvedMode): Palette {
  const { h, s, l } = hexToHsl(hex);
  return mode === "light"
    ? { [`--color-${name}`]: channels({ h, s, l: clamp(l, 24, 52) }), [`--color-${name}-soft`]: channels({ h, s: Math.min(s, 85), l: 93 }) }
    : { [`--color-${name}`]: channels({ h, s: s * 0.85, l: clamp(l + 18, 55, 72) }), [`--color-${name}-soft`]: channels({ h, s: s * 0.45, l: 18 }) };
}
