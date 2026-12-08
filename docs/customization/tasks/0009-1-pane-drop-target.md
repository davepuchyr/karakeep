# Card 0009-1 — Dual-pane drop target (pane A ⇄ pane B)

Repo & base branch: `/home/hermes/src/karakeep` @ `karakeep/pane-drop` off `main` (worktree: auto)
Governing contract:  `docs/customization/adr/0009-pane-drop-target.md`; `requirements.md` §5 + §10
Files in scope:      `apps/web/components/dashboard/panes/DashboardPanes.tsx`,
                     `apps/web/lib/hooks/usePaneDropTarget.ts` (new),
                     `apps/web/lib/store/usePanesStore.ts` (export the routed-list regex/helper only)
                     | out of scope: `apps/web/components/dashboard/bookmarks/**` (card `0008-1` owns them),
                     `apps/web/lib/bookmark-drag.ts`, `sidebar/AllLists.tsx`, `UploadDropzone.tsx`,
                     `lib/hooks/useMoveSelection.ts` (consume, never edit), `packages/**`, `apps/mobile/**`
Verify with:         `pnpm --filter @karakeep/web typecheck` · `pnpm --filter @karakeep/web lint` ·
                     `pnpm --filter @karakeep/web format` · `pnpm --filter @karakeep/web test` ·
                     `pnpm --filter @karakeep/web dev`, then the browser script below
Review mode:         same-card (`kanban_request_review`)

Note: the pre-commit hook runs the full turbo preflight (`typecheck lint format`, 25 packages) — ~10 s warm,
minutes cold. Do not `--no-verify`.

## What to build

1. **Export the routed-list matcher from the store.** `usePanesStore.ts:11-18` holds `ROUTED_LIST_PATH` and
   `getRoutedListId()` module-private. Export both so pane A resolves its list with the same regex the store
   uses — do not add a second pattern.

2. **Add `usePaneDropTarget({ listId })`** in `apps/web/lib/hooks/`. It returns
   `{ isDropTarget, isOver, dropProps }` and does exactly this:

   - `const { data } = useBookmarkLists(); const lists = data?.data ?? [];`
   - `const target = useMemo(() => lists.find(l => l.id === listId), [lists, listId]);`
   - `const { moveSelection } = useMoveSelection({ lists });` — **instantiate the existing hook**; do not
     reimplement add→remove, the membership check, or the failure aggregation (ADR-0009 D-1).
   - `isDropTarget = !!target`.
   - `onDragEnter` / `onDragLeave` / `onDragOver` / `onDrop`, each gated on
     `e.dataTransfer.types.includes(BOOKMARK_DRAG_MIME)`:
     - `onDragOver`: **only if `isDropTarget`**, `e.preventDefault()`, `e.dataTransfer.dropEffect = "copy"`
       (`"move"` is rejected — the source sets `effectAllowed = "copy"`).
     - `onDragEnter`: counter `++`, set `isOver` when `isDropTarget`; `onDragLeave`: counter `--`, clear at
       `<= 0`. A boolean flickers as the pointer crosses child cards.
     - `onDrop`: counter reset, `isOver` false, `e.preventDefault()`, then
       `moveSelection(target, bookmarkIds, sourceListId)` — reading `readBookmarkDrag(e)`.
   - `{ kind: "smart-list" }` → `toast.error(t("lists.smart_list_drop_rejected"))` (panes have no row to
     annotate inline). `noop` stays silent; `editor-required` already toasts inside the engine.

3. **`DashboardPanes` resolves each pane's list id and passes the drop props down.**

   ```tsx
   const pathname = usePathname();
   const routedListId = ROUTED_LIST_PATH.exec(pathname)?.[1] ?? null;
   const secondaryListId = usePanesStore((s) => s.secondaryListId);
   ```

   `PaneContainer` gains props `{ pane, targetListId, children }`, calls `usePaneDropTarget`, spreads
   `dropProps` on the `section`, and while `isOver` renders `ring-2 ring-primary` **instead of** the
   active-pane ring (`ring-1 ring-inset ring-muted-foreground/70`) plus a `→ <list name>` label.

4. **Do not** add handlers in the single-pane branch: `PaneContainer` only renders in the dual layout, so the
   hook never runs there.

## Rules that are easy to get wrong

- `preventDefault()` on `dragover` is what makes a drop fire at all — and **not** calling it is what produces
  the no-drop cursor. A pane with no resolved target must stay passive (D-3), not accept and no-op.
- The source list is unreadable until drop (protected mode). Do not try to suppress the highlight when
  `sourceListId === target.id` — that comparison is only available in `onDrop` (D-5).
- Do not clear the bulk selection yourself: `keepFailedSelected` inside `useMoveSelection` owns that.

## Acceptance criteria (ADR-0009 / requirements §10)

- **AC-C11** Card from pane A onto pane B → `lists.addToList` then `lists.removeFromList`, one each, in that
  order; move toast; card leaves A, appears in B.
- **AC-C12** Pane with no resolved list (All Lists, Favourites, search, tag, empty pane B, lists not yet
  loaded) → no highlight, no `preventDefault`, zero mutations.
- **AC-C13** Pane showing the source list → silent no-op, zero requests (highlight first is expected).
- **AC-C14** Smart-list pane → zero mutations + one `lists.smart_list_drop_rejected` toast.
- **AC-C15** B→A works, lists swap roles.
- **AC-C16** 3-item selection A→B moves all three; one rejected add → `Moved 2 of 3 — 1 failed`, failed item
  stays selected.
- AC-C1…C10 unchanged: sidebar drops and the card drag source must keep working.

## Browser verification (same-card reviewer)

Run `pnpm --filter @karakeep/web dev` with a seeded instance and record, per check, a screenshot plus the
network row:

1. Inbox in A, a destination manual list in B → drag a card A→B: add→remove order, toast, both panes updated.
2. Dual mode freshly enabled (both panes on the same list) → drag A→B: highlight, then nothing; zero requests.
3. Route pane A to All Lists, drag from B onto A: no highlight, no drop.
4. Empty pane B (no list selected): drag over it: no highlight.
5. Pane B on a smart list: drop → toast, zero mutations.
6. Reverse: B→A with both lists manual.
7. Bulk: select 3 in A, drag by the handle onto B; route-abort one `lists.addToList` → `2 of 3` toast, one
   selection left.
8. Regression: sidebar row drop still moves; keyboard navigation in the active pane unaffected; no console
   errors.

Deliverable: `docs/customization/verification-0009.md` — one row per check with PASS/FAIL, the observed
evidence and the screenshot path.
