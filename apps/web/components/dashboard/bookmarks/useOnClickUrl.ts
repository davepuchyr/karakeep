"use client";

import { useRouter } from "next/navigation";
import { useUserSettings } from "@/lib/userSettings";

import type { ZBookmark } from "@karakeep/shared/types/bookmarks";
import { BookmarkTypes } from "@karakeep/shared/types/bookmarks";
import { getAssetUrl } from "@karakeep/shared/utils/assetUtils";

/**
 * The destination a new-tab affordance on a card opens, independent of
 * `bookmarkClickAction`: an asset bookmark opens its uploaded file, and a link
 * opens its original URL. A note or an unknown bookmark has no file of its own,
 * so it opens its preview.
 */
export function middleClickUrl(bookmark: ZBookmark): string {
  switch (bookmark.content.type) {
    case BookmarkTypes.LINK:
      return bookmark.content.url;
    case BookmarkTypes.ASSET:
      return getAssetUrl(bookmark.content.assetId);
    case BookmarkTypes.TEXT:
    case BookmarkTypes.UNKNOWN:
      return `/dashboard/preview/${bookmark.id}`;
  }
}

/**
 * Where a card's own destination anchor points, and what its clicks do.
 * `href` is the new-tab destination (so the browser's own middle click,
 * ctrl/cmd/shift+click and context menu agree with the card's middle click),
 * while a plain left click still does what `bookmarkClickAction` says.
 */
export function useOnClickUrl(bookmark: ZBookmark) {
  const userSettings = useUserSettings();
  const router = useRouter();

  const previewUrl = `/dashboard/preview/${bookmark.id}`;
  const link =
    bookmark.content.type === BookmarkTypes.LINK ? bookmark.content : null;
  const opensOriginalLink =
    !!link && userSettings.bookmarkClickAction === "open_original_link";
  const leftClickUrl = opensOriginalLink && link ? link.url : previewUrl;
  const href = middleClickUrl(bookmark);
  const target = opensOriginalLink ? ("_blank" as const) : ("_self" as const);

  const onClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (leftClickUrl === href) {
      return;
    }
    // Modified clicks (and non-primary buttons) keep the browser's own action.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    e.preventDefault();
    router.push(leftClickUrl);
  };

  return { href, target, onClick };
}
