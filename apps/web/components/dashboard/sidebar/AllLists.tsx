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
import { toast } from "@/components/ui/sonner";
import { BOOKMARK_DRAG_MIME } from "@/lib/bookmark-drag";
import { useTranslation } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { MoreHorizontal, Plus } from "lucide-react";

import type { ZBookmarkList } from "@karakeep/shared/types/lists";
import {
  augmentBookmarkListsWithInitialData,
  useAddBookmarkToList,
  useBookmarkLists,
} from "@karakeep/shared-react/hooks/lists";
import { ZBookmarkListTreeNode } from "@karakeep/shared/utils/listUtils";

import { CollapsibleBookmarkLists } from "../lists/CollapsibleBookmarkLists";
import { EditListModal } from "../lists/EditListModal";
import { ListOptions } from "../lists/ListOptions";
import { InvitationNotificationBadge } from "./InvitationNotificationBadge";

function useDropTarget(listId: string, listName: string) {
  const { mutateAsync: addToList } = useAddBookmarkToList();
  const [dropHighlight, setDropHighlight] = useState(false);
  const dragCounterRef = useRef(0);
  const { t } = useTranslation();

  const onDragOver = useCallback((e: React.DragEvent) => {
    if (e.dataTransfer.types.includes(BOOKMARK_DRAG_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }
  }, []);

  const onDragEnter = useCallback((e: React.DragEvent) => {
    if (e.dataTransfer.types.includes(BOOKMARK_DRAG_MIME)) {
      e.preventDefault();
      dragCounterRef.current++;
      setDropHighlight(true);
    }
  }, []);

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
      const bookmarkId = e.dataTransfer.getData(BOOKMARK_DRAG_MIME);
      if (!bookmarkId) return;
      e.preventDefault();
      try {
        await addToList({ bookmarkId, listId });
        toast({
          description: t("lists.add_to_list_success", {
            list: listName,
            defaultValue: `Added to "${listName}"`,
          }),
        });
      } catch {
        toast({
          description: t("common.something_went_wrong", {
            defaultValue: "Something went wrong",
          }),
          variant: "destructive",
        });
      }
    },
    [addToList, listId, listName, t],
  );

  return { dropHighlight, onDragOver, onDragEnter, onDragLeave, onDrop };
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
}: {
  node: ZBookmarkListTreeNode;
  level: number;
  open: boolean;
  numBookmarks?: number;
  optionsListId: string | null;
  setOptionsListId: (id: string | null) => void;
  active?: boolean;
  onSelect?: () => void;
}) {
  const { t } = useTranslation();
  const canDrop =
    node.item.type === "manual" &&
    (node.item.userRole === "owner" || node.item.userRole === "editor");
  const { dropHighlight, onDragOver, onDragEnter, onDragLeave, onDrop } =
    useDropTarget(node.item.id, node.item.name);

  return (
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
      dropHighlight={canDrop && dropHighlight}
      onDragOver={canDrop ? onDragOver : undefined}
      onDragEnter={canDrop ? onDragEnter : undefined}
      onDragLeave={canDrop ? onDragLeave : undefined}
      onDrop={canDrop ? onDrop : undefined}
    />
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
                />
              )}
            />
          </CollapsibleContent>
        </Collapsible>
      )}
    </ul>
  );
}
