"use client";

import BookmarksGridSkeleton from "@/components/dashboard/bookmarks/BookmarksGridSkeleton";
import ListHeader from "@/components/dashboard/lists/ListHeader";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useTranslation } from "@/lib/i18n/client";
import { usePanesStore } from "@/lib/store/usePanesStore";
import { Columns2 } from "lucide-react";

import { BookmarkListContextProvider } from "@karakeep/shared-react/hooks/bookmark-list-context";
import { useBookmarkLists } from "@karakeep/shared-react/hooks/lists";

import UpdatableBookmarksGrid from "./UpdatableBookmarksGrid";

/**
 * Pane B. Rendered entirely on the client: the list object comes from the
 * sidebar tree's `useBookmarkLists()` cache (no extra request), and the grid
 * owns its own infinite query seeded with an empty first page.
 */
export default function SecondaryBookmarksPane() {
  const { t } = useTranslation();
  const secondaryListId = usePanesStore((state) => state.secondaryListId);
  const { data: listsData } = useBookmarkLists();

  if (!secondaryListId) {
    return (
      <Empty className="h-full">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Columns2 />
          </EmptyMedia>
          <EmptyTitle>{t("shuffler.pane_b_empty_title")}</EmptyTitle>
          <EmptyDescription>
            {t("shuffler.pane_b_empty_description")}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const list = listsData?.data.find((item) => item.id === secondaryListId);
  if (!list) {
    return <BookmarksGridSkeleton />;
  }

  return (
    <BookmarkListContextProvider list={list}>
      <div className="flex flex-col gap-3">
        <ListHeader initialData={list} />
        <UpdatableBookmarksGrid
          query={{ listId: list.id }}
          bookmarks={{ bookmarks: [], nextCursor: null }}
          ownsBulkState={false}
          paneId="right"
        />
      </div>
    </BookmarkListContextProvider>
  );
}
