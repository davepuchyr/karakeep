// @vitest-environment jsdom

import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MouseEvent } from "react";

import type { ZBookmark } from "@karakeep/shared/types/bookmarks";
import { BookmarkTypes } from "@karakeep/shared/types/bookmarks";

import { middleClickUrl, useOnClickUrl } from "./useOnClickUrl";

const mocks = vi.hoisted(() => ({
  clickAction: "open_original_link" as
    | "open_original_link"
    | "expand_bookmark_preview",
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("@/lib/userSettings", () => ({
  useUserSettings: () => ({ bookmarkClickAction: mocks.clickAction }),
}));

const BASE = {
  id: "bookmark-1",
  userId: "user-1",
  createdAt: new Date("2025-09-28T00:00:00Z"),
  archived: false,
  favourited: false,
  note: null,
  tags: [],
  assets: [],
};

const LINK = {
  ...BASE,
  content: {
    type: BookmarkTypes.LINK,
    url: "https://www.example.com/article",
  },
} as unknown as ZBookmark;

const ASSET = {
  ...BASE,
  content: {
    type: BookmarkTypes.ASSET,
    assetType: "image",
    assetId: "asset-1",
    sourceUrl: "https://source.example/asset-page",
  },
} as unknown as ZBookmark;

const TEXT = {
  ...BASE,
  content: {
    type: BookmarkTypes.TEXT,
    text: "Hello",
    sourceUrl: "https://source.example/note-page",
  },
} as unknown as ZBookmark;

const UNKNOWN = {
  ...BASE,
  content: { type: BookmarkTypes.UNKNOWN },
} as unknown as ZBookmark;

function clickEvent(overrides: Partial<MouseEvent> = {}) {
  return {
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    preventDefault: vi.fn(),
    ...overrides,
  } as unknown as MouseEvent<HTMLAnchorElement>;
}

describe("middleClickUrl", () => {
  it("opens a link bookmark's original URL", () => {
    expect(middleClickUrl(LINK)).toBe("https://www.example.com/article");
  });

  it("opens an asset bookmark's uploaded file, not its sourceUrl", () => {
    expect(middleClickUrl(ASSET)).toBe("/api/assets/asset-1");
  });

  it("opens a text bookmark's preview, not its sourceUrl", () => {
    expect(middleClickUrl(TEXT)).toBe("/dashboard/preview/bookmark-1");
  });

  it("opens an unknown bookmark's preview", () => {
    expect(middleClickUrl(UNKNOWN)).toBe("/dashboard/preview/bookmark-1");
  });
});

describe("useOnClickUrl", () => {
  beforeEach(() => {
    mocks.clickAction = "open_original_link";
    mocks.push.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the original URL as href and opens a new tab for a link under open_original_link", () => {
    const { result } = renderHook(() => useOnClickUrl(LINK));
    expect(result.current.href).toBe("https://www.example.com/article");
    expect(result.current.target).toBe("_blank");

    const event = clickEvent();
    result.current.onClick(event);
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("keeps the original URL as href and pushes the preview for a plain left click on a link under expand_bookmark_preview", () => {
    mocks.clickAction = "expand_bookmark_preview";
    const { result } = renderHook(() => useOnClickUrl(LINK));
    expect(result.current.href).toBe("https://www.example.com/article");
    expect(result.current.target).toBe("_self");

    const event = clickEvent();
    result.current.onClick(event);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(mocks.push).toHaveBeenCalledWith("/dashboard/preview/bookmark-1");
  });

  it.each([
    ["metaKey", { metaKey: true }],
    ["ctrlKey", { ctrlKey: true }],
    ["shiftKey", { shiftKey: true }],
    ["altKey", { altKey: true }],
    ["button 1", { button: 1 }],
    ["button 2", { button: 2 }],
  ])(
    "does not intercept a link click with %s under expand_bookmark_preview",
    (_name, overrides) => {
      mocks.clickAction = "expand_bookmark_preview";
      const { result } = renderHook(() => useOnClickUrl(LINK));
      const event = clickEvent(overrides);
      result.current.onClick(event);
      expect(event.preventDefault).not.toHaveBeenCalled();
      expect(mocks.push).not.toHaveBeenCalled();
    },
  );

  it("points an asset bookmark's anchors at the asset file and pushes the preview on a plain left click", () => {
    const { result } = renderHook(() => useOnClickUrl(ASSET));
    expect(result.current.href).toBe("/api/assets/asset-1");
    expect(result.current.target).toBe("_self");

    const event = clickEvent();
    result.current.onClick(event);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(mocks.push).toHaveBeenCalledWith("/dashboard/preview/bookmark-1");
  });

  it.each([
    ["text", TEXT],
    ["unknown", UNKNOWN],
  ])(
    "leaves a %s bookmark's anchor on the preview with no left-click interception",
    (_name, bookmark) => {
      const { result } = renderHook(() => useOnClickUrl(bookmark));
      expect(result.current.href).toBe("/dashboard/preview/bookmark-1");
      expect(result.current.target).toBe("_self");

      const event = clickEvent();
      result.current.onClick(event);
      expect(event.preventDefault).not.toHaveBeenCalled();
      expect(mocks.push).not.toHaveBeenCalled();
    },
  );
});
