/**
 * MIME type used in HTML5 drag-and-drop dataTransfer to identify
 * bookmark card drags (as opposed to file drops).
 *
 * The payload is a JSON array of bookmark ids so a multi-select drag can carry
 * the whole selection. Legacy single-id payloads are still accepted.
 */
export const BOOKMARK_DRAG_MIME = "application/x-karakeep-bookmark";

/**
 * MIME type carrying the id of the list the drag started in, read from the
 * source pane's list context. Empty when the drag started outside a list pane
 * (All lists, Favourites, search), where a drop can only add.
 */
export const BOOKMARK_DRAG_SOURCE_MIME =
  "application/x-karakeep-bookmark-source";

export interface BookmarkDragPayload {
  bookmarkIds: string[];
  sourceListId: string | null;
}

export function serializeBookmarkIds(bookmarkIds: string[]): string {
  return JSON.stringify(bookmarkIds);
}

export function parseBookmarkIds(raw: string): string[] {
  if (!raw) {
    return [];
  }
  if (raw.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((id): id is string => typeof id === "string");
      }
    } catch {
      // Fall through: treat the payload as a legacy single id.
    }
  }
  return [raw];
}

export function readBookmarkDrag(e: {
  dataTransfer: Pick<DataTransfer, "getData">;
}): BookmarkDragPayload {
  return {
    bookmarkIds: parseBookmarkIds(e.dataTransfer.getData(BOOKMARK_DRAG_MIME)),
    sourceListId: e.dataTransfer.getData(BOOKMARK_DRAG_SOURCE_MIME) || null,
  };
}
