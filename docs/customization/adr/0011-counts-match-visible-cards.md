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
