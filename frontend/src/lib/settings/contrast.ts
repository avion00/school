/**
 * Readability of a chosen colour: the design puts white text on the main colour
 * and writes links in it on white, so the colour needs 4.5:1 against white.
 */
import { buildPalette, contrastRatio, hexToHsl, hslToHex, isValidHex, type Hsl } from "@/theme/color";

export const MIN_CONTRAST = 4.5;
const WHITE: Hsl = { h: 0, s: 0, l: 100 };

const parseChannels = (channels: string): Hsl => {
  const [h, s, l] = channels.split(" ").map((p) => parseFloat(p));
  return { h, s, l };
};

/** Contrast of white against the colour the light theme actually paints. */
export function primaryContrast(hex: string): number {
  if (!isValidHex(hex)) return 1;
  return contrastRatio(parseChannels(buildPalette(hex, "light")["--color-primary"]), WHITE);
}

export const readsWell = (hex: string) => primaryContrast(hex) >= MIN_CONTRAST;

/** The nearest darker shade of the same hue that reads well. */
export function readableShade(hex: string): string {
  if (!isValidHex(hex) || readsWell(hex)) return hex;
  const base = hexToHsl(hex);
  for (let l = Math.min(base.l, 45); l >= 18; l -= 1) {
    const candidate = hslToHex({ ...base, l });
    if (readsWell(candidate)) return candidate;
  }
  return hslToHex({ ...base, l: 18 });
}

/** The soft-to-deep ramp shown under a colour picker (the tints the theme generates). */
export function tintsOf(hex: string): { name: string; color: string }[] {
  if (!isValidHex(hex)) return [];
  const palette = buildPalette(hex, "light");
  return (["glow", "soft", "light", "mid", "", "dark"] as const).map((name) => ({
    name: name || "main",
    color: `hsl(${palette[`--color-primary${name ? `-${name}` : ""}`]})`,
  }));
}
