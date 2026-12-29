// @vitest-environment jsdom

import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import useBulkActionsStore from "@/lib/bulkActions";
import { useKeyboardNavigationStore } from "@/lib/store/useKeyboardNavigationStore";

import type { ZBookmark } from "@karakeep/shared/types/bookmarks";

import { useBookmarkKeyboardNavigation } from "./useBookmarkKeyboardNavigation";

const mocks = vi.hoisted(() => ({
  hotkeys: [] as {
    keys: string;
    callback: () => void;
    options?: { enabled?: boolean };
  }[],
  push: vi.fn(),
  pathname: "/dashboard/bookmarks",
  updateMutate: vi.fn(),
  updateMutateAsync: vi.fn(),
  deleteMutate: vi.fn(),
  deleteMutateAsync: vi.fn(),
  recrawlMutateAsync: vi.fn(),
  removeFromListMutateAsync: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  clipboardWriteText: vi.fn(),
}));

vi.mock("react-hotkeys-hook", () => ({
  useHotkeys: (
    keys: string,
    callback: () => void,
    options?: { enabled?: boolean },
  ) => {
    mocks.hotkeys.push({ keys, callback, options });
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
  usePathname: () => mocks.pathname,
}));

vi.mock("@/lib/auth/client", () => ({
  useSession: () => ({ data: { user: { id: "user-1" } } }),
}));

vi.mock("../i18n/client", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
  },
}));

vi.mock("@karakeep/shared-react/hooks/bookmarks", () => ({
  useUpdateBookmark: () => ({
    mutate: mocks.updateMutate,
    mutateAsync: mocks.updateMutateAsync,
    isPending: false,
  }),
  useDeleteBookmark: () => ({
    mutate: mocks.deleteMutate,
    mutateAsync: mocks.deleteMutateAsync,
    isPending: false,
  }),
  useRecrawlBookmark: () => ({
    mutateAsync: mocks.recrawlMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@karakeep/shared-react/hooks/lists", () => ({
  useRemoveBookmarkFromList: () => ({
    mutateAsync: mocks.removeFromListMutateAsync,
    isPending: false,
  }),
}));

function bookmark(
  id: string,
  {
    userId = "user-1",
    favourited = false,
    archived = false,
    type = "link",
  }: {
    userId?: string;
    favourited?: boolean;
    archived?: boolean;
    type?: "link" | "text" | "asset";
  } = {},
) {
  return {
    id,
    userId,
    favourited,
    archived,
    content:
      type === "link"
        ? {
            type: "link",
            url: `https://example.com/${id}`,
          }
        : { type, text: "note" },
  } as ZBookmark;
}

function renderKeyboardHook(
  bookmarks = [bookmark("a"), bookmark("b")],
  {
    hasNextPage = false,
    isFetchingNextPage = false,
    fetchNextPage = vi.fn(),
  }: {
    hasNextPage?: boolean;
    isFetchingNextPage?: boolean;
    fetchNextPage?: () => void;
  } = {},
) {
  return renderHook(() =>
    useBookmarkKeyboardNavigation({
      bookmarks,
      columns: 2,
      hasNextPage,
      isFetchingNextPage,
      fetchNextPage,
    }),
  );
}

function hotkey(keys: string) {
  const registration = [...mocks.hotkeys]
    .reverse()
    .find((item) => item.keys === keys);
  if (!registration) {
    throw new Error(`Missing hotkey registration for ${keys}`);
  }
  return registration;
}

describe("useBookmarkKeyboardNavigation", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hotkeys = [];
    mocks.pathname = "/dashboard/bookmarks";
    mocks.updateMutateAsync.mockImplementation((input) =>
      Promise.resolve({ id: input.bookmarkId, ...input }),
    );
    mocks.deleteMutateAsync.mockResolvedValue({});
    mocks.clipboardWriteText.mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: mocks.clipboardWriteText },
      configurable: true,
    });
    useBulkActionsStore.setState({
      selectedBookmarkIds: [],
      visibleBookmarks: [],
      isBulkEditEnabled: false,
      listContext: undefined,
    });
    useKeyboardNavigationStore.setState({
      focusedIndex: -1,
      isNavigating: false,
      shortcutsDialogOpen: false,
    });
  });

  it("registers movement hotkeys that move keyboard focus", () => {
    renderKeyboardHook([bookmark("a"), bookmark("b"), bookmark("c")]);

    expect(hotkey("j").options?.enabled).toBe(true);

    act(() => {
      hotkey("j").callback();
    });
    expect(useKeyboardNavigationStore.getState().focusedIndex).toBe(0);

    act(() => {
      hotkey("j").callback();
    });
    expect(useKeyboardNavigationStore.getState().focusedIndex).toBe(2);
  });

  it("does not fetch the next page while one is already loading", () => {
    const fetchNextPage = vi.fn();
    useKeyboardNavigationStore.setState({
      focusedIndex: 1,
      isNavigating: true,
    });

    renderKeyboardHook([bookmark("a"), bookmark("b")], {
      hasNextPage: true,
      isFetchingNextPage: true,
      fetchNextPage,
    });

    expect(fetchNextPage).not.toHaveBeenCalled();
  });

  it("toggles the focused bookmark into bulk selection with x", () => {
    const bookmarks = [bookmark("a"), bookmark("b")];
    useKeyboardNavigationStore.setState({
      focusedIndex: 0,
      isNavigating: true,
    });

    renderKeyboardHook(bookmarks);

    act(() => {
      hotkey("x").callback();
    });

    expect(useBulkActionsStore.getState().isBulkEditEnabled).toBe(true);
    expect(useBulkActionsStore.getState().visibleBookmarks).toEqual([]);
    expect(useBulkActionsStore.getState().selectedBookmarkIds).toEqual(["a"]);
  });

  it("supports the select-all keyboard sequence", () => {
    const bookmarks = [bookmark("a"), bookmark("b")];
    renderKeyboardHook(bookmarks);

    act(() => {
      hotkey("shift+8").callback();
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "a",
          bubbles: true,
        }),
      );
    });

    expect(useBulkActionsStore.getState().selectedBookmarkIds).toEqual([
      "a",
      "b",
    ]);
  });

  it("opens the focused bookmark with enter or o", () => {
    useKeyboardNavigationStore.setState({
      focusedIndex: 1,
      isNavigating: true,
    });

    renderKeyboardHook([bookmark("a"), bookmark("b")]);

    act(() => {
      hotkey("o,enter").callback();
    });

    expect(mocks.push).toHaveBeenCalledWith("/dashboard/preview/b");
  });

  it("updates only owned focused bookmarks from single-bookmark hotkeys", () => {
    useKeyboardNavigationStore.setState({
      focusedIndex: 0,
      isNavigating: true,
    });

    const { unmount } = renderKeyboardHook([
      bookmark("a", { userId: "user-2" }),
    ]);

    act(() => {
      hotkey("f").callback();
    });
    expect(mocks.updateMutate).not.toHaveBeenCalled();

    unmount();
    mocks.hotkeys = [];
    useKeyboardNavigationStore.setState({
      focusedIndex: 0,
      isNavigating: true,
    });
    renderKeyboardHook([bookmark("owned", { favourited: false })]);

    act(() => {
      hotkey("f").callback();
    });

    expect(mocks.updateMutate).toHaveBeenCalledWith({
      bookmarkId: "owned",
      favourited: true,
    });
  });

  it("bulk favorite only updates selected owned bookmarks", async () => {
    const bookmarks = [
      bookmark("owned", { userId: "user-1" }),
      bookmark("shared", { userId: "user-2" }),
    ];
    useBulkActionsStore.setState({
      isBulkEditEnabled: true,
      visibleBookmarks: bookmarks,
      selectedBookmarkIds: ["owned", "shared"],
    });
    useKeyboardNavigationStore.setState({
      focusedIndex: 0,
      isNavigating: true,
    });

    renderKeyboardHook(bookmarks);

    await act(async () => {
      hotkey("f").callback();
      await Promise.resolve();
    });

    expect(mocks.updateMutateAsync).toHaveBeenCalledTimes(1);
    expect(mocks.updateMutateAsync).toHaveBeenCalledWith({
      bookmarkId: "owned",
      favourited: true,
    });
  });

  it("opens and clears the edit details and edit tags dialogs with d and t", () => {
    const bookmarks = [bookmark("a"), bookmark("b")];
    useKeyboardNavigationStore.setState({
      focusedIndex: 1,
      isNavigating: true,
    });

    const { result } = renderKeyboardHook(bookmarks);

    act(() => {
      hotkey("d").callback();
    });
    expect(result.current.editDetailsBookmark?.id).toBe("b");
    expect(hotkey("d").options?.enabled).toBe(false);

    act(() => {
      result.current.setEditDetailsBookmark(null);
    });
    expect(result.current.editDetailsBookmark).toBeNull();

    act(() => {
      hotkey("t").callback();
    });
    expect(result.current.editTagsBookmark?.id).toBe("b");

    act(() => {
      result.current.setEditTagsBookmark(null);
    });
    expect(result.current.editTagsBookmark).toBeNull();
  });

  it("does not open edit dialogs for unowned focused bookmarks", () => {
    useKeyboardNavigationStore.setState({
      focusedIndex: 0,
      isNavigating: true,
    });

    const { result } = renderKeyboardHook([
      bookmark("a", { userId: "user-2" }),
    ]);

    act(() => {
      hotkey("d").callback();
      hotkey("t").callback();
    });
    expect(result.current.editDetailsBookmark).toBeNull();
    expect(result.current.editTagsBookmark).toBeNull();
  });

  it("copies the focused link bookmark with mod+c", async () => {
    useKeyboardNavigationStore.setState({
      focusedIndex: 0,
      isNavigating: true,
    });

    renderKeyboardHook([bookmark("a")]);

    await act(async () => {
      hotkey("mod+c").callback();
      await Promise.resolve();
    });

    expect(mocks.clipboardWriteText).toHaveBeenCalledWith(
      "https://example.com/a",
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "toasts.bookmarks.clipboard_copied",
    );
  });

  it("does not copy for non-link bookmarks, selections or no focus", () => {
    useKeyboardNavigationStore.setState({
      focusedIndex: 0,
      isNavigating: true,
    });

    const { unmount } = renderKeyboardHook([bookmark("a", { type: "text" })]);
    act(() => {
      hotkey("mod+c").callback();
    });
    expect(mocks.clipboardWriteText).not.toHaveBeenCalled();
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    unmount();

    mocks.hotkeys = [];
    const selectionSpy = vi.spyOn(window, "getSelection").mockReturnValue({
      isCollapsed: false,
    } as Selection);
    renderKeyboardHook([bookmark("a")]);
    act(() => {
      hotkey("mod+c").callback();
    });
    expect(mocks.clipboardWriteText).not.toHaveBeenCalled();
    selectionSpy.mockRestore();
  });

  it("does not copy when no bookmark is focused", () => {
    useKeyboardNavigationStore.setState({
      focusedIndex: -1,
      isNavigating: false,
    });

    renderKeyboardHook([bookmark("a")]);

    expect(hotkey("mod+c").options?.enabled).toBe(false);
    act(() => {
      hotkey("mod+c").callback();
    });
    expect(mocks.clipboardWriteText).not.toHaveBeenCalled();
  });

  it("falls back to the focused bookmark when bulk selection is not actionable", () => {
    const bookmarks = [bookmark("current", { favourited: false })];
    useBulkActionsStore.setState({
      isBulkEditEnabled: true,
      visibleBookmarks: bookmarks,
      selectedBookmarkIds: ["filtered-out"],
    });
    useKeyboardNavigationStore.setState({
      focusedIndex: 0,
      isNavigating: true,
    });

    renderKeyboardHook(bookmarks);

    act(() => {
      hotkey("f").callback();
    });

    expect(mocks.updateMutateAsync).not.toHaveBeenCalled();
    expect(mocks.updateMutate).toHaveBeenCalledWith({
      bookmarkId: "current",
      favourited: true,
    });
  });
});
