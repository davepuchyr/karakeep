# Verification — card 0009-1 · dual-pane drop target (ADR-0009)

Card: `t_13c53ab7` · Branch: `karakeep/pane-drop` (off `main` @ `b8e7c833`) · Date: 2026-12-08
Contract: `docs/customization/adr/0009-pane-drop-target.md`, `requirements.md` §10

## Environment

- `pnpm dev:worktree` scratch instance on `http://localhost:3100`, seed snapshot DB
  (`data/` from `tools/seed-snapshot`), logged in as `test1@example.com` (admin).
- Headless Chromium 158 (`--headless=new --no-sandbox`), viewport 1440×1000 (`xl`, so dual mode is enabled),
  driven over CDP with a small Python client; screenshots via `Page.captureScreenshot`.
- Drag gestures are synthesised the way the app produces them: one shared `DataTransfer`, `dragstart` on the
  card's grip handle (so the real handler writes `application/x-karakeep-bookmark` +
  `…-bookmark-source`), then `dragenter`/`dragover`/`drop` on the pane `section`.
- Mutation traffic is counted with a `window.fetch` wrapper that records every `/api/trpc/*` request in order;
  failures are injected by returning a 500 for the next matching procedure (C16).
- Toasts are captured with a `MutationObserver` on `[data-sonner-toast]` so the text survives auto-dismiss.
- Cards in the seed: Reading Queue (manual, shared, pane A), Reference (manual, pane B), Research Smart
  (smart). Repeated drags move seed cards between these lists, so list counts drift between runs — every row
  below states the counts observed in that run.
- Screenshots: `docs/customization/verification-shots/C9-*.png`.

Automated gates on the same tree: `typecheck` ✅ · `lint` ✅ (warnings only, pre-existing) · `format` ✅ ·
`test` 158/159 ✅ (the only failure is `lib/date-format.test.ts`, which asserts an America/New_York offset and
fails identically with the change stashed — pre-existing/environmental).

## Results

| # | Check | AC | Verdict | Evidence |
|---|-------|----|---------|----------|
| 1 | A→B move: add then remove, one each, in order; move toast; card leaves A and appears in B | AC-C11 | **PASS** | Dragged *Seed snapshot bookmark 17* from Reading Queue (A) onto Reference (B). Requests in order: `lists.getListsOfBookmark` (membership probe), `lists.addToList` 200, `lists.removeFromList` 200, then the two refetches. Toast `Moved to 📁 Reference` + Undo. DOM after: card absent from A, present in B. Highlight during drag: `ring-2 ring-primary` + `→ Reference` pill. `C9-C11-highlight.png`, `C9-C11-after.png`, `C9-C11-panes-ready.png` |
| 2 | Pane with no resolved list (empty pane B) accepts nothing | AC-C12 | **PASS** | Pane A on Home (`/dashboard/bookmarks`, no routed list), pane B freshly enabled → “Choose a list for this pane”. Drag A→B: no ring, no label, **0** `preventDefault` calls from `usePaneDropTarget`, zero mutations, zero toasts. `C9-C12-empty-pane-b.png` |
| 3 | Pane with no resolved list (pane A on All bookmarks) accepts nothing | AC-C12 | **PASS** | Pane A on Home, pane B = Reference. Drag B→A: no ring (A keeps only its active-pane `ring-1 ring-inset`), no label, **0** pane-hook `preventDefault`, zero mutations, zero toasts. `C9-C12-all-lists-pane-a.png` |
| 4 | Same-list drop: highlight first, then silent no-op | AC-C13 | **PASS** | Dual mode freshly enabled (both panes Reading Queue). Drag A→B: `ring-2 ring-primary` + `→ Reading Queue`, `dropEffect = "copy"`, `dragover`/`drop` `preventDefault`ed. After drop: **zero** tRPC requests, no toast, highlight cleared back to the active-pane ring. `C9-C13-same-list-highlight.png`, `C9-C13-same-list-after.png` |
| 5 | Smart-list pane: one toast, zero mutations | AC-C14 | **PASS** | Pane B = Research Smart. Drag A→B: highlight + `→ Research Smart` (a resolved list is a target, D-3), drop → **zero** mutations and exactly one toast, ``Smart lists are query-backed and can't receive bookmarks`` (`lists.smart_list_drop_rejected`). `C9-C14-smart-list-highlight.png`, `C9-C14-smart-list-toast.png` |
| 6 | B→A move, roles swap | AC-C15 | **PASS** | Dragged *Seed snapshot bookmark 17* from Reference (B) to Reading Queue (A): `lists.addToList` 200 then `lists.removeFromList` 200, toast `Moved to 📚 Reading Queue`, counts A 6→7 and B 15→14, card appears in A's grid and leaves B's. `C9-C15-highlight.png`, `C9-C15-after.png` |
| 7 | 3-item selection A→B, one add rejected | AC-C16 | **PASS** | Bulk edit on, 3 cards selected in pane A, dragged by the grip handle. Requests: 3× `lists.addToList` (first one 500 via injected failure) and 2× `lists.removeFromList` — the failed item gets no remove. Toast `Moved 2 of 3 — 1 failed` (+ Retry). Selection afterwards: exactly 1 card still checked (`✓ 1` in the bulk bar, the failed card). `C9-C16-selected-3.png`, `C9-C16-partial-failure.png` |
| 8a | Regression: sidebar row drop still moves | AC-C1…C10 | **PASS** | Dragged *Seed snapshot bookmark 18* from pane B onto the left sidebar's Reading Queue row: `lists.addToList` 200 → `lists.removeFromList` 200, toast `Moved to 📚 Reading Queue`, sidebar row highlight while over. `C9-C8-sidebar-drop-highlight.png`, `C9-C8-sidebar-after.png` |
| 8b | Regression: no console errors during any check | — | **PASS** | `window.onerror` recorded nothing across all runs; the only browser-reported item is the pre-existing “1 Issue” dev badge (hydration/`bookmarks.searchBookmarks`), present before the change. |
| 8c | Regression: keyboard navigation in the active pane | AC-A4 | **NOT EXERCISED** | Synthetic key events (CDP `Input.dispatchKeyEvent` and in-page `KeyboardEvent`) produce no app reaction in this headless session — the global `n` and `/` hotkeys are equally inert, and the same is true in the single-pane layout, which never mounts `PaneContainer` and is therefore untouched by this change. Not evidence of a regression, but not proof either; needs a real browser session. |

## Notes for the reviewer

- **`preventDefault` attribution.** On list pages the app mounts `UploadDropzone`, and `react-dropzone` installs a
  document-level `dragover` handler that calls `preventDefault` for every drag. That handler is pre-existing and
  independent of this change, so the browser cursor cannot by itself distinguish “not a target”. AC-C12 is
  therefore verified at the mechanism level: the pane hook itself calls `preventDefault` **0 times** when no list
  resolves (measured by patching `Event.prototype.preventDefault` and filtering the stack for
  `usePaneDropTarget`), and no highlight, drop or mutation results.
- **Same-list highlight is expected** (D-5): the source list is unreadable during `dragover` (protected mode), so
  the pane highlights and the drop then no-ops. Row 4 shows exactly that.
- **`dropEffect` stays `"copy"`** because the card drag source sets `effectAllowed = "copy"`; the gesture is a move
  (add + remove) but the cursor says copy, matching the sidebar today (D-6).
