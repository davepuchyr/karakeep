// @vitest-environment jsdom

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ZBookmark } from "@karakeep/shared/types/bookmarks";
import { BookmarkTypes } from "@karakeep/shared/types/bookmarks";

import AssetCard from "./AssetCard";
import LinkCard from "./LinkCard";
import TextCard from "./TextCard";
import UnknownCard from "./UnknownCard";

const mocks = vi.hoisted(() => ({
  clickAction: "open_original_link" as
    | "open_original_link"
    | "expand_bookmark_preview",
  layout: "compact" as "compact" | "list" | "grid" | "masonry",
  bulkEditEnabled: false,
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.PropsWithChildren<{ href: string }>) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("next/image", () => ({
  default: ({
    alt,
    src,
    className,
  }: {
    alt?: string;
    src?: string | { src: string };
    className?: string;
  }) =>
    React.createElement("img", {
      alt: alt ?? "",
      src: typeof src === "string" ? src : (src?.src ?? ""),
      className,
    }),
}));

vi.mock("@/lib/i18n/client", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@/lib/userSettings", () => ({
  useUserSettings: () => ({ bookmarkClickAction: mocks.clickAction }),
}));

vi.mock("@/lib/auth/client", () => ({
  useSession: () => ({ data: { user: { id: "user-1" } } }),
}));

vi.mock("@/lib/bulkEditContext", () => ({
  useBulkEditEnabled: () => mocks.bulkEditEnabled,
}));

vi.mock("@/lib/clientConfig", () => ({
  useClientConfig: () => ({ demoMode: false }),
}));

vi.mock("@/lib/store/usePanesStore", () => ({
  useDualLayout: () => false,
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
    showImage: true,
    imageFit: "cover",
  }),
  useBookmarkLayout: () => mocks.layout,
}));

vi.mock("@/components/ui/button", () => ({
  ButtonWithTooltip: ({
    children,
    tooltip: _tooltip,
    delayDuration: _delayDuration,
    variant: _variant,
    size: _size,
    ...rest
  }: React.PropsWithChildren<Record<string, unknown>>) =>
    React.createElement("button", { type: "button", ...rest }, children),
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

vi.mock("@karakeep/shared-react/hooks/bookmarks", () => ({
  useUpdateBookmark: () => ({ mutate: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("./useBookmarkDragSource", () => ({
  useBookmarkDragSource: () => ({ onDragStart: vi.fn() }),
}));

vi.mock("./useArchiveBookmarkWithUndo", () => ({
  useArchiveBookmarkWithUndo: () => ({ setArchived: vi.fn() }),
}));

vi.mock("./BookmarkFavicon", () => ({ default: () => null }));
vi.mock("./BookmarkOwnerIcon", () => ({ default: () => null }));

vi.mock("./BookmarkFormattedCreatedAt", () => ({
  default: () => React.createElement("span", { "data-testid": "date" }, "date"),
}));

vi.mock("./CompactTagRow", () => ({
  default: () =>
    React.createElement(
      "button",
      { type: "button", "aria-label": "more tags" },
      "+2",
    ),
}));

vi.mock("./BookmarkOptions", () => ({
  default: () =>
    React.createElement(
      "button",
      { type: "button", "aria-label": "actions.more_options" },
      "more",
    ),
}));

vi.mock("./CardImage", () => ({
  default: ({
    alt,
    src,
    className,
  }: {
    alt?: string;
    src?: string;
    className?: string;
  }) => React.createElement("img", { alt: alt ?? "", src, className }),
}));

vi.mock("@/components/dashboard/bookmarks/BookmarkMarkdownComponent", () => ({
  BookmarkMarkdownComponent: ({
    children,
  }: {
    children?: { content?: { text?: string } };
  }) => React.createElement("div", null, children?.content?.text),
}));

class ResizeObserverMock {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

const BASE_BOOKMARK = {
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
  assets: [],
};

const LINK_BOOKMARK = {
  ...BASE_BOOKMARK,
  content: {
    type: BookmarkTypes.LINK,
    url: "https://www.example.com/article",
    favicon: null,
    title: "Example",
    description: null,
    imageUrl: null,
    imageAssetId: null,
    screenshotAssetId: null,
    crawlStatus: "success",
    crawledAt: new Date("2025-09-28T00:00:00Z"),
  },
} as unknown as ZBookmark;

const TEXT_BOOKMARK = {
  ...BASE_BOOKMARK,
  title: "A note",
  content: {
    type: BookmarkTypes.TEXT,
    text: "Hello note",
    sourceUrl: "https://source.example/note-page",
  },
} as unknown as ZBookmark;

const ASSET_BOOKMARK = {
  ...BASE_BOOKMARK,
  title: "Asset title",
  content: {
    type: BookmarkTypes.ASSET,
    assetType: "image",
    assetId: "asset-1",
    fileName: "pic.png",
    sourceUrl: "https://source.example/asset-page",
  },
} as unknown as ZBookmark;

const UNKNOWN_BOOKMARK = {
  ...BASE_BOOKMARK,
  title: "Weird bookmark",
  content: { type: BookmarkTypes.UNKNOWN },
} as unknown as ZBookmark;

function renderLinkCard(bookmark: ZBookmark = LINK_BOOKMARK, index = 0) {
  return render(
    <LinkCard bookmark={bookmark as never} bookmarkIndex={index} />,
  );
}

function auxClick(element: Element, button: number) {
  const event = new MouseEvent("auxclick", {
    bubbles: true,
    cancelable: true,
    button,
  });
  fireEvent(element, event);
  return event;
}

function cardRoot(container: HTMLElement) {
  return container.querySelector('[data-bookmark-index="0"]') as HTMLElement;
}

describe("bookmark card middle click", () => {
  let openSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    mocks.clickAction = "open_original_link";
    mocks.layout = "compact";
    mocks.bulkEditEnabled = false;
    mocks.push.mockReset();
    openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    globalThis.ResizeObserver =
      ResizeObserverMock as unknown as typeof ResizeObserver;
  });

  afterEach(() => {
    cleanup();
    openSpy.mockRestore();
  });

  it("opens the original link on a middle click on a link card's row and prevents the default", () => {
    renderLinkCard();
    const date = screen.getByTestId("date");

    const event = new MouseEvent("auxclick", {
      bubbles: true,
      cancelable: true,
      button: 1,
    });
    fireEvent(date, event);

    expect(openSpy).toHaveBeenCalledWith(
      "https://www.example.com/article",
      "_blank",
      "noopener,noreferrer",
    );
    expect(event.defaultPrevented).toBe(true);
  });

  it.each(["compact", "list", "grid", "masonry"] as const)(
    "opens the original link on a middle click on the card surface on the %s layout",
    (layout) => {
      mocks.layout = layout;
      renderLinkCard();

      auxClick(screen.getByTestId("date"), 1);

      expect(openSpy).toHaveBeenCalledWith(
        "https://www.example.com/article",
        "_blank",
        "noopener,noreferrer",
      );
    },
  );

  it("does not call window.open on a middle click on the card's own controls", () => {
    mocks.layout = "list";
    renderLinkCard();

    const controls = [
      screen.getAllByText("docs")[0],
      screen.getByRole("button", { name: "actions.favorite" }),
      screen.getByLabelText("actions.preview"),
      screen.getByRole("button", { name: "actions.more_options" }),
    ];

    for (const control of controls) {
      const event = new MouseEvent("auxclick", {
        bubbles: true,
        cancelable: true,
        button: 1,
      });
      fireEvent(control, event);
      expect(event.defaultPrevented).toBe(false);
    }

    expect(openSpy).not.toHaveBeenCalled();
  });

  it("does not call window.open on a middle click on the compact row's +N button", () => {
    mocks.layout = "compact";
    renderLinkCard();

    auxClick(screen.getByRole("button", { name: "more tags" }), 1);

    expect(openSpy).not.toHaveBeenCalled();
  });

  it("does not call window.open on a middle click on the bulk-edit overlay and leaves selection unchanged", () => {
    mocks.layout = "list";
    mocks.bulkEditEnabled = true;
    renderLinkCard();

    const overlay = screen.getByRole("button", {
      name: /actions\.select/,
    }) as HTMLButtonElement;
    expect(overlay.getAttribute("aria-pressed")).toBe("false");

    auxClick(overlay, 1);

    expect(openSpy).not.toHaveBeenCalled();
    expect(overlay.getAttribute("aria-pressed")).toBe("false");
  });

  it("ignores aux clicks with buttons other than the middle button", () => {
    renderLinkCard();
    const date = screen.getByTestId("date");

    auxClick(date, 0);
    auxClick(date, 2);

    expect(openSpy).not.toHaveBeenCalled();
  });

  it("cancels middle-button mousedown on the card surface so Chromium does not autoscroll", () => {
    renderLinkCard();
    const event = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      button: 1,
    });
    fireEvent(screen.getByTestId("date"), event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("does not cancel middle-button mousedown on card controls", () => {
    mocks.layout = "list";
    renderLinkCard();

    for (const control of [
      screen.getAllByText("docs")[0],
      screen.getByRole("button", { name: "actions.favorite" }),
      screen.getByLabelText("actions.preview"),
    ]) {
      const event = new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        button: 1,
      });
      fireEvent(control, event);
      expect(event.defaultPrevented).toBe(false);
    }
  });

  it("does not cancel left-button mousedown on the card surface", () => {
    renderLinkCard();
    const event = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      button: 0,
    });
    fireEvent(screen.getByTestId("date"), event);
    expect(event.defaultPrevented).toBe(false);
  });

  it("keeps the title anchor on the original URL and opens a new tab under open_original_link", () => {
    mocks.clickAction = "open_original_link";
    renderLinkCard();

    const title = screen.getByRole("link", { name: "Example" });
    expect(title.getAttribute("href")).toBe("https://www.example.com/article");
    expect(title.getAttribute("target")).toBe("_blank");

    fireEvent.click(title);
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("keeps the title anchor's href on the original URL and pushes the preview on a plain left click under expand_bookmark_preview", () => {
    mocks.clickAction = "expand_bookmark_preview";
    renderLinkCard();

    const title = screen.getByRole("link", { name: "Example" });
    expect(title.getAttribute("href")).toBe("https://www.example.com/article");

    const event = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      button: 0,
    });
    fireEvent(title, event);
    expect(event.defaultPrevented).toBe(true);
    expect(mocks.push).toHaveBeenCalledWith("/dashboard/preview/bookmark-1");
  });

  it.each([
    ["metaKey", { metaKey: true }],
    ["ctrlKey", { ctrlKey: true }],
    ["shiftKey", { shiftKey: true }],
  ])(
    "does not push the preview on a %s left click on the title under expand_bookmark_preview",
    (_name, modifiers) => {
      mocks.clickAction = "expand_bookmark_preview";
      renderLinkCard();

      fireEvent.click(screen.getByRole("link", { name: "Example" }), modifiers);
      expect(mocks.push).not.toHaveBeenCalled();
    },
  );

  it("opens the preview in a new tab for a text note and leaves its title anchor unintercepted", () => {
    const { container } = render(
      <TextCard bookmark={TEXT_BOOKMARK as never} bookmarkIndex={0} />,
    );

    auxClick(cardRoot(container), 1);
    expect(openSpy).toHaveBeenCalledWith(
      "/dashboard/preview/bookmark-1",
      "_blank",
      "noopener,noreferrer",
    );

    const title = screen.getByRole("link", { name: "A note" });
    expect(title.getAttribute("href")).toBe("/dashboard/preview/bookmark-1");
    fireEvent.click(title);
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("opens the preview in a new tab for an unknown bookmark and leaves its title anchor unintercepted", () => {
    const { container } = render(
      <UnknownCard bookmark={UNKNOWN_BOOKMARK} bookmarkIndex={0} />,
    );

    auxClick(cardRoot(container), 1);
    expect(openSpy).toHaveBeenCalledWith(
      "/dashboard/preview/bookmark-1",
      "_blank",
      "noopener,noreferrer",
    );

    const title = screen.getByRole("link", { name: "Weird bookmark" });
    expect(title.getAttribute("href")).toBe("/dashboard/preview/bookmark-1");
    fireEvent.click(title);
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("opens an asset bookmark's file in a new tab and points its anchors at the file while a left click still opens the preview", () => {
    mocks.layout = "grid";
    const { container } = render(
      <AssetCard bookmark={ASSET_BOOKMARK as never} bookmarkIndex={0} />,
    );

    auxClick(cardRoot(container), 1);
    expect(openSpy).toHaveBeenCalledWith(
      "/api/assets/asset-1",
      "_blank",
      "noopener,noreferrer",
    );

    const title = screen.getByRole("link", { name: "Asset title" });
    const image = screen.getByAltText("asset").closest("a") as HTMLElement;
    expect(title.getAttribute("href")).toBe("/api/assets/asset-1");
    expect(image.getAttribute("href")).toBe("/api/assets/asset-1");

    fireEvent.click(title);
    expect(mocks.push).toHaveBeenCalledWith("/dashboard/preview/bookmark-1");

    mocks.push.mockReset();
    fireEvent.click(image);
    expect(mocks.push).toHaveBeenCalledWith("/dashboard/preview/bookmark-1");
  });
});
