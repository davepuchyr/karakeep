"use client";

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { ZBookmarkList } from "@karakeep/shared/types/lists";
import { useAddBookmarkToList } from "@karakeep/shared-react/hooks/lists";
import { useTRPC } from "@karakeep/shared-react/trpc";

import useBulkActionsStore from "@/lib/bulkActions";
import { useTranslation } from "@/lib/i18n/client";

import {
  formatListName,
  useMoveBookmarkWithUndo,
} from "../../components/dashboard/bookmarks/useMoveBookmarkWithUndo";
import type {
  Move,
  MoveResult,
} from "../../components/dashboard/bookmarks/useMoveBookmarkWithUndo";

export type MoveSelectionOutcome =
  /** Smart lists are query-backed; the caller shows the inline explanation. */
  | { kind: "smart-list" }
  /** Same list as the source pane, or every item already in the target. */
  | { kind: "noop" }
  /** The target is viewer-only, so the server's editor check would reject. */
  | { kind: "editor-required"; failedIds: string[] }
  | { kind: "done"; results: MoveResult[]; failedIds: string[] };

interface BookmarkMembership {
  lists: { id: string }[];
}

/**
 * Moves a drag selection onto a sidebar list (requirements §5).
 *
 * The drag payload carries the ids of everything being dragged plus the list of
 * the pane the drag started in (read from that pane's bookmark list context).
 * Moves are add-then-remove per item; the item outcomes are aggregated so a
 * partial failure reports `Moved n of m — k failed` and leaves the failed items
 * selected.
 */
export function useMoveSelection({ lists }: { lists: ZBookmarkList[] }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const api = useTRPC();
  const { moveOne, moveMany } = useMoveBookmarkWithUndo();
  const { mutateAsync: addToList } = useAddBookmarkToList();

  const isInTarget = useCallback(
    async (bookmarkId: string, targetId: string): Promise<boolean> => {
      const key = api.lists.getListsOfBookmark.queryKey({ bookmarkId });
      const cached = queryClient.getQueryData<BookmarkMembership>(key);
      if (cached) {
        return cached.lists.some((list) => list.id === targetId);
      }
      try {
        const membership = await queryClient.fetchQuery(
          api.lists.getListsOfBookmark.queryOptions({ bookmarkId }),
        );
        return membership.lists.some((list) => list.id === targetId);
      } catch {
        // Membership is only used to skip no-ops; moving still works without
        // it because add is idempotent.
        return false;
      }
    },
    [api, queryClient],
  );

  const keepFailedSelected = useCallback(
    (draggedIds: string[], failedIds: string[]) => {
      // Only multi-select drags own the bulk selection; a single card drag can
      // happen with bulk edit off and must not clear anything.
      if (draggedIds.length < 2) {
        return;
      }
      const store = useBulkActionsStore.getState();
      if (failedIds.length === 0) {
        store.unSelectAll();
      } else {
        store.setSelectedBookmarkIds(failedIds);
      }
    },
    [],
  );

  const addOnly = useCallback(
    async (target: ZBookmarkList, bookmarkIds: string[]) => {
      const failedIds: string[] = [];
      let added = 0;
      for (const bookmarkId of bookmarkIds) {
        try {
          await addToList({ bookmarkId, listId: target.id });
          added++;
        } catch {
          failedIds.push(bookmarkId);
        }
      }
      if (added > 0) {
        toast.success(t("lists.add_to_list_success", { list: target.name }));
      }
      if (failedIds.length > 0) {
        toast.error(t("common.something_went_wrong"));
      }
      return failedIds;
    },
    [addToList, t],
  );

  const moveSelection = useCallback(
    async (
      target: ZBookmarkList,
      bookmarkIds: string[],
      sourceListId: string | null,
    ): Promise<MoveSelectionOutcome> => {
      if (bookmarkIds.length === 0) {
        return { kind: "noop" };
      }

      // Self-drop: the target is the list the source pane already shows.
      if (sourceListId !== null && sourceListId === target.id) {
        return { kind: "noop" };
      }

      // Smart lists are query-backed: reject before any request is issued.
      if (target.type !== "manual") {
        return { kind: "smart-list" };
      }

      // The server enforces this with ensureListAtLeastEditor; checking the
      // role first avoids a guaranteed-failing mutation per item.
      if (target.userRole !== "owner" && target.userRole !== "editor") {
        toast.error(
          t("toasts.bookmarks.move_needs_editor", {
            list: formatListName(target),
          }),
        );
        return { kind: "editor-required", failedIds: bookmarkIds };
      }

      const toMove: string[] = [];
      for (const bookmarkId of bookmarkIds) {
        if (!(await isInTarget(bookmarkId, target.id))) {
          toMove.push(bookmarkId);
        }
      }
      // Everything is already in the target: idempotent no-op, no toast.
      if (toMove.length === 0) {
        return { kind: "noop" };
      }

      // Only a manual list has membership to remove; a smart list is a query,
      // so a drag out of one degrades to add-only (ADR-0010 D-1).
      const from = sourceListId
        ? lists.find(
            (list) => list.id === sourceListId && list.type === "manual",
          )
        : undefined;
      if (!from) {
        // Dropped from a non-list pane (All lists, Favourites, search) or a
        // smart list: there is no source membership to remove, so the drop
        // only adds.
        const failedIds = await addOnly(target, toMove);
        keepFailedSelected(bookmarkIds, failedIds);
        return { kind: "done", results: [], failedIds };
      }

      const moves: Move[] = toMove.map((bookmarkId) => ({
        bookmarkId,
        from,
        to: target,
        wasInTarget: false,
      }));
      const results =
        moves.length === 1 ? [await moveOne(moves[0])] : await moveMany(moves);
      const failedIds = results
        .filter((result) => result.status !== "moved")
        .map((result) => result.bookmarkId);
      keepFailedSelected(bookmarkIds, failedIds);
      return { kind: "done", results, failedIds };
    },
    [addOnly, isInTarget, keepFailedSelected, lists, moveMany, moveOne, t],
  );

  return { moveSelection };
}

export type MoveSelection = ReturnType<
  typeof useMoveSelection
>["moveSelection"];
