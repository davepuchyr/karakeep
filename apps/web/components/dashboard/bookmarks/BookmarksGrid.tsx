import { memo, useEffect, useMemo, useState } from "react";
import { BREAKPOINTS } from "@/lib/breakpoints";
import KeyboardShortcutsDialog from "@/components/dashboard/KeyboardShortcutsDialog";
import NoBookmarksBanner from "@/components/dashboard/bookmarks/NoBookmarksBanner";
import { EditBookmarkDialog } from "@/components/dashboard/bookmarks/EditBookmarkDialog";
import TagModal from "@/components/dashboard/bookmarks/TagModal";
import { ActionButton } from "@/components/ui/action-button";
import ActionConfirmingDialog from "@/components/ui/action-confirming-dialog";
import useBulkActionsStore from "@/lib/bulkActions";
import { useActivePane } from "@/lib/hooks/useActivePane";
import type { PaneId } from "@/lib/hooks/useActivePane";
import { useBookmarkKeyboardNavigation } from "@/lib/hooks/useBookmarkKeyboardNavigation";
import { useTranslation } from "@/lib/i18n/client";
import { useInBookmarkGridStore } from "@/lib/store/useInBookmarkGridStore";
import { useKeyboardNavigationStore } from "@/lib/store/useKeyboardNavigationStore";
import { useDualLayout } from "@/lib/store/usePanesStore";
import {
  bookmarkLayoutSwitch,
  useBookmarkLayout,
  useGridColumns,
} from "@/lib/userLocalSettings/bookmarksLayout";
import { cn } from "@/lib/utils";
import { Slot } from "@radix-ui/react-slot";
import { ErrorBoundary } from "react-error-boundary";
import { useInView } from "react-intersection-observer";
import Masonry from "react-masonry-css";

import type { ZBookmark } from "@karakeep/shared/types/bookmarks";
import { useBookmarkListContext } from "@karakeep/shared-react/hooks/bookmark-list-context";

import BookmarkCard from "./BookmarkCard";
import EditorCard from "./EditorCard";
import UnknownCard from "./UnknownCard";

function StyledBookmarkCard({
  children,
  className,
  ...props
}: {
  children: React.ReactNode;
  className?: string;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Slot
      className={cn(
        "mb-4 border border-border bg-card hover:shadow-lg hover:transition-shadow",
        className,
      )}
      {...props}
    >
      {children}
    </Slot>
  );
}

const BookmarkGridItem = memo(function BookmarkGridItem({
  bookmark,
  index,
  keyboardActive,
}: {
  bookmark: ZBookmark;
  index: number;
  /** Only the active pane paints the keyboard focus ring (AC-A4). */
  keyboardActive: boolean;
}) {
  const isFocused = useKeyboardNavigationStore(
    (state) =>
      keyboardActive && state.isNavigating && state.focusedIndex === index,
  );

  return (
    <ErrorBoundary fallback={<UnknownCard bookmark={bookmark} />}>
      <StyledBookmarkCard
        className={cn(
          isFocused &&
            "ring-2 ring-primary ring-offset-2 ring-offset-background",
        )}
      >
        <BookmarkCard bookmark={bookmark} bookmarkIndex={index} />
      </StyledBookmarkCard>
    </ErrorBoundary>
  );
});

function getBreakpointConfig(userColumns: number) {
  const breakpointColumnsObj: { [key: number]: number; default: number } = {
    default: userColumns,
  };

  // Responsive behavior: reduce columns on smaller screens
  const lgColumns = Math.max(1, Math.min(userColumns, userColumns - 1));
  const mdColumns = Math.max(1, Math.min(userColumns, 2));
  const smColumns = 1;

  breakpointColumnsObj[BREAKPOINTS.lg] = lgColumns;
  breakpointColumnsObj[BREAKPOINTS.md] = mdColumns;
  breakpointColumnsObj[BREAKPOINTS.sm] = smColumns;
  return breakpointColumnsObj;
}

function getColumnsForViewport(userColumns: number, viewportWidth: number) {
  const { lg, md, sm } = BREAKPOINTS;

  if (viewportWidth <= sm) {
    return 1;
  }
  if (viewportWidth <= md) {
    return Math.max(1, Math.min(userColumns, 2));
  }
  if (viewportWidth <= lg) {
    return Math.max(1, userColumns - 1);
  }
  return userColumns;
}

/**
 * In dual mode a pane is roughly half of `main` (the sidebars are 288px each at
 * `xl`, plus the 8px gutter). Clamp columns to what fits a pane instead of
 * letting a 6-column preference produce 46px slivers (design spec §1.3).
 */
function getDualPaneColumns(userColumns: number, viewportWidth: number) {
  const paneContentWidth = (viewportWidth - 288 - 288 - 8) / 2 - 32 - 12;
  const maxPaneColumns = Math.max(1, Math.floor(paneContentWidth / 168));
  return Math.min(userColumns, maxPaneColumns);
}

function useActiveGridColumns(userColumns: number, isDualLayout: boolean) {
  const [activeColumns, setActiveColumns] = useState(userColumns);

  useEffect(() => {
    let animationFrame: number | null = null;
    const computeColumns = () => {
      const columns = getColumnsForViewport(userColumns, window.innerWidth);
      return isDualLayout
        ? getDualPaneColumns(columns, window.innerWidth)
        : columns;
    };
    const updateActiveColumns = () => {
      if (animationFrame !== null) {
        return;
      }
      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = null;
        setActiveColumns(computeColumns());
      });
    };

    const updateActiveColumnsImmediately = () => {
      setActiveColumns(computeColumns());
    };

    updateActiveColumnsImmediately();
    window.addEventListener("resize", updateActiveColumns);
    return () => {
      window.removeEventListener("resize", updateActiveColumns);
      if (animationFrame !== null) {
        window.cancelAnimationFrame(animationFrame);
      }
    };
  }, [isDualLayout, userColumns]);

  return activeColumns;
}

export default function BookmarksGrid({
  bookmarks,
  hasNextPage = false,
  fetchNextPage = () => ({}),
  isFetchingNextPage = false,
  showEditorCard = false,
  isSearch = false,
  ownsBulkState = true,
  paneId = "left",
}: {
  bookmarks: ZBookmark[];
  showEditorCard?: boolean;
  isSearch?: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  fetchNextPage?: () => void;
  /** When false this grid never registers with the global bulk/selection stores. */
  ownsBulkState?: boolean;
  paneId?: PaneId;
}) {
  const { t } = useTranslation();
  const layout = useBookmarkLayout();
  const gridColumns = useGridColumns();
  const isDualLayout = useDualLayout();
  const activeGridColumns = useActiveGridColumns(gridColumns, isDualLayout);
  const { isActivePane } = useActivePane(paneId);
  const keyboardActive = !isDualLayout || isActivePane;
  const keyboardScope = isDualLayout ? `[data-pane="${paneId}"]` : undefined;
  const setVisibleBookmarks = useBulkActionsStore(
    (state) => state.setVisibleBookmarks,
  );
  const setListContext = useBulkActionsStore((state) => state.setListContext);
  const setInBookmarkGrid = useInBookmarkGridStore(
    (state) => state.setInBookmarkGrid,
  );
  const withinListContext = useBookmarkListContext();
  const displayColumns = isDualLayout ? activeGridColumns : gridColumns;
  const breakpointConfig = useMemo(
    () => getBreakpointConfig(displayColumns),
    [displayColumns],
  );
  const { ref: loadMoreRef, inView: loadMoreButtonInView } = useInView();

  // For list/compact layouts, navigation is single-column
  const isListLayout = layout === "list" || layout === "compact";
  const navColumns = isListLayout ? 1 : activeGridColumns;

  const {
    helpDialogOpen,
    setHelpDialogOpen,
    deleteDialogOpen,
    setDeleteDialogOpen,
    isBulkDelete,
    deleteCount,
    confirmDelete,
    isDeletePending,
    editDetailsBookmark,
    setEditDetailsBookmark,
    editTagsBookmark,
    setEditTagsBookmark,
  } = useBookmarkKeyboardNavigation({
    bookmarks,
    columns: navColumns,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    enabled: keyboardActive,
    containerSelector: keyboardScope,
  });

  useEffect(() => {
    if (!ownsBulkState) {
      return;
    }
    setVisibleBookmarks(bookmarks);
    setListContext(withinListContext);

    return () => {
      setVisibleBookmarks([]);
      setListContext(undefined);
    };
  }, [
    bookmarks,
    ownsBulkState,
    setListContext,
    setVisibleBookmarks,
    withinListContext,
  ]);

  useEffect(() => {
    if (!ownsBulkState) {
      return;
    }
    setInBookmarkGrid(true);
    return () => {
      setInBookmarkGrid(false);
    };
  }, [ownsBulkState, setInBookmarkGrid]);

  useEffect(() => {
    if (loadMoreButtonInView && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, loadMoreButtonInView]);

  if (bookmarks.length == 0 && !showEditorCard) {
    return (
      <>
        <NoBookmarksBanner isSearch={isSearch} />
        <KeyboardShortcutsDialog
          open={helpDialogOpen}
          setOpen={setHelpDialogOpen}
        />
        {editDetailsBookmark && (
          <EditBookmarkDialog
            bookmark={editDetailsBookmark}
            open={!!editDetailsBookmark}
            setOpen={(open) => {
              if (!open) {
                setEditDetailsBookmark(null);
              }
            }}
          />
        )}
        {editTagsBookmark && (
          <TagModal
            bookmark={editTagsBookmark}
            open={!!editTagsBookmark}
            setOpen={(open) => {
              if (!open) {
                setEditTagsBookmark(null);
              }
            }}
          />
        )}
      </>
    );
  }

  const children = [
    showEditorCard && (
      <StyledBookmarkCard key={"editor"}>
        <EditorCard />
      </StyledBookmarkCard>
    ),
    ...bookmarks.map((bookmark, index) => (
      <BookmarkGridItem
        key={bookmark.id}
        bookmark={bookmark}
        index={index}
        keyboardActive={keyboardActive}
      />
    )),
  ];
  return (
    <>
      {bookmarkLayoutSwitch(layout, {
        masonry: (
          <Masonry
            className="-ml-4 flex w-auto"
            columnClassName="pl-4 [container-type:inline-size]"
            breakpointCols={breakpointConfig}
          >
            {children}
          </Masonry>
        ),
        grid: (
          <Masonry
            className="-ml-4 flex w-auto"
            columnClassName="pl-4 [container-type:inline-size]"
            breakpointCols={breakpointConfig}
          >
            {children}
          </Masonry>
        ),
        list: <div className="grid grid-cols-1">{children}</div>,
        compact: <div className="grid grid-cols-1">{children}</div>,
      })}
      {hasNextPage && (
        <div className="flex justify-center">
          <ActionButton
            ref={loadMoreRef}
            ignoreDemoMode={true}
            loading={isFetchingNextPage}
            onClick={() => fetchNextPage()}
            variant="ghost"
          >
            {t("actions.load_more")}
          </ActionButton>
        </div>
      )}

      <KeyboardShortcutsDialog
        open={helpDialogOpen}
        setOpen={setHelpDialogOpen}
      />

      {editDetailsBookmark && (
        <EditBookmarkDialog
          bookmark={editDetailsBookmark}
          open={!!editDetailsBookmark}
          setOpen={(open) => {
            if (!open) {
              setEditDetailsBookmark(null);
            }
          }}
        />
      )}
      {editTagsBookmark && (
        <TagModal
          bookmark={editTagsBookmark}
          open={!!editTagsBookmark}
          setOpen={(open) => {
            if (!open) {
              setEditTagsBookmark(null);
            }
          }}
        />
      )}

      <ActionConfirmingDialog
        open={deleteDialogOpen}
        setOpen={setDeleteDialogOpen}
        title={t("dialogs.bookmarks.delete_confirmation_title")}
        description={
          isBulkDelete
            ? t("dialogs.bookmarks.bulk_delete_confirmation_description", {
                count: deleteCount,
              })
            : t("dialogs.bookmarks.delete_confirmation_description")
        }
        actionButton={() => (
          <ActionButton
            type="button"
            variant="destructive"
            loading={isDeletePending}
            onClick={confirmDelete}
          >
            {t("actions.delete")}
          </ActionButton>
        )}
      />
    </>
  );
}
