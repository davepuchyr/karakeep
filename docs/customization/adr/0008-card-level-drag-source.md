# ADR-0008 — the whole bookmark card is a drag source

Status: accepted · Date: 2026-12-08 · Amends: `requirements.md` §5 (adds AC-C7…C10), `adr/0005` D-C5
(reinstates "drag from the card body" for normal mode only) · Depends on: `adr/0007` (branch layout)

## Context

Drag-to-list has exactly one entry point today: the `DragHandle` grip that appears after a 500 ms hover
(`BookmarkLayoutAdaptingCard.tsx:270-357`). The operator wants the card itself to start the same gesture —
aim at the card, drag, drop on a list row.

**The drop side is already source-agnostic, and that is what makes this cheap.** Every drop target tests the
MIME type, not the element that produced it:

| Drop target | Gate |
|---|---|
| `AllLists.tsx:38-60` (`useDropTarget`) | `e.dataTransfer.types.includes(BOOKMARK_DRAG_MIME)` |
| `UploadDropzone.tsx:144` | same MIME, treated as "not a file" |

So this change touches the source side only. `lib/bookmark-drag.ts` (`BOOKMARK_DRAG_MIME`,
`BOOKMARK_DRAG_SOURCE_MIME`, `readBookmarkDrag`) is the contract and does not change.

ADR-0005 rejected "drag from the card body", but for a **selection-mode** reason: `BulkEditSelectionOverlay`
owns that surface at `z-50` and its click toggles selection. That reason survives in selection mode and is
carried forward below; it never applied to normal mode, where the overlay is not rendered at all.

## Decisions

### D-1 — One payload, two entry points

`useBookmarkDragSource(bookmark)` is extracted from `DragHandle.handleDragStart`
(`BookmarkLayoutAdaptingCard.tsx:287-333`) and becomes the only place that assembles a drag payload:

- multi-select expansion (a selected card drags the selection; `useBulkEditEnabled()` guards it),
- `BOOKMARK_DRAG_MIME` + `BOOKMARK_DRAG_SOURCE_MIME` (the source pane's list id, `""` outside a list),
- `effectAllowed = "copy"`,
- the pill drag image.

`DragHandle` and every card root call the same hook. No payload logic may be duplicated: two copies of
"which ids does this drag carry" is how AC-C5 broke last time.

### D-2 — All four layouts are drag sources

`BookmarkLayoutAdaptingCard` is a layout switch with no root element of its own, so `draggable` and
`onDragStart` land on the root `<div>` of `ListView`, `GridView` (grid + masonry) and `CompactView`. Missing
one layout is the "feels random" failure; the card must behave the same in every mode.

### D-3 — Text selection inside cards is forfeited (accepted cost)

`draggable="true"` on a container suppresses mouse text selection in its subtree in Chromium, Gecko and
WebKit. After this change, titles, excerpts, note previews and footer URLs on a card can no longer be
selected or copied.

This was put to the operator as the defining trade-off and **chosen explicitly**: grab-anywhere outranks
copy-from-card. It is recorded as a known cost, not a defect. Do not attempt to reconcile the two with
selection sniffing or deferred `draggable` toggling — those are engine-dependent and would be re-derived at
every upstream merge.

### D-4 — A card drag carries bookmark ids and nothing else

Cards embed anchors and images, and both are native drag sources. Left alone, a drag that starts on the
title or the banner also carries `text/uri-list`, so dropping the card into a text field or another tab
pastes a URL — behaviour the handle never had.

Every anchor and `<img>` rendered inside a card sets `draggable={false}`: `LinkTitle`, `LinkImage`'s anchor,
`FooterLinkURL`, `KeyboardPreviewLink`, `NotePreview`'s link if any, and the tag pill's anchor. The nearest
draggable ancestor is then the card root, and `dataTransfer.types` contains the two karakeep MIMEs only.

Tag pills are a second, unrelated drag system (`react-draggable`, pointer events, merges a tag by dropping
it on another). A native drag starting on a pill would run in parallel with that gesture and hijack it. The
pill's subtree cancels `dragstart` (`e.preventDefault(); e.stopPropagation()`).

### D-5 — Selection mode keeps the handle as its only drag source

In bulk mode `BulkEditSelectionOverlay` renders a `<button class="absolute inset-0 z-50">` over the card
surface, and its click is the mode's primary gesture. Form controls are not drag sources in Chromium or
Gecko, so a card-body drag cannot start there whatever the root's `draggable` says; and no arrangement makes
a drag layer sit above the overlay while still delivering its clicks. The mode therefore keeps what ADR-0005
D-C5 already provides: an always-visible handle at `z-[60]`, `pointer-events-auto`, above the overlay.

Net rule: **normal mode — card body and handle; selection mode — handle only.** This is the exact boundary
ADR-0005 defended, narrowed from "all modes" to the one mode where its reasoning holds.

### D-6 — The handle stays

It is not redundant with a draggable card:

- discoverability — the only visible cue that a card can be dragged at all (tooltip `actions.drag_to_list`),
- accessibility — `role="img"` + `aria-label`, plus the "move to list" command in the card menu,
- selection mode — the only drag source (D-5).

The card root gets no `cursor-grab`. The title link must keep reading as a link; the whole-card drag is
silent sugar behind the same affordance.

### D-7 — One drag image

Card drags use the same pill preview as handle drags. A whole-card ghost is rejected: the drag image is
snapshotted at `dragstart` from a live element, and the cards' `overflow-hidden`, rounded corners, `isolate`
stacking and masonry column scaling make an offset-consistent snapshot fragile for no functional gain.

## Rejected alternatives

| Option | Why not |
|---|---|
| Drag only from non-text surfaces (banner, padding, toolbar row) | In list and compact layouts there is no non-text surface worth aiming at; the gesture would work in grid/masonry and be dead in the two layouts used most |
| Pointer-events drag layer with a movement threshold + selection check | Preserves selection and would add touch, but replaces native `dragover`/`drop` hit-testing in `AllLists` and `UploadDropzone`, plus auto-scroll and drop-highlight — a rewrite of the drop side to save a copy gesture |
| Toggle `draggable` on `mousedown` when the press misses the text | Engine-dependent ordering between selection start and `dragstart`; the classic source of "works in Chrome only" drag bugs |
| Card-body drag in selection mode via a transparent layer over the overlay | The layer either swallows the overlay's clicks or cannot be a drag source; the handle already satisfies AC-C5 |
| Add a "Move to…" command instead of widening the drag source | Already exists in the card menu; not the requested gesture |

## Consequences

- The gesture becomes aim-free: any press-and-drag on a card moves it. The grip remains for discovery, a11y
  and selection mode.
- Copying text off a card is no longer possible (D-3). Accepted by the operator, recorded here so it is not
  re-reported as a bug.
- Touch is unchanged: HTML5 DnD is inert on coarse pointers, the handle is already hidden there, and no
  mobile affordance is added or lost.
- Pane B behaves as §7.5 says — card drags work there and always carry a single id (`ownsBulkState={false}`).
- Regression rows that must stay green: AC-C1–C6 (mutation order, add-fail, remove-fail retry, smart-list
  rejection, partial multi-select, collapsed-folder drop), tag-merge drag, click-to-select in bulk mode, and
  `useBookmarkKeyboardNavigation` (it targets `[data-bookmark-index]`, untouched by this change).
- Upstream merges: the change lives in fork-owned files, so AC-D5 (touch only `apps/web` fork files plus the
  rebase) still holds.

## Acceptance criteria (added to §5)

- **AC-C7** Press-and-drag anywhere on a card's non-control surface, dropped on a manual list, performs the
  same `lists.addToList` → `lists.removeFromList` pair as a handle drag — one payload, one move toast.
- **AC-C8** A card drag exposes only `application/x-karakeep-bookmark` and `...-bookmark-source` in
  `dataTransfer.types`: no `text/uri-list`, no `text/plain`. Dropping a card on a textarea inserts nothing.
- **AC-C9** Dragging a tag pill inside a card still merges tags and produces zero `lists.*` mutations.
- **AC-C10** In selection mode, a click on the card toggles selection and starts no drag; the handle remains
  the drag source and still carries the whole selection.
