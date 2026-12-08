# ADR-0009 — a dual-pane pane is a drop target, with sidebar move semantics

Status: accepted · Date: 2026-12-08 · Amends: `requirements.md` §5 (adds AC-C11…C16) · Related:
ADR-0001 (ephemeral pane state), ADR-0002 (pane B never owns bulk state), ADR-0008 (the card as a drag source)

## Context

In dual mode the only drop destinations are the sidebar list rows (`AllLists.tsx:31-93`). The operator wants
to drag a card from pane A onto pane B and have it land in the list pane B shows — the triage gesture, with
both ends of the move on screen.

**Almost all of this already ships.** The drag payload carries the ids *and* the source pane's list
(`BOOKMARK_DRAG_SOURCE_MIME`, `bookmark-drag.ts:15`); `useMoveSelection` already implements every rule the
feature needs — self-drop no-op, smart-list rejection before any request, viewer/editor check, membership
lookup to skip no-ops, add-then-remove ordering, per-item aggregation, undo (`useMoveSelection.ts:113-181`).
What is missing is a target: no element between the two panes accepts a drop.

The constraint that shapes the design: **`dataTransfer.getData()` returns `""` during `dragover`** (protected
mode), so a pane cannot know *where* the drag came from until the drop fires. Only `types` is readable.

## Decisions

### D-1 — Move semantics, identical to a sidebar drop; one engine

A drop adds the bookmark to the target list and removes it from the source list, add first. The engine is
`useMoveSelection`, **instantiated** by the panes, never copied, forked, or re-ordered: a second
implementation of add→remove is how AC-C1 breaks.

The bookmark leaving pane A is the intent (triage), and the blast radius is one Undo click — the hook already
attaches undo and the `Moved n of m — k failed` toast.

Rejected: add-only/copy. The operator chose move; a copy would also make the same gesture mean different
things on the sidebar row and on the pane showing that row's list.

### D-2 — The target is resolved from state, not from React context

| Pane | List id from | List object from |
|---|---|---|
| B | `usePanesStore.secondaryListId` | `useBookmarkLists()` edge |
| A | `usePathname()` against `ROUTED_LIST_PATH` — the same regex the store uses (`usePanesStore.ts:11`) | same edge |

`useBookmarkListContext()` is the obvious source — both panes are wrapped in
`BookmarkListContextProvider` — but the provider renders *inside the page content*, i.e. **below**
`DashboardPanes`. Reaching it would mean moving the drop zone into grid internals, which is invasive, touches
the files card `0008-1` owns, and duplicates the "which list is this pane showing?" logic that
`usePanesStore` already encodes.

### D-3 — "Not a target" must be distinguishable from "target that no-ops"

A pane accepts a drop only when its list id resolves against the loaded lists cache. Otherwise it never calls
`preventDefault()`, so the browser shows a no-drop cursor: All Lists, Favourites, search, tag pages, an empty
pane B, and the window before the lists cache resolves. A pane with a resolved list always accepts, including
a smart list (which is then rejected with an explanation — D-8).

### D-4 — Both panes are targets

B→A costs nothing: the payload names its own source. Symmetry also means the feature does not have to explain
which direction is allowed.

### D-5 — The same-list drop highlights, then does nothing

Mirror-on-enable starts both panes on the same list (`usePanesStore.ts:34`), and D-2's constraint means the
source list is unknown until drop. So the very first dual-pane drag in a session highlights the target and then
silently no-ops (`moveSelection` returns `{kind:"noop"}`). This is §5's self-drop row reached by mouse instead
of by an unhelpful sidebar row; it is recorded as expected behaviour, not a defect.

Rejected: encoding the source list id into the MIME *type* string (`…-source:<id>`) so `dragover` could read
it. It works — `types` is readable — but it turns the contract into a per-drag string format, duplicates the
id across two keys, and every consumer would have to parse prefixes.

### D-6 — Feedback lives on the pane

- Highlight: `ring-2 ring-primary` on the pane `section`, plus a `→ <list name>` label. Deliberately distinct
  from the active-pane indicator (`ring-1 ring-inset ring-muted-foreground/70`, `DashboardPanes.tsx:24`) —
  the two states co-occur during a drag.
- Enter/leave tracking uses a counter, not a boolean: child cards fire `dragenter`/`dragleave` in pairs and a
  boolean flickers (the sidebar's `dragCounterRef`, `AllLists.tsx:34,47-68`, is the precedent).
- `dropEffect` stays `"copy"`, because the source sets `effectAllowed = "copy"` and any other effect is
  rejected by the browser. The gesture reads as a move and the cursor says copy — already true on the sidebar;
  changing it is a change to the payload contract, out of scope here.

### D-7 — No new bulk surface

Pane B still never owns bulk state (ADR-0002). A multi-select drag *from* pane A carries N ids and moves all
of them; `keepFailedSelected` leaves the failures selected. Nothing about this feature requires selection
state in pane B.

### D-8 — A smart-list target explains itself as a toast

The sidebar renders its rejection inline under the row (`AllLists.tsx:208-216`). A pane has no row to annotate,
so `{kind:"smart-list"}` surfaces as `t("lists.smart_list_drop_rejected")` via sonner. `noop` and
`editor-required` need no pane-level UI — the engine already toasts the latter.

## Rejected alternatives

| Option | Why not |
|---|---|
| Drop zone inside each pane's grid (context-based target) | Provider sits below `DashboardPanes`; forces edits to `BookmarksGrid`/`SecondaryBookmarksPane` and collides with card `0008-1`'s file scope |
| A dedicated drop strip ("Drop here") inside each pane | Extra chrome for a gesture that already has a whole pane as its target; two hit areas to keep in sync |
| Copy semantics (add, keep source membership) | Inconsistent with every other drop target in the app; duplicates membership silently |
| Only A→B, as literally asked | B→A is the same code path once the target is resolved from state; forbidding it would need an extra rule |
| Read the source pane's list from the active-pane store instead of the payload | The active pane is "last pointerdown", not "where this drag started"; wrong under bulk drags and after pane switches |

## Consequences

- One container and one hook change: `DashboardPanes.tsx` + a new `usePaneDropTarget`, no new mutation path,
  no schema or contract change to `bookmark-drag.ts`.
- File scope is disjoint from card `0008-1`, so the two run in parallel off `main`; merge order is irrelevant.
  Until `0008-1` lands, the gesture starts from the grip handle only.
- Upstream divergence stays inside `apps/web`, so AC-D5 (touch only fork files plus the rebase) still holds.
- Regression rows that must stay green: AC-C1–C10 (sidebar drop matrix and the card drag source), AC-A4
  (keyboard ownership), AC-A6 (pane B emits no bulk mutation), AC-A7 (independent pagination).

## Acceptance criteria (added to §5)

- **AC-C11** A card dragged from pane A onto pane B is added to pane B's list and removed from pane A's list —
  `lists.addToList` then `lists.removeFromList`, one each, in that order.
- **AC-C12** A pane with no list (All Lists, Favourites, search, tag, empty pane B, lists not yet loaded) does
  not accept a drop: no highlight, no `preventDefault`, no mutation.
- **AC-C13** Dropping onto a pane showing the source list is a silent no-op: zero requests, no toast.
- **AC-C14** Dropping onto a pane showing a smart list produces zero mutations and one
  `lists.smart_list_drop_rejected` toast.
- **AC-C15** Dragging from pane B onto pane A moves the bookmark the other way, and the lists involved swap
  roles accordingly.
- **AC-C16** A 3-item selection dragged from A onto B moves all three; with one add rejected, the toast reads
  `Moved 2 of 3 — 1 failed` and the failed item stays selected.
