# ADR-0003 — privacy is a tag, filtered by a negated search qualifier

Status: accepted · Date: 2026-12-07

## Context

Bookmarks must be hideable without a schema change. The list query pages by **cursor** (`zCursorV2`) and the
tree shows a per-list count. Any filter applied after the fetch desynchronises page boundaries, counts and
search results.

## Options

| Option | Pros | Cons |
|---|---|---|
| A. New `bookmarks.private` column | queryable, indexable | drizzle migration against a live db; violates the no-schema-change constraint |
| B. Client-side filter on fetched pages | no server work | breaks cursor pagination (a page of 20 may render 12), breaks `numBookmarks`, breaks search and "select all" |
| **C. Tag `private` + negated search qualifier (chosen)** | zero server change; correct counts, cursors and search; uses shipped REST + tRPC paths | relies on the user not renaming the tag; the tag is visible in the tag list |

## Decision

C. Hidden state is `searchQuery = "-tag:private"`; revealed drops the qualifier.

`packages/shared/searchQueryParser.ts:238` already maps `-tag:x` to `{type:"tagName", tagName:"x",
inverse:true}`, so this is a value passed to an existing query parameter, not a new query path. Writes use the
existing tRPC `bookmarks.updateTags`; `POST`/`DELETE /api/v1/bookmarks/{id}/tags` stay the external-API and
verification surface.

## Consequences

- Filtering is always server-side; never filter the fetched page array.
- The toggle must re-issue the query, not hide rows in memory.
- The tag name `private` is a contract with the operator's data; document it in the fork README.
- Reserved: renaming or multi-tag privacy would require revising this ADR, not a migration.
