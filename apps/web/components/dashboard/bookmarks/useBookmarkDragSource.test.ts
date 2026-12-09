// @vitest-environment jsdom

import { createElement, Fragment } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BulkEditEnabledProvider } from "@/lib/bulkEditContext";
import {
  BOOKMARK_DRAG_MIME,
  BOOKMARK_DRAG_SOURCE_MIME,
} from "@/lib/bookmark-drag";
import useBulkActionsStore from "@/lib/bulkActions";

import type { ZBookmark } from "@karakeep/shared/types/bookmarks";
import type { ZBookmarkList } from "@karakeep/shared/types/lists";
import { BookmarkListContextProvider } from "@karakeep/shared-react/hooks/bookmark-list-context";
import { BookmarkTypes } from "@karakeep/shared/types/bookmarks";

import { useBookmarkDragSource } from "./useBookmarkDragSource";

vi.mock("@/lib/i18n/client", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const bookmark = {
  id: "b1",
  title: "First",
  content: { type: BookmarkTypes.TEXT, text: "first" },
} as unknown as ZBookmark;

function fakeDragEvent() {
  const data = new Map<string, string>();
  const dataTransfer = {
    setData: (type: string, value: string) => {
      data.set(type, value);
    },
    setDragImage: vi.fn(),
    effectAllowed: "none",
    get types() {
      return [...data.keys()];
    },
  };
  return {
    data,
    dataTransfer,
    event: {
      stopPropagation: vi.fn(),
      dataTransfer,
    } as unknown as React.DragEvent,
  };
}

function drag({ list }: { list?: ZBookmarkList } = {}) {
  const { event, data, dataTransfer } = fakeDragEvent();
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    list
      ? // oxlint-disable-next-line react/no-children-prop -- no JSX in a .ts test
        createElement(BookmarkListContextProvider, { list, children })
      : createElement(Fragment, null, children);
  const { result } = renderHook(() => useBookmarkDragSource(bookmark), {
    wrapper,
  });
  act(() => result.current.onDragStart(event));
  return { data, dataTransfer, result };
}

beforeEach(() => {
  useBulkActionsStore.setState({
    isBulkEditEnabled: false,
    selectedBookmarkIds: [],
  });
  // The drag preview is removed on the next frame; it must not be part of the
  // assertion surface.
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => {
    cb();
    return 0;
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("useBookmarkDragSource", () => {
  it("carries the bookmark id and nothing else in normal mode", () => {
    const { data } = drag();
    expect([...data.keys()]).toEqual([
      BOOKMARK_DRAG_MIME,
      BOOKMARK_DRAG_SOURCE_MIME,
    ]);
    expect(JSON.parse(data.get(BOOKMARK_DRAG_MIME)!)).toEqual(["b1"]);
    expect(data.get(BOOKMARK_DRAG_SOURCE_MIME)).toBe("");
  });

  it("carries the source list id when the pane shows a list", () => {
    const list = { id: "l1", name: "Inbox" } as unknown as ZBookmarkList;
    const { data } = drag({ list });
    expect(data.get(BOOKMARK_DRAG_SOURCE_MIME)).toBe("l1");
  });

  it("sets effectAllowed to copy", () => {
    const { dataTransfer } = drag();
    expect(dataTransfer.effectAllowed).toBe("copy");
  });

  it("drags the whole selection when the dragged bookmark is selected", () => {
    useBulkActionsStore.setState({
      isBulkEditEnabled: true,
      selectedBookmarkIds: ["b1", "b2", "b3"],
    });
    const { data } = drag();
    expect(JSON.parse(data.get(BOOKMARK_DRAG_MIME)!)).toEqual([
      "b1",
      "b2",
      "b3",
    ]);
  });

  it("drags only the bookmark when it is not part of the selection", () => {
    useBulkActionsStore.setState({
      isBulkEditEnabled: true,
      selectedBookmarkIds: ["b2"],
    });
    const { data } = drag();
    expect(JSON.parse(data.get(BOOKMARK_DRAG_MIME)!)).toEqual(["b1"]);
  });

  it("keeps a single id when bulk state is overridden off (pane B)", () => {
    useBulkActionsStore.setState({
      isBulkEditEnabled: true,
      selectedBookmarkIds: ["b1", "b2"],
    });
    const { event, data } = fakeDragEvent();
    const { result } = renderHook(() => useBookmarkDragSource(bookmark), {
      wrapper: ({ children }) =>
        // oxlint-disable-next-line react/no-children-prop -- no JSX in a .ts test
        createElement(BulkEditEnabledProvider, { enabled: false, children }),
    });
    act(() => result.current.onDragStart(event));
    expect(JSON.parse(data.get(BOOKMARK_DRAG_MIME)!)).toEqual(["b1"]);
  });
});
