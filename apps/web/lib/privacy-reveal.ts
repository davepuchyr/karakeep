"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

import {
  parseUserLocalSettings,
  USER_LOCAL_SETTINGS_COOKIE_NAME,
} from "./userLocalSettings/types";
import { updateShowPrivate } from "./userLocalSettings/userLocalSettings";

export { PRIVATE_TAG, PRIVATE_QUERY_QUALIFIER } from "./privacy";

// One module-level store so every consumer (both panes in dual mode, the list
// header and the search page) flips together. `null` means "not read yet". The
// substrate is the `hoarder-user-local-settings` cookie (ADR-0003 v4): server
// components read it for the query, `ctx.userPrefs` carries it to procedures,
// and this store reads the same non-httpOnly value in the browser.
let cachedReveal: boolean | null = null;
const listeners = new Set<() => void>();

function readCookieValue(name: string): string | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }
  const prefix = `${name}=`;
  for (const part of document.cookie.split(";")) {
    const entry = part.trim();
    if (entry.startsWith(prefix)) {
      try {
        return decodeURIComponent(entry.slice(prefix.length));
      } catch {
        return entry.slice(prefix.length);
      }
    }
  }
  return undefined;
}

function readStoredReveal(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  const settings = parseUserLocalSettings(
    readCookieValue(USER_LOCAL_SETTINGS_COOKIE_NAME),
  );
  return settings?.showPrivate ?? false;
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

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export interface RevealPrivateState {
  reveal: boolean;
  setReveal: (reveal: boolean) => void;
  toggleReveal: () => void;
}

/**
 * SSR-safe reveal state persisted as `showPrivate` in the settings cookie
 * (default off, so a fresh profile hides private bookmarks). Toggling writes
 * the cookie through a server action and refreshes the route, so the query is
 * re-issued server-side rather than filtered in memory.
 */
export function useRevealPrivate(): RevealPrivateState {
  const router = useRouter();
  const reveal = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const setReveal = useCallback(
    (next: boolean) => {
      const previous = cachedReveal;
      cachedReveal = next;
      emit();
      void (async () => {
        try {
          await updateShowPrivate(next);
          router.refresh();
        } catch {
          // Keep the store honest if the cookie could not be written.
          cachedReveal = previous;
          emit();
        }
      })();
    },
    [router],
  );

  const toggleReveal = useCallback(() => {
    setReveal(!getSnapshot());
  }, [setReveal]);

  return { reveal, setReveal, toggleReveal };
}
