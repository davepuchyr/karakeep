# ADR-0011 — a list count is what the list can show

Status: accepted · Date: 2026-12-09 · Amends: `requirements.md` §12 (adds AC-C19…C22) and the AC-D5
expectation that fork changes stay inside `apps/web` · Trigger: operator report during `t_13c53ab7` testing

## Context

Operator report: a list's count and its grid disagree — list `A` showed "3 bookmarks" above two cards.

Measured on the seed DB, with no drag involved:

| Fact | Value |
|---|---|
| `bookmarksInLists` rows for list `A` | 3 (bookmarks 18, 19, 20) |
| `bookmarks.archived` for bookmark 20 | `1` |
| Rendered cards | 2 |
| `lists.stats` / `List.getSize()` | 3 |

`List.getSize()` (`models/lists.ts:1282-1298`) and the manual branch of `List.getSizes()`
(`models/lists.ts:393-422`) count `bookmarksInLists` rows, filtered only by the privacy predicate
(`shouldHidePrivateBookmarks`). They never look at `bookmarks.archived`. The grid does the opposite: its query
defaults to `archived: input.archived ?? false` (`routers/bookmarks.ts:293`) and hides private bookmarks via
the `-tag:private` qualifier that `withPrivacyFilter` adds.

So the two already agree about privacy and disagree about archived — which is why the gap is invisible until a
list happens to contain an archived bookmark. Archiving does not remove list membership; the row stays.

This is upstream behaviour, not fork drift, and it is not caused by the drag work: the pane drop merely moved
cards through a list that had the condition.

## Decision

### D-1 — The count and the page share one visibility predicate

A manual list's count is the number of memberships that the grid would render: `archived = false`, plus the
existing privacy rule (private bookmarks counted only when the reveal toggle is on).

### D-2 — One helper, both count paths

`List.getSize()` and the manual branch of `List.getSizes()` must derive the condition from a single shared
helper in `models/lists.ts`. Two hand-maintained copies of the predicate is how the original gap appeared, and
it is how the next one would.

Smart lists are untouched: their size already comes from executing the query (`getSizes` delegates to
`list.getSize()`), which carries its own archived handling.

### D-3 — The bulk path stays one query

`lists.stats` is called by every sidebar render. The archived exclusion must be expressed as a set predicate
(`notInArray(bookmarksInLists.bookmarkId, <archived ids subquery>)`) inside the existing grouped query — not a
per-list lookup. A 27-list board must still issue **one** query.

### D-4 — A controlled divergence in an upstream file

This is the first fork change outside `apps/web`. It conflicts with `adr/0007` AC-D5 ("touch only `apps/web`
fork files plus the rebase"), so that expectation is amended here rather than quietly broken: the hunk is
small, self-contained inside `packages/trpc/models/lists.ts`, and rebases by hand at the point ADR-0007 §3
already designates. Counting on the client instead would create a second source of truth and leave the API,
CLI, RSS and mobile consumers with the wrong number.

## Rejected alternatives

| Option | Why not |
|---|---|
| Relabel the count as "memberships" | Operator rejected; a number beside a list is read as "how many cards" |
| Render archived bookmarks in list grids | Operator rejected; it would flood every list with archived items and duplicate the Archive view |
| Count on the client from the loaded page | Only counts the loaded page, breaks pagination and infinite scroll |
| Exclude archived in the web sidebar only | Two sources of truth; `lists.stats` would still lie to every other consumer (mobile, CLI) |
| Add a new `lists.statsVisible` procedure | Same fix, larger surface, and the old procedure stays wrong for anyone who calls it |

## Consequences

- A list count now equals the number of cards the list can show, at the moment it is rendered. The mismatch
  disappears for every list, not only the one the operator noticed.
- The reveal toggle still moves counts (private bookmarks counted only when revealed) — unchanged, because
  privacy was already honoured.
- Anything reading `lists.stats` sees smaller numbers wherever archived members exist. Expected; the API was
  counting rows the UI could never display.
- `packages/trpc/models/lists.ts` becomes a fork-owned divergence for rebase purposes (D-4).

## Acceptance criteria (added to §12)

- **AC-C19** For a list containing one archived bookmark, `lists.stats` equals the number of cards the grid
  renders — before and after a move.
- **AC-C20** Toggling the private reveal still changes the count by the number of private members.
- **AC-C21** `lists.stats` issues one grouped query regardless of list count (no per-list lookups).
- **AC-C22** Smart-list counts are unchanged: they remain query results.

---

## Amendment — the archive rule follows the viewer, not a constant (2026-12-09, `t_83c28bed`)

Status: accepted. Supersedes **D-1**'s constant `archived = false`; D-2 and D-3 stand with the predicate
parameterised by the viewer's preference. **AC-C22** is restated as **AC-C25**.

### Why the original rule was incomplete

The premise behind D-1 — "the grid defaults to `archived: false`" — is false. `archiveDisplayBehaviour`
defaults to `"show"` (`packages/db/schema.ts:82-86`, `apps/web/lib/userSettings.tsx:11`), the setting is
documented as *"Whether tags and lists include archived bookmarks"* (`apps/web/lib/i18n/locales/en`), and
`apps/web/app/dashboard/lists/[listId]/page.tsx:51-68` passes `archived: undefined` when the setting is `show`.
The seed sets `"hide"` for test1/2/3 (`tools/seed-snapshot/src/index.ts:953`), which is why the reported case
passed while the default configuration still diverges.

Measured after `t_0ecc0894` (a5eafd55), four residual gaps:

| # | Case | Count | Grid | Contract defect |
|---|---|---|---|---|
| 1 | Manual list, `archiveDisplayBehaviour = "show"` (the default), 2 live + 1 archived | 2 | 3 | D-1 pinned the count to `archived = false` even though the default view renders archived |
| 2 | Public list, 2 live + 1 archived | 2 | 3 | `getPublicListContents` filters the count but not `loadMulti` |
| 3 | Smart list, 4 query results incl. 1 own archived, setting `hide` | 4 | 3 | `SmartList.getSize` has no archive predicate |
| 4 | Reveal toggle after tagging a member private | 8 (header/sidebar) | 9 | `lists.stats` not invalidated on reveal |

All four are contract gaps, not implementation defects: a5eafd55 implements D-1/D-2/D-3 exactly.

### D-5 — The count follows the viewer's `archiveDisplayBehaviour`

A list's count is the number of memberships its grid renders **under the viewer's archive preference**:

- `show` (default): the count includes the viewer's own archived memberships, because the grid renders them
  (`archived: undefined`).
- `hide`: both exclude the viewer's own archived memberships.

Collaborator scoping is unchanged and still matches `buildStateFilter` (`models/bookmarks.ts:519-540`): only
rows whose `bookmarks.userId = ctx.user.id` are dropped; another user's archived bookmark is presented to the
viewer as live and therefore counted.

### D-6 — One parameterised predicate, resolved once per request

`List.getSize()` takes an explicit `{ includeArchived: boolean }`. `List.getSizes()` resolves the viewer's
preference with **one** primary-key lookup on `users` and feeds the same value to the single grouped manual
query and to every smart list. `lists.stats` keeps taking no input: the preference is server-known state, not a
per-view argument. AC-C21 is amended to "one grouped count query plus one constant-size settings lookup,
independent of the number of lists" — never a per-list lookup.

### D-7 — The per-view archived toggle leaves list pages

`?includeArchived=` (`useShowArchived` in `ListOptions`) made the grid view-dependent while `lists.stats` is a
single global map, so the pair cannot stay equal. Remove the toggle from list pages and drop the search
parameter from the list page; `archiveDisplayBehaviour` becomes the single control for lists. Tag pages keep
their toggle: they render no count, so no divergence is possible there.

### D-8 — Public and RSS lists publish live memberships only

`getPublicListContents` must pass `includeArchived: false` to **both** the count and the bookmark query
(`Bookmark.loadMulti({ archived: false, ... })`), for manual and smart lists alike. An anonymous share has no
viewer preference, and archiving is the owner's lifecycle state — not content a public URL or RSS token should
publish. This also makes `numItems` equal the rendered grid by construction.

### D-9 — Smart lists: a query result under the same visibility predicate

`SmartList.getSize()` applies the same archive predicate as the grid: when the viewer hides archived, add
`archived = false` (own rows only) to the query condition; when the viewer shows archived, add nothing. A query
that says `is:archived` keeps working under `show`; under `hide` the intersection is empty on both the count and
the grid, which is consistent. Smart lists remain queries, not membership sets (`adr/0010`).

### D-10 — The reveal toggle invalidates `lists.stats`

`useRevealPrivate.setReveal` must invalidate `lists.stats` after the cookie write, alongside `router.refresh()`.
The reveal state is an input to the count, so it is part of the query's cache identity. The server count was
already correct (AC-C20); only the client cache was stale.

### Rejected alternatives

| Option | Why not |
|---|---|
| Keep `archived = false` constant and strip the setting from list pages | Contradicts the documented setting ("Show in tags and lists") and silently discards an explicit user preference |
| Add an `includeArchived` input to `lists.stats` | The sidebar renders one global map; a per-view parameter multiplies query keys and still leaves mobile, CLI and RSS with a wrong default |
| Count on the client from the loaded page | Already rejected in ADR-0011; breaks pagination, infinite scroll and every non-web consumer |
| Let public lists keep rendering archived | Exposes the owner's lifecycle state through a share link; the anonymous viewer has no preference to follow |
| Leave smart lists unfixed and document the mismatch | `lists.stats` would still lie for any smart list containing an archived bookmark whenever the viewer hides archived |
| Keep the per-page toggle and accept a stale count | That is precisely the defect being fixed |

### Consequences

- With the default `show`, counts include the viewer's own archived memberships again; with `hide` (the seed),
  the operator's original over-count stays fixed. The count is correct in both configurations.
- `lists.stats` gains one constant-size lookup (the viewer's setting); the grouped count is still one query.
- The list page no longer honours `?includeArchived=`; the setting is the only control and existing links with
  the parameter become inert.
- Public and RSS list views never include archived bookmarks.
- Smart-list counts move with the archive setting, like manual lists.
- No schema change, no migration, no change to privacy or collaborator semantics.

### Acceptance criteria (added to §12)

- **AC-C23** For a manual list with 2 live + 1 archived membership: `archiveDisplayBehaviour = "show"` →
  `lists.stats` = 3 and the grid renders 3; `"hide"` → both 2. Holds for the list owner and after a move; a
  collaborator's archived bookmark still counts for the owner and not for the collaborator.
- **AC-C24** A public/RSS list (manual or smart) holding 2 live + 1 archived returns `numItems` = 2 and exactly
  2 bookmarks.
- **AC-C25** (restates AC-C22) A smart list's count equals the cards its grid renders under both settings:
  `show` → query results including the viewer's archived; `hide` → the same query minus the viewer's archived.
- **AC-C26** `lists.stats` remains one grouped count query plus one settings lookup for any number of lists
  (amends AC-C21).
- **AC-C27** Toggling the private reveal updates header and sidebar counts without a hard reload.
