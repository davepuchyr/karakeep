# Karakeep UI fork — requirements (v1)

Status: draft for review · Base: fork of `karakeep` at `7e5d87b0` (0.36.0) · Deployed target: host `thin`
Scope: `apps/web` only. No drizzle migration, no companion app, no userscript, no change to the v1 REST API.
Governing decisions: `docs/customization/adr/0001`–`0004`.

---

## 0. Premise correction (read before the four sections)

The original brief asked for a specification of four things as if the UI were greenfield. It is not. Verified
against the tree, the following already ship and **must not be re-specified or rebuilt**:

| Brief asked to specify | Already implemented |
|---|---|
| bookmark cards as drag sources | `components/dashboard/bookmarks/BookmarkLayoutAdaptingCard.tsx:277` sets `dataTransfer` MIME `application/x-karakeep-bookmark` (`lib/bookmark-drag.ts`) |
| list rows as drop targets | `components/dashboard/sidebar/AllLists.tsx:64` — `useDropTarget` → `addToList` (**add**, not move) |
| tree expand/collapse + persistence | `components/dashboard/lists/CollapsibleBookmarkLists.tsx` — Radix `Collapsible`, localStorage key `karakeep-open-lists`, hydration-safe, fold prunes stored descendants |
| nested tree model | `bookmarkLists.parentId` self-FK (`packages/db/schema.ts:578`), `ZBookmarkListTreeNode` (`shared/utils/listUtils`) |
| move = add target, remove source | `components/dashboard/bookmarks/useMoveBookmarkWithUndo.ts` — add-then-remove with `wasInTarget` compensation and an undo toast |
| multi-select | zustand `lib/bulkActions.ts` (`toggleBookmark`, `selectAll`, `visibleBookmarks`, `listContext`); no range/shift select |
| list (row) rendering | `components/dashboard/ViewOptions.tsx` → `LayoutList` / `LayoutGrid` via `useBookmarkLayout` |
| tag attach/detach | `packages/api/routes/bookmarks.ts:395–425` (`DELETE` carries a JSON body) |
| server-side privacy filtering | `packages/shared/searchQueryParser.ts:238` — `-tag:private` → `{type:"tagName", inverse:true}`; list queries use cursor pagination (`zCursorV2`) |

Consequence: the privacy filter needs **no server change**, and move semantics need **no new logic** —
only the wiring of existing drag to the existing hook. This document specifies the delta.

## 1. Users and jobs

Single-user instance (423 bookmarks, 27 lists, one folder tree) on a private host.

- **J1 File a bookmark**: open a list, drag a card onto another list without losing my place in the source.
- **J2 Compare and move**: see two lists side by side and move items between them.
- **J3 Hide sensitive items**: mark bookmarks private so they disappear from list counts, search and pagination.
- **J4 Stay current**: take upstream releases without re-doing the fork's UI work by hand.

## 2. Scope

**Must**: dual-pane "Shuffler" layout with two independent trees and two independent lists; privacy tag +
reveal toggle filtered server-side; move-on-drop with per-item result reporting; a fork that rebases onto
upstream releases.

**Should**: undo affordance on move; keyboard focus ownership so two grids do not fight; range-free
multi-select preserved in the left pane.

**Could**: shared/independent fold state per pane; per-pane scroll restoration; range (shift) selection.

**Won't (v1)**: bulk multi-select in pane B (ADR-0002); smart-list writes; server batch move endpoint; URL
state for panes (ADR-0001); mobile dual-pane.

---

## 3. Feature A — dual-pane "Shuffler" layout

### 3.1 Geometry (amended by `adr/0006` — the sidebars are full height and the header is centred)

```
┌────────────┬──────────────────────────────┬────────────┐
│ Brand row  │  Header (search, actions,    │ Brand row  │  h-16
├────────────┼──────────────────────────────┼────────────┤
│  Sidebar A │     List A     │    List B   │  Sidebar B │  100dvh - 64px
│  nav +     │   own scroll   │ own scroll  │  nav +     │
│  tree A    │   basis-1/2    │ basis-1/2   │  tree B    │
│  w-60/72   │                │             │  w-60/72   │
└────────────┴──────────────────────────────┴────────────┘
```

- Both rails run the full viewport height and each carries the Karakeep logo as its top `h-16` row; the
  header is the top row of the **centre** column only, so the search input never spans a sidebar
  (AC-A11–A13). In single-pane mode the header is full width again and no brand row exists (AC-A14).
- Sidebars keep the existing widths: `w-60` (`240px`), `xl:w-72` (`288px`) — `Sidebar.tsx:21`.
- Lists split the remaining inline space **50/50**, each with its own scroll container: 348px each at
  1280, 428px at 1440, 668px at 1920 (`(viewport − 576 − 8) / 2`).
- Enabled only at `≥ xl` (1280px), which is also why both rails are always 288px there. Below `xl` the
  Shuffler control is not rendered.
- `@modal` preview keeps overlaying the whole route; it is not a pane.

### 3.2 State model (ADR-0001)

Client-only zustand store `apps/web/lib/store/usePanesStore.ts`:

```ts
interface PanesState {
  isDual: boolean;
  secondaryListId: string | null;
  enterDual: () => void;             // idempotent; enabling copies the current list into B
  exitDual: () => void;              // keeps secondaryListId
  setSecondaryListId: (id: string | null) => void;
}
```

No URL parameters. Reload returns to single pane. The **left** pane's selection remains the route
(`/dashboard/lists/[listId]`) — it is the SSR surface and the only deep-linkable one. Top-level navigation
ends dual mode; tree selection and in-content navigation do not (`adr/0012`).

### 3.3 Component reuse and the controlled-selection extension

`SidebarItem` hardcodes `<Link href>` and active state from `usePathname()`; `AllLists` derives
`isNodeOpen` and `isViewingSharedList` from `pathName.includes(id)`. Both gain an **optional controlled
mode**; the default path preserves today's behaviour exactly:

- `SidebarItem`: optional `active?: boolean`, `onSelect?: () => void`, and `onNavigate?: () => void`. When
  `onSelect` is present the row renders a `<button>` instead of a `<Link>` and `active` wins over pathname;
  `onNavigate` fires on an unmodified primary activation of the `<Link>` and is how the top-level rows end
  dual mode (`adr/0012`).
- `AllLists`: optional `selectedListId`, `onSelectList`, `isNodeOpen` overrides. Tree B supplies all three.
- Both sidebars render the same `<AllLists>`; tree B is `<AllLists mode="controlled">`.
- Fold state stays **shared** through the existing `karakeep-open-lists` key (clone semantics). Live
  cross-pane sync is not required; divergence until reload is accepted.

### 3.4 Pane B rendering

Pane B is client-rendered, which your state choice makes consistent: `UpdatableBookmarksGrid` is already a
client component with `useInfiniteQuery(api.bookmarks.getBookmarks.infiniteQueryOptions({useCursorV2:true}))`.

It is passed **no seed at all**. An empty `initialData` page is indistinguishable from a just-fetched server
page to `useInfiniteQuery` (fresh for the global `staleTime`), so pane B would render "No bookmarks yet" and
never fetch — the AC-A3 failure at `129a1874`. See `adr/0005` D-A3.

```tsx
<BookmarkListContextProvider list={node.item}>
  <UpdatableBookmarksGrid
    query={{ listId: node.item.id }}
    ownsBulkState={false}
  />
</BookmarkListContextProvider>
```

`node.item` comes from the tree's `useBookmarkLists()` cache — no extra request. Pane A continues to use the
existing server component `<Bookmarks>`.

### 3.5 Collision register (all verified)

| # | Collision | Fix |
|---|---|---|
| 1 | `SidebarItem` hardcodes `<Link>`; clone would navigate | controlled mode (`onSelect`) |
| 2 | `AllLists` derives active/open from pathname | `isNodeOpen` / `selectedListId` props |
| 3 | `useBulkActionsStore` singleton; each grid clears it on unmount | `ownsBulkState` gate; pane B never calls `setListContext` / `setVisibleBookmarks` |
| 4 | `CollapsibleBookmarkLists` module-level storage key | accepted: shared fold state |
| 5 | `useBookmarkKeyboardNavigation` binds `useHotkeys` + a window capture listener per grid | `enabled` gate driven by active pane |
| 6 | one `BookmarkListContextProvider` per route | one provider per pane |
| 7 | `useNewItemTargetStore` / `useInBookmarkGridStore` assume one grid | pane B never registers; new items target pane A only |

### 3.6 Acceptance criteria

- **AC-A1** With dual mode on, both panes show different lists; changing tree A changes only pane A.
- **AC-A2** Reload returns to single pane with the left list intact (no URL params present).
- **AC-A3** Enabling dual mode when list `L` is open shows `L` in pane B (mirror-on-enable).
- **AC-A4** With pane B focused, `j`/`k`/arrow keys move focus only in pane B; pane A's focused card is
  unchanged. Reverse holds for pane A.
- **AC-A5** Selecting cards in pane A then deleting deletes exactly those cards, regardless of pane B's
  contents (no cross-pane contamination in `selectedBookmarkIds`).
- **AC-A6** Pane B renders no selection checkboxes and issues no bulk mutation in devtools.
- **AC-A7** Pane B lists page in independently: scrolling to the end fetches the next cursor page.
- **AC-A8** At `< 1280px` viewport width no Shuffler control is rendered; single-pane layout is unchanged.
- **AC-A9** Single-pane behaviour is byte-for-byte unchanged: tree rows still navigate, still highlight from
  the route, and still fold with persistence.
- **AC-A10** Both trees show identical fold state after reload (shared key), even if folded differently
  in-session.

Amended by `adr/0006` (symmetric shell):

- **AC-A11** At ≥1280px in dual mode both rails are 288px, run from `y=0` to the bottom of the viewport,
  and `left + centre + right` equals the viewport width with no horizontal scrollbar.
- **AC-A12** In dual mode the header box starts at `x=288` and ends at `W − 288`; the search input stays
  inside it at 1280px.
- **AC-A13** Each rail renders the Karakeep logo as a 64px top row aligned with the header, plus the
  global nav, the Shuffler row, its own tree and the version footer.
- **AC-A14** Toggling dual off restores today's layout exactly — full-width header with the logo at the
  left, `[sidebar][main]`, no right rail, no brand rows — pixel-identical to `acd7d37b` at
  1280/1440/1920, light and dark.
- **AC-A15** After a reload in dual mode the layout is single pane: no right rail, no brand row,
  full-width header.

Amended by `adr/0012` (top-level navigation ends dual mode):

- **AC-A16** In dual mode at ≥1280px, activating Home, Search, Tags, Highlights, Archive (or Wrapped when
  rendered) in **either** rail returns to single pane: right rail, brand rows and pane B gone, full-width
  header, route navigated. Holds when the activated row is already the current route.
- **AC-A17** In dual mode, selecting a list row in tree A navigates pane A and keeps dual mode on; selecting a
  list row in tree B changes pane B and keeps dual mode on (AC-A1 unchanged).
- **AC-A18** In dual mode, activating the Shuffler row does nothing: no collapse, no navigation, and pane B's
  selected list is unchanged. In single pane, activating it enters dual mode and mirrors the routed list.
- **AC-A19** In-content navigation inside pane A (e.g. a tag chip) does not end dual mode.
- **AC-A20** A modified activation (⌘/Ctrl/Shift/Alt-click or middle click) on a top-level nav row opens the
  target without ending dual mode in the current tab.

---

## 4. Feature B — privacy column and reveal toggle

### 4.1 Contract (ADR-0003)

Privacy is a **tag** named `private` — no database column, no migration. Filtering is a **server-side search
string**, not a column predicate and not a post-fetch filter:

- Hidden (default): the query carries `searchQuery = "-tag:private"`.
- Revealed: the qualifier is dropped.

Rationale: list queries page by **cursor** (`zCursorV2`). Client-side filtering would desynchronise page
boundaries, `numBookmarks` counts in the tree, and search results. The existing parser already produces
`{type:"tagName", tagName:"private", inverse:true}` for `-tag:private`, so no new parser is written.

Transport (ADR-0003 v4): `getBookmarks` accepts an optional `searchQuery` string that is ANDed with the
existing scope; the reveal flag lives in the `hoarder-user-local-settings` cookie as `showPrivate` (default
`false`) so server components, tRPC procedures (`ctx.userPrefs`) and client components read one value. Counts
are excluded inside `List.getSizes` from that same preference — the tree's `lists.stats` call takes no input.

Attach/detach uses the existing tRPC path inside the app (`bookmarks.updateTags`) — the v1 REST endpoints
(`POST`/`DELETE /api/v1/bookmarks/{id}/tags`) remain the external-API surface and the verification handle,
not the UI implementation.

### 4.2 UI

- A **privacy column** in list/compact layout: `16px` indicator column, left of the title, rendering a lock
  glyph for tagged items and nothing otherwise. Cards in grid layout get a corner badge instead.
- A **reveal toggle** in the list header (`ListHeader`) and on the search surface, persisted as `showPrivate`
  in the `hoarder-user-local-settings` cookie, **default off**. `localStorage["karakeep-show-private"]` is
  withdrawn (an async server component cannot read it).
- Toggling re-issues the list query; it does not filter in memory.

### 4.3 Acceptance criteria

- **AC-B1** With the toggle off, a bookmark tagged `private` is absent from the list, and the tree's count
  for that list excludes it.
- **AC-B2** With the toggle off, a search for a term that matches only a private bookmark returns nothing;
  with it on, that bookmark appears.
- **AC-B3** Toggling the reveal does not fetch page 1 twice with the same cursor and does not duplicate rows.
- **AC-B4** Reload preserves the toggle state (cookie `user-local-settings.showPrivate`), default off on a
  fresh profile.
- **AC-B5** Tagging a bookmark `private` from the card menu removes it from a hidden list without a manual
  refresh, and the count decrements.
- **AC-B6** The privacy column occupies 16px and does not shift title alignment between private and
  non-private rows.

---

## 5. Feature C — drag and move conflict matrix

Move = add to target, then remove from source (`lists.addToList` → `lists.removeFromList`), reusing
`useMoveBookmarkWithUndo`. Order is load-bearing: **add first**, so a mid-flight failure leaves the item in
both lists rather than neither.

| Situation | Behaviour | User-visible feedback |
|---|---|---|
| Drop onto the list already containing the item | idempotent no-op | no toast, no spinner |
| Drop onto the list currently shown in the same pane (self-drop) | no-op | nothing; drag indicator shows before drop is rejected |
| Multi-select drag, partial failures | **per-item results**, never all-or-nothing | one aggregated toast: `Moved n of m — k failed`, plus per-item retry in the toast; failed items stay selected |
| Multi-select drag, mixed outcomes | successes report individually; failures retained | as above |
| Drop onto a collapsed folder row | **accepted without expanding** | row highlights during hover; no layout change mid-drag |
| Drop onto a **smart list** (`type:"smart"`) | rejected before any mutation | inline "Smart lists are query-backed and can't receive bookmarks" |
| Drop onto a list shared as **viewer** | server rejects (`ensureListAtLeastEditor`) | per-item error surfaced as `You need editor access to <list>` |
| Add succeeds, remove fails | item ends in **both** lists | toast: `Moved to <target> (still in <source>)` with a retry-remove action |
| Add fails | item stays only in source | `Couldn't move to <target>`; item remains selected |

### Acceptance criteria

- **AC-C1** Dragging one card onto a different list performs exactly two mutations, add then remove, in that
  order (devtools).
- **AC-C2** Simulating an add failure leaves the card in the source list only.
- **AC-C3** Simulating a remove failure leaves the card in both lists and shows the retry-remove action;
  the action completes the move.
- **AC-C4** Dropping onto a smart list produces zero network mutations.
- **AC-C5** A 3-item drag where item 2 fails reports `2 of 3` and keeps item 2 selected.

> Render path for AC-C5 (amendment, `adr/0005` D-C5): the drag source must be reachable **in selection mode**.
> With bulk edit on, the card's only drag source is a `DragHandle` rendered by the bulk branch of
> `CardToolbar` / `CompactRowActions`, visible without hover, `pointer-events-auto`, stacked above the
> selection overlay. A drag payload assembled behind an unreachable affordance does not satisfy AC-C5.

- **AC-C6** Hovering a collapsed folder highlights it and does not expand it; the drop lands in that list.

---

## 6. Feature D — fork base, rebase and release policy

### 6.1 Base

Fork sits on **0.36.0** (`7e5d87b0`); `thin` currently runs 0.35.0. The first fork deploy **is** the
0.35 → 0.36 upgrade, gated on (ADR-0004):

1. `sqlite3 /home/karakeep/data/db.db ".backup /home/karakeep/data/db-<date>.bak"` while the service is stopped.
2. Restore rehearsal into a scratch copy; confirm 423 bookmarks and 27 lists.
3. Deploy fork image; verify counts and one list render.
4. Rollback = previous image + the `.bak` file.

### 6.2 Branch and commit layout (superseded by `adr/0007`; the granularity rule below still stands)

- `upstream` remote → `karakeep-app/karakeep`, **fetch-only** (`git remote set-url --push upstream no_push`);
  `origin` → `https://github.com/davepuchyr/karakeep.git` (push target).
- `main` is the fork **trunk**, never rewritten and never force-pushed. Upstream enters it as one
  `--no-ff` merge commit per upstream release (`adr/0007` §2).
- Fork work on `karakeep/<feature>` branches, **one commit per coherent feature** (not squashed patch
  series); a branch rebases onto `upstream/main` before it merges, so conflict resolution stays local.
- Interacting commits (e.g. controlled selection + panes shell) stay separate; the build graph encodes order.
- Integration: `integration` is rebuilt by rebase from `upstream/main` + `main` + the open fork branches;
  images are cut from it, never from a feature branch or from `main`.

### 6.3 Image tagging and verification gate

- Tag format `v<upstream>-kf<rev>`, e.g. `v0.36.0-kf1`. `rev` increments per shipped fork build.
- Build via the repo's existing container config; the compose file on `thin` pins `image:` to that tag.
- Deploy path: `systemctl restart karakeep` (the unit wraps `podman-compose`) — never `podman stop` directly.
- **A tag may only be pushed** when: `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm -r test` pass; the
  integration branch is rebased on the latest upstream tag; a smoke check confirms login, one list, one
  drag-move and one privacy toggle against a restored db copy.

### 6.4 Acceptance criteria

- **AC-D1** (`adr/0007`) `git remote -v` shows `origin` with a real push URL and `upstream` with push URL
  `no_push`, and `git log -1 upstream/main` resolves after a fetch.
- **AC-D2** `git rebase upstream/main` on each `karakeep/*` branch applies cleanly, or fails only in the
  files the branch owns.
- **AC-D3** The image tag encodes both upstream version and fork revision.
- **AC-D4** A deploy is preceded by a dated `.bak` and a successful restore rehearsal.
- **AC-D5** Upgrading upstream requires touching only `apps/web` fork files plus the rebase.

---

## 7. Assumptions taken without asking (cheap to reverse)

1. Reveal toggle defaults to **off** and persists in `localStorage` (`karakeep-show-private`).
2. Fold state is **shared** between the two trees (existing key), not per-pane.
3. Shuffler is rendered only at `≥ 1280px`; mobile (`MobileSidebar`) is untouched.
4. Enabling dual mode **mirrors the current list** into pane B rather than leaving it empty.
5. Single-bookmark actions (open, tag, archive, drag) work in pane B; only bulk multi-select is excluded.

## 8. Not verifiable from this host

`ssh thin:22` refuses connections, so the deployment facts (systemd unit, `db.db`, 423/27 counts, read-only
API key) were taken from the brief. Confirm at deploy time; the compose-wraps-systemd delivery path was
confirmed by the operator.

---

## 9. Amendment — the card body is a drag source (`adr/0008`, 2026-12-08)

§5 assumed one drag entry point per card: the hover-revealed `DragHandle`. `adr/0008` widens it. The drop
side (§5's conflict matrix) is unchanged — every target gates on `BOOKMARK_DRAG_MIME`, not on the element that
started the drag.

Rules added:

1. **Normal mode**: the whole card is a drag source. Payload assembly lives in one hook
   (`useBookmarkDragSource`) used by both the card root and the handle — no second copy of "which ids does
   this drag carry".
2. **Selection mode**: unchanged from `adr/0005` D-C5 — the always-visible handle is the drag source, because
   `BulkEditSelectionOverlay` owns the card surface and its click is the mode's gesture.
3. **A card drag carries bookmark ids only.** Anchors and images inside a card set `draggable={false}`, so
   `dataTransfer.types` never gains `text/uri-list`. Tag pills cancel `dragstart` so the merge gesture
   (a different drag system, `react-draggable`) is not hijacked.
4. **Text selection inside a card is unavailable** as a result. This is a recorded cost chosen by the
   operator (`adr/0008` D-3), not a defect.
5. The handle is retained: discoverability, `role="img"` + `aria-label`, and the selection-mode source. The
   card root gets no `cursor-grab`; the title must keep reading as a link.

Additional acceptance criteria:

- **AC-C7** Press-and-drag anywhere on a card's non-control surface, dropped on a manual list, performs the
  same `lists.addToList` → `lists.removeFromList` pair as a handle drag — one payload, one move toast.
- **AC-C8** A card drag exposes only the two karakeep MIMEs in `dataTransfer.types`; dropping it on a
  textarea inserts nothing.
- **AC-C9** Dragging a tag pill inside a card merges tags and produces zero `lists.*` mutations.
- **AC-C10** In selection mode a card click toggles selection and starts no drag; the handle remains the drag
  source and still carries the whole selection.

---

## 10. Amendment — a pane is a drop target (`adr/0009`, 2026-12-08)

In dual mode a card can be dragged from one pane onto the other, landing in the target pane's list. The
payload and the move engine are unchanged: §5's matrix and AC-C1…C6 govern, now reachable from a pane.

Rules added:

1. **Semantics are the sidebar's**: add to the target list, then remove from the source list (D-1). No new
   mutation path; `useMoveSelection` is instantiated by the panes, never copied.
2. **The target is resolved from state**, not context: pane B from `usePanesStore.secondaryListId`, pane A
   from the routed list id (`usePathname()` + the store's regex), both looked up in the lists cache. The
   provider that would supply it renders below `DashboardPanes` (D-2).
3. **No list resolved → not a target**: no highlight and no `preventDefault`, so the cursor reads no-drop.
   This distinguishes "cannot receive" from "receives but no-ops" (D-3).
4. **Both directions work** (D-4). **A drop on the pane showing the source list is a silent no-op** — the
   source list is unreadable until drop, so the highlight precedes the no-op (D-5).
5. **The pane highlights with `ring-2 ring-primary` plus a `→ <list name>` label**, distinct from the
   active-pane ring; enter/leave uses a counter (D-6).
6. **A smart-list target explains itself with a toast** — panes have no row to annotate inline (D-8).

Additional acceptance criteria:

- **AC-C11** A card dragged from pane A onto pane B performs `lists.addToList` then `lists.removeFromList` for
  pane B's list, one each, in that order.
- **AC-C12** A pane with no resolved list (All Lists, Favourites, search, tag, empty pane B, lists still
  loading) accepts no drop: no highlight, no `preventDefault`, zero mutations.
- **AC-C13** Dropping onto a pane showing the source list is a silent no-op: zero requests, no toast.
- **AC-C14** Dropping onto a pane showing a smart list produces zero mutations and one
  `lists.smart_list_drop_rejected` toast.
- **AC-C15** Dragging from pane B onto pane A moves the bookmark the other way.
- **AC-C16** A 3-item selection dragged from A onto B moves all three; with one add rejected the toast reads
  `Moved 2 of 3 — 1 failed` and the failed item stays selected.

---

## 11. Amendment — a smart list is never a move source (`adr/0010`, 2026-12-09)

Reproduction: pane B on the smart list `Research Smart`, card dragged into pane A (`Target`). The bookmark
landed, but `lists.removeFromList` was issued against the smart list and failed — a smart list is a query and
has no `bookmarksInLists` rows, so the server's delete matched nothing (`BAD_REQUEST`). The toast then offered
a Retry that could never succeed.

This predates the pane drop: any smart-list page publishes its list context (`BookmarksGrid.tsx:234`), so the
same drag onto a sidebar row already failed on `main`.

Rule added to §5's matrix:

| Situation | Behaviour | User-visible feedback |
|---|---|---|
| Drag whose **source** is a smart list | **add only** — no membership exists to remove, so no `removeFromList` is ever issued | `Added to <target>`; never "still in <source>" |

And to §9/§10: a drag source can only be a *move* source when it is a manual list. Sources that are not manual
lists — All Lists, Favourites, search, and now smart lists — all take the same add-only branch. The rule is
implemented once, in `useMoveSelection`; a pane-side or sidebar-side guard is not acceptable.

Additional acceptance criteria:

- **AC-C17** Dragging a card from a pane showing a smart list onto a manual list adds the bookmark and issues
  **no** `lists.removeFromList` call; the toast reads "Added to …", not "Moved to … (still in …)".
- **AC-C18** The same drag from a smart list's own page onto a sidebar list row behaves identically.

---

## 12. Amendment — counts equal the cards a list can show (`adr/0011`, 2026-12-09)

A list showed "3 bookmarks" above two cards. The third member was archived: `bookmarksInLists` still holds the
row, `List.getSize()` counts it, and the grid filters `archived: false`. Privacy was already honoured on both
sides; archived was honoured on neither count path.

Rule: **a manual list's count is the number of memberships the grid would render** — `archived = false` plus
the existing private-reveal rule. One predicate helper feeds both `List.getSize()` and the manual branch of
`List.getSizes()`; smart lists keep their query-backed size.

Amended expectation (`adr/0007` AC-D5): this is the fork's first change outside `apps/web`, in
`packages/trpc/models/lists.ts`. It is accepted because counting on the client would leave every other
consumer of `lists.stats` with the wrong number. The hunk stays minimal and self-contained for rebases.

Additional acceptance criteria:

- **AC-C19** For a list containing one archived bookmark, `lists.stats` equals the number of cards the grid
  renders — before and after a move.
- **AC-C20** Toggling the private reveal still changes the count by the number of private members.
- **AC-C21** `lists.stats` issues one grouped query regardless of list count (no per-list lookups).
- **AC-C22** Smart-list counts are unchanged: they remain query results.

### 12.1 Amendment — the archive rule follows the viewer's preference (`adr/0011` amendment, 2026-12-09)

Executing the first amendment exposed four contract gaps: the count was pinned to `archived = false` while
`archiveDisplayBehaviour` defaults to `show` and the grid honours it; public lists filtered the count but not the
grid; smart-list counts ignored the setting; and the reveal toggle did not refresh `lists.stats`.

Amended rule: **a list's count is the number of cards its grid renders under the viewer's archive preference.**
`show` counts the viewer's own archived memberships, `hide` drops them; a collaborator's archived bookmark is
still presented as live and counted. `lists.stats` stays input-free: the server resolves the setting once and
feeds one parameterised predicate to both the grouped manual count and every smart list. Public and RSS views
are always live-only. The per-view `?includeArchived=` toggle is removed from list pages (the setting is the
single control); tag pages keep it. The reveal toggle invalidates `lists.stats`.

Additional acceptance criteria:

- **AC-C23** Manual list with 2 live + 1 archived: `show` → count 3 and grid 3; `hide` → both 2. Same after a
  move; collaborator archived rows count for the owner and not for the collaborator.
- **AC-C24** Public/RSS list (manual or smart) with 2 live + 1 archived: `numItems` 2 and 2 bookmarks.
- **AC-C25** (restates AC-C22) Smart-list count equals its rendered grid under both settings; the query's own
  `is:archived` qualifier still applies.
- **AC-C26** `lists.stats` stays one grouped count query plus one settings lookup, independent of list count.
- **AC-C27** Private-reveal toggling updates header and sidebar counts without a hard reload.

---

## 13. Amendment — a tag carries a background colour (`adr/0013`, 2026-12-28)

Owner request (`t_ef986066`): *"Suggest a color on tag creation and display a color picker. Use a pallette that
has hundreds of colors that are discernable to the human eye."*

Rule: a tag may store a background colour — nullable `bookmarkTags.color` (`#rrggbb`), `NULL` meaning today's
neutral look. The palette is a committed constant of 593 OKLCH-derived swatches (min pairwise OKLab ΔE ≥ 0.03,
each paired with black/white text at WCAG ≥ 4.5:1) in `packages/shared/utils/tagPalette.ts`. Every insert
site stores `suggestTagColor(name)` when no colour is supplied; `tags.update` can set or clear it; the colour
paints on every web surface that renders a tag chip; mobile, extension, CLI and MCP stay neutral. The picker
appears on creation (suggestion pre-selected) and in the tag edit dialog (with "No colour").

Amended expectation (`adr/0007` AC-D5; Scope "No drizzle migration … no change to the v1 REST API"): this is
the fork's second controlled divergence outside `apps/web` — one additive nullable column, additive optional
`color` fields in the tag payload/request schemas, and the suggestion at the three insert sites. The hunk
stays minimal and self-contained for rebases, as `adr/0011` D-4 required.

Additional acceptance criteria (full list in the record `t_ef986066`):

- **AC-E1** `bookmarkTags.color` is nullable; existing rows are `NULL` after the migration and render exactly as
  before in light and dark mode.
- **AC-E2** `TAG_PALETTE` has 593 unique `#rrggbb` entries, every pair at least ΔE 0.03 apart in OKLab, every
  entry's text colour at WCAG ≥ 4.5:1; `suggestTagColor(name)` is deterministic over the normalised name.
- **AC-E3** A tag created with no colour — via the create dialog, via attach-by-name in the tag editor, or by
  the AI tagging worker — is stored with `suggestTagColor(name)`.
- **AC-E4** `tags.create({name})` against the new server succeeds and returns a `color`; a response lacking
  `color` parses and renders neutral (two-way compatibility).
- **AC-E5** Every web surface that renders a tag chip shows the stored colour with its paired text colour,
  including AI-attached chips in the bookmark tag editor (`Sparkles` stays the AI marker); uncoloured tags keep
  today's classes.
- **AC-E6** The create dialog pre-selects the suggested swatch and lets the owner pick another; the tag edit
  dialog shows the stored colour, lets the owner change it, and its "No colour" swatch clears it to `NULL`.
- **AC-E7** No file under `apps/mobile/`, `apps/browser-extension/`, `apps/mcp/` or `apps/cli/` changes for this
  feature.

Amendment (`t_ca59b036`, 2026-12-28) — no duplicate colours:

- **AC-E8** No two tags of one user receive the same colour from an automatic path: the tag colour picker disables
  every swatch whose colour another of that user's tags already holds (the edited tag's own colour stays enabled),
  and `suggestTagColor(name, taken)` skips used colours at every insert site, so the create dialog's suggestion, the
  AI tagging worker, attach-by-name and `tags.create` without a colour never assign a colour in use. `NULL` ("no
  colour") is not a colour and may repeat. An explicit `color` sent by an API/CLI/MCP client is stored as sent; no
  database constraint and no backfill of existing duplicates. (Amends AC-E2, AC-E3 and AC-E6.)
