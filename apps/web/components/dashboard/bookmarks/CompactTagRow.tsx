"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { badgeVariants } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useTranslation } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

import type { ZBookmark } from "@karakeep/shared/types/bookmarks";

import { CARD_TAG_CLASS } from "./icons";
import TagList from "./TagList";

const TAG_GAP = 4;
const OPEN_DELAY_MS = 150;
const CLOSE_GRACE_MS = 200;

// Shared by the trigger and its off-screen measuring copy so both have the
// exact chip box, independent of hover/focus/open state.
const MORE_CHIP_CLASS = cn(
  badgeVariants({ variant: "secondary" }),
  CARD_TAG_CLASS,
  "shrink-0",
);

function parsePx(value: string): number {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * The compact row's visible tag prefix and its `+N` overflow chip.
 *
 * Measures the row's available width before paint, then only renders whole
 * chips (the longest fitting prefix) plus a `+N` button whose pop-over lists
 * the hidden tags through the unchanged TagList.
 */
export default function CompactTagRow({ bookmark }: { bookmark: ZBookmark }) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement>(null);
  const measureTagsRef = useRef<HTMLDivElement>(null);
  const measureMoreRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const [visibleCount, setVisibleCount] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const openRef = useRef(open);
  openRef.current = open;

  const pointerInsideRef = useRef(false);
  const focusInsideRef = useRef(false);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressFocusOpenRef = useRef(false);
  const closeReasonRef = useRef<"escape" | null>(null);

  const clearOpenTimer = useCallback(() => {
    if (openTimerRef.current !== null) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  }, []);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const close = useCallback(() => {
    clearOpenTimer();
    clearCloseTimer();
    pointerInsideRef.current = false;
    focusInsideRef.current = false;
    setOpen(false);
  }, [clearCloseTimer, clearOpenTimer]);

  useEffect(
    () => () => {
      clearOpenTimer();
      clearCloseTimer();
    },
    [clearCloseTimer, clearOpenTimer],
  );

  const scheduleClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      if (!focusInsideRef.current && !pointerInsideRef.current) {
        close();
      }
    }, CLOSE_GRACE_MS);
  }, [clearCloseTimer, close]);

  // Measure chip widths (all tags + the `+N` chip) and the row's budget for
  // the slot, then keep the longest prefix that fits with its overflow chip.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const slotWrapper = root?.parentElement;
    const measureTags = measureTagsRef.current;
    const measureMore = measureMoreRef.current;
    if (!root || !slotWrapper || !measureTags || !measureMore) {
      return;
    }

    const measure = () => {
      // Below the container-query gate the slot is display:none and the
      // off-screen measurer has no layout; wait until it becomes visible.
      if (getComputedStyle(slotWrapper).display === "none") {
        return;
      }
      const row = slotWrapper.closest<HTMLElement>(".group");
      if (!row) {
        return;
      }

      const tagWidths = Array.from(measureTags.children).map(
        (child) => child.getBoundingClientRect().width,
      );
      if (tagWidths.length !== bookmark.tags.length) {
        return;
      }

      const rowStyle = getComputedStyle(row);
      const contentWidth =
        row.getBoundingClientRect().width -
        parsePx(rowStyle.borderLeftWidth) -
        parsePx(rowStyle.borderRightWidth) -
        parsePx(rowStyle.paddingLeft) -
        parsePx(rowStyle.paddingRight);

      const gap = parsePx(rowStyle.columnGap);
      const inFlowChildren = Array.from(row.children).filter((child) => {
        const style = getComputedStyle(child);
        return (
          style.display !== "none" &&
          style.position !== "absolute" &&
          style.position !== "fixed"
        );
      });

      let fixedWidth = 0;
      for (const child of inFlowChildren) {
        if (child === slotWrapper) {
          continue;
        }
        // The title (flex-1) takes whatever the slot doesn't need.
        if (parsePx(getComputedStyle(child).flexGrow) > 0) {
          continue;
        }
        fixedWidth += child.getBoundingClientRect().width;
      }
      const gaps = Math.max(0, inFlowChildren.length - 1) * gap;
      const available = contentWidth - fixedWidth - gaps;
      if (available <= 0) {
        // Nothing fits, not even the `+N` chip: render nothing.
        setVisibleCount(-1);
        return;
      }

      const prefixSums = [0];
      for (const width of tagWidths) {
        prefixSums.push(prefixSums[prefixSums.length - 1]! + width);
      }

      const overflowWidth = (count: number) => {
        measureMore.textContent = `+${count}`;
        return measureMore.getBoundingClientRect().width;
      };

      const total = tagWidths.length;
      let chosen = -1;
      for (let k = total; k >= 0; k--) {
        // D4: sum of chip widths + k × 4px gap, plus the +N chip and its
        // 4px lead-in whenever some tags are hidden.
        let width = prefixSums[k]! + k * TAG_GAP;
        if (k < total) {
          width += TAG_GAP + overflowWidth(total - k);
        }
        if (width <= available + 0.01) {
          chosen = k;
          break;
        }
      }
      setVisibleCount(chosen);
    };

    measure();

    let active = true;
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(measure)
        : null;
    const row = slotWrapper.closest<HTMLElement>(".group");
    observer?.observe(row ?? root);

    // Re-fit once the web font swaps in and changes the text advances.
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    void fonts?.ready.then(() => {
      if (active) {
        measure();
      }
    });

    return () => {
      active = false;
      observer?.disconnect();
    };
  }, [bookmark.tags]);

  const handleOpenChange = (next: boolean) => {
    if (next) {
      clearOpenTimer();
      setOpen(true);
    } else {
      close();
    }
  };

  const handleTriggerPointerEnter = () => {
    pointerInsideRef.current = true;
    clearCloseTimer();
    if (!openRef.current && openTimerRef.current === null) {
      openTimerRef.current = setTimeout(() => {
        openTimerRef.current = null;
        setOpen(true);
      }, OPEN_DELAY_MS);
    }
  };

  const handleTriggerPointerLeave = () => {
    pointerInsideRef.current = false;
    clearOpenTimer();
    if (openRef.current && !focusInsideRef.current) {
      scheduleClose();
    }
  };

  const handleContentPointerEnter = () => {
    pointerInsideRef.current = true;
    clearCloseTimer();
  };

  const handleContentPointerLeave = () => {
    pointerInsideRef.current = false;
    if (openRef.current && !focusInsideRef.current) {
      scheduleClose();
    }
  };

  const handleTriggerFocus = () => {
    if (suppressFocusOpenRef.current) {
      suppressFocusOpenRef.current = false;
      return;
    }
    const trigger = triggerRef.current;
    if (!trigger) {
      return;
    }
    // Pointer clicks focus the button too; only keyboard focus opens.
    let keyboardFocus = true;
    try {
      keyboardFocus = trigger.matches(":focus-visible");
    } catch {
      keyboardFocus = true;
    }
    if (!keyboardFocus) {
      return;
    }
    focusInsideRef.current = true;
    clearOpenTimer();
    clearCloseTimer();
    setOpen(true);
  };

  const handleFocusOut = (e: React.FocusEvent) => {
    if (!focusInsideRef.current) {
      return;
    }
    const next = e.relatedTarget as Node | null;
    if (
      next &&
      (triggerRef.current?.contains(next) || contentRef.current?.contains(next))
    ) {
      return;
    }
    focusInsideRef.current = false;
    close();
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== "Tab" || !openRef.current) {
      return;
    }
    if (e.shiftKey) {
      close();
      return;
    }
    const firstChip = contentRef.current?.querySelector<HTMLElement>("a");
    if (firstChip) {
      e.preventDefault();
      firstChip.focus();
    }
  };

  const handleContentKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab") {
      return;
    }
    const chips = contentRef.current
      ? Array.from(contentRef.current.querySelectorAll<HTMLElement>("a"))
      : [];
    if (chips.length === 0) {
      return;
    }
    e.preventDefault();
    const active = document.activeElement as HTMLElement | null;
    const index = active ? chips.indexOf(active) : -1;
    const nextIndex = e.shiftKey
      ? index <= 0
        ? chips.length - 1
        : index - 1
      : index === -1 || index === chips.length - 1
        ? 0
        : index + 1;
    chips[nextIndex]?.focus();
  };

  const handleCloseAutoFocus = (e: Event) => {
    e.preventDefault();
    const reason = closeReasonRef.current;
    closeReasonRef.current = null;
    if (reason === "escape") {
      suppressFocusOpenRef.current = true;
      triggerRef.current?.focus();
      setTimeout(() => {
        suppressFocusOpenRef.current = false;
      }, 0);
    }
  };

  const totalTags = bookmark.tags.length;
  const shownCount =
    visibleCount === null || visibleCount < 0
      ? 0
      : Math.min(visibleCount, totalTags);
  const visibleTags = bookmark.tags.slice(0, shownCount);
  const hiddenTags = bookmark.tags.slice(shownCount);
  const hiddenCount = hiddenTags.length;
  const moreLabel = t("tags.more_tags", { count: hiddenCount });

  return (
    <div ref={rootRef} className="flex min-w-0 items-center gap-1">
      {visibleCount !== null && visibleCount >= 0 && (
        <>
          {visibleTags.length > 0 && (
            <TagList bookmark={{ ...bookmark, tags: visibleTags }} />
          )}
          {hiddenCount >= 1 && (
            <Popover open={open} onOpenChange={handleOpenChange} modal={false}>
              <PopoverTrigger asChild>
                <button
                  ref={triggerRef}
                  type="button"
                  aria-label={moreLabel}
                  draggable={false}
                  className={cn(
                    MORE_CHIP_CLASS,
                    "cursor-pointer",
                    "hover:bg-accent hover:text-foreground",
                    "data-[state=open]:bg-accent data-[state=open]:text-foreground",
                    "focus-visible:border-transparent focus-visible:outline-none",
                    "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground",
                  )}
                  onPointerEnter={handleTriggerPointerEnter}
                  onPointerLeave={handleTriggerPointerLeave}
                  onFocus={handleTriggerFocus}
                  onBlur={handleFocusOut}
                  onKeyDown={handleTriggerKeyDown}
                >
                  {`+${hiddenCount}`}
                </button>
              </PopoverTrigger>
              <PopoverContent
                ref={contentRef}
                side="bottom"
                align="end"
                sideOffset={4}
                collisionPadding={8}
                className="w-72 p-4"
                aria-label={moreLabel}
                onOpenAutoFocus={(e) => e.preventDefault()}
                onCloseAutoFocus={handleCloseAutoFocus}
                onEscapeKeyDown={() => {
                  closeReasonRef.current = "escape";
                }}
                onPointerEnter={handleContentPointerEnter}
                onPointerLeave={handleContentPointerLeave}
                onKeyDown={handleContentKeyDown}
                onBlur={handleFocusOut}
              >
                <div className="-m-1 max-h-[170px] overflow-y-auto overscroll-contain p-1 [scrollbar-width:thin]">
                  <div className="flex flex-wrap items-center gap-1.5 [&>div]:flex [&_a:focus-visible]:!outline-none [&_a:focus-visible]:!ring-2 [&_a:focus-visible]:!ring-foreground [&_a:focus-visible]:!ring-offset-2 [&_a:focus-visible]:!ring-offset-popover">
                    <TagList bookmark={{ ...bookmark, tags: hiddenTags }} />
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          )}
        </>
      )}
      {/* Off-screen measurer: the same TagList chips plus the `+N` chip box. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-[-9999px] top-0 flex w-max items-center whitespace-nowrap"
        style={{ visibility: "hidden" }}
      >
        <div
          ref={measureTagsRef}
          className="flex items-center whitespace-nowrap"
        >
          <TagList bookmark={{ ...bookmark, tags: bookmark.tags }} />
        </div>
        <span ref={measureMoreRef} className={MORE_CHIP_CLASS} />
      </div>
    </div>
  );
}
