"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import type { ZBookmarkList } from "@karakeep/shared/types/lists";
import { useBookmarkLists } from "@karakeep/shared-react/hooks/lists";

import { BOOKMARK_DRAG_MIME, readBookmarkDrag } from "@/lib/bookmark-drag";
import { useTranslation } from "@/lib/i18n/client";

import { useMoveSelection } from "./useMoveSelection";

/** Stable identity so the memo below doesn't churn before the cache resolves. */
const NO_LISTS: ZBookmarkList[] = [];

export interface PaneDropHandlers {
  onDragEnter: React.DragEventHandler<HTMLElement>;
  onDragLeave: React.DragEventHandler<HTMLElement>;
  onDragOver: React.DragEventHandler<HTMLElement>;
  onDrop: React.DragEventHandler<HTMLElement>;
}

/**
 * Makes a dual-pane container a drop target for bookmark cards (ADR-0009).
 *
 * The target list is resolved from state — the pane's list id looked up in the
 * lists cache — because `dataTransfer.getData()` is empty during `dragover`
 * (protected mode) and the list context provider renders below the panes.
 *
 * A pane whose id does not resolve is *not* a target: it never calls
 * `preventDefault()`, so the browser keeps the no-drop cursor (D-3). A pane
 * that does resolve always accepts — including the pane already showing the
 * source list (the drop then no-ops, D-5) and a smart list (explained by a
 * toast, D-8). The move itself is `useMoveSelection`, instantiated rather than
 * reimplemented (D-1).
 */
export function usePaneDropTarget({ listId }: { listId: string | null }) {
  const { t } = useTranslation();
  const { data } = useBookmarkLists();
  const lists = data?.data ?? NO_LISTS;
  const target = useMemo(
    () => lists.find((list) => list.id === listId),
    [lists, listId],
  );
  const { moveSelection } = useMoveSelection({ lists });

  const isDropTarget = !!target;
  const [isOver, setIsOver] = useState(false);
  // Child cards fire enter/leave in pairs, so a boolean flickers mid-drag.
  const dragCounterRef = useRef(0);

  const onDragEnter = useCallback(
    (e: React.DragEvent<HTMLElement>) => {
      if (!e.dataTransfer.types.includes(BOOKMARK_DRAG_MIME)) {
        return;
      }
      dragCounterRef.current++;
      if (isDropTarget) {
        setIsOver(true);
      }
    },
    [isDropTarget],
  );

  const onDragLeave = useCallback((e: React.DragEvent<HTMLElement>) => {
    if (!e.dataTransfer.types.includes(BOOKMARK_DRAG_MIME)) {
      return;
    }
    dragCounterRef.current--;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsOver(false);
    }
  }, []);

  const onDragOver = useCallback(
    (e: React.DragEvent<HTMLElement>) => {
      if (!isDropTarget || !e.dataTransfer.types.includes(BOOKMARK_DRAG_MIME)) {
        return;
      }
      // Without preventDefault the browser never fires a drop at all.
      e.preventDefault();
      // The drag source sets effectAllowed = "copy"; anything else is rejected.
      e.dataTransfer.dropEffect = "copy";
    },
    [isDropTarget],
  );

  const onDrop = useCallback(
    async (e: React.DragEvent<HTMLElement>) => {
      dragCounterRef.current = 0;
      setIsOver(false);
      if (!target || !e.dataTransfer.types.includes(BOOKMARK_DRAG_MIME)) {
        return;
      }
      const { bookmarkIds, sourceListId } = readBookmarkDrag(e);
      if (bookmarkIds.length === 0) {
        return;
      }
      e.preventDefault();
      const outcome = await moveSelection(target, bookmarkIds, sourceListId);
      if (outcome.kind === "smart-list") {
        // Panes have no row to annotate inline (D-8); the engine toasts the
        // editor-required case itself and a no-op stays silent.
        toast.error(t("lists.smart_list_drop_rejected"));
      }
    },
    [moveSelection, t, target],
  );

  return {
    isDropTarget,
    isOver,
    dropProps: {
      onDragEnter,
      onDragLeave,
      onDragOver,
      onDrop,
    } satisfies PaneDropHandlers,
  };
}
