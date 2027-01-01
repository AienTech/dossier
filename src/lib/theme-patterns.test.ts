import { describe, expect, it } from "vitest";

import {
  clampPatternReach,
  DEFAULT_PATTERN_BOTTOM,
  DEFAULT_PATTERN_TOP,
  isThemePattern,
  matchPatternSizePreset,
  MAX_PATTERN_REACH,
  patternSwatchBackground,
  resolvePatternLayers,
  THEME_PATTERN_OPTIONS,
  THEME_PATTERN_SIZE_PRESETS,
  type ThemePatternId,
} from "./theme-patterns";

const ALL_PATTERNS = THEME_PATTERN_OPTIONS.flatMap((option) => (option.value ? [option.value as ThemePatternId] : []));

describe("theme patterns", () => {
  it("validates pattern slugs and clamps reach values", () => {
    expect(ALL_PATTERNS).toHaveLength(20);
    for (const pattern of ALL_PATTERNS) expect(isThemePattern(pattern)).toBe(true);
    expect(isThemePattern("")).toBe(false);
    expect(isThemePattern("unknown")).toBe(false);

    expect(clampPatternReach(-20)).toBe(0);
    expect(clampPatternReach(165.4)).toBe(165);
    expect(clampPatternReach(999)).toBe(MAX_PATTERN_REACH);
    expect(clampPatternReach(Number.NaN)).toBe(0);
  });

  it("matches presets exactly and returns null for custom pairs", () => {
    for (const preset of THEME_PATTERN_SIZE_PRESETS) {
      expect(matchPatternSizePreset(preset.top, preset.bottom)).toBe(preset.value);
    }
    expect(matchPatternSizePreset(220, 220)).toBeNull();
    expect(matchPatternSizePreset(165, 0)).toBeNull();
  });

  it("renders every pattern across presets without leaking raw text nodes", () => {
    for (const pattern of ALL_PATTERNS) {
      const swatch = patternSwatchBackground(pattern, "#1f3a5f", true);
      expect(swatch).toContain("data:image/svg+xml,");
      expect(swatch).toContain("%231f3a5f");

      const neutral = patternSwatchBackground(pattern, "#1f3a5f", false);
      expect(neutral).toContain("%2364748b");

      for (const preset of THEME_PATTERN_SIZE_PRESETS) {
        const layers = resolvePatternLayers({
          pattern,
          top: preset.top,
          bottom: preset.bottom,
          accent: "#1f3a5f",
          onAccent: "#ffffff",
          banner: true,
          baseSheetBackground: null,
        });
        expect(layers.bleed).toBe(true);
        expect(layers.sheetBackground).toContain(`viewBox%3D%220%200%20640%20${preset.top}%22`);
        expect(layers.sheetBackground).toContain(`viewBox%3D%220%200%20640%20${preset.bottom}%22`);
        expect(layers.sheetBackground).not.toContain("%3Ctext");
        expect(layers.bannerBackground).toContain("data:image/svg+xml,");
      }
    }
    expect(patternSwatchBackground("", "#1f3a5f", true)).toBeUndefined();
    expect(patternSwatchBackground(null, "#1f3a5f", true)).toBeUndefined();
  });

  it("supports top-only, bottom-only and disabled edges", () => {
    const base = {
      pattern: "hex" as const,
      accent: "#2f5d8a",
      onAccent: "#ffffff",
      banner: true,
      baseSheetBackground: "#fdf1e7",
    };

    const topOnly = resolvePatternLayers({ ...base, top: 240, bottom: 0, preview: true });
    expect(topOnly.bleed).toBe(true);
    expect(topOnly.sheetBackground).toContain("viewBox%3D%220%200%20640%20240%22");
    expect(topOnly.sheetBackground).not.toContain("bottom");
    expect(topOnly.sheetBackground).toContain("#fdf1e7");
    expect(topOnly.sheetBackground?.match(/data:image\/svg\+xml/g)).toHaveLength(1);
    expect(topOnly.bannerBackground).not.toBeNull();

    const bottomOnly = resolvePatternLayers({ ...base, top: 0, bottom: 110, useAccent: false });
    expect(bottomOnly.bleed).toBe(true);
    expect(bottomOnly.sheetBackground).toContain("viewBox%3D%220%200%20640%20110%22");
    expect(bottomOnly.sheetBackground).toContain("%2364748b");
    expect(bottomOnly.sheetBackground?.match(/data:image\/svg\+xml/g)).toHaveLength(1);
    expect(bottomOnly.bannerBackground).toBeNull();

    const none = resolvePatternLayers({ ...base, top: 0, bottom: 0 });
    expect(none).toEqual({ sheetBackground: "#fdf1e7", bannerBackground: null, bleed: false });

    const off = resolvePatternLayers({ ...base, pattern: null });
    expect(off).toEqual({ sheetBackground: "#fdf1e7", bannerBackground: null, bleed: false });

    const defaults = resolvePatternLayers({
      pattern: "lattice",
      accent: "#1d1c1a",
      onAccent: "#ffffff",
      banner: false,
      baseSheetBackground: null,
    });
    expect(defaults.sheetBackground).toContain(`viewBox%3D%220%200%20640%20${DEFAULT_PATTERN_TOP}%22`);
    expect(defaults.sheetBackground).toContain(`viewBox%3D%220%200%20640%20${DEFAULT_PATTERN_BOTTOM}%22`);
    expect(defaults.bannerBackground).toBeNull();
  });
});
