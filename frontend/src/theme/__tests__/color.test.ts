import { describe, expect, it } from "vitest";

import { buildAiPalette, buildPalette, contrastRatio, hexToHsl, hslToHex, isValidHex, normalizeHex } from "../color";
import { sanitize } from "../applyTheme";
import { DEFAULT_THEME } from "../presets";

describe("color conversions", () => {
  it("round-trips hex through HSL", () => {
    for (const hex of ["#1e6b45", "#4338ca", "#be123c", "#ffffff", "#000000"]) {
      const back = hslToHex(hexToHsl(hex));
      // HSL is rounded to whole numbers, so allow a 1-step drift per channel.
      for (const i of [1, 3, 5]) {
        expect(Math.abs(parseInt(back.slice(i, i + 2), 16) - parseInt(hex.slice(i, i + 2), 16))).toBeLessThanOrEqual(3);
      }
    }
  });

  it("parses the default brand color", () => {
    expect(hexToHsl("#1e6b45")).toEqual({ h: 150, s: 56, l: 27 });
  });

  it("validates and normalizes hex", () => {
    expect(isValidHex("#abc")).toBe(true);
    expect(isValidHex("1e6b45")).toBe(true);
    expect(isValidHex("#12345")).toBe(false);
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
  });
});

describe("buildPalette", () => {
  it("matches the theme.css defaults for Emerald", () => {
    const light = buildPalette("#1e6b45", "light");
    expect(light["--color-primary"]).toBe("150 56% 27%");
    expect(light["--color-primary-light"]).toBe("150 42% 70%");
    expect(light["--color-primary-soft"]).toBe("150 39% 93%");
    expect(buildPalette("#1e6b45", "dark")["--color-primary"]).toBe("150 48% 42%");
  });

  it("keeps primary-foreground readable for every preset", () => {
    for (const hex of ["#1e6b45", "#4338ca", "#6d28d9", "#1d4ed8", "#be123c", "#facc15", "#a3e635"]) {
      for (const mode of ["light", "dark"] as const) {
        const p = buildPalette(hex, mode);
        const parse = (v: string) => {
          const [h, s, l] = v.replace(/%/g, "").split(" ").map(Number);
          return { h, s, l };
        };
        expect(contrastRatio(parse(p["--color-primary"]), parse(p["--color-primary-foreground"]))).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe("sanitize", () => {
  it("falls back per field and clamps the font size", () => {
    expect(sanitize({ primaryColor: "nope", fontSizeBase: 40, mode: "dark" })).toEqual({
      ...DEFAULT_THEME,
      fontSizeBase: 18,
      mode: "dark",
    });
    expect(sanitize({ fontFamily: "unknown-font" }).fontFamily).toBe("inter");
  });
});

describe("AI accent", () => {
  it("matches the theme.css defaults", () => {
    const light = buildAiPalette("#8354d4", "light");
    expect(light["--color-ai"]).toBe("262 60% 58%");
    expect(light["--color-ai-foreground"]).toBe("0 0% 100%");
    expect(light["--color-ai-light"]).toBe("262 60% 95%");
    const dark = buildAiPalette("#8354d4", "dark");
    expect(dark["--color-ai"]).toBe("262 54% 73%");
    expect(dark["--color-ai-light"]).toBe("262 35% 19%");
  });

  it("is sanitized with a fallback", () => {
    expect(sanitize({ aiColor: "nope" }).aiColor).toBe(DEFAULT_THEME.aiColor);
    expect(sanitize({ aiColor: "#ABC" }).aiColor).toBe("#aabbcc");
  });
});
