# Card 0008-1 — Make the bookmark card itself a drag source

Repo & base branch: `/home/hermes/src/karakeep` @ `karakeep/card-drag` off `main` (worktree: auto)
Governing contract:  `docs/customization/adr/0008-card-level-drag-source.md`; `requirements.md` §5 + §9
Files in scope:      `apps/web/components/dashboard/bookmarks/BookmarkLayoutAdaptingCard.tsx`,
                     `apps/web/components/dashboard/bookmarks/useBookmarkDragSource.ts` (new),
                     `apps/web/components/dashboard/bookmarks/LinkCard.tsx`,
                     `apps/web/components/dashboard/bookmarks/CardImage.tsx`,
                     `apps/web/components/dashboard/bookmarks/FooterLinkURL.tsx`,
                     `apps/web/components/dashboard/tags/TagPill.tsx`
                     | out of scope: `apps/web/lib/bookmark-drag.ts`,
                     `apps/web/components/dashboard/sidebar/AllLists.tsx`,
                     `apps/web/components/dashboard/UploadDropzone.tsx`, `packages/**`, `apps/mobile/**`
Verify with:         `pnpm --filter @karakeep/web typecheck` · `pnpm --filter @karakeep/web lint` ·
                     `pnpm --filter @karakeep/web format` · `pnpm --filter @karakeep/web test` ·
                     `pnpm --filter @karakeep/web dev`, then the browser checks in
                     `docs/customization/tasks/0008-2-verify-card-drag.md`
Review mode:         same-card (`kanban_request_review`); the reviewer runs the checks in
                     `docs/customization/tasks/0008-2-verify-card-drag.md` against this same worktree

## What to build

1. **Extract the payload hook.** Move the body of `DragHandle.handleDragStart`
   (`BookmarkLayoutAdaptingCard.tsx:287-333`) into `useBookmarkDragSource(bookmark)` returning
   `{ onDragStart }`. It must keep exactly today's semantics: selection expansion guarded by
   `useBulkEditEnabled()`, `BOOKMARK_DRAG_MIME` from `serializeBookmarkIds`, `BOOKMARK_DRAG_SOURCE_MIME` from
   `useBookmarkListContext()?.id ?? ""`, `effectAllowed = "copy"`, and the pill drag image. `DragHandle`
   becomes a thin consumer — no second copy of this logic anywhere.

2. **Card roots become drag sources** (ADR-0008 D-2). Add `draggable` + the hook's `onDragStart` to the root
   `<div>` of `ListView`, `GridView` (serves both `grid` and `masonry`) and `CompactView`. All three already
   carry `group relative isolate`; keep `data-bookmark-index` intact.

3. **Selection mode is excluded** (D-5). When `useBulkEditEnabled()` is true, the card root must not be
   draggable — `BulkEditSelectionOverlay` owns that surface and the always-visible `DragHandle` remains the
   only source, per ADR-0005 D-C5. Do not put a drag layer above the overlay.

4. **Neutralise native drag sources inside the card** (D-4). Set `draggable={false}` on:
   - `LinkTitle`'s `Link` (`LinkCard.tsx:55`),
   - `LinkImage`'s `Link` (`LinkCard.tsx:112`) and the `CardImage` / `BookmarkFavicon` `next/image`
     elements,
   - `FooterLinkURL`'s `Link` (`FooterLinkURL.tsx:25`),
   - `KeyboardPreviewLink`'s `Link` (`BookmarkLayoutAdaptingCard.tsx:98`).
   Tag pills already set `draggable={false}` on their anchor; additionally cancel the native drag at the pill
   subtree (`onDragStart` → `e.preventDefault(); e.stopPropagation()` on the `react-draggable` wrapper) so a
   tag-merge gesture never starts a bookmark drag.

5. **Do not add `cursor-grab` to the card** (D-6). The handle keeps its tooltip and `role="img"`.

## Acceptance criteria (from ADR-0008 / requirements §9)

- **AC-C7** Press-and-drag on the card body (title, banner, padding — any non-control area), dropped on a
  manual list, performs `lists.addToList` → `lists.removeFromList` and shows the move toast — same as a
  handle drag.
- **AC-C8** During a card drag, `e.dataTransfer.types` contains only `application/x-karakeep-bookmark` and
  `application/x-karakeep-bookmark-source`. Dropping the card on a `<textarea>` inserts nothing.
- **AC-C9** Dragging a tag pill merges tags and emits zero `lists.*` requests.
- **AC-C10** In selection mode, a card click toggles selection, a card-body drag starts no drag, and the
  handle still carries the whole selection.
- Card drag works identically in all four layouts (list, grid, masonry, compact).

## Evidence the reviewer expects with the hand-off

- The four `pnpm --filter @karakeep/web {typecheck,lint,format,test}` exit codes.
- One `dataTransfer.types` dump from a card-body drag (`Array.from(e.dataTransfer.types)` at `dragstart`).
- Confirmation that `git diff` touches only the files listed above (AC-D5).
