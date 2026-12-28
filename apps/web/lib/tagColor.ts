import type React from "react";

import { tagPaletteEntry } from "@karakeep/shared/utils/tagPalette";

/**
 * Inline style that paints a stored tag colour. Tailwind's JIT cannot emit
 * classes for runtime hex values, so the pair comes from the palette entry as
 * inline style. Returns undefined for null/unknown colours so the caller can
 * fall back to today's neutral classes.
 */
export function tagColorStyle(
  color: string | null | undefined,
): React.CSSProperties | undefined {
  const entry = tagPaletteEntry(color);
  if (!entry) {
    return undefined;
  }
  return { backgroundColor: entry.bg, color: entry.fg };
}
