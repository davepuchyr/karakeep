"use client";

import { useCallback } from "react";
import {
  BOOKMARK_DRAG_MIME,
  BOOKMARK_DRAG_SOURCE_MIME,
  serializeBookmarkIds,
} from "@/lib/bookmark-drag";
import useBulkActionsStore from "@/lib/bulkActions";
import { useBulkEditEnabled } from "@/lib/bulkEditContext";
import { useTranslation } from "@/lib/i18n/client";

import type { ZBookmark } from "@karakeep/shared/types/bookmarks";
import { useBookmarkListContext } from "@karakeep/shared-react/hooks/bookmark-list-context";
import { getBookmarkDisplayTitle } from "@karakeep/shared/utils/bookmarkUtils";

const DRAG_PILL_MAX_TITLE_LENGTH = 40;

/**
 * Shows the title of what's being dragged next to the pointer. Snapshotted from
 * an element, so it has to be in the document before `setDragImage` is called.
 */
function makeDragPill(title: string) {
  const pill = document.createElement("div");
  pill.textContent =
    title.length > DRAG_PILL_MAX_TITLE_LENGTH
      ? title.substring(0, DRAG_PILL_MAX_TITLE_LENGTH) + "\u2026"
      : title;
  Object.assign(pill.style, {
    position: "fixed",
    left: "-9999px",
    top: "-9999px",
    padding: "6px 12px",
    borderRadius: "8px",
    backgroundColor: "hsl(var(--card))",
    border: "1px solid hsl(var(--border))",
    boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
    fontSize: "13px",
    fontFamily: "inherit",
    color: "hsl(var(--foreground))",
    maxWidth: "240px",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  });
  document.body.appendChild(pill);
  return pill;
}

/**
 * The one place a bookmark drag payload is assembled (ADR-0008 D-1). The card
 * root and the DragHandle both use it, so a drag carries the same ids and the
 * same list id whichever part of the card started it.
 */
export function useBookmarkDragSource(bookmark: ZBookmark) {
  const { t } = useTranslation();
  const listContext = useBookmarkListContext();
  const isBulkEditEnabled = useBulkEditEnabled();

  const onDragStart = useCallback(
    (e: React.DragEvent) => {
      e.stopPropagation();
      // A drag started on a selected card carries the whole selection; pane B
      // opts out of bulk state, so it always drags a single bookmark.
      const selectedBookmarkIds =
        useBulkActionsStore.getState().selectedBookmarkIds;
      const draggedBookmarkIds =
        isBulkEditEnabled && selectedBookmarkIds.includes(bookmark.id)
          ? selectedBookmarkIds
          : [bookmark.id];
      e.dataTransfer.setData(
        BOOKMARK_DRAG_MIME,
        serializeBookmarkIds(draggedBookmarkIds),
      );
      // The list this pane shows, so a drop can move instead of copy.
      e.dataTransfer.setData(BOOKMARK_DRAG_SOURCE_MIME, listContext?.id ?? "");
      e.dataTransfer.effectAllowed = "copy";

      const title = getBookmarkDisplayTitle(bookmark) ?? t("common.untitled");
      const pill = makeDragPill(title);
      // The same pill preview for every drag source (ADR-0008 D-7)
      e.dataTransfer.setDragImage(pill, 0, 0);
      requestAnimationFrame(() => pill.remove());
    },
    [bookmark, isBulkEditEnabled, listContext, t],
  );

  return { onDragStart };
}
