import { useTranslation } from "@/lib/i18n/client";
import { toast } from "sonner";

import type { ZBookmarkList } from "@karakeep/shared/types/lists";
import {
  useAddBookmarkToList,
  useRemoveBookmarkFromList,
} from "@karakeep/shared-react/hooks/lists";

export interface Move {
  bookmarkId: string;
  from: ZBookmarkList;
  to: ZBookmarkList;
  // Then it stays there when the move is undone
  wasInTarget: boolean;
}

export type MoveStatus = "moved" | "add_failed" | "remove_failed";

export interface MoveResult extends Move {
  status: MoveStatus;
}

export const formatListName = (list: ZBookmarkList) =>
  `${list.icon} ${list.name}`;

/**
 * Moves bookmarks from one list to another and offers to undo it from the
 * toast. Like archiving, the move takes the card off the list it's shown in,
 * so the handlers live on the mutations rather than on the mutate() calls.
 *
 * A drag can carry more than one bookmark, so the same add-then-remove order is
 * applied per item and the outcomes are reported together (`moveMany`). Single
 * moves keep the per-item wording from the conflict matrix.
 */
export function useMoveBookmarkWithUndo() {
  const { t } = useTranslation();
  const { mutateAsync: add } = useAddBookmarkToList();
  const { mutateAsync: remove } = useRemoveBookmarkFromList();

  const addBack = async ({ bookmarkId, from, to, wasInTarget }: Move) => {
    await add({ bookmarkId, listId: from.id });
    if (!wasInTarget) {
      await remove({ bookmarkId, listId: to.id });
    }
  };

  const undo = async (moves: Move[]) => {
    try {
      for (const move of moves) {
        await addBack(move);
      }
      toast.success(
        t("toasts.bookmarks.moved_back", {
          list: formatListName(moves[0].from),
        }),
      );
    } catch {
      toast.error(t("common.something_went_wrong"));
    }
  };

  /**
   * Adds first, then removes: a failure halfway leaves the bookmark in both
   * lists rather than in neither. It adds even when `wasInTarget`, which may be
   * stale, as adding it to a list it's already in does nothing.
   */
  const performMove = async (move: Move): Promise<MoveResult> => {
    try {
      await add({ bookmarkId: move.bookmarkId, listId: move.to.id });
    } catch {
      return { ...move, status: "add_failed" };
    }
    try {
      await remove({ bookmarkId: move.bookmarkId, listId: move.from.id });
    } catch {
      return { ...move, status: "remove_failed" };
    }
    return { ...move, status: "moved" };
  };

  const retryRemove = async (move: Move) => {
    try {
      await remove({ bookmarkId: move.bookmarkId, listId: move.from.id });
      toast.success(
        t("toasts.bookmarks.moved_to_list", { list: formatListName(move.to) }),
      );
    } catch {
      toast.error(t("common.something_went_wrong"));
    }
  };

  const moveOne = async (move: Move): Promise<MoveResult> => {
    const result = await performMove(move);
    if (result.status === "moved") {
      toast.success(
        t("toasts.bookmarks.moved_to_list", { list: formatListName(move.to) }),
        {
          action: {
            label: t("actions.undo"),
            onClick: () => void undo([move]),
          },
        },
      );
    } else if (result.status === "remove_failed") {
      // The item was added but not removed from its source: it is in both lists
      // and the action finishes the move.
      toast.error(
        t("toasts.bookmarks.move_still_in_source", {
          list: formatListName(move.to),
          source: formatListName(move.from),
        }),
        {
          action: {
            label: t("actions.retry"),
            onClick: () => void retryRemove(move),
          },
        },
      );
    } else {
      toast.error(
        t("toasts.bookmarks.move_failed", { list: formatListName(move.to) }),
      );
    }
    return result;
  };

  const moveMany = async (moves: Move[]): Promise<MoveResult[]> => {
    const results: MoveResult[] = [];
    for (const move of moves) {
      results.push(await performMove(move));
    }

    const moved = results.filter((result) => result.status === "moved");
    const failed = results.filter((result) => result.status !== "moved");
    if (failed.length === 0) {
      toast.success(
        t("toasts.bookmarks.moved_count", {
          moved: moved.length,
          total: results.length,
        }),
        moved.length > 0
          ? {
              action: {
                label: t("actions.undo"),
                onClick: () => void undo(moved),
              },
            }
          : undefined,
      );
    } else {
      toast.error(
        t("toasts.bookmarks.moved_partial", {
          moved: moved.length,
          total: results.length,
          failed: failed.length,
        }),
        {
          action: {
            label: t("actions.retry"),
            onClick: () => void moveMany(failed),
          },
        },
      );
    }
    return results;
  };

  const move = (move: Move): void => {
    void moveOne(move);
  };

  return { move, moveOne, moveMany };
}
