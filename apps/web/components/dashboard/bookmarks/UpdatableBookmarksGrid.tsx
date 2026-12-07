"use client";

import { useEffect, useMemo, useRef } from "react";
import UploadDropzone from "@/components/dashboard/UploadDropzone";
import { BulkEditEnabledProvider } from "@/lib/bulkEditContext";
import type { PaneId } from "@/lib/hooks/useActivePane";
import { useNewItemTargetStore } from "@/lib/store/useNewItemTargetStore";
import {
  useBookmarkDisplaySettings,
  useSortOrder,
} from "@/lib/userLocalSettings/bookmarksLayout";
import { useInfiniteQuery } from "@tanstack/react-query";

import type {
  ZGetBookmarksRequest,
  ZGetBookmarksResponse,
} from "@karakeep/shared/types/bookmarks";
import { BookmarkGridContextProvider } from "@karakeep/shared-react/hooks/bookmark-grid-context";
import { useTRPC } from "@karakeep/shared-react/trpc";

import BookmarksGrid from "./BookmarksGrid";
import BookmarksGridSkeleton from "./BookmarksGridSkeleton";

export default function UpdatableBookmarksGrid({
  query,
  bookmarks: initialBookmarks,
  showEditorCard = false,
  ownsBulkState = true,
  paneId = "left",
}: {
  query: Omit<ZGetBookmarksRequest, "sortOrder" | "includeContent">; // Sort order comes from user local settings
  /**
   * An authoritative first page (the server component's SSR seed). Omit it
   * entirely when nothing has been rendered yet: `initialData` counts as just
   * fetched, so an empty seed would suppress the initial request (ADR-0005 D-A3).
   */
  bookmarks?: ZGetBookmarksResponse;
  showEditorCard?: boolean;
  /** When false the grid never reads or writes the global bulk-selection store. */
  ownsBulkState?: boolean;
  paneId?: PaneId;
  itemsPerPage?: number;
}) {
  const api = useTRPC();
  const { showNewItemCard } = useBookmarkDisplaySettings();
  const sortOrder = useSortOrder();

  const finalQuery = useMemo(
    () => ({ ...query, sortOrder, includeContent: false }),
    [query, sortOrder],
  );

  // When the new item card isn't shown inline, the header shows a button that
  // opens the editor instead. Tell it which grid new bookmarks belong to.
  const setNewItemTarget = useNewItemTargetStore((state) => state.setQuery);
  const clearNewItemTarget = useNewItemTargetStore((state) => state.clearQuery);
  useEffect(() => {
    if (!ownsBulkState || !showEditorCard) {
      return;
    }
    setNewItemTarget(finalQuery);
    return () => clearNewItemTarget(finalQuery);
  }, [
    ownsBulkState,
    showEditorCard,
    finalQuery,
    setNewItemTarget,
    clearNewItemTarget,
  ]);

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isPending,
    refetch,
  } = useInfiniteQuery(
    api.bookmarks.getBookmarks.infiniteQueryOptions(
      { ...finalQuery, useCursorV2: true },
      {
        ...(initialBookmarks
          ? {
              initialData: () => ({
                pages: [initialBookmarks],
                pageParams: [query.cursor ?? null],
              }),
            }
          : {}),
        initialCursor: null,
        getNextPageParam: (lastPage) => lastPage.nextCursor,
        refetchOnMount: true,
      },
    ),
  );

  // The server rendered the first page in this order already.
  const renderedSortOrder = useRef(sortOrder);
  useEffect(() => {
    if (renderedSortOrder.current === sortOrder) {
      return;
    }
    renderedSortOrder.current = sortOrder;
    refetch();
  }, [sortOrder, refetch]);

  // With no authoritative seed the query starts empty and pending: show the
  // skeleton instead of an empty grid, whose banner would claim the list is
  // genuinely empty before the request has resolved (ADR-0005 D-A3).
  const grid = isPending ? (
    <BookmarksGridSkeleton />
  ) : (
    <BulkEditEnabledProvider enabled={ownsBulkState ? undefined : false}>
      <BookmarksGrid
        bookmarks={data?.pages.flatMap((b) => b.bookmarks) ?? []}
        hasNextPage={hasNextPage}
        fetchNextPage={fetchNextPage}
        isFetchingNextPage={isFetchingNextPage}
        showEditorCard={showEditorCard && showNewItemCard}
        ownsBulkState={ownsBulkState}
        paneId={paneId}
      />
    </BulkEditEnabledProvider>
  );

  return (
    <BookmarkGridContextProvider query={finalQuery}>
      {showEditorCard ? <UploadDropzone>{grid}</UploadDropzone> : grid}
    </BookmarkGridContextProvider>
  );
}
