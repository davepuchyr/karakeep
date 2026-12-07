# ADR-0001 — dual-pane state is client-only; no URL parameters

Status: accepted · Date: 2026-12-07 · Supersedes: none

## Context

The Shuffler adds a second, independent list pane. Two state axes appear: whether the dual layout is on, and
which list pane B shows. Both lists must be able to differ from each other.

The existing architecture treats the selected list as a **route** (`/dashboard/lists/[listId]`), and pane A's
data is server-rendered by the async `Bookmarks` component. Cursor pagination and tree counts are derived
server-side from that route.

## Options

| Option | Pros | Cons |
|---|---|---|
| A. Both in URL (`?panes=2&secondary=<id>`) | deep links, back-button history, SSR for both panes | URL noise; every pane-B click pushes history; page component becomes `searchParams`-driven and both panes must be server-rendered per navigation |
| B. Mode in URL, selection in client state | refresh keeps layout | pane B resets to empty on refresh; half the state is still in the URL, so two sources of truth |
| **C. Both client-only (chosen)** | no URL noise, no router coupling, pane B reads the tree's cached list object, single source of truth for ephemeral UI | refresh drops to single pane; pane B cannot be deep-linked |

## Decision

C. A zustand store `lib/store/usePanesStore.ts` holds `isDual` and `secondaryListId`. Pane A keeps the route
as its source of truth; pane B is client-rendered from `UpdatableBookmarksGrid`, which already owns an
infinite query and accepts an empty seed.

## Consequences

- Pane B is ephemeral by design. Reload, and any full navigation, collapse the layout to single pane.
- `SidebarItem` and `AllLists` need a **controlled mode** because the right tree must select without
  navigating; the left tree keeps pathname behaviour.
- Pane B's list object comes from `useBookmarkLists()` cache, so no extra request and no SSR work.
- Any future "share this view" requirement re-opens this ADR; adding a URL param later is additive.
