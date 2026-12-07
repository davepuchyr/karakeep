"use client";

import { create } from "zustand";

export type PaneId = "left" | "right";

interface ActivePaneState {
  activePane: PaneId;
  setActivePane: (pane: PaneId) => void;
}

export const useActivePaneStore = create<ActivePaneState>((set) => ({
  // The left pane owns the keyboard until the user touches the right one.
  activePane: "left",
  setActivePane: (activePane) => set({ activePane }),
}));

/**
 * Tracks which pane last received a pointerdown/focusin. The active pane is the
 * only one whose keyboard navigation is enabled (AC-A4).
 */
export function useActivePane(pane: PaneId) {
  const activePane = useActivePaneStore((state) => state.activePane);
  const setActivePane = useActivePaneStore((state) => state.setActivePane);

  return {
    isActivePane: activePane === pane,
    activate: () => setActivePane(pane),
  };
}
