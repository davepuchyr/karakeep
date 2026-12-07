"use client";

import { useCallback, useSyncExternalStore } from "react";

import type { ZBookmark } from "@karakeep/shared/types/bookmarks";

/**
 * Privacy is a tag, not a column (adr/0003). A bookmark carrying this tag is
 * excluded from list, count and search results by appending the negated search
 * qualifier below to the server-side query.
 */
export const PRIVATE_TAG = "private";

/** The negated search qualifier that hides private bookmarks server-side. */
export const PRIVATE_QUERY_QUALIFIER = `-tag:${PRIVATE_TAG}`;

/** localStorage key that persists the reveal toggle across reloads. */
export const REVEAL_PRIVATE_STORAGE_KEY = "karakeep-show-private";

interface QueryWithSearch {
  searchQuery?: string | null;
  [key: string]: unknown;
}

/**
 * Applies the privacy filter to a search-backed query. When private bookmarks
 * are hidden, `-tag:private` is merged into `searchQuery`; when they are
 * revealed the query is returned untouched. The caller must pass the returned
 * query to the server so counts, cursors and pagination stay consistent.
 */
export function withPrivacyFilter<T extends QueryWithSearch>(
  query: T,
  reveal: boolean,
): T {
  if (reveal) {
    return query;
  }
  const current = query.searchQuery?.trim() ?? "";
  if (hasPrivacyQualifier(current)) {
    return query;
  }
  return {
    ...query,
    searchQuery: current
      ? `${current} ${PRIVATE_QUERY_QUALIFIER}`
      : PRIVATE_QUERY_QUALIFIER,
  } as T;
}

function hasPrivacyQualifier(searchQuery: string): boolean {
  return searchQuery
    .split(/\s+/)
    .some((token) => token.toLowerCase() === PRIVATE_QUERY_QUALIFIER);
}

/** Whether a bookmark carries the `private` tag. */
export function isPrivateBookmark(
  bookmark: Pick<ZBookmark, "tags"> | { tags?: readonly { name: string }[] },
): boolean {
  return bookmark.tags?.some((tag) => tag.name === PRIVATE_TAG) ?? false;
}

// One module-level store so every consumer (both panes in dual mode) flips
// together and the toggle reads the same value. `null` means "not read yet";
// the server has no localStorage, so its snapshot is always the default (off).
let cachedReveal: boolean | null = null;
const listeners = new Set<() => void>();

function readStoredReveal(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.localStorage.getItem(REVEAL_PRIVATE_STORAGE_KEY) === "true";
  } catch {
    // Storage can be unavailable (private mode, quota); default to hidden.
    return false;
  }
}

function getSnapshot(): boolean {
  if (cachedReveal === null) {
    cachedReveal = readStoredReveal();
  }
  return cachedReveal;
}

function getServerSnapshot(): boolean {
  return false;
}

function setStoredReveal(reveal: boolean): void {
  cachedReveal = reveal;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        REVEAL_PRIVATE_STORAGE_KEY,
        reveal ? "true" : "false",
      );
    } catch {
      // Keep the in-memory value even if persistence is unavailable.
    }
  }
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === "undefined") {
    return () => listeners.delete(listener);
  }
  // Keep other tabs/windows in sync with the same store.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== REVEAL_PRIVATE_STORAGE_KEY) {
      return;
    }
    cachedReveal = readStoredReveal();
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export interface RevealPrivateState {
  reveal: boolean;
  setReveal: (reveal: boolean) => void;
  toggleReveal: () => void;
}

/**
 * SSR-safe reveal state persisted in `localStorage["karakeep-show-private"]`.
 * Defaults to off, so a fresh profile hides private bookmarks.
 */
export function useRevealPrivate(): RevealPrivateState {
  const reveal = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  const setReveal = useCallback((next: boolean) => setStoredReveal(next), []);
  const toggleReveal = useCallback(() => {
    setStoredReveal(!getSnapshot());
  }, []);

  return { reveal, setReveal, toggleReveal };
}
