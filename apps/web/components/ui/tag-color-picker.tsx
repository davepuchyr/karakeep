"use client";

import * as React from "react";
import { useTranslation } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { Check, Slash } from "lucide-react";

import {
  TAG_PALETTE,
  tagPaletteEntry,
} from "@karakeep/shared/utils/tagPalette";

type PickerValue = string | null;

/**
 * Swatch grid over the shared palette. Selection is a plain value: a palette
 * hex, or null for "No colour" when that option is offered. Keyboard model is
 * a roving tabindex over the whole radiogroup ("No colour" is index -1).
 */
export function TagColorPicker({
  value,
  onChange,
  includeNoColor = false,
  labelId,
}: {
  value: PickerValue;
  onChange: (value: PickerValue) => void;
  includeNoColor?: boolean;
  labelId?: string;
}) {
  const { t } = useTranslation();
  const gridRef = React.useRef<HTMLDivElement>(null);
  const cellRefs = React.useRef(new Map<number, HTMLElement>());
  const noColorRef = React.useRef<HTMLButtonElement>(null);

  const minIndex = includeNoColor ? -1 : 0;
  const maxIndex = TAG_PALETTE.length - 1;

  const selectedIndex = React.useMemo(() => {
    if (value === null) {
      return includeNoColor ? -1 : -2;
    }
    const entry = tagPaletteEntry(value);
    if (!entry) {
      return -2;
    }
    return TAG_PALETTE.findIndex((candidate) => candidate.bg === entry.bg);
  }, [value, includeNoColor]);

  // The roving cell follows the selection, except while arrow keys move focus
  // without changing it. That override is tied to the value it was made for, so
  // an external value change (typing a name) hands the roving cell back to the
  // newly selected swatch without an effect.
  const derivedFocusIndex =
    selectedIndex >= minIndex ? selectedIndex : minIndex;
  const [focusOverride, setFocusOverride] = React.useState<{
    value: PickerValue;
    index: number;
  } | null>(null);
  const focusedIndex =
    focusOverride && focusOverride.value === value
      ? focusOverride.index
      : derivedFocusIndex;

  // Scroll the selected cell into view when the picker opens and whenever the
  // selection changes from outside (typing a name moves the suggestion).
  React.useEffect(() => {
    if (selectedIndex < minIndex) {
      return;
    }
    const el =
      selectedIndex === -1
        ? noColorRef.current
        : cellRefs.current.get(selectedIndex);
    if (!el) {
      return;
    }
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selectedIndex, minIndex]);

  const columnCount = () => {
    const grid = gridRef.current;
    if (!grid) {
      return 1;
    }
    const columns = window
      .getComputedStyle(grid)
      .gridTemplateColumns.split(" ")
      .filter(Boolean).length;
    return Math.max(columns, 1);
  };

  const focusCell = (index: number) => {
    const clamped = Math.min(Math.max(index, minIndex), maxIndex);
    setFocusOverride({ value, index: clamped });
    const el =
      clamped === -1 ? noColorRef.current : cellRefs.current.get(clamped);
    el?.focus();
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const active = document.activeElement;
    const current = focusedIndex;
    let next: number | null = null;
    switch (e.key) {
      case "ArrowLeft":
        next = current - 1;
        break;
      case "ArrowRight":
        next = current + 1;
        break;
      case "ArrowUp":
        next = current - columnCount();
        break;
      case "ArrowDown":
        next = current + columnCount();
        break;
      case "Home":
        next = minIndex;
        break;
      case "End":
        next = maxIndex;
        break;
      default:
        return;
    }
    // Arrows move focus only; Enter/Space activate the button natively.
    if (
      next === null ||
      (active !== noColorRef.current &&
        !Array.from(cellRefs.current.values()).includes(active as HTMLElement))
    ) {
      return;
    }
    e.preventDefault();
    focusCell(next);
  };

  return (
    <div
      role="radiogroup"
      aria-label={t("tags.color")}
      aria-labelledby={labelId}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
    >
      {includeNoColor && (
        <div className="mb-3">
          <button
            ref={noColorRef}
            id={labelId ? `${labelId}-no-color` : undefined}
            type="button"
            role="radio"
            aria-checked={value === null}
            tabIndex={focusedIndex === -1 ? 0 : -1}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-foreground max-sm:h-11",
              value === null &&
                "ring-2 ring-foreground ring-offset-2 ring-offset-popover",
            )}
            onClick={() => onChange(null)}
          >
            <span className="relative flex size-[22px] items-center justify-center rounded-sm border border-border bg-secondary max-sm:size-[30px]">
              <Slash className="size-3.5 text-muted-foreground" aria-hidden />
            </span>
            {t("tags.no_color")}
          </button>
        </div>
      )}
      <div className="-mx-1 -my-1 max-h-[292px] overflow-y-auto overscroll-contain px-1 py-1 [scrollbar-width:thin] max-sm:max-h-[310px]">
        <div
          ref={gridRef}
          className="grid grid-cols-[repeat(auto-fill,minmax(21px,1fr))] gap-2 max-sm:grid-cols-[repeat(auto-fill,minmax(29px,1fr))] max-sm:gap-2.5"
        >
          {TAG_PALETTE.map((entry, index) => {
            const selected = value === entry.bg;
            return (
              <button
                key={entry.bg}
                ref={(el) => {
                  if (el) {
                    cellRefs.current.set(index, el);
                  } else {
                    cellRefs.current.delete(index);
                  }
                }}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={entry.bg}
                tabIndex={focusedIndex === index ? 0 : -1}
                className={cn(
                  "relative flex aspect-square w-full items-center justify-center rounded-md border-0 p-0 transition-[filter] hover:brightness-95 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-foreground dark:hover:brightness-110",
                  selected &&
                    "ring-2 ring-foreground ring-offset-2 ring-offset-popover",
                )}
                style={{ backgroundColor: entry.bg, color: entry.fg }}
                onClick={() => onChange(entry.bg)}
              >
                {selected && (
                  <Check
                    className="size-3 max-sm:size-3.5"
                    strokeWidth={3}
                    aria-hidden
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
