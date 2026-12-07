# ADR-0002 — pane B is read-only for bulk multi-select

Status: accepted · Date: 2026-12-07

## Context

`lib/bulkActions.ts` is a module-level zustand singleton: `selectedBookmarkIds`, `visibleBookmarks`,
`isBulkEditEnabled`, `listContext`. `BookmarksGrid` calls `setVisibleBookmarks(bookmarks)` and
`setListContext(withinListContext)` on mount and **clears both on unmount**. `useNewItemTargetStore` and
`useInBookmarkGridStore` make the same one-grid-per-page assumption.

With two grids mounted, the second grid's mount overwrites the first's context and "select all" selects the
wrong pane's items. A bulk delete or bulk move issued from pane A would then act on pane B's list. This is a
silent data-loss class of bug, not a visual one.

## Options

| Option | Pros | Cons |
|---|---|---|
| A. Per-pane store instances via factory + React context | both panes fully functional | ~15 call sites across files the coder owns; three singletons to scope; largest diff; each new grid widget must opt in correctly forever |
| **B. Gate bulk state; pane B is read-only for bulk (chosen)** | small diff; the corruption class is impossible by construction | pane B cannot multi-select |
| C. One store per pane, no context | simple wiring | devtools, tests and time-travel see two stores; easy to read the wrong one |

## Decision

B. `BookmarksGrid`/`UpdatableBookmarksGrid` take `ownsBulkState: boolean` (default `true`). When `false`:

- no selection checkboxes and no bulk action bar render,
- `setListContext` / `setVisibleBookmarks` are never called,
- `useNewItemTargetStore` is not registered by that grid.

Single-bookmark actions are unaffected: open, tag, archive, favourite and drag all work in pane B.

## Consequences

- Bulk multi-select exists in pane A only. If dual-pane bulk is later required, adopt option A wholesale;
  do not patch per-call-site.
- Every future grid widget must respect `ownsBulkState`; the prop is the single gate.
