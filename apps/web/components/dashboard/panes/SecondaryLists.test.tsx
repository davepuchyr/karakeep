// @vitest-environment jsdom

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { usePanesStore } from "@/lib/store/usePanesStore";

import type { ZBookmarkList } from "@karakeep/shared/types/lists";
import { listsToTree } from "@karakeep/shared/utils/listUtils";

import SecondaryLists from "./SecondaryLists";

const mocks = vi.hoisted(() => ({
  pathname: "/dashboard/lists/l-work",
  moveSelection: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.PropsWithChildren<{ href: string }>) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("@/lib/hooks/useMoveSelection", () => ({
  useMoveSelection: () => ({ moveSelection: mocks.moveSelection }),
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

vi.mock("@/components/dashboard/sidebar/InvitationNotificationBadge", () => ({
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

const LISTS: ZBookmarkList[] = [list({ id: "l-work", name: "Work" })];

describe("SecondaryLists", () => {
  beforeEach(() => {
    usePanesStore.setState({ isDual: false, secondaryListId: null });
    mocks.pathname = "/dashboard/lists/l-work";
    mocks.moveSelection.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("selecting a row sets pane B's list without navigating", async () => {
    render(<SecondaryLists initialData={{ lists: LISTS }} />);

    const work = await screen.findByRole("button", { name: /Work/ });
    expect(screen.queryByRole("link", { name: /Work/ })).toBeNull();

    fireEvent.click(work);

    expect(usePanesStore.getState().secondaryListId).toBe("l-work");
    // The route is untouched: controlled rows render buttons, not links.
    expect(mocks.pathname).toBe("/dashboard/lists/l-work");
  });
});
