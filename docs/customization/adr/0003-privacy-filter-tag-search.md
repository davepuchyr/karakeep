# ADR-0003 — privacy is a tag, filtered by a negated search qualifier

Status: accepted · v4 supersedes v1 (2026-12-07) · v4 date: 2026-12-07
Supersedes: v1 ("zero server change"), which was falsified by the implementation review on board card t_167b1dc7.

## Context

Bookmarks must be hideable without a schema change. The list query pages by **cursor** (`zCursorV2`) and the
tree shows a per-list count. Any filter applied after the fetch desynchronises page boundaries, counts and
search results.

## Options

| Option | Pros | Cons |
|---|---|---|
| A. New `bookmarks.private` column | queryable, indexable | drizzle migration against a live db; violates the no-schema-change constraint |
| B. Client-side filter on fetched pages | no server work | breaks cursor pagination (a page of 20 may render 12), breaks `numBookmarks`, breaks search and "select all" |
| **C. Tag `private` + negated search qualifier, applied server-side (chosen)** | no migration; correct counts, cursors and search; reuses the shipped parser | needs an additive query input and a server-readable reveal transport (see v4) |

## Decision

C. Hidden state is the search qualifier `-tag:private`; revealed state drops it. The qualifier is always
resolved on the server and never applied to a fetched page array.

`packages/shared/searchQueryParser.ts` already maps `-tag:x` to
`{type:"tagName", tagName:"x", inverse:true}`, so no new parser is written. Writes use the existing tRPC
`bookmarks.updateTags`; `POST`/`DELETE /api/v1/bookmarks/{id}/tags` stay the external-API and verification
surface.

### v4 corrections (verified against base `fd751fe1` + design `35fde339`)

The v1 claim — *"this is a value passed to an existing query parameter"* — is false on every surface that
matters. `-tag:private` had nowhere to go, the reveal state had no server-readable transport, and counts were
not filterable from the UI's scope. v4 replaces that premise with four concrete contracts.

**1. `getBookmarks` gains an explicit, additive text input.**

- `packages/shared/types/bookmarks.ts`: `zGetBookmarksRequestSchema` gains
  `searchQuery: z.string().optional()`. It is internal to tRPC (`packages/api` v1 schemas do not import it), so
  the public REST surface is unchanged.
- `packages/trpc/models/bookmarks.ts` (`Bookmark.loadMulti`): when `input.searchQuery` is present, parse it with
  `parseSearchQuery` and AND the resulting condition — via `getBookmarksConditionFromMatcher`
  (`packages/trpc/lib/search.ts:58`) — with the list-membership condition, the smart-list condition and the
  cursor condition. Precedence is `AND`, never replacement: a qualifier must not be able to widen a list query.
- The existing "only one of `listId`/`tagId`/`rssFeedId`" guard is unchanged: `searchQuery` is a filter, not a
  third scope.

**2. The reveal state is a server-readable cookie, not `localStorage`.**

`app/dashboard/lists/[listId]/page.tsx` is an async server component; it cannot read `localStorage`, and the
qualifier must be present when the query is built. The reveal flag is therefore a field of the existing
`hoarder-user-local-settings` cookie (`apps/web/lib/userLocalSettings/`), not a new mechanism:

- `lib/userLocalSettings/types.ts`: `showPrivate: z.boolean().optional().default(false)`.
- `lib/userLocalSettings/userLocalSettings.ts`: `updateShowPrivate(reveal: boolean)` server action, mirroring
  the existing `updateShowTags`/`updateShowNotes` pair.
- `lib/privacy.ts`: `useRevealPrivate()` keeps its current API (module store + `useSyncExternalStore`, one store
  so both panes flip together) but its substrate becomes that cookie, read through a client-safe accessor and
  written through the server action followed by `router.refresh()`. The cookie is not `httpOnly`, so client
  readers see the same value the server wrote.
- `localStorage["karakeep-show-private"]` from requirements v1 is **withdrawn**. Requirements §4.2 and AC-B4 are
  rewritten in the same commit (see Revision of requirements).

**3. Counts are filtered server-side, without new client input.**

- `packages/trpc/index.ts`: `Context` gains an optional `userPrefs?: { showPrivate: boolean }`; absence means
  `false` (mobile and API-key callers are unaffected).
- `apps/web/server/api/client.ts` populates it from the settings cookie on both paths (server caller and Hono
  request).
- `List.getSizes` (`packages/trpc/models/lists.ts`) excludes bookmarks tagged `private` for manual lists when
  `ctx.userPrefs.showPrivate` is false, and `lists.stats` keeps taking **no input**. Consumers
  (`AllLists.tsx`, `CollapsibleBookmarkLists.tsx`) therefore need no edit and cannot desynchronise from the
  list body — this is the reason the preference travels in the context rather than as a query argument.

**4. Search and invalidation reach the surfaces the UI actually renders.**

- `apps/web/lib/hooks/bookmark-search.ts`: merges `withPrivacyFilter` into the search `text` before
  `searchBookmarks` is called. The qualifier is a filter term: the parser owns it, FTS owns the rest.
- `apps/web/app/dashboard/search/page.tsx`: renders the same reveal toggle component, so AC-B2 has an entry
  point. `ListHeader` keeps its toggle for list/dual-pane surfaces; both read one store.
- `packages/shared-react/hooks/bookmarks.ts` (`useUpdateBookmarkTags.onSuccess`): when `res.attached` or
  `res.detached` includes the `private` tag id, invalidate the list `getBookmarks` infinite-query keys in
  addition to the tag-scoped keys it already invalidates. Without this, tagging a row `private` leaves it
  rendered in a hidden list until a manual reload (AC-B5).

## Consequences

- Filtering is always server-side; never filter the fetched page array.
- The toggle re-issues the query through `router.refresh()` plus react-query invalidation; the reveal boolean is
  part of the query key, so page 1 is fetched once per state and cursors are never resumed across a toggle.
- One source of truth for "is privacy revealed": the settings cookie. Server components read it directly,
  procedures read it from `ctx.userPrefs`, client components read the same cookie value.
- No migration, no `packages/db`, no `packages/api`, no drizzle schema change. The cost of v4 is an additive
  optional tRPC input and an optional context field.
- The tag name `private` is a contract with the operator's data; document it in the fork README.
- Reserved: renaming or multi-tag privacy would require revising this ADR, not a migration.

## Revision of requirements

`requirements.md` §4.1/§4.2 and AC-B1/B2/B4/B5 are amended in the same commit as this ADR; the criteria
reference the cookie-backed setting, not the withdrawn `localStorage` key.
