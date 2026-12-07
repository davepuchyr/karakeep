# Shuffler fork — integration verification report

Card: `t_2095308d` · Integration branch: `karakeep/shuffler-verify` (merge of
`shuffler-selection` → `shuffler-shell` → `shuffler-privacy` → `shuffler-move`, all fast-forwarded
cleanly, no merge fallout) · Base `7e5d87b0` (0.36.0).

Environment: `pnpm dev:worktree` scratch instance on `:3100`, seed-snapshot db (never live data),
logged in as `test1@example.com`. Viewports 1280/1440 (dual mode) and 780 (below-xl). Mutation
traffic observed via a `window.fetch` wrapper; failure injection (C2/C3/C5) via a one-shot
`fetch` rejection shim. Screenshots in `docs/customization/verification-shots/`.

Automated gates: `pnpm typecheck --filter=@karakeep/web` ✅, `pnpm --filter @karakeep/web run build` ✅.

**Verdict: BLOCKED — 2 acceptance-criteria failures.**

| # | Check | Verdict | Evidence | Notes |
|---|-------|---------|----------|-------|
| A1 | Two different lists; tree A changes only pane A | PASS | `A1-dual-different-lists.png` | Tree B → Research Smart renders in pane B only; tree A → Favourites navigates pane A, pane B stays Research Smart. (Pane B content itself is dead — see A3.) |
| A2 | Reload returns to single pane, no URL params | PASS | — | After reload URL is clean `/dashboard/lists/[id]`, no `[data-pane="right"]`, single pane. |
| A3 | Enabling mirrors the current list into B | **FAIL** | `A3-paneB-empty.png` | Header mirrors correctly, but pane B's grid shows "No bookmarks yet" forever. **Zero** `bookmarks.getBookmarks` requests fire for pane B (40 s+ observation, incl. window focus and a >60 s staleness window). Root cause: `UpdatableBookmarksGrid` seeds `initialData` with the empty page (UpdatableBookmarksGrid.tsx:70) and the app sets global `staleTime: 60_000` (apps/web/lib/providers.tsx:31); `refetchOnMount: true` is skipped because the seeded data counts as fresh at mount, and no other trigger ever fires. Failing card: **t_2f924a30**. Fix concept: mark the empty seed stale (`initialDataUpdatedAt: 0`) or skip `initialData` when seeding pane B / call `refetch()` on mount for the empty seed. |
| A4 | Keyboard focus moves only in the active pane | FAIL (unreachable) | — | Pane B has no cards (A3), so focus ownership cannot be exercised. Unit-level gating exists (`enabled` per active pane) but the AC is not verifiable in the browser until A3 is fixed. Blocked by **t_2f924a30**. |
| A5 | Bulk delete from A deletes exactly A's selection | PASS | `A5-bulk-delete-exact.png` | Selected 2 of 9 → confirm dialog listed exactly those two → deleted; count 9→7, tree counts updated, others untouched. (First attempt was confounded by a browser-tab crash; clean retry passed. Dual-pane cross-contamination variant untestable due to A3.) |
| A6 | Pane B has no checkboxes, emits no bulk mutation | FAIL (unreachable) | — | Pane B renders zero rows, so checkbox absence is vacuous and no bulk mutation can be observed. Structural gating is in place (`ownsBulkState=false`, `BulkEditEnabledProvider enabled=false`). Blocked by **t_2f924a30**. |
| A7 | Pane B pages independently | FAIL (unreachable) | — | No content, no `fetchNextPage` possible. Blocked by **t_2f924a30**. |
| A8 | Below 1280px no Shuffler control; single-pane unchanged | PASS | — | At 780px the Shuffler row is absent and the layout renders single-pane, visually consistent with the pre-fork layout. |
| A9 | Single-pane navigation/highlight/fold persistence unchanged | PASS | `A9-fold-persisted.png` | Tree rows navigate, active row highlights from the route, collapsing Reading Queue on Home persists across reload (`karakeep-open-lists` = `[]`). Collapsing the folder of the *active* route reopens on reload — pre-existing route derivation, unchanged. |
| A10 | Both trees agree on fold state after reload | PASS | — | With dual mode on, tree B renders the same fold state as tree A (collapsed Reading Queue, shared `karakeep-open-lists` key). |
| B1 | Private bookmark absent from list and count when hidden | PASS | `B5-tag-private-removed.png` | After tagging `private`, row absent; counts decrement everywhere (header 11→10, tree 11→10/10→9/15→14). |
| B2 | Search excludes when hidden, includes when revealed | N/A | — | Meilisearch is not configured in this environment; `bookmarks.searchBookmarks` errors (the "2 Issues" dev badge). The reveal toggle is SSR-rendered on `/dashboard/search` (aria-label `Show private bookmarks`). Unverifiable here. |
| B3 | Toggle does not duplicate rows or refetch the same cursor | PASS | — | Toggle triggers exactly one re-issue (RSC refresh for the SSR grid); no duplicate rows, no same-cursor double fetch observed. |
| B4 | Toggle survives reload; fresh profile defaults off | PASS | `B4-reveal-persisted.png` | Reveal on → reload keeps it (cookie `hoarder-user-local-settings.showPrivate:true`, counts consistent at 11). Deleting the cookie → default off, private row hidden, counts 10/9/10/14. |
| B5 | Tagging private removes it live and decrements the count | PASS | `B5-tag-private-removed.png` | Card menu → Edit tags → add `private`: row disappears without manual refresh, all counts decrement, incl. the smart list. |
| B6 | Title alignment identical for private/non-private rows | PASS | `B6-list-layout-alignment.png` | List layout: lock glyph occupies its own 16px column; private and non-private titles measure identical x (452px). |
| C1 | Two mutations, add then remove | PASS | `C1-move-two-mutations.png` | mutlog: `lists.addToList` then `lists.removeFromList`, in that order; toast "Moved to Reference" with Undo; counts move 10→9 / 10→11. |
| C2 | Add failure → source only | PASS | `C2-add-failure-source-only.png` | Injected add rejection: no `removeFromList` fired, toast "Couldn't move to Reference", card remains in source, target count unchanged. |
| C3 | Remove failure → both lists + working retry | PASS | `C3-remove-failure-both-lists.png`, `C3-retry-completed.png` | Injected remove rejection: add succeeded (Reference 12), item still in source, toast "Moved to Reference (still in Reading Queue)" with **Retry**; clicking Retry fired `removeFromList` and completed the move (source 9→8). |
| C4 | Smart-list drop → zero mutations | PASS | `C4-smart-drop-rejected.png` | Drop on Research Smart: mutlog empty; inline alert "Smart lists are query-backed and can't receive bookmarks". |
| C5 | Partial multi-select → `2 of 3`, failed item stays selected | **FAIL** | `C5-bulk-no-drag-handle.png` | Multi-select drag is unreachable in the UI: with bulk edit enabled, **no drag handle is rendered in any layout** (0 `[draggable]` elements; `CardToolbar`'s bulk branch and `CompactRowActions` both drop `CardHoverActions`, the only `DragHandle` renderer). The multi-payload path added by the move card (`BookmarkLayoutAdaptingCard.tsx:289-296`) is therefore dead code in the browser; "Moved n of m — k failed" is only covered by unit tests. Failing card: **t_65a06bb0** (the handle-free bulk toolbar structure is inherited from upstream `7e5d87b0`, so the fix belongs where the multi-payload feature was added — render `DragHandle` in bulk mode for selected cards). |
| C6 | Collapsed folder drop accepts without expanding | PASS | `C6-collapsed-folder-drop.png` | Drop on the collapsed Reading Queue row: folder did not expand during hover or after drop, toast "Added to Reading Queue", count incremented, folder still collapsed after. |

## Blocking failures (re-review required)

1. **AC-A3** (cascades to A4/A6/A7) — pane B never loads its list content; the empty-seeded
   infinite query is treated as fresh and never fetches. Card **t_2f924a30**.
2. **AC-C5** — multi-select drag has no UI entry point; bulk mode unmounts the drag handle, so
   per-item partial-failure reporting is unreachable. Card **t_65a06bb0**.

## Environment caveats

- Search (B2) requires Meilisearch; not available in this dev environment.
- A8's "pixel-identical" claim is a visual comparison against the pre-fork layout in the same
  browser, not a byte-level diff.
- A5's first attempt aborted when the automation browser's tab crashed mid-request; the clean
  retry (confirmed by reload) passed. The crash was in the tooling, not the app.
