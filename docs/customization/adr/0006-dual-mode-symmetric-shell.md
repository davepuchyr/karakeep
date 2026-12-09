# ADR-0006 — dual mode is an asymmetric-free shell: full-height sidebars, centred header

Status: accepted · Date: 2026-12-08 · Supersedes: parts of `design/shuffler-dual-pane.md` §1.1–§1.2
(the "one extra sidebar, nothing else" box model) · Amends: `requirements.md` §3.1 (geometry) and the
AC set in §3.6 · Governing for: card `t_7297d764` and every card below it.

## Context

At `acd7d37b` the Shuffler ships with an unbalanced 2-pane layout. Verified against the tree:

- `SidebarLayout.tsx:29` renders the body as a flex row `[sidebar][main][secondarySidebar]` and puts
  `<Header />` **above the row**, spanning the full viewport width. `main` keeps an 8px inline-end
  gutter (`sm:me-2`).
- `Sidebar.tsx:21` is `w-60 … xl:w-72` (240/288px) — 288px at every width dual mode can exist at,
  because `useDualLayout()` gates dual on `min-width: 1280px` (`usePanesStore.ts`).
- `SecondarySidebar.tsx` (the right column) renders **only** `AllLists` in a bare `<aside>`: no global
  nav, no Shuffler row, no version footer. It is a tree, not the sidebar it is imitating.
- `Header.tsx:22` pads `p-4` and reserves `w-56 xl:w-[17rem]` for the logo, so the logo block ends at
  exactly 16 + 224 = **240px** (`w-60`) and 16 + 272 = **288px** (`xl:w-72`): it is a sidebar-width
  spacer by construction. With a second 288px sidebar on the right and a full-width header, the search
  input and `ProfileOptions` span across a sidebar they do not belong to.

`design/shuffler-dual-pane.md` §1.1 always intended sidebar B to be **the same `<Sidebar>` component**
("`sidebar B flex-none the same <Sidebar> component, rendered after <main>`"). The implementation
drifted to a tree-only column and the header was never revisited. The result is a 2-pane view that
reads as a 1-pane view with a drawer bolted on.

## Options

| Option | Pros | Cons |
|---|---|---|
| **A. Keep the full-width bar; re-column its contents** (logo over sidebar A, search+actions over the panes, profile over sidebar B) | smallest diff (one wrapper in `Header`); single-pane untouched | header still spans the full width, so it still reads as one bar over four columns; sidebar columns are not visually continuous top-to-bottom; the user's "shrink the header" stays unaddressed |
| **B. Header only spans the two panes; sidebars run full height and carry the logo** (chosen) | true mirror symmetry; the two pane columns read as one surface framed by two equal rails; the shell's column structure *is* the geometry, so widths cannot drift | touches `SidebarLayout` structure and needs one extra `Header` render; below `sm` nothing changes, so the dual structure is desktop-only by construction |
| C. Bar spans the panes but a full-width strip keeps the logo in place | logo never moves | two horizontal bands of different widths stacked at the top; the most complicated of the three and the least symmetrical |

## Decision

**Dual mode is a three-column shell in which every column is full height.** The header is the top row
of the centre column, not of the viewport.

```
dual mode (≥1280px, useDualLayout() === true)

┌──────────────┬──────────────────────────────┬──────────────┐
│ SidebarBrand │ Header  (h-16)               │ SidebarBrand │   ← 64px
├──────────────┼──────────────────────────────┼──────────────┤
│ Sidebar A    │  main  ┌─────────┬─────────┐ │ Sidebar B    │   ← 100dvh - 64px
│ nav          │        │ pane A  │ pane B  │ │ nav          │
│ Shuffler row │        │ (basis-  │ (basis- │ │ Shuffler row │
│ tree A       │        │  1/2)   │  1/2)   │ │ tree B (ctl) │
│ version      │        └─────────┴─────────┘ │ version      │
└──────────────┴──────────────────────────────┴──────────────┘
   288px                viewport - 576              288px
```

Single-pane mode is **unchanged markup**: full-width header with the logo in it, `[sidebar][main]`,
no right column, no brand row.

### 1. Geometry contract

| Column | Width | Height | Composition |
|---|---|---|---|
| left rail | `w-60` / `xl:w-72` via `Sidebar.tsx:21` (unchanged) | `h-16` brand row + the aside's `h-[calc(100vh-64px)]` | `SidebarBrand` + `Sidebar` |
| centre | `flex-1` (viewport − 576) | `100dvh` = `h-16` header + `main` | `Header showLogo={false}` + `main` |
| right rail | same as left | same as left | `SidebarBrand` + `Sidebar` |

- The 8px `sm:me-2` gutter on `main` stays. It sits inside the centre column, so the four columns sum
  to the viewport exactly: `288 + (W − 576) + 288 = W`.
- `SidebarBrand` is `h-16 w-60 ps-4 xl:w-72` containing the existing
  `<Link href="/dashboard/bookmarks" className="w-56 xl:w-[17rem]"><KarakeepLogo height={38} /></Link>`.
  The arithmetic is the same one the header already relies on: 16 + 224 = 240 (`w-60`),
  16 + 272 = 288 (`xl:w-72`). **No new magic numbers.**
- The aside keeps its own `h-[calc(100vh-64px)]`; inside a `flex-col` rail whose first child is `h-16`
  that resolves to exactly the remaining height. No change to `Sidebar.tsx`'s height class.
- Below `sm` both rails are `hidden` (as today) and dual mode cannot exist (≥1280 only), so the
  single-pane path is the only path on small screens.

### 2. The right rail is the *same* component, not a lookalike

`SecondarySidebar.tsx` stops being a bespoke column. The right rail is
`<Sidebar items={items} navInsertAfter={{ path: "/dashboard/archive", item: <ShufflerToggle /> }} extraSections={<><Separator /><SecondaryLists initialData={lists.data} /></>} ariaLabel="Secondary sidebar" />`
— the identical component the left rail uses, with the only difference being the tree:
`SecondaryLists` is the store-connected, controlled `AllLists` (pane B), extracted verbatim from
today's `SecondarySidebar` body.

Consequences, all intended:

- Both rails show the same global nav. Those rows are route links; in dual mode clicking one navigates
  the route (pane A) exactly as it does in single mode. They are not pane-scoped.
- Both rails show a Shuffler row bound to the same `usePanesStore`; either one turns dual mode off.
  *(Amended by `adr/0012`: the Shuffler is enter-only, and any top-level nav row ends dual mode.)*
- Both rails show `SidebarVersion`. Duplication is deliberate: the layout is a mirror.
- Tree B stays controlled (`selectedListId` / `onSelectList`) and fold state stays shared
  (`karakeep-open-lists`, requirements §3.3, AC-A10) — unchanged by this ADR.

### 3. Component contract

```tsx
// NEW  apps/web/components/dashboard/shell/DashboardShell.tsx        ("use client")
export default function DashboardShell({
  header,            // <Header />                     full width, logo visible
  compactHeader,     // <Header showLogo={false} />    centre column, no logo
  sidebar,           // <Sidebar … />                   left rail, no brand row
  secondarySidebar,  // <Sidebar … />                   right rail, controlled tree
  sidebarBrand,      // <SidebarBrand />                rendered at the top of each rail (dual only)
  mobileSidebar,
  modal,
  children,
}: {
  header: React.ReactNode;
  compactHeader: React.ReactNode;
  sidebar: React.ReactNode;
  secondarySidebar: React.ReactNode;
  sidebarBrand: React.ReactNode;
  mobileSidebar: React.ReactNode;
  modal?: React.ReactNode;
  children: React.ReactNode;
}): JSX.Element;
```

```tsx
// CHANGED  apps/web/components/dashboard/header/Header.tsx
export default async function Header({ showLogo = true }: { showLogo?: boolean }): Promise<JSX.Element>;
// showLogo === false renders the logo block as nothing; everything else is byte-identical.
```

```tsx
// CHANGED  apps/web/components/shared/sidebar/Sidebar.tsx
// one optional prop; omitted ⇒ today's markup
ariaLabel?: string;   // → <aside aria-label={ariaLabel}>
```

```tsx
// CHANGED  apps/web/components/shared/sidebar/SidebarLayout.tsx
// becomes a thin server wrapper: auth/data stay here, arrangement goes to DashboardShell.
<DashboardShell header={<Header />} compactHeader={<Header showLogo={false} />} … />
```

`SidebarLayout` keeps its props (`sidebar`, `secondarySidebar`, `mobileSidebar`, `modal`, `children`)
so `app/dashboard/layout.tsx` only changes how it builds the two nodes:

```tsx
sidebar={<Sidebar items={items} ariaLabel="Primary sidebar"
            navInsertAfter={{ path: "/dashboard/archive", item: <ShufflerToggle /> }}
            extraSections={<><Separator /><AllLists initialData={lists.data} /></>} />}
secondarySidebar={<Sidebar items={items} ariaLabel="Secondary sidebar"
            navInsertAfter={{ path: "/dashboard/archive", item: <ShufflerToggle /> }}
            extraSections={<><Separator /><SecondaryLists initialData={lists.data} /></>} />}
sidebarBrand={<SidebarBrand />}
```

`DashboardShell` renders `{children}`, `{modal}` and `{mobileSidebar}` where `SidebarLayout` renders
them today; `DashboardPanes` and `SecondaryBookmarksPane` are untouched (pane geometry is ADR-0001 /
design §1, still valid — it lives *inside* `main`).

### 4. Why two `Header` nodes instead of client state inside the header

The dual/single switch is client state (`usePanesStore`), and `Header` is an async server component
that performs the auth check. Options were (a) a client boundary inside `Header` that hides the logo
after mount — rejected: it flashes the logo, then yanks it into the rail, and puts a hydration-sensitive
branch in the auth surface; (b) pass both pre-rendered variants to the client shell — chosen: one
`Header` render per variant, no client state in `Header`, no flash, and each mode's markup is static.
Cost: a second (cheap, session-cached) `getServerAuthSession()` call per dashboard request.

### 5. What this does **not** change

- Pane split, ring, divider, column clamp, keyboard ownership, bulk-state gating, typeahead, modal.
- `MobileSidebar`, the demo banner, and everything below `xl`.
- ADR-0001 (pane state is client-only) and ADR-0002 (pane B is read-only bulk-wise).
- No new store, no new URL parameter, no server route, no migration.

## Acceptance criteria

- **AC-A11** At ≥1280px in dual mode: left rail 288px, right rail 288px, both starting at `y=0` and
  running to the bottom of the viewport; the sum `left + centre + right` equals the viewport width with
  no horizontal scrollbar.
- **AC-A12** In dual mode the header does **not** extend over either rail: its box starts at
  `x = 288` and ends at `x = W − 288`, and the search input stays inside that box at 1280px.
- **AC-A13** Each rail shows the Karakeep logo as its top row, aligned with the header's height
  (both 64px), and the logo's left edge matches between the two rails; both rails show the global nav,
  the Shuffler row, their own tree, and the version footer.
- **AC-A14** Turning dual mode off restores today's layout exactly: full-width header with the logo at
  the left, `[sidebar][main]`, right rail and both brand rows gone — pixel-identical to `acd7d37b`
  at 1280/1440/1920, light and dark.
- **AC-A15** Reload in dual mode returns to single pane with no brand row, no right rail and a
  full-width header (ADR-0001: no persistence).

## Verification script

Seeded dev instance (`pnpm dev:worktree`, `:3100`, `test1@example.com`), dual mode on, light + dark:

| # | Viewport | Confirms |
|---|---|---|
| 1 | 1280 | A11 rails 288/288 and full height; A12 header 704 wide, search fully inside; A13 four top rows aligned |
| 2 | 1440 | A11/A12 at the middle width; panes remain 50/50 |
| 3 | 1920 | A11 at the widest required width |
| 4 | 1440 | toggle dual off from **either** rail → A14; host before/after overlay, 0px difference |
| 5 | 1280 | reload while dual → A15 |
| 6 | 780 | single pane, unchanged; Shuffler row absent (AC-A8 still holds) |

## Consequences

- `SidebarLayout.tsx` and `Header.tsx` are upstream-owned files; this is the fork's largest structural
  edit since the Shuffler shell. Rebase risk is bounded to those two files plus the three new ones,
  and ADR-0004's "one commit per coherent feature" applies: **one commit** for the shell + header +
  brand row + the `SecondarySidebar` → `SecondaryLists` extraction, because any subset of it leaves
  a broken layout.
- Two `aria-label`ed `<aside>` landmarks and a duplicated nav list: screen-reader users get two
  navigation regions. Labels distinguish them; collapsing one rail is out of scope (v1).
- A third column costs 288px of list width at 1280px compared with `acd7d37b`'s tree-only right
  column: panes go from 348px to 348px — unchanged, because the right rail was already 288px wide.
  No pane-width regression; only the header lost width, which is the point.
