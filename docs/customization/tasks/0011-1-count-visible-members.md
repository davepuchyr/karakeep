# Card 0011-1 — List counts must count only memberships the grid can render

Repo & base branch: `/home/hermes/src/karakeep` @ `karakeep/counts-visible` off `main` (worktree: auto)
Governing contract:  `docs/customization/adr/0011-counts-match-visible-cards.md`; `requirements.md` §12
Files in scope:      `packages/trpc/models/lists.ts`,
                     `packages/trpc/routers/lists.test.ts`
                     | out of scope: `apps/web/**` (no client-side counting), `packages/trpc/routers/lists.ts`
                     (the router only forwards), migrations — no schema change is needed
Verify with:         `pnpm --filter @karakeep/trpc test` · `pnpm --filter @karakeep/trpc typecheck` ·
                     `pnpm --filter @karakeep/trpc lint` · `pnpm --filter @karakeep/web typecheck`, then the
                     browser check below
Review mode:         same-card (`kanban_request_review`)

## Bug

A list header and its sidebar row read one higher than the number of cards the list renders, whenever the list
holds an archived bookmark. Archiving leaves the `bookmarksInLists` row in place, and both count paths include
it:

- `List.getSize()` (`models/lists.ts:1282-1298`) — `count()` over `bookmarksInLists`, filtered only by
  `shouldHidePrivateBookmarks`.
- `List.getSizes()` (`models/lists.ts:393-422`) — the grouped manual branch, same omission.

The grid's query defaults to `archived: false` (`routers/bookmarks.ts:293`), so it hides them. Measured on the
seed: list `A` had members 18, 19, 20; 20 is archived; header said 3, grid rendered 2. Reproducible on `main`,
no drag involved.

## Fix

1. Add one helper in `models/lists.ts` that produces the membership condition for a manual list:

   ```ts
   // archived rows are still memberships; the grid never renders them, so the
   // count must not see them either (ADR-0011 D-1/D-2).
   function visibleMembershipCondition(ctx: AuthedContext) {
     return and(
       shouldHidePrivateBookmarks(ctx)
         ? notInArray(bookmarksInLists.bookmarkId, privateBookmarkIdsQuery(ctx))
         : undefined,
       notInArray(
         bookmarksInLists.bookmarkId,
         ctx.db.select({ id: bookmarks.id }).from(bookmarks).where(eq(bookmarks.archived, true)),
       ),
     );
   }
   ```

2. Use it in **both** `getSize()` and the manual branch of `getSizes()`. No other behaviour changes: the
   privacy branch is moved, not altered.
3. Keep `getSizes()` a single grouped query (AC-C21). The archived set is a subquery inside the same
   `where` — not a per-list lookup, and not a second round trip.
4. Do **not** touch `SmartList.getSize()`; smart lists are query-backed and already correct (AC-C22).

## Tests to add (`packages/trpc/routers/lists.test.ts`)

- A list with two live members and one archived member reports **2** from `lists.stats` (AC-C19).
- Removing the archived member from the list leaves the count at 2 (archived exclusion is not an off-by-one
  that only works when a row exists).
- Reveal off → private members excluded; reveal on → included (AC-C20), i.e. the existing privacy tests still
  pass.
- `getSizes` for a smart list is unchanged (AC-C22).

## Browser check (reviewer, same card)

1. `DEV_HOST=chroot pnpm dev:worktree`, log in as `test1@example.com` / `test1234`.
2. Open list `A` (seed: 3 memberships, one archived): header and sidebar must both read **2**, and 2 cards
   render.
3. Drag one card from `A` to another list: both counts move by one and match their grids (AC-C19 after a move).
4. Toggle the private reveal: counts change only if private members exist (AC-C20).

## Merge note

This is the fork's first change outside `apps/web` (`adr/0011` D-4 amends AC-D5). Keep the diff to the helper
plus the two call sites so the upstream rebase resolves by hand in one hunk.
