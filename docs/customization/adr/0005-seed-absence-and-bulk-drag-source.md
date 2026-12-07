# ADR-0005 — a seed is absent or authoritative, never empty; selection mode keeps its drag handle

Status: accepted · Date: 2026-12-07 · Amends: requirements §3.4, §5 AC-C5, ADR-0002 (bulk affordances)
Trigger: integration verification `t_2095308d` at `129a1874` — AC-A3 and AC-C5 failed in the browser.

## Context

Both failures are contract defects, not implementation slips.

**1. §3.4 said the grid "accepts an empty seed" and prescribed `bookmarks={{ bookmarks: [], nextCursor: null }}`.**
True in types, false in semantics. `useInfiniteQuery` treats `initialData` as *just fetched* unless
`initialDataUpdatedAt` says otherwise, and `apps/web/lib/providers.tsx:31` sets a global
`staleTime: 60_000`. So the empty seed counts as fresh, `refetchOnMount: true` never fires, and pane B
renders `NoBookmarksBanner` forever with zero `bookmarks.getBookmarks` requests.

The prop carries two unrelated meanings:

| Caller | Meaning of the seed |
|---|---|
| Pane A (server component `Bookmarks`) | the SSR page — do not refetch on mount |
| Pane B (`SecondaryBookmarksPane`) | nothing rendered yet — fetch now |

One prop conflated them, and the type system could not tell them apart because both are
`{ bookmarks: [], nextCursor: null }`.

**2. §5 AC-C5 requires a 3-item drag, but nothing renders a drag source in selection mode.** The only
`DragHandle` renderer lives inside `CardHoverActions`, which both bulk branches drop: `CardToolbar`'s bulk
branch returns early with favourite + checkbox only, and `CompactRowActions` sets `invisible`. The move card
(`t_65a06bb0`) implemented the multi-payload path and its unit tests, but its file scope excluded
`BookmarkLayoutAdaptingCard.tsx` — the affordance had no owner. `ADR-0002` compounded it by promising "drag
works in pane B" without saying where the handle lives once bulk mode is on.

## Decision 1 (D-A3) — seed absence is omission

- `UpdatableBookmarksGrid.bookmarks` becomes optional: `ZGetBookmarksResponse | undefined`.
- `initialData` is supplied **only** when a server response exists (i.e. the prop is not `undefined`).
  TS: `... (initialBookmarks ? { initialData: () => ({...}) } : {})`.
- Pane B passes **no** `bookmarks` prop. Its query is genuinely `isPending` and fetches on mount.
- While `isPending` with no seed, the grid renders `BookmarksGridSkeleton` — never `NoBookmarksBanner`.
  The banner may only render for a query that has resolved with zero rows.
- `staleTime` and `refetchOnMount` in `providers.tsx` are **not touched**. Freshness tuning is rejected: any
  change that makes an empty seed refetch also makes pane A double-fetch its SSR page (AC-A9) or makes every
  page of the app stale on arrival.

Rejected alternatives:

| Option | Why not |
|---|---|
| `initialDataUpdatedAt: 0` when the seed looks empty | Keeps the conflation; needs a magic emptiness check at each call site; an empty *server* page would then refetch forever |
| Global `staleTime: 0` | Regresses the whole app to refetch-on-mount; unrelated to this defect |
| `refetchOnMount: "always"` | Double-fetches pane A on every mount; breaks AC-A9 |
| Drop `initialData` everywhere | Loses the SSR seed benefit on pane A; out of scope |

Reusable rule: **a query seed may only be passed when it is authoritative. Absence of data is `undefined`,
not an empty page.** Any future grid follows this.

## Decision 2 (D-C5) — selection mode keeps the drag source

- `DragHandle` gains `alwaysVisible?: boolean` that skips `DRAG_HANDLE_REVEAL_CLASS` (the `w-0` →
  `w-8` hover transition). In selection mode the handle is visible without hover: the mode is explicit, and a
  zero-width element cannot be grabbed.
- `CardToolbar`'s bulk branch renders `DragHandle` for owned cards, before favourite + checkbox, with
  `pointer-events-auto` (the bulk container stays `pointer-events-none`) and at `z-[60]` — above
  `BulkEditSelectionOverlay`'s `z-50` — **in both the floating and the `inline` layout**. The inline branch
  currently has no z-index and would otherwise sit under the overlay.
- `CompactRowActions` stops hiding the whole cluster when bulk mode is on; it renders the handle alone
  (the duplicate favourite/select/archive controls stay hidden, since `CardToolbar`'s bulk branch owns them).
- Payload semantics are unchanged: dragging a selected card carries the whole selection, dragging an
  unselected card carries that card only. Pane B never enters bulk mode (`ownsBulkState={false}`), so its
  handle always carries a single id.

Rejected alternatives:

| Option | Why not |
|---|---|
| Drag from the card body | `BulkEditSelectionOverlay` owns that surface and its click = toggle-selection; a drag there would destroy the primary gesture of the mode |
| Add a "Move to…" toolbar command instead of drag | Not what §5 AC-C5 specifies; a new interaction the requirements do not define |
| Render the whole `CardHoverActions` in bulk mode | Re-introduces archive/select buttons that duplicate the checkbox and fight the overlay |

## Consequences

- Pane B issues exactly one initial `bookmarks.getBookmarks` request per list it shows; the "No bookmarks yet"
  banner appears only for a resolved empty list.
- Regression rows that must stay green: AC-A4 (keyboard ownership), AC-A6 (pane B emits no bulk mutation),
  AC-A7 (independent pagination), AC-A9 (single-pane behaviour unchanged), AC-C1–C3 (mutation order, add-fail,
  remove-fail retry).
- `ADR-0002`'s claim that drag "works in pane B" now has a named renderer in both modes.
