// @vitest-environment jsdom

import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ZBookmarkList } from "@karakeep/shared/types/lists";
import { listsToTree } from "@karakeep/shared/utils/listUtils";

import AllLists from "./AllLists";

const mocks = vi.hoisted(() => ({
  pathname: "/dashboard/lists/l-work",
  moveSelection: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
}));

vi.mock("@/lib/hooks/useMoveSelection", () => ({
  useMoveSelection: () => ({ moveSelection: mocks.moveSelection }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.PropsWithChildren<{ href: string }>) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("@karakeep/shared-react/hooks/lists", () => ({
  useBookmarkLists: () => ({ data: undefined }),
  useAddBookmarkToList: () => ({ mutateAsync: vi.fn() }),
  augmentBookmarkListsWithInitialData: (
    data: unknown,
    initialData: ZBookmarkList[],
  ) => data ?? { data: initialData, ...listsToTree(initialData) },
}));

vi.mock("@karakeep/shared-react/trpc", () => ({
  useTRPC: () => ({
    lists: { stats: { queryOptions: () => ({ queryKey: ["stats"] }) } },
  }),
}));

vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQuery: () => ({ data: undefined }),
}));

vi.mock("@/lib/i18n/client", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { defaultValue?: string }) =>
      opts?.defaultValue ?? key,
  }),
}));

vi.mock("@/components/dashboard/lists/ListOptions", () => ({
  ListOptions: ({ children }: React.PropsWithChildren) =>
    React.createElement(React.Fragment, null, children),
}));

vi.mock("@/components/dashboard/lists/EditListModal", () => ({
  EditListModal: ({ children }: React.PropsWithChildren) =>
    React.createElement(React.Fragment, null, children),
}));

vi.mock("./InvitationNotificationBadge", () => ({
  InvitationNotificationBadge: () => null,
}));

function list(
  partial: Partial<ZBookmarkList> & { id: string; name: string },
): ZBookmarkList {
  return {
    description: null,
    icon: "📋",
    parentId: null,
    type: "manual",
    query: null,
    public: false,
    hasCollaborators: false,
    userRole: "owner",
    ...partial,
  };
}

const LISTS: ZBookmarkList[] = [
  list({ id: "l-work", name: "Work" }),
  list({ id: "l-deep", name: "Deep", parentId: "l-work" }),
  list({ id: "l-shared", name: "Shared One", userRole: "viewer" }),
  list({ id: "l-smart", name: "Smart", type: "smart", query: "tag:read" }),
];

function dragData(bookmarkIds: string[], sourceListId: string) {
  const data: Record<string, string> = {
    "application/x-karakeep-bookmark": JSON.stringify(bookmarkIds),
    "application/x-karakeep-bookmark-source": sourceListId,
  };
  return {
    types: Object.keys(data),
    dropEffect: "none",
    effectAllowed: "",
    getData: (key: string) => data[key] ?? "",
    setData: (key: string, value: string) => {
      data[key] = value;
    },
    setDragImage: () => undefined,
  };
}

function renderLists(
  props: Partial<React.ComponentProps<typeof AllLists>> = {},
) {
  return render(
    React.createElement(AllLists, { initialData: { lists: LISTS }, ...props }),
  );
}

describe("AllLists", () => {
  beforeEach(() => {
    mocks.pathname = "/dashboard/lists/l-work";
    mocks.moveSelection.mockReset();
    mocks.moveSelection.mockResolvedValue({
      kind: "done",
      results: [],
      failedIds: [],
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("default mode navigates and highlights from the route", async () => {
    renderLists();

    const work = await screen.findByRole("link", { name: /Work/ });
    expect(work.getAttribute("href")).toBe("/dashboard/lists/l-work");
    expect(work.closest("li")?.className).toContain("bg-accent/50");
    expect(screen.queryByRole("button", { name: /Work/ })).toBeNull();
  });

  it("default mode auto-opens the shared section when viewing a shared list", async () => {
    mocks.pathname = "/dashboard/lists/l-shared";
    renderLists();

    expect(
      await screen.findByRole("link", { name: /Shared One/ }),
    ).toBeTruthy();
  });

  it("controlled mode selects without navigating", async () => {
    const onSelectList = vi.fn();
    renderLists({ onSelectList, selectedListId: "l-work" });

    const work = await screen.findByRole("button", { name: /Work/ });
    expect(screen.queryByRole("link", { name: /Work/ })).toBeNull();

    fireEvent.click(work);
    expect(onSelectList).toHaveBeenCalledWith("l-work");
    expect(mocks.pathname).toBe("/dashboard/lists/l-work");
  });

  it("controlled mode marks only the selected row active", async () => {
    renderLists({ onSelectList: vi.fn(), selectedListId: "l-deep" });

    const deep = await screen.findByRole("button", { name: /Deep/ });
    const work = screen.getByRole("button", { name: /Work/ });

    expect(deep.closest("li")?.className).toContain("bg-accent/50");
    expect(work.closest("li")?.className).not.toContain("bg-accent/50");
  });

  it("controlled mode opens the ancestors of the selected node", async () => {
    renderLists({ onSelectList: vi.fn(), selectedListId: "l-deep" });

    // "Deep" is nested under "Work": it only renders when its ancestor is open.
    expect(await screen.findByRole("button", { name: /Deep/ })).toBeTruthy();
  });

  it("controlled mode does not auto-open the shared section from the route", async () => {
    mocks.pathname = "/dashboard/lists/l-shared";
    renderLists({ onSelectList: vi.fn(), selectedListId: null });

    await screen.findByRole("button", { name: /Work/ });
    expect(screen.queryByRole("button", { name: /Shared One/ })).toBeNull();
  });

  it("controlled mode keeps list rows droppable", async () => {
    renderLists({ onSelectList: vi.fn(), selectedListId: "l-work" });
    const work = await screen.findByRole("button", { name: /Work/ });
    const li = work.closest("li")!;

    const dragOver = new Event("dragover", { bubbles: true, cancelable: true });
    Object.assign(dragOver, {
      dataTransfer: {
        types: ["application/x-karakeep-bookmark"],
        dropEffect: "none",
      },
    });
    fireEvent(li, dragOver);
    expect(dragOver.defaultPrevented).toBe(true);
  });

  it("drops hand the whole payload to the move runner", async () => {
    renderLists();
    const work = await screen.findByRole("link", { name: /Work/ });
    const li = work.closest("li")!;
    const dataTransfer = dragData(["b1", "b2"], "l-other");

    fireEvent.dragEnter(li, { dataTransfer });
    fireEvent.dragOver(li, { dataTransfer });
    fireEvent.drop(li, { dataTransfer });

    await waitFor(() => expect(mocks.moveSelection).toHaveBeenCalledTimes(1));
    const [target, bookmarkIds, sourceListId] =
      mocks.moveSelection.mock.calls[0];
    expect(target.id).toBe("l-work");
    expect(bookmarkIds).toEqual(["b1", "b2"]);
    expect(sourceListId).toBe("l-other");
  });

  it("AC-C4: a drop on a smart list shows the inline rejection", async () => {
    mocks.moveSelection.mockResolvedValue({ kind: "smart-list" });
    renderLists();
    const smart = await screen.findByRole("link", { name: /Smart/ });
    const li = smart.closest("li")!;

    fireEvent.drop(li, { dataTransfer: dragData(["b1"], "l-work") });

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("lists.smart_list_drop_rejected");
    expect(mocks.moveSelection).toHaveBeenCalledTimes(1);
  });

  it("AC-C6: hovering a collapsed folder highlights it without expanding", async () => {
    mocks.pathname = "/dashboard/lists";
    renderLists();
    const work = await screen.findByRole("link", { name: /Work/ });
    const li = work.closest("li")!;
    const dataTransfer = dragData(["b1"], "l-other");

    // "Deep" is a child of the collapsed "Work" row.
    expect(screen.queryByRole("link", { name: /Deep/ })).toBeNull();

    fireEvent.dragEnter(li, { dataTransfer });
    expect(li.className).toContain("ring-2");
    expect(screen.queryByRole("link", { name: /Deep/ })).toBeNull();

    fireEvent.drop(li, { dataTransfer });
    await waitFor(() => expect(mocks.moveSelection).toHaveBeenCalledTimes(1));
    expect(mocks.moveSelection.mock.calls[0][0].id).toBe("l-work");
    expect(screen.queryByRole("link", { name: /Deep/ })).toBeNull();
  });
});
