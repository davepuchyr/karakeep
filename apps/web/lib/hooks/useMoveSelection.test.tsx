// @vitest-environment jsdom

import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ZBookmarkList } from "@karakeep/shared/types/lists";

import useBulkActionsStore from "@/lib/bulkActions";

import { useMoveSelection } from "./useMoveSelection";

const mocks = vi.hoisted(() => ({
  order: [] as string[],
  add: vi.fn(),
  remove: vi.fn(),
  membership: new Map<string, string[]>(),
  membershipQueries: 0,
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  t: vi.fn((key: string, values?: Record<string, unknown>) => ({
    key,
    values,
  })),
}));

vi.mock("@/lib/i18n/client", () => ({
  useTranslation: () => ({ t: mocks.t }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
  },
}));

vi.mock("@karakeep/shared-react/hooks/lists", () => ({
  useAddBookmarkToList: () => ({ mutateAsync: mocks.add }),
  useRemoveBookmarkFromList: () => ({ mutateAsync: mocks.remove }),
}));

vi.mock("@karakeep/shared-react/trpc", () => ({
  useTRPC: () => ({
    lists: {
      getListsOfBookmark: {
        queryKey: ({ bookmarkId }: { bookmarkId: string }) => [
          "listsOfBookmark",
          bookmarkId,
        ],
        queryOptions: ({ bookmarkId }: { bookmarkId: string }) => ({
          queryKey: ["listsOfBookmark", bookmarkId],
          queryFn: async () => {
            mocks.membershipQueries++;
            return {
              lists: (mocks.membership.get(bookmarkId) ?? []).map(
                (id: string) => ({ id }),
              ),
            };
          },
        }),
      },
    },
  }),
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

const SOURCE = list("src", "Source");
const TARGET = list("dst", "Target");
const SMART = list("smart", "Smart", { type: "smart", query: "tag:read" });
const VIEWER = list("viewer", "Viewer", { userRole: "viewer" });
const LISTS = [SOURCE, TARGET, SMART, VIEWER];

function renderSelectionHook() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return renderHook(() => useMoveSelection({ lists: LISTS }), { wrapper });
}

describe("useMoveSelection", () => {
  beforeEach(() => {
    mocks.order = [];
    mocks.membership.clear();
    mocks.membershipQueries = 0;
    mocks.add
      .mockReset()
      .mockImplementation(
        async ({
          bookmarkId,
          listId,
        }: {
          bookmarkId: string;
          listId: string;
        }) => {
          if (bookmarkId === "b2") {
            throw new Error("add failed");
          }
          mocks.order.push(`add:${bookmarkId}->${listId}`);
        },
      );
    mocks.remove
      .mockReset()
      .mockImplementation(
        async ({
          bookmarkId,
          listId,
        }: {
          bookmarkId: string;
          listId: string;
        }) => {
          mocks.order.push(`remove:${bookmarkId}->${listId}`);
        },
      );
    mocks.toastSuccess.mockReset();
    mocks.toastError.mockReset();
    mocks.t.mockClear();
    useBulkActionsStore.setState({
      selectedBookmarkIds: [],
      visibleBookmarks: [],
      isBulkEditEnabled: false,
      listContext: undefined,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("AC-C4: a drop on a smart list produces zero requests", async () => {
    const { result } = renderSelectionHook();

    let outcome!: Awaited<ReturnType<typeof result.current.moveSelection>>;
    await act(async () => {
      outcome = await result.current.moveSelection(SMART, ["b1"], "src");
    });

    expect(outcome.kind).toBe("smart-list");
    expect(mocks.add).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.membershipQueries).toBe(0);
  });

  it("is a no-op when dropped on the list the pane already shows", async () => {
    const { result } = renderSelectionHook();

    let outcome!: Awaited<ReturnType<typeof result.current.moveSelection>>;
    await act(async () => {
      outcome = await result.current.moveSelection(TARGET, ["b1"], "dst");
    });

    expect(outcome).toEqual({ kind: "noop" });
    expect(mocks.add).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it("is a no-op without a toast when the item is already in the target", async () => {
    mocks.membership.set("b1", ["dst", "elsewhere"]);
    const { result } = renderSelectionHook();

    let outcome!: Awaited<ReturnType<typeof result.current.moveSelection>>;
    await act(async () => {
      outcome = await result.current.moveSelection(TARGET, ["b1"], "src");
    });

    expect(outcome).toEqual({ kind: "noop" });
    expect(mocks.add).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it("surfaces the editor error for viewer-only lists without mutating", async () => {
    const { result } = renderSelectionHook();

    let outcome!: Awaited<ReturnType<typeof result.current.moveSelection>>;
    await act(async () => {
      outcome = await result.current.moveSelection(VIEWER, ["b1"], "src");
    });

    expect(outcome).toEqual({
      kind: "editor-required",
      failedIds: ["b1"],
    });
    expect(mocks.add).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalledWith({
      key: "toasts.bookmarks.move_needs_editor",
      values: { list: "📋 Viewer" },
    });
  });

  it("AC-C5: keeps the failed item selected after a partial 3-item move", async () => {
    useBulkActionsStore.setState({
      selectedBookmarkIds: ["b1", "b2", "b3"],
      isBulkEditEnabled: true,
    });
    const { result } = renderSelectionHook();

    let outcome!: Awaited<ReturnType<typeof result.current.moveSelection>>;
    await act(async () => {
      outcome = await result.current.moveSelection(
        TARGET,
        ["b1", "b2", "b3"],
        "src",
      );
    });

    expect(outcome.kind).toBe("done");
    if (outcome.kind === "done") {
      expect(outcome.failedIds).toEqual(["b2"]);
    }
    expect(mocks.order).toEqual([
      "add:b1->dst",
      "remove:b1->src",
      "add:b3->dst",
      "remove:b3->src",
    ]);
    expect(useBulkActionsStore.getState().selectedBookmarkIds).toEqual(["b2"]);
    const partialToast = mocks.toastError.mock.calls.find(
      (call: unknown[]) =>
        (call[0] as { key?: string } | undefined)?.key ===
        "toasts.bookmarks.moved_partial",
    );
    expect(partialToast?.[0]).toMatchObject({
      values: { moved: 2, total: 3, failed: 1 },
    });
  });

  it("clears the selection when every item in a multi-move succeeds", async () => {
    useBulkActionsStore.setState({
      selectedBookmarkIds: ["b1", "b3"],
      isBulkEditEnabled: true,
    });
    const { result } = renderSelectionHook();

    await act(async () => {
      await result.current.moveSelection(TARGET, ["b1", "b3"], "src");
    });

    expect(useBulkActionsStore.getState().selectedBookmarkIds).toEqual([]);
  });

  it("AC-C17/C18: adds only when the drag source is a smart list", async () => {
    const { result } = renderSelectionHook();

    let outcome!: Awaited<ReturnType<typeof result.current.moveSelection>>;
    await act(async () => {
      outcome = await result.current.moveSelection(TARGET, ["b1"], SMART.id);
    });

    expect(outcome).toEqual({ kind: "done", results: [], failedIds: [] });
    expect(mocks.add).toHaveBeenCalledTimes(1);
    expect(mocks.add).toHaveBeenCalledWith({ bookmarkId: "b1", listId: "dst" });
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.order).toEqual(["add:b1->dst"]);
    expect(mocks.toastSuccess).toHaveBeenCalledWith({
      key: "lists.add_to_list_success",
      values: { list: "Target" },
    });
  });

  it("adds only when the drag started outside a list pane", async () => {
    const { result } = renderSelectionHook();

    let outcome!: Awaited<ReturnType<typeof result.current.moveSelection>>;
    await act(async () => {
      outcome = await result.current.moveSelection(TARGET, ["b1"], null);
    });

    expect(outcome.kind).toBe("done");
    expect(mocks.order).toEqual(["add:b1->dst"]);
    expect(mocks.remove).not.toHaveBeenCalled();
  });
});
