import { useEffect, useState } from "react";
import { create } from "zustand";

interface PanesState {
  isDual: boolean;
  secondaryListId: string | null;
  enterDual: () => void;
  exitDual: () => void;
  setSecondaryListId: (id: string | null) => void;
}

/**
 * Matches the `/dashboard/lists/<id>` route. Exported so the dual-pane drop
 * target resolves pane A's list with the very same pattern as the store
 * (ADR-0009 D-2) instead of growing a second one.
 */
export const ROUTED_LIST_PATH = /^\/dashboard\/lists\/([^/?#]+)/;

export function getRoutedListId(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  return ROUTED_LIST_PATH.exec(window.location.pathname)?.[1] ?? null;
}

/**
 * Ephemeral dual-pane state (ADR-0001). Deliberately never written to the URL:
 * a reload drops back to the single-pane layout.
 */
export const usePanesStore = create<PanesState>((set) => ({
  isDual: false,
  secondaryListId: null,

  // Enter-only (ADR-0012 D-3). Returning the state object itself is a true
  // no-op: zustand compares by reference, so pane B is never re-mirrored.
  enterDual: () =>
    set((state) => {
      if (state.isDual) {
        return state;
      }
      // Mirror-on-enable: pane B starts as a clone of the routed list.
      return { isDual: true, secondaryListId: getRoutedListId() };
    }),

  // Leaving keeps `secondaryListId` around (ADR-0012 D-5, existing contract).
  exitDual: () => set({ isDual: false }),

  setSecondaryListId: (secondaryListId) => set({ secondaryListId }),
}));

const XL_MEDIA_QUERY = "(min-width: 1280px)";

/** True once the viewport is at Tailwind's `xl` breakpoint (1280px). */
export function useIsXlViewport() {
  const [isXl, setIsXl] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia(XL_MEDIA_QUERY);
    const update = () => setIsXl(mediaQuery.matches);
    update();
    mediaQuery.addEventListener("change", update);
    return () => mediaQuery.removeEventListener("change", update);
  }, []);

  return isXl;
}

/**
 * The dual layout is only enabled at `xl` and up, even if the user toggled it
 * there and then shrank the window (AC-A8).
 */
export function useDualLayout() {
  const isDual = usePanesStore((state) => state.isDual);
  const isXl = useIsXlViewport();
  return isDual && isXl;
}
