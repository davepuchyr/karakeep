import { describe, expect, it } from "vitest";

import { TAG_PALETTE, isTagColor, suggestTagColor } from "./tagPalette";

function srgbToLinear(channel: number): number {
  return channel <= 0.04045
    ? channel / 12.92
    : Math.pow((channel + 0.055) / 1.055, 2.4);
}

function hexToOklab(hex: string): [number, number, number] {
  const r = srgbToLinear(parseInt(hex.slice(1, 3), 16) / 255);
  const g = srgbToLinear(parseInt(hex.slice(3, 5), 16) / 255);
  const b = srgbToLinear(parseInt(hex.slice(5, 7), 16) / 255);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function relativeLuminance(hex: string): number {
  const r = srgbToLinear(parseInt(hex.slice(1, 3), 16) / 255);
  const g = srgbToLinear(parseInt(hex.slice(3, 5), 16) / 255);
  const b = srgbToLinear(parseInt(hex.slice(5, 7), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

describe("TAG_PALETTE", () => {
  it("has 593 entries with unique lowercase hex backgrounds", () => {
    expect(TAG_PALETTE).toHaveLength(593);
    const bgs = TAG_PALETTE.map((entry) => entry.bg);
    for (const bg of bgs) {
      expect(bg).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(new Set(bgs).size).toBe(TAG_PALETTE.length);
  });

  it("keeps every pair at least 0.03 apart in OKLab", () => {
    const labs = TAG_PALETTE.map((entry) => hexToOklab(entry.bg));
    let min = Infinity;
    for (let i = 0; i < labs.length; i++) {
      for (let j = i + 1; j < labs.length; j++) {
        const d = Math.hypot(
          labs[i][0] - labs[j][0],
          labs[i][1] - labs[j][1],
          labs[i][2] - labs[j][2],
        );
        if (d < min) {
          min = d;
        }
      }
    }
    expect(min).toBeGreaterThanOrEqual(0.03);
  });

  it("pairs every swatch with a foreground at WCAG contrast >= 4.5", () => {
    for (const entry of TAG_PALETTE) {
      expect(entry.fg === "#000000" || entry.fg === "#ffffff").toBe(true);
      expect(contrastRatio(entry.bg, entry.fg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("isTagColor accepts only #rrggbb", () => {
    expect(isTagColor("#123456")).toBe(true);
    expect(isTagColor("#ABCDEF")).toBe(true);
    expect(isTagColor("red")).toBe(false);
    expect(isTagColor("#12345")).toBe(false);
    expect(isTagColor("#1234567")).toBe(false);
  });
});

describe("suggestTagColor", () => {
  it("is deterministic and returns a palette background", () => {
    const bgs = new Set(TAG_PALETTE.map((entry) => entry.bg));
    for (let i = 0; i < 100; i++) {
      const name = `Tag ${i} - café`;
      const first = suggestTagColor(name);
      expect(first).toBe(suggestTagColor(name));
      expect(bgs.has(first)).toBe(true);
    }
  });

  it("ignores case and leading hashes", () => {
    expect(suggestTagColor("##Reading")).toBe(suggestTagColor("reading"));
  });

  it("collides on books and ai at palette index 211", () => {
    expect(suggestTagColor("books")).toBe(suggestTagColor("ai"));
    expect(suggestTagColor("ai")).toBe("#a6b86e");
  });

  it("probes forward past taken colours", () => {
    expect(suggestTagColor("ai", new Set(["#a6b86e"]))).toBe(
      TAG_PALETTE[212].bg,
    );
  });

  it("wraps around the end of the palette", () => {
    const taken = new Set([
      ...TAG_PALETTE.slice(211).map((entry) => entry.bg),
      ...TAG_PALETTE.slice(0, 5).map((entry) => entry.bg),
    ]);
    expect(suggestTagColor("ai", taken)).toBe(TAG_PALETTE[5].bg);
  });

  it("returns the hashed colour when the whole palette is taken", () => {
    const taken = new Set(TAG_PALETTE.map((entry) => entry.bg));
    expect(suggestTagColor("ai", taken)).toBe(TAG_PALETTE[211].bg);
  });
});
