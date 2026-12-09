# ADR-0012 — dual mode ends at top-level navigation; the Shuffler is enter-only

Status: accepted · Date: 2026-12-09 · Amends: `adr/0001` (defines its "any full navigation" consequence),
`requirements.md` §3.2 (store API) and §3.6 (adds AC-A16…A20) · Supersedes: `adr/0006` §2's last bullet
("either one turns dual mode off") and `design/shuffler-dual-pane.md` §2's toggle wording · Trigger:
operator report `t_38e88036`

## Context

Reported: in dual mode, clicking Home in the global sidebar navigates pane A but leaves pane B and the right
rail mounted. The Shuffler row is a toggle, so the layout only collapses if the user clicks the Shuffler again.

Measured against the tree at `7affdcba`:

| Fact | Source |
|---|---|
| Pane state is a module-level zustand store | `apps/web/lib/store/usePanesStore.ts:29` |
| Nothing resets that store on navigation | no `usePathname`/router subscription in `lib/store` or the shell |
| `DashboardShell` is the client boundary of the dashboard layout | `components/dashboard/shell/DashboardShell.tsx:19`, mounted by `app/dashboard/layout.tsx:118` |
| Every top-level nav row renders a `<Link>` | `components/shared/sidebar/SidebarItem.tsx:85`; the only non-Link branch is `onSelect` at `:70` |
| The Shuffler row is that `onSelect` branch | `components/dashboard/panes/ShufflerToggle.tsx:27` (`onSelect={toggleDual}`) |
| Both rails render the same `items` and the same Shuffler slot | `app/dashboard/layout.tsx:120-149` |

App Router `<Link>` clicks are client-side transitions, so `DashboardShell` and the store stay mounted:
`isDual` survives the navigation, and the right rail and pane B stay with it. ADR-0001 already states the
intended consequence — "Reload, and any full navigation, collapse the layout to single pane"
(`adr/0001:30`) — but only the reload half was implemented. This ADR defines "any full navigation" and makes
the implementation match it.

## Decision

### D-1 — Top-level nav rows are destinations; activating one ends dual mode

Home, Search, Tags, Highlights, Archive, and Wrapped (when rendered) end dual mode on a plain left click,
from **either** rail, before the route change. This includes activating the row whose route is already
current (Home while on `/dashboard/bookmarks`): the activation is the signal, not the pathname change.

The set is exactly the entries `items(t)` returns (`app/dashboard/layout.tsx:63-104`). Wrapped is included
because it is the same list and the same behaviour is expected whenever it is present.

### D-2 — Tree selection is content, not navigation

Selecting a list in tree A changes pane A and keeps dual mode on; selecting a list in tree B changes pane B
and keeps dual mode on. This preserves AC-A1 and J2 ("two independent trees"). In-content navigation inside
pane A (a tag chip, a list link in a card, etc.) also keeps dual mode on: the top-level nav is the only
"leave the view" surface.

### D-3 — The Shuffler is enter-only

Clicking the Shuffler in single pane enters dual mode and mirrors the routed list into pane B. Clicking it
while dual mode is on is a **no-op**: it does not collapse, and it does not re-mirror pane B. Leaving dual
mode always navigates pane A through D-1.

Accepted consequence: there is no way to close pane B while staying on the current list. The operator chose
this over the toggle because top-level navigation is the only declared exit.

### D-4 — The exit is bound to activation, not to `pathname`

A pathname effect cannot see Home being activated while Home is already the route, and it would also collapse
dual mode on in-content navigation and on tree A selection (D-2). The handler therefore lives on the nav row
and fires on activation. Modified activations (⌘/Ctrl/Shift/Alt-click, middle click) must not end dual mode in
the current tab: they open the target elsewhere and leave this tab as it was.

### D-5 — Implementation shape

- `usePanesStore` replaces `toggleDual()` with:
  - `enterDual()` — idempotent: if `isDual` is already true, return the current state unchanged (a true no-op,
    so pane B is not re-mirrored); otherwise set `isDual: true` and `secondaryListId = getRoutedListId()`.
  - `exitDual()` — set `isDual: false`; keep `secondaryListId` (the existing store test's contract).
- `SidebarItem` gains one optional prop, `onNavigate?: () => void`, fired from the `<Link>` branch's `onClick`
  only for an unmodified primary activation (`button === 0`, no modifier keys). The `<Link>` stays a `<Link>`:
  prefetch, open-in-new-tab and middle-click are unchanged.
- A new client component `components/dashboard/panes/GlobalNavItem.tsx` renders
  `<SidebarItem … onNavigate={exitDual} />`. `Sidebar` gains an optional
  `navItem?: React.ComponentType<{ name: string; logo: React.ReactNode; path: string }>` and renders it for
  the mapped entries; the inserted Shuffler slot is not wrapped. Omitted ⇒ today's `SidebarItem`, byte for
  byte.
- `app/dashboard/layout.tsx` passes `navItem={GlobalNavItem}` to **both** `<Sidebar>` instances.
- `ShufflerToggle` calls `enterDual` instead of `toggleDual`; `active={isDual}` stays.

No URL parameter, no new route, no server-component change, no migration. ADR-0001's client-only state model
stands.

### D-6 — Two highlights, two meanings

In dual mode the current section row keeps its pathname highlight (it truthfully says which route pane A is
showing) and the Shuffler row stays `active` (it says the mode is on). They are different axes, not a two-tab
selection. The Shuffler's leading bar (design §2) remains the mode marker. No new active-state rule is
introduced.

## Rejected alternatives

| Option | Why not |
|---|---|
| Keep the Shuffler as a toggle | Operator chose enter-only; the declared model is "leave by navigating" |
| A `pathname` effect that exits on any non-list route | Cannot catch Home activated while already on Home; collapses on in-content navigation; still needs a same-route exception |
| Exit on tree A selection | Breaks AC-A1 and J2: the left tree could no longer change pane A while dual |
| Exit on in-content navigation | Pane A would stop being a usable route surface; the operator named only the top-level nav rows |
| URL-backed dual mode (`?panes=2`) | Reverses ADR-0001, needs pane B in the URL too, and adds SSR/history work for no operator requirement |
| Turn every nav row into `onSelect` + `router.push` | Loses `<Link>` prefetch, open-in-new-tab and middle-click; a click handler on the existing Link is smaller |

## Consequences

- Home/Search/Tags/Highlights/Archive/Wrapped collapse dual mode from either rail, including when the target
  route is already the current one.
- The Shuffler is an entry point only; clicking it while dual is a no-op, and there is no same-list exit.
- Tree A/B selection and in-content navigation keep dual mode on (AC-A1 unchanged).
- `SidebarItem` and `Sidebar` gain optional props only. Both are upstream-owned files, so this is a rebase-risk
  hunk under ADR-0004/0007 and ships as one commit.
- Modified clicks on a nav row do not collapse the current tab.
- Below `xl` nothing changes: no Shuffler row, no dual layout.

## Acceptance criteria (added to §3.6)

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
