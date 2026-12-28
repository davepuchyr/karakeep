// @vitest-environment jsdom

import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ZBookmark } from "@karakeep/shared/types/bookmarks";
import { BookmarkTypes } from "@karakeep/shared/types/bookmarks";

import { BookmarkLayoutAdaptingCard } from "./BookmarkLayoutAdaptingCard";
import FooterLinkURL from "./FooterLinkURL";

const mocks = vi.hoisted(() => ({
  isDualLayout: false,
}));

vi.mock("@/lib/store/usePanesStore", () => ({
  useDualLayout: () => mocks.isDualLayout,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.PropsWithChildren<{ href: string }>) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("@/lib/i18n/client", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@/lib/auth/client", () => ({
  useSession: () => ({ data: { user: { id: "user-1" } } }),
}));

vi.mock("@/lib/bulkEditContext", () => ({
  useBulkEditEnabled: () => false,
}));

vi.mock("@/lib/clientConfig", () => ({
  useClientConfig: () => ({ demoMode: false }),
}));

vi.mock("@/lib/userLocalSettings/bookmarksLayout", () => ({
  bookmarkLayoutSwitch: (
    layout: string,
    map: Record<string, React.ReactNode>,
  ) => map[layout],
  useBookmarkDisplaySettings: () => ({
    showTitle: true,
    showTags: true,
    showNotes: false,
    showImage: false,
    imageFit: "cover",
  }),
  useBookmarkLayout: () => "compact",
}));

vi.mock("@karakeep/shared-react/trpc", () => ({
  useTRPC: () => ({
    lists: {
      getCollaborators: {
        queryOptions: () => ({ queryKey: ["collaborators"] }),
      },
    },
  }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined }),
}));

vi.mock("./useBookmarkDragSource", () => ({
  useBookmarkDragSource: () => ({ onDragStart: vi.fn() }),
}));

vi.mock("./useArchiveBookmarkWithUndo", () => ({
  useArchiveBookmarkWithUndo: () => ({ setArchived: vi.fn() }),
}));

vi.mock("./BookmarkFavicon", () => ({
  default: () => null,
}));

vi.mock("./BookmarkOwnerIcon", () => ({
  default: () => null,
}));

vi.mock("./BookmarkFormattedCreatedAt", () => ({
  default: () => React.createElement("span", { "data-testid": "date" }, "date"),
}));

vi.mock("./CompactTagRow", () => ({
  default: () => React.createElement("span", { "data-testid": "tags" }),
}));

vi.mock("./BookmarkActionBar", () => ({
  default: () => null,
  FavouriteButton: () => null,
}));

vi.mock("@/components/ui/button", () => ({
  ButtonWithTooltip: ({ children }: React.PropsWithChildren) =>
    React.createElement("button", null, children),
  buttonVariants: () => "",
}));

vi.mock("@/components/ui/tooltip", () => ({
  Tooltip: ({ children }: React.PropsWithChildren) =>
    React.createElement(React.Fragment, null, children),
  TooltipTrigger: ({ children }: React.PropsWithChildren) =>
    React.createElement(React.Fragment, null, children),
  TooltipContent: ({ children }: React.PropsWithChildren) =>
    React.createElement(React.Fragment, null, children),
  TooltipPortal: ({ children }: React.PropsWithChildren) =>
    React.createElement(React.Fragment, null, children),
}));

const BOOKMARK = {
  id: "bookmark-1",
  userId: "user-1",
  createdAt: new Date("2025-09-28T00:00:00Z"),
  archived: false,
  favourited: false,
  note: null,
  tags: [
    { id: "tag-1", name: "docs" },
    { id: "tag-2", name: "product" },
  ],
  content: {
    type: BookmarkTypes.LINK,
    url: "https://www.example.com/article",
    favicon: null,
    title: "Example",
  },
} as unknown as ZBookmark;

function renderCompact(dual: boolean) {
  mocks.isDualLayout = dual;
  return render(
    <BookmarkLayoutAdaptingCard
      bookmark={BOOKMARK}
      image={() => null}
      title="Example"
      footer={<FooterLinkURL url="https://www.example.com/article" />}
      wrapTags
    />,
  );
}

describe("CompactView dual-pane variant", () => {
  beforeEach(() => {
    mocks.isDualLayout = false;
  });

  afterEach(() => {
    cleanup();
  });

  it("drops the gate and the date, and marks the row and footer for dual compact", () => {
    const { container } = renderCompact(true);

    const row = container.querySelector("[data-bookmark-index], .group");
    const root = row as HTMLElement;
    expect(root.getAttribute("data-dual-compact")).toBe("true");

    const tags = container.querySelector('[data-testid="tags"]');
    const slot = tags?.parentElement as HTMLElement;
    const slotClasses = slot.className.split(/\s+/);
    expect(slotClasses).toContain("flex");
    expect(slotClasses).not.toContain("hidden");
    expect(slot.className).not.toContain("52rem");

    expect(container.querySelector('[data-testid="date"]')).toBeNull();

    const domainSpan = container.querySelector(
      "a[href='https://www.example.com/article'] span",
    );
    expect(domainSpan?.className.split(/\s+/)).toContain(
      "group-data-[dual-compact=true]:sr-only",
    );
  });

  it("keeps the gate, the date and the plain domain in single-pane compact rows", () => {
    const { container } = renderCompact(false);

    const root = container.querySelector(".group") as HTMLElement;
    expect(root.getAttribute("data-dual-compact")).toBeNull();

    const tags = container.querySelector('[data-testid="tags"]');
    const slot = tags?.parentElement as HTMLElement;
    expect(slot.className.split(/\s+/)).toContain("hidden");
    expect(slot.className).toContain("52rem");

    expect(container.querySelector('[data-testid="date"]')).not.toBeNull();

    const domainSpan = container.querySelector(
      "a[href='https://www.example.com/article'] span",
    );
    expect(domainSpan?.className.split(/\s+/)).not.toContain("sr-only");
  });
});
