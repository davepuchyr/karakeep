# ADR-0010 — a smart list is never a move source: it has no membership to remove

Status: accepted · Date: 2026-12-09 · Amends: `requirements.md` §5 (new matrix row, AC-C17…C18) and the
`adr/0009` claim that the move engine "already implements every rule the feature needs" · Trigger: operator
reproduction on `t_13c53ab7` (`karakeep/pane-drop`, `4793790a`)

## Context

Reproduction: dual mode, pane A on a manual list (`Target`), pane B on the smart list `Research Smart`. The
operator dragged bookmark 6 from pane B into pane A. The bookmark landed in `Target`, and the console showed:

```
[[ << mutation #56 ]lists.removeFromList {}
```

with the toast `Moved to 📁 Target (still in Research Smart)` offering a **Retry** that can never succeed.

**Mechanism.** `useMoveSelection` resolves the source list by id alone:

```ts
const from = sourceListId ? lists.find((list) => list.id === sourceListId) : undefined;
```

Because `from` is truthy, the drop takes the move branch, and `performMove` issues `lists.addToList` and then
`lists.removeFromList` on **the smart list**. On the server, `removeBookmark` deletes `bookmarksInLists` rows
and throws `BAD_REQUEST` when the delete matched nothing (`models/lists.ts:1339-1357`). A smart list is a
query — it has no membership rows to delete — so that call always fails.

Only the `"smart-list"` *target* check exists (`useMoveSelection.ts:128-131`); there is no equivalent on the
source side.

**This is not a regression from ADR-0009 — it predates it.** `BookmarksGrid` publishes its list context
(`BookmarksGrid.tsx:234`) for any list page, smart ones included, and other call sites already guard on
`withinListContext.type === "manual"` (`BulkBookmarksAction.tsx:184-187`, `BookmarkOptions.tsx:544`). So
dragging a card from a smart-list page onto a sidebar row has been failing the same way on `main`; ADR-0009
made the gesture reachable by mouse and thereby exposed it.

The consequence of the failure is mild but wrong: add-then-remove means the bookmark ends up in the target
list correctly — the damage is a spurious error, a console exception, and a retry affordance that cannot
work.

## Decision

### D-1 — Membership is a manual-list concept

`from` resolves only when the source list is manual:

```ts
const from = sourceListId
  ? lists.find((list) => list.id === sourceListId && list.type === "manual")
  : undefined;
```

`from === undefined` already means "there is no source membership to remove", and that branch is `addOnly`.
So a drag whose source is a smart list degrades to **add only** — the same rule that already governs drops
from All Lists, Favourites and search, and the operator sees `lists.add_to_list_success` ("Added to …")
instead of a broken move.

### D-2 — The drag payload does not change

The source pane still reports the list it is showing, smart or manual. The manual/smart interpretation belongs
at the point where membership is resolved, not in `bookmark-drag.ts`. Two reasons: the payload describes the
*pane*, not the membership, and the self-drop no-op (`sourceListId === target.id`) must keep working when both
panes show the same smart list — stripping the source would turn a no-op into a smart-list rejection.

### D-3 — One fix, both entry points

The engine is shared by the sidebar (`AllLists.tsx:270`) and the panes (`usePaneDropTarget.ts:46`), so the
single-line guard fixes both. No pane-side or sidebar-side special case may be added.

## Rejected alternatives

| Option | Why not |
|---|---|
| Suppress `BOOKMARK_DRAG_SOURCE_MIME` when the source pane shows a smart list | Describes the pane incorrectly, and breaks the self-drop no-op for two panes on the same smart list (D-2) |
| Catch the `remove_failed` and report success | Papers over a `BAD_REQUEST` that means "no membership exists"; leaves the retry toast pointing at a call that can never succeed |
| Make the server accept `removeFromList` on a smart list | There is nothing to remove — a smart list is a query, not a membership set |
| Hide smart lists from the pane selector / drag sources | Removes the primary use of a smart list; overreach for a one-line defect |
| Add a pane-specific guard in `usePaneDropTarget` | Leaves the identical sidebar bug on `main` and duplicates the rule (D-3) |

## Consequences

- Dragging out of a smart list adds without removing, from either pane or from a smart-list page's sidebar
  drop. No `lists.removeFromList` request is issued for a smart source at all.
- The `move_still_in_source` retry toast becomes unreachable for this case, which is the point: it was
  offering to retry an impossible call.
- `adr/0009` D-1's claim ("the engine already implements every rule the feature needs") is corrected: it
  implemented every rule for *targets*. Source-side list-type handling was missing and is now specified.
- Test coverage: `useMoveSelection.test.tsx` already carries a `SMART` fixture (`type: "smart"`), so the new
  case is a unit test, not a new harness.
- Merge order: `karakeep/pane-drop` must be rebased onto this fix before it is verified again, since the
  reproduction path is the pane drop.

## Acceptance criteria (added to §5)

- **AC-C17** Dragging a card from a pane showing a smart list onto a manual list adds the bookmark and issues
  **no** `lists.removeFromList` call; the toast reads "Added to …", not "Moved to … (still in …)".
- **AC-C18** The same drag performed from a smart list's own page onto a sidebar list row behaves identically
  (the pre-existing path).
