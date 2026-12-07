// @vitest-environment jsdom

import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ZBookmarkList } from "@karakeep/shared/types/lists";

import { useMoveBookmarkWithUndo } from "./useMoveBookmarkWithUndo";

const mocks = vi.hoisted(() => ({
  order: [] as string[],
  add: vi.fn(),
  remove: vi.fn(),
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

function list(id: string, name: string): ZBookmarkList {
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
  };
}

const FROM = list("src", "Source");
const TO = list("dst", "Target");

const move = (bookmarkId: string) => ({
  bookmarkId,
  from: FROM,
  to: TO,
  wasInTarget: false,
});

describe("useMoveBookmarkWithUndo", () => {
  beforeEach(() => {
    mocks.order = [];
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
  });

  afterEach(() => {
    cleanup();
  });

  it("AC-C1: a single move issues exactly two mutations, add then remove", async () => {
    const { result } = renderHook(() => useMoveBookmarkWithUndo());

    let outcome!: Awaited<ReturnType<typeof result.current.moveOne>>;
    await act(async () => {
      outcome = await result.current.moveOne(move("b1"));
    });

    expect(outcome.status).toBe("moved");
    expect(mocks.order).toEqual(["add:b1->dst", "remove:b1->src"]);
    expect(mocks.add).toHaveBeenCalledTimes(1);
    expect(mocks.remove).toHaveBeenCalledTimes(1);
    expect(mocks.toastSuccess).toHaveBeenCalledTimes(1);
  });

  it("AC-C2: an add failure leaves the item in the source list only", async () => {
    mocks.add.mockRejectedValueOnce(new Error("add failed"));
    const { result } = renderHook(() => useMoveBookmarkWithUndo());

    let outcome!: Awaited<ReturnType<typeof result.current.moveOne>>;
    await act(async () => {
      outcome = await result.current.moveOne(move("b1"));
    });

    expect(outcome.status).toBe("add_failed");
    expect(mocks.order).toEqual([]);
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalledWith({
      key: "toasts.bookmarks.move_failed",
      values: { list: "📋 Target" },
    });
  });

  it("AC-C3: a remove failure leaves the item in both lists and retry completes the move", async () => {
    mocks.remove.mockRejectedValueOnce(new Error("remove failed"));
    const { result } = renderHook(() => useMoveBookmarkWithUndo());

    let outcome!: Awaited<ReturnType<typeof result.current.moveOne>>;
    await act(async () => {
      outcome = await result.current.moveOne(move("b1"));
    });

    expect(outcome.status).toBe("remove_failed");
    // Add landed, remove did not: the bookmark is in both lists.
    expect(mocks.order).toEqual(["add:b1->dst"]);
    const failureToast = mocks.toastError.mock.calls.at(-1);
    expect(failureToast?.[0]).toMatchObject({
      key: "toasts.bookmarks.move_still_in_source",
      values: { list: "📋 Target", source: "📋 Source" },
    });

    const failureArgs = failureToast?.[1] as
      | { action: { onClick: () => void } }
      | undefined;
    expect(failureArgs).toBeTruthy();
    await act(async () => {
      failureArgs?.action.onClick();
    });
    expect(mocks.order).toEqual(["add:b1->dst", "remove:b1->src"]);
    expect(mocks.toastSuccess).toHaveBeenCalledWith({
      key: "toasts.bookmarks.moved_to_list",
      values: { list: "📋 Target" },
    });
  });

  it("AC-C5: a 3-item move with item 2 failing reports 2 of 3", async () => {
    mocks.add.mockImplementation(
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
    const { result } = renderHook(() => useMoveBookmarkWithUndo());

    let outcomes!: Awaited<ReturnType<typeof result.current.moveMany>>;
    await act(async () => {
      outcomes = await result.current.moveMany([
        move("b1"),
        move("b2"),
        move("b3"),
      ]);
    });

    expect(
      outcomes.map((outcome: { status: string }) => outcome.status),
    ).toEqual(["moved", "add_failed", "moved"]);
    expect(mocks.order).toEqual([
      "add:b1->dst",
      "remove:b1->src",
      "add:b3->dst",
      "remove:b3->src",
    ]);
    const partialToast = mocks.toastError.mock.calls.find(
      (call: unknown[]) =>
        (call[0] as { key?: string } | undefined)?.key ===
        "toasts.bookmarks.moved_partial",
    );
    expect(partialToast?.[0]).toMatchObject({
      values: { moved: 2, total: 3, failed: 1 },
    });
  });

  it("undo moves the bookmark back to the source list", async () => {
    const { result } = renderHook(() => useMoveBookmarkWithUndo());

    await act(async () => {
      await result.current.moveOne(move("b1"));
    });
    const successArgs = mocks.toastSuccess.mock.calls.at(-1)?.[1] as
      | { action: { onClick: () => void } }
      | undefined;
    expect(successArgs).toBeTruthy();
    await act(async () => {
      successArgs?.action.onClick();
    });

    expect(mocks.order).toEqual([
      "add:b1->dst",
      "remove:b1->src",
      "add:b1->src",
      "remove:b1->dst",
    ]);
  });
});
