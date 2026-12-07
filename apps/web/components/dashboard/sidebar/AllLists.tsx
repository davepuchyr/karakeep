"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import SidebarItem from "@/components/shared/sidebar/SidebarItem";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTriggerChevron,
} from "@/components/ui/collapsible";
import { BOOKMARK_DRAG_MIME, readBookmarkDrag } from "@/lib/bookmark-drag";
import { useMoveSelection } from "@/lib/hooks/useMoveSelection";
import type { MoveSelection } from "@/lib/hooks/useMoveSelection";
import { useTranslation } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { MoreHorizontal, Plus } from "lucide-react";

import type { ZBookmarkList } from "@karakeep/shared/types/lists";
import {
  augmentBookmarkListsWithInitialData,
  useBookmarkLists,
} from "@karakeep/shared-react/hooks/lists";
import { ZBookmarkListTreeNode } from "@karakeep/shared/utils/listUtils";

import { CollapsibleBookmarkLists } from "../lists/CollapsibleBookmarkLists";
import { EditListModal } from "../lists/EditListModal";
import { ListOptions } from "../lists/ListOptions";
import { InvitationNotificationBadge } from "./InvitationNotificationBadge";

function useDropTarget(list: ZBookmarkList, moveSelection: MoveSelection) {
  const [dropHighlight, setDropHighlight] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const dragCounterRef = useRef(0);
  const { t } = useTranslation();
  const isSmart = list.type === "smart";

  const onDragOver = useCallback((e: React.DragEvent) => {
    if (e.dataTransfer.types.includes(BOOKMARK_DRAG_MIME)) {
      e.preventDefault();
      // Smart rows accept the drop as well, so the rejection can be explained
      // inline instead of the browser silently cancelling the drag.
      e.dataTransfer.dropEffect = "copy";
    }
  }, []);

  const onDragEnter = useCallback(
    (e: React.DragEvent) => {
      if (e.dataTransfer.types.includes(BOOKMARK_DRAG_MIME)) {
        e.preventDefault();
        setInlineError(null);
        dragCounterRef.current++;
        // A smart list can't take bookmarks, so don't advertise it as a target.
        if (!isSmart) {
          setDropHighlight(true);
        }
      }
    },
    [isSmart],
  );

  const onDragLeave = useCallback(() => {
    dragCounterRef.current--;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setDropHighlight(false);
    }
  }, []);

  const onDrop = useCallback(
    async (e: React.DragEvent) => {
      dragCounterRef.current = 0;
      setDropHighlight(false);
      const { bookmarkIds, sourceListId } = readBookmarkDrag(e);
      if (bookmarkIds.length === 0) return;
      e.preventDefault();
      const outcome = await moveSelection(list, bookmarkIds, sourceListId);
      if (outcome.kind === "smart-list") {
        setInlineError(t("lists.smart_list_drop_rejected"));
      }
    },
    [list, moveSelection, t],
  );

  return {
    dropHighlight,
    inlineError,
    onDragOver,
    onDragEnter,
    onDragLeave,
    onDrop,
  };
}

// Fixed rows stay inert in controlled mode: they have no list id to select.
const noop = () => {
  // intentionally does nothing
};

function nodeContainsId(node: ZBookmarkListTreeNode, id: string): boolean {
  return (
    node.item.id === id ||
    node.children.some((l: ZBookmarkListTreeNode) => nodeContainsId(l, id))
  );
}

function DroppableListSidebarItem({
  node,
  level,
  open,
  numBookmarks,
  optionsListId,
  setOptionsListId,
  active,
  onSelect,
  moveSelection,
}: {
  node: ZBookmarkListTreeNode;
  level: number;
  open: boolean;
  numBookmarks?: number;
  optionsListId: string | null;
  setOptionsListId: (id: string | null) => void;
  active?: boolean;
  onSelect?: () => void;
  moveSelection: MoveSelection;
}) {
  const { t } = useTranslation();
  // Every row accepts the drag: manual rows move, smart rows explain the
  // rejection inline, and viewer rows surface the server's editor error.
  const {
    dropHighlight,
    inlineError,
    onDragOver,
    onDragEnter,
    onDragLeave,
    onDrop,
  } = useDropTarget(node.item, moveSelection);

  return (
    <>
      <SidebarItem
        collapseButton={
          node.children.length > 0 ? (
            <CollapsibleTriggerChevron
              className="size-4"
              open={open}
              aria-label={t(open ? "actions.collapse" : "actions.expand")}
            />
          ) : (
            <span className="size-4" />
          )
        }
        logo={
          <span className="flex">
            <span className="text-lg"> {node.item.icon}</span>
          </span>
        }
        name={node.item.name}
        path={`/dashboard/lists/${node.item.id}`}
        className="group"
        active={active}
        onSelect={onSelect}
        right={
          <ListOptions
            onOpenChange={(isOpen) => {
              if (isOpen) {
                setOptionsListId(node.item.id);
              } else {
                setOptionsListId(null);
              }
            }}
            list={node.item}
          >
            <Button
              size="none"
              variant="ghost"
              className="relative"
              aria-label={t("actions.more_options")}
            >
              <MoreHorizontal
                className={cn(
                  "absolute inset-0 m-auto size-4 opacity-0 transition-opacity duration-100 group-hover:opacity-100",
                  optionsListId == node.item.id ? "opacity-100" : "opacity-0",
                )}
              />
              <span
                className={cn(
                  "px-2.5 text-xs font-light text-muted-foreground opacity-100 transition-opacity duration-100 group-hover:opacity-0",
                  optionsListId == node.item.id || numBookmarks === undefined
                    ? "opacity-0"
                    : "opacity-100",
                )}
              >
                {numBookmarks}
              </span>
            </Button>
          </ListOptions>
        }
        linkClassName="py-0.5 px-1"
        style={{ marginLeft: `${level * 1}rem` }}
        dropHighlight={node.item.type === "manual" && dropHighlight}
        onDragOver={onDragOver}
        onDragEnter={onDragEnter}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      />
      {inlineError && (
        <li
          role="alert"
          className="px-1 pb-1 text-xs text-destructive"
          style={{ marginLeft: `${level * 1}rem` }}
        >
          {inlineError}
        </li>
      )}
    </>
  );
}

export default function AllLists({
  initialData,
  selectedListId: selectedListIdProp,
  onSelectList,
  isNodeOpen: isNodeOpenProp,
}: {
  initialData: { lists: ZBookmarkList[] };
  /** Controlled selection: the list id that should render active. */
  selectedListId?: string | null;
  /**
   * Controlled selection: called instead of navigating. Passing this switches
   * the tree into controlled mode (no route-derived active/open state).
   */
  onSelectList?: (listId: string) => void;
  /** Override how a node decides whether it is open (ancestors included). */
  isNodeOpen?: (node: ZBookmarkListTreeNode) => boolean;
}) {
  const { t } = useTranslation();
  const pathName = usePathname();
  const isControlled = onSelectList !== undefined;
  const isNodeOpen = useCallback(
    (node: ZBookmarkListTreeNode) => {
      if (isNodeOpenProp) {
        return isNodeOpenProp(node);
      }
      if (!isControlled) {
        return pathName.includes(node.item.id);
      }
      // Controlled mode: open the selected row and every ancestor leading to
      // it, without reading the route.
      return (
        selectedListIdProp != null && nodeContainsId(node, selectedListIdProp)
      );
    },
    [isControlled, isNodeOpenProp, pathName, selectedListIdProp],
  );

  const [optionsListId, setOptionsListId] = useState<string | null>(null);

  // Fetch live lists data
  const { data: listsData } = useBookmarkLists(undefined, {
    initialData: { lists: initialData.lists },
  });
  const lists = augmentBookmarkListsWithInitialData(
    listsData,
    initialData.lists,
  );
  // One move runner per tree: the drag payload names its source list, which is
  // resolved against this tree's (complete) lists cache.
  const { moveSelection } = useMoveSelection({ lists: lists.data });

  // Check if any shared list is currently being viewed. In controlled mode the
  // route no longer describes this tree's selection, so nothing auto-opens.
  const isViewingSharedList = useMemo(() => {
    if (isControlled) {
      return false;
    }
    return lists.data.some(
      (list) => list.userRole !== "owner" && pathName.includes(list.id),
    );
  }, [isControlled, lists.data, pathName]);

  // Check if there are any shared lists
  const hasSharedLists = useMemo(() => {
    return lists.data.some((list) => list.userRole !== "owner");
  }, [lists.data]);

  const [sharedListsOpen, setSharedListsOpen] = useState(isViewingSharedList);

  // Auto-open shared lists if viewing one
  useEffect(() => {
    if (isViewingSharedList && !sharedListsOpen) {
      setSharedListsOpen(true);
    }
  }, [isViewingSharedList, sharedListsOpen]);

  // The fixed rows (all lists / favourites / shared group) have no list id to
  // drive a controlled tree, so in controlled mode they render as inert rows:
  // they must not navigate the main route.
  const fixedRowNav = isControlled ? { active: false, onSelect: noop } : {};

  return (
    <ul className="sidebar-scrollbar max-h-full gap-y-2 overflow-auto text-sm">
      <li className="flex justify-between pb-3">
        <p className="pl-2 text-xs uppercase tracking-wider text-muted-foreground">
          Lists
        </p>
        <EditListModal>
          <button type="button" aria-label={t("lists.new_list")}>
            <Plus
              className="mr-2 size-4 text-muted-foreground"
              strokeWidth={1.5}
            />
          </button>
        </EditListModal>
      </li>
      <SidebarItem
        collapseButton={<span className="size-4" />}
        logo={<span className="text-lg">📋</span>}
        name={t("lists.all_lists")}
        path={`/dashboard/lists`}
        linkClassName="py-0.5 px-1"
        right={<InvitationNotificationBadge />}
        {...fixedRowNav}
      />
      <SidebarItem
        collapseButton={<span className="size-4" />}
        logo={<span className="text-lg">⭐️</span>}
        name={t("lists.favourites")}
        path={`/dashboard/favourites`}
        linkClassName="py-0.5 px-1"
        {...fixedRowNav}
      />

      {/* Owned Lists */}
      <CollapsibleBookmarkLists
        listsData={lists}
        filter={(node) => node.item.userRole === "owner"}
        isOpenFunc={isNodeOpen}
        persistOpenState
        render={({ node, level, open, numBookmarks }) => (
          <DroppableListSidebarItem
            node={node}
            level={level}
            open={open}
            numBookmarks={numBookmarks}
            optionsListId={optionsListId}
            setOptionsListId={setOptionsListId}
            active={
              isControlled ? selectedListIdProp === node.item.id : undefined
            }
            onSelect={
              isControlled ? () => onSelectList?.(node.item.id) : undefined
            }
            moveSelection={moveSelection}
          />
        )}
      />

      {/* Shared Lists */}
      {hasSharedLists && (
        <Collapsible open={sharedListsOpen} onOpenChange={setSharedListsOpen}>
          <SidebarItem
            collapseButton={
              <CollapsibleTriggerChevron
                className="size-4"
                open={sharedListsOpen}
                aria-label={t(
                  sharedListsOpen ? "actions.collapse" : "actions.expand",
                )}
              />
            }
            logo={<span className="text-lg">👥</span>}
            name={t("lists.shared_lists")}
            path="#"
            linkClassName="py-0.5 px-1"
            {...fixedRowNav}
          />
          <CollapsibleContent>
            <CollapsibleBookmarkLists
              listsData={lists}
              filter={(node) => node.item.userRole !== "owner"}
              isOpenFunc={isNodeOpen}
              indentOffset={1}
              persistOpenState
              render={({ node, level, open, numBookmarks }) => (
                <DroppableListSidebarItem
                  node={node}
                  level={level}
                  open={open}
                  numBookmarks={numBookmarks}
                  optionsListId={optionsListId}
                  setOptionsListId={setOptionsListId}
                  active={
                    isControlled
                      ? selectedListIdProp === node.item.id
                      : undefined
                  }
                  onSelect={
                    isControlled
                      ? () => onSelectList?.(node.item.id)
                      : undefined
                  }
                  moveSelection={moveSelection}
                />
              )}
            />
          </CollapsibleContent>
        </Collapsible>
      )}
    </ul>
  );
}
