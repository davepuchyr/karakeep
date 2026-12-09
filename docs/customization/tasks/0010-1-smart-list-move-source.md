# Card 0010-1 — A smart-list drag source must not try to remove membership

Repo & base branch: `/home/hermes/src/karakeep` @ `karakeep/smart-source` off `main` (worktree: auto)
Governing contract:  `docs/customization/adr/0010-smart-lists-have-no-membership.md`; `requirements.md` §11
Files in scope:      `apps/web/lib/hooks/useMoveSelection.ts`,
                     `apps/web/lib/hooks/useMoveSelection.test.tsx`
                     | out of scope: `apps/web/lib/hooks/usePaneDropTarget.ts`,
                     `apps/web/components/dashboard/sidebar/AllLists.tsx`, `packages/**` — the fix is the
                     engine's, and a caller-side guard is explicitly rejected (`adr/0010` D-3)
Verify with:         `pnpm --filter @karakeep/web test useMoveSelection` ·
                     `pnpm --filter @karakeep/web typecheck` · `pnpm --filter @karakeep/web lint` ·
                     `pnpm --filter @karakeep/web format`, then the browser repro below
Review mode:         same-card (`kanban_request_review`)

## Bug

`useMoveSelection.ts:155-157` resolves the source list by id alone:

```ts
const from = sourceListId ? lists.find((list) => list.id === sourceListId) : undefined;
```

When the drag starts in a **smart** list, `from` is that smart list, so the drop takes the move branch and
`performMove` issues `lists.removeFromList` against a list that has no `bookmarksInLists` rows. The server's
`removeBookmark` (`packages/trpc/models/lists.ts:1339-1357`) deletes nothing and throws `BAD_REQUEST`, so the
operator gets a console exception and a `Moved to … (still in …)` toast whose Retry can never succeed.

Reproduced from a pane (dual mode, pane B on `Research Smart`, card dragged into pane A), but the sidebar path
from a smart-list page fails identically — the guard is missing on `main`, not in the pane code.

## Fix

One condition:

```ts
const from = sourceListId
  ? lists.find((list) => list.id === sourceListId && list.type === "manual")
  : undefined;
```

`from === undefined` already routes to `addOnly`, so a smart-list source becomes an add-only drop with the
`lists.add_to_list_success` toast. Do not change the drag payload, do not special-case the pane hook, do not
catch `remove_failed` and report success — all three are rejected in `adr/0010`.

## Test

`useMoveSelection.test.tsx` already defines `SMART = list("smart", "Smart", { type: "smart", query: "tag:read" })`
in its `LISTS` fixture. Add a case:

- `moveSelection(TARGET, ["b1"], SMART.id)` → `mocks.add` called once with `{bookmarkId:"b1", listId:"dst"}`,
  `mocks.remove` **not called**, outcome `{kind:"done"}` with no `failedIds`.

Keep the existing assertions green — in particular the self-drop no-op and the smart-*target* rejection, which
must still fire before the add-only branch (the self-drop check stays first in the function).

## Browser repro (reviewer, same card)

This branch is cut from `main`, which does not contain the pane drop, so the pane path (AC-C17) cannot be
exercised here. Use the identical engine path through the sidebar:

1. Start the worktree (`DEV_HOST=chroot pnpm dev:worktree`), log in as `test1@example.com` / `test1234`.
2. Open the smart list `Research Smart` as a page, drag a card onto a manual list row in the sidebar (AC-C18).
   Expect: one `lists.addToList`, **no** `lists.removeFromList`, toast "Added to …", no console error.
3. Regression: drag a card between two manual lists — still add→remove with the move toast and Undo.
4. Regression: drag from All Lists / Favourites — unchanged add-only.

AC-C17 is confirmed on `karakeep/pane-drop` after the rebase noted below; do not mark this card blocked on it.

## Merge note

`karakeep/pane-drop` (`t_13c53ab7`) must be rebased onto this branch before it is re-verified, since the
operator's reproduction path runs through the pane drop.
