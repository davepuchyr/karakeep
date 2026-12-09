// @vitest-environment jsdom

import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ZBookmarkList } from "@karakeep/shared/types/lists";

import {
  BOOKMARK_DRAG_MIME,
  BOOKMARK_DRAG_SOURCE_MIME,
  serializeBookmarkIds,
} from "@/lib/bookmark-drag";

import { usePaneDropTarget } from "./usePaneDropTarget";

const mocks = vi.hoisted(() => ({
  lists: [] as unknown[],
  moveSelection: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@karakeep/shared-react/hooks/lists", () => ({
  useBookmarkLists: () => ({ data: { data: mocks.lists } }),
}));

vi.mock("@/lib/hooks/useMoveSelection", () => ({
  useMoveSelection: () => ({ moveSelection: mocks.moveSelection }),
}));

vi.mock("@/lib/i18n/client", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("sonner", () => ({
  toast: { error: mocks.toastError, success: vi.fn() },
}));

function list(
  id: string,
  name: string,
  overrides: Partial<ZBookmarkList> = {},
): ZBookmarkList {
  return {
    id,
    name,
    description: null,
    icon: "📋",
    parentId: null,
    type: "manual",
    query: null,
    public: false,
    hasCollaborators: false,
    userRole: "owner",
    ...overrides,
  };
}

const TARGET = list("dst", "Target");
const SMART = list("smart", "Smart", { type: "smart", query: "tag:read" });

function dragEvent({
  types = [BOOKMARK_DRAG_MIME],
  bookmarkIds = ["b1"],
  sourceListId = "src",
}: {
  types?: string[];
  bookmarkIds?: string[];
  sourceListId?: string | null;
} = {}) {
  return {
    dataTransfer: {
      types,
      dropEffect: "none",
      getData: (mime: string) => {
        if (mime === BOOKMARK_DRAG_MIME) {
          return serializeBookmarkIds(bookmarkIds);
        }
        if (mime === BOOKMARK_DRAG_SOURCE_MIME) {
          return sourceListId ?? "";
        }
        return "";
      },
    },
    preventDefault: vi.fn(),
  } as unknown as React.DragEvent<HTMLElement>;
}

function renderDropTarget(listId: string | null) {
  return renderHook(() => usePaneDropTarget({ listId }));
}

describe("usePaneDropTarget", () => {
  beforeEach(() => {
    mocks.lists = [TARGET, SMART];
    mocks.moveSelection.mockReset().mockResolvedValue({ kind: "noop" });
    mocks.toastError.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("AC-C12: an unresolved list is not a target and never accepts the drop", async () => {
    const { result } = renderDropTarget(null);
    expect(result.current.isDropTarget).toBe(false);

    const over = dragEvent();
    act(() => result.current.dropProps.onDragOver(over));
    expect(over.preventDefault).not.toHaveBeenCalled();

    const enter = dragEvent();
    act(() => result.current.dropProps.onDragEnter(enter));
    expect(result.current.isOver).toBe(false);

    const drop = dragEvent();
    await act(async () => {
      await result.current.dropProps.onDrop(drop);
    });
    expect(drop.preventDefault).not.toHaveBeenCalled();
    expect(mocks.moveSelection).not.toHaveBeenCalled();
  });

  it("marks child-card enter/leave with a counter so the highlight survives", () => {
    const { result } = renderDropTarget(TARGET.id);

    act(() => result.current.dropProps.onDragEnter(dragEvent()));
    act(() => result.current.dropProps.onDragEnter(dragEvent()));
    expect(result.current.isOver).toBe(true);

    act(() => result.current.dropProps.onDragLeave(dragEvent()));
    expect(result.current.isOver).toBe(true);

    act(() => result.current.dropProps.onDragLeave(dragEvent()));
    expect(result.current.isOver).toBe(false);
  });

  it("accepts with dropEffect=copy on a resolved manual list", () => {
    const { result } = renderDropTarget(TARGET.id);
    const over = dragEvent();

    act(() => result.current.dropProps.onDragOver(over));

    expect(over.preventDefault).toHaveBeenCalled();
    expect(over.dataTransfer.dropEffect).toBe("copy");
  });

  it("ignores drags that are not bookmark cards", () => {
    const { result } = renderDropTarget(TARGET.id);
    const over = dragEvent({ types: ["Files"] });

    act(() => result.current.dropProps.onDragOver(over));
    expect(over.preventDefault).not.toHaveBeenCalled();

    const enter = dragEvent({ types: ["Files"] });
    act(() => result.current.dropProps.onDragEnter(enter));
    expect(result.current.isOver).toBe(false);
  });

  it("AC-C11: hands the whole payload and the source list to the move engine", async () => {
    const { result } = renderDropTarget(TARGET.id);
    const drop = dragEvent({ bookmarkIds: ["b1", "b2"], sourceListId: "src" });

    await act(async () => {
      await result.current.dropProps.onDrop(drop);
    });

    expect(drop.preventDefault).toHaveBeenCalled();
    expect(mocks.moveSelection).toHaveBeenCalledWith(
      TARGET,
      ["b1", "b2"],
      "src",
    );
    expect(result.current.isOver).toBe(false);
  });

  it("AC-C14: explains a smart-list rejection with a toast and no mutation", async () => {
    mocks.moveSelection.mockResolvedValue({ kind: "smart-list" });
    const { result } = renderDropTarget(SMART.id);

    await act(async () => {
      await result.current.dropProps.onDrop(dragEvent());
    });

    expect(mocks.moveSelection).toHaveBeenCalledWith(SMART, ["b1"], "src");
    expect(mocks.toastError).toHaveBeenCalledWith(
      "lists.smart_list_drop_rejected",
    );
  });

  it("AC-C13: a no-op outcome stays silent", async () => {
    const { result } = renderDropTarget(TARGET.id);

    await act(async () => {
      await result.current.dropProps.onDrop(dragEvent({ sourceListId: "dst" }));
    });

    expect(mocks.moveSelection).toHaveBeenCalledWith(TARGET, ["b1"], "dst");
    expect(mocks.toastError).not.toHaveBeenCalled();
  });
});
