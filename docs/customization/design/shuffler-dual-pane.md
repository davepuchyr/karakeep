# Shuffler — dual-pane layout and privacy affordances (visual spec v1)

Status: design artifact for review · Date: 2026-12-07
Governing contract: [`docs/customization/requirements.md`](../requirements.md) §3 (Feature A) and §4 (Feature B) +
[`adr/0001`](../adr/0001-pane-state-client-only.md) (client-only pane state),
[`adr/0002`](../adr/0002-pane-b-bulk-readonly.md) (pane B has no bulk state),
[`adr/0003`](../adr/0003-privacy-filter-tag-search.md) (privacy is a tag, filtered by `-tag:private`).
Scope: `apps/web` presentation only. This document specifies **no React and no new Tailwind utility**; every
class below either already exists in the tree or is an arbitrary-value variant of an existing token.

## 0. How to read this document

Every section states **(a)** what is drawn, **(b)** the exact classes/tokens, **(c)** the component path, and
**(d)** what to screenshot to confirm it. Line numbers refer to the tree at `fd751fe1` (fork base `7e5d87b0`).

Measurement basis (all numbers below derive from these five facts, each verified in the tree):

| Fact | Source |
|---|---|
| Sidebar width `w-60` = 240px, `xl:w-72` = 288px | `apps/web/components/shared/sidebar/Sidebar.tsx:21` |
| Tailwind `xl` = 1280px, so **at a 1280px viewport the sidebars are already 288px** | Tailwind default breakpoint; `xl:w-72` is a `min-width: 1280px` rule |
| `main` is `flex-1` with an 8px inline-end margin | `SidebarLayout.tsx:29` (`sm:me-2`) |
| The single-pane content wrapper is `container p-4`, and `p-4` **wins** over `container`'s `padding: 2rem` because utilities are emitted after components | `SidebarLayout.tsx:36`, `tooling/tailwind/base.ts:14` |
| `container`'s `max-width` only applies from 1400px of container width (`theme.container.screens` defines `2xl: 1400px` only) | `tooling/tailwind/base.ts:15` |

> **Correction to requirements §3.1.** "At 1280 the lists are ~352px each" is not what the tree computes: at
> 1280 the `xl` breakpoint has already applied, so both sidebars are 288px, and the split is 348px each (see
> §1). The requirement's figure implicitly assumed `w-60` at 1280. The numbers in §1 are the measured ones and
> are the ones the coder should size against.

### 0.1 Acceptance criteria traceability

| AC | Where it is answered |
|---|---|
| AC-1 — eight sections, each with numbers or a component path | §1–§8, one per required section, in the card's order |
| AC-2 — widths at 1280 / 1440 / 1920, summing to the viewport | §1.2 (table, verified arithmetic) and §1.1 (box model) |
| AC-3 — every primitive maps to a token or `apps/web/components/ui/*`; new ones called out | §9.1 (map), §9.2 (**NEW** list), §9.3 (measured contrast) |
| AC-4 — no replacement of `Sidebar`, `SidebarItem`, `UpdatableBookmarksGrid`, `BookmarksGrid`, `BookmarkLayoutAdaptingCard` | §11 (every change is an added prop, child or sibling) and §12 (the one shared interface) |
| AC-5 — deliberate divergence listed | §10 (11-row table) |


---

## 1. Geometry

> **Amended 2026-12-08 by `adr/0006`.** The box model below still holds for what lives *inside* `main`
> (two `basis-1/2` panes, the 8px gutter, the column clamp). It no longer holds for the frame: sidebar B
> is now the full `<Sidebar>` component (nav + Shuffler + tree + version) at full viewport height with a
> `h-16` brand row on top, and the header is the top row of the centre column rather than a full-width
> bar. Read §1.1–§1.2 with that substitution; AC-A11–A15 in `requirements.md` §3.6 are the checks.

### 1.1 The dual-mode box model

Single pane today: `[sidebar 288][main flex-1]` with `main`'s 8px end margin. Dual mode inserts **one extra
sidebar** and **splits main's content in two**, and nothing else:

```
viewport
├── sidebar A   flex-none      aside w-60 ... xl:w-72        (Sidebar.tsx:21, unchanged)
└── main        flex-1         sm:mb-2 sm:me-2 sm:rounded-xl sm:border   (SidebarLayout.tsx:29)
    ├── 8px inline-end gutter (sm:me-2, unchanged)
    └── pane row  flex h-full min-h-0 w-full                ← main stays block, so DemoModeBanner and
        ├── pane A  basis-1/2  border-e border-border          {modal} keep their normal block stacking
        └── pane B  basis-1/2
└── sidebar B   flex-none      the same <Sidebar> component, rendered after <main>
```

`main`'s own `sm:rounded-xl sm:border` **stays exactly as it is** and now frames *both* panes. That single
frame is what keeps the pair reading as one surface (§3).

**Do not give `main` `sm:flex`.** It is a block box today and it has non-pane children (`DemoModeBanner` at
`SidebarLayout.tsx:30`, the mobile strip at `:31–34`, `{modal}` at `:35`); as a flex row those become flex items
that shrink or consume width. The pane row is the only flex container, and it takes `h-full` off `main`'s
stretched height.


### 1.2 Widths at the three required viewports

Differs from single pane in exactly one way: the right-hand `main` column is halved and sidebar B takes the
second 288px. Sidebars are `xl:w-72` (288px) at all three widths, because all three are ≥ 1280.

| Viewport | Sidebar A | Pane A (list A) | Pane B (list B) | Sidebar B | `sm:me-2` gutter | Sum |
|---:|---:|---:|---:|---:|---:|---:|
| 1280 (`xl`) | 288 | 348 | 348 | 288 | 8 | **1 280** |
| 1440 | 288 | 428 | 428 | 288 | 8 | **1 440** |
| 1920 | 288 | 668 | 668 | 288 | 8 | **1 920** |

Pane width = `(viewport − 288 − 288 − 8) / 2` = `(main) / 2`, and both panes use `basis-1/2` so they are
equal by construction, not by arithmetic.

**Interior text width.** Each pane is `p-4` (16px) on all four sides, and its scroll container reserves a
6px gutter on both edges (`scrollbar-gutter: stable both-edges`, §8). Pane A also pays 1px for the divider
(inside its own border box, so the 348px split above is unaffected):

| Viewport | Pane box | Interior content box (A / B) |
|---:|---:|---|
| 1280 | 348 | 303 / 304 |
| 1440 | 428 | 383 / 384 |
| 1920 | 668 | 623 / 624 |

The 1px delta is the divider and is imperceptible; the two panes are otherwise exact mirrors.

**Widths above 1920.** Removing the `container` wrapper (§10) also removes its 1400px `max-width`, so at 2560
the panes are 988px each rather than being capped and centred. That is intended: the cap exists to keep a
single column of cards readable, and a dual view is already inside that width.

### 1.3 What sits inside the interior box at 1280

List layout (`BookmarkLayoutAdaptingCard.tsx:556`): image `size-24` (96px) + `gap-4` (16px) leaves a **191px**
text column in pane A. Compact layout leaves the title 191px minus the 16px privacy column (§6). This is
narrow but not broken, and it is the price of 50/50; no layout is forced, the user's `useBookmarkLayout`
choice still applies to both panes.

Grid/masonry needs one extra rule: `getColumnsForViewport` takes `viewportWidth` as a parameter
(`BookmarksGrid.tsx:92`, thresholds `:95–104`) and both of its call sites pass `window.innerWidth`
(`:118` and `:123`, inside `useActiveGridColumns`, `:107–123`), so a 6-column user setting would produce six
46px columns in a 303px pane.

**In dual mode only**, columns are clamped by the *pane's* measured width:

```
columns = min(userColumns, max(1, floor(paneContentWidth / 168)))
```

168px is the smallest card that still fits `--banner-h` (`clamp(7rem,50cqw,14rem)`, `BookmarkLayoutAdaptingCard.tsx:660`)
plus a one-line title. That yields 1 column at 303px, 2 at 384px, 3 at 623px. Single-pane keeps
`getColumnsForViewport(userColumns, window.innerWidth)` **unchanged**, so `AC-A8` (pixel-identical below `xl`)
still holds; this is a branch on `isDual`, not a rewrite of the column logic.

### 1.4 Screenshot check

- 1280 / 1440 / 1920, dual mode on, light and dark: measure sidebars and both panes with devtools; the four
  columns plus the 8px margin must sum to the viewport exactly.
- 1280 single pane, light and dark: overlay against `main` before the change (must be identical).
- Grid layout, dual mode, columns set to 6: each pane shows 1 column, no 46px slivers.

---

## 2. Shuffler control

> **Amended 2026-12-09 by `adr/0012`.** The row is enter-only: it opens dual mode and does nothing while dual
> mode is on. Any top-level nav row (Home, Search, Tags, Highlights, Archive, Wrapped) ends dual mode; tree
> selection and in-content navigation do not. Read `onSelect={toggleDual}` below as `onSelect={enterDual}`.

**Position.** Directly under *Archive*: between the entry whose `path` is `"/dashboard/archive"`
(`apps/web/app/dashboard/layout.tsx:87–91`) and the optional *Wrapped* entry (`apps/web/app/dashboard/layout.tsx:93–101`, present
only when `hasWrapped.data` is truthy). The row's position does **not** depend on whether Wrapped exists — it is
anchored to the Archive entry, not to the end of the list. It must not appear in the array built for
`MobileSidebar` (`apps/web/app/dashboard/layout.tsx:104–111`), which is a separate `items(t)` derivation passed to
`<MobileSidebar>` and never reaches this slot.

**Shape.** A `SidebarItem`-shaped row, not a new row style: 36px tall (`px-3 py-2` + `text-sm` line height, the
existing nav rhythm), 8px `space-y-2` gap above and below (`Sidebar.tsx:23`), inside the same `<ul>`.

**Dependency — `SidebarItem` is Link-only at this base.** At `fd751fe1` the component has exactly one markup
branch, `<Link href={path}>` (`SidebarItem.tsx:60–71`), and derives its highlight from the route
(`isActive = path == currentPath || …`, `:41–43`; the classes are applied at `:47–48`). It accepts no
`onSelect`, no `active` and has no `<button>` branch, so a nav row that toggles panes *without navigating*
cannot be built against today's API. The controlled mode it needs is requirement §3.3's planned extension and
is owned by the selection card `t_285295f5`, not by the shell card; §11 carries the file. Read the row below as
"a `SidebarItem` once that extension has landed".

| Property | Value |
|---|---|
| Component | `apps/web/components/shared/sidebar/SidebarItem.tsx`, rendered with `onSelect` + `active` after the §3.3 extension (at this base: `<Link>` only, `:60–71`) |
| Icon | lucide `Columns2`, size 18, matching the `size={18}` of the other nav icons (`apps/web/app/dashboard/layout.tsx:65–90`) |
| Label | "Shuffler" (`shuffler.toggle`) |
| Render | `<li>` carries `rounded-lg` (`SidebarItem.tsx:47`); `px-3 py-2` sits on the inner `<Link>` (`:63`). Both are on the row, so its height is `py-2` 8 + 8 + the `text-sm` line box = 36px. The controlled branch swaps only that inner `<Link>` for `<button type="button">`, same classes |
| Slot | `Sidebar` gains an optional `navInsertAfter?: { path: string; item: React.ReactNode }`, rendered immediately after the entry whose `path` matches, as a sibling `<li>` inside the same `<ul>` (`Sidebar.tsx:23–32`). Omitted = today's markup, byte-for-byte |
| Client boundary | new file `apps/web/components/dashboard/panes/ShufflerToggle.tsx` (client), passed in from `apps/web/app/dashboard/layout.tsx` — see §12 |
| Hidden below `xl` | `<li className="hidden xl:block">` |

**How the slot renders — the only change to `Sidebar.tsx`.** The nav map (`Sidebar.tsx:24–31`) wraps each row in a keyed fragment and emits the slot node when the entry's path matches:

```tsx
{items(t).map((item) => (
  <Fragment key={item.name}>
    <SidebarItem logo={item.icon} name={item.name} path={item.path} />
    {navInsertAfter?.path === item.path ? navInsertAfter.item : null}
  </Fragment>
))}
```

`item.path === "/dashboard/archive"` for exactly one entry (`apps/web/app/dashboard/layout.tsx:87–91`), so the row is emitted once, after Archive and before Wrapped; when `hasWrapped.data` is falsy, Archive is simply the last entry and the row still follows it. No entry matching the path renders nothing, which is the safe default. The slot node (`<ShufflerToggle />`) renders the `<li>` itself, so `space-y-2` (`> :not([hidden]) ~ :not([hidden])`, `Sidebar.tsx:23`) gives it the normal 8px gap above and below with no extra markup. `Fragment` is the only added import.

Anchor-on-path vs. trailing slot, in one sentence: a "last `<li>`" slot renders **after Wrapped** whenever `hasWrapped.data` is truthy, because `items(t)` already contains the Wrapped entry (`apps/web/app/dashboard/layout.tsx:93–101`) before `Sidebar` maps it — that would put the control in the wrong place for most users, so the slot is anchored to the Archive path instead. Splicing the entry into `items(t)` in `layout.tsx` is not enough either: the map at `Sidebar.tsx:24–31` forwards only `logo`/`name`/`path` to `SidebarItem`, so a callback carried on the item object would be dropped before the row renders — hence a slot that supplies the finished node.

**States.**

| State | Treatment | Contrast |
|---|---|---|
| Default | `text-muted-foreground`, transparent background (`SidebarItem.tsx:47–48`) | 6.28:1 light / 8.36:1 dark on white / near-black nav background |
| Hover | `hover:bg-accent` (inherited) | — |
| Pressed (`aria-pressed="true"`) | `bg-accent/50 text-foreground` (the `isActive` class at `SidebarItem.tsx:48`, here driven by the new `active` prop) **plus** a 2px leading bar | see below |

The active class alone is not enough: `bg-accent/50` is *lighter* than `hover:bg-accent`, so a pressed-and-hovered
row looks like any other hovered row, and in light mode `accent` and `background` differ by 1.09:1. So the pressed
state adds a leading bar:

```
<li class="relative ...">                                     ← already relative, SidebarItem.tsx:47
  <span class="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary" aria-hidden />
```

**NEW:** this 2px leading bar is a new visual primitive. It is `bg-primary` (existing token), `absolute` so it
consumes no layout, and it is the only recurring state marker that survives hover. If the reviewer prefers zero
new primitives, drop the bar and accept that pressed state is only visible while not hovered — say which in the
review, do not invent a third variant.

The control never navigates: in the controlled branch `onSelect` fires `enterDual()` (a no-op while dual mode
is already on, `adr/0012`) and the element is a `<button type="button">` with no `href`; by contrast the default
`Link` branch (`:60–71`) would navigate, so the row must never be rendered without `onSelect` — that is the one
prop the row itself depends on. Layout shift:
below `xl` the `<li>` is `display:none` and Tailwind's `space-y-2` is `> :not([hidden]) ~ :not([hidden])`, so the
row after it keeps its normal 8px margin and nothing moves. At `xl` and up the row adds 36 + 8 = **44px** of
height to the nav, which pushes the `extraSections` block (Separator + `AllLists` + `SidebarVersion`) down by
that amount — listed in §10.

**Screenshot check.** 1280 and 1440, light and dark: row sits directly under *Archive*, the leading bar appears
only when the dual layout is on; at 1024–1279 no row is rendered and the nav's other rows are at unchanged `y`.
Take **both** nav variants — (a) `hasWrapped.data` truthy: order is … Archive → **Shuffler** → Wrapped → separator;
(b) Wrapped hidden (force `hasWrapped.data` falsy, e.g. a Wrapped year with no data): order is … Archive →
**Shuffler** → separator. The row's `y` must not move between the two variants, and Wrapped must never appear
above it.

---

## 3. Pane divider

**One hairline. Straight, full height, no radius, no background change.**

- Pane A carries `border-e border-border`; pane B carries no border.
- The divider spans the **full height of `main`'s content box** — from the top edge to the bottom edge, behind
  the pane padding. It does not start at the first card or stop at the last.
- No `bg`, no `shadow`, no `rounded`, no gradient on either pane; both keep `bg-panel` from `main`.

**Why it does not read as a card boundary.** Card edges inside a pane already have a language of their own: the
wrapper is `mb-4 border border-border bg-card hover:shadow-lg` (`BookmarksGrid.tsx:41`) — a **square** border box,
with no radius class on that line. Where a radius exists it lives one level in, on the content (`rounded-lg` at
`BookmarkLayoutAdaptingCard.tsx:557` and `:656`) and on the overlay layers that inherit it (`rounded-[inherit]`,
`:94` and `:248`, inheriting 0 from the square wrapper). The card is also inset by the 16px padding. The divider
is the opposite in every axis: flush to the pane edge, full-bleed top-to-bottom, one hairline, on the `panel`
background rather than `card`. A user reads it as a splitter because a card never touches the pane edge and never
spans the pane's full height.

`main`'s `sm:rounded-xl sm:border` survives the split because **`main` itself does not change** — it is still
one bordered, rounded panel. `sm:overflow-hidden` (new, replacing `sm:overflow-y-auto`, §8) clips both panes to
that radius, so the divider is trimmed by the corner arc instead of poking through it. The bordered rounded
rectangle around both panes is the boundary; the hairline inside is a seam, one level quieter (`border` on
`panel` is 1.13:1 light / 1.15:1 dark — deliberately below the 3:1 non-text threshold, because the divider
carries no information the layout does not already carry).

**Do not** use `Separator` (`apps/web/components/ui/separator.tsx`) for this: it is `bg-border h-full w-[1px]` and would
add a third flex child, breaking the exact 50/50 `basis-1/2` split by 1px.

**Screenshot check.** 1440 dual, light and dark: divider reaches the rounded top and bottom corners; zoom the
seam to 400% — one pixel, no second line, no shadow, no radius. Compare against a card edge: the card's border
must be visibly the "inner" language.

---

## 4. Active-pane affordance

The user must know which pane owns `j`/`k`/arrows and the bulk keystrokes. In dual mode the owner is the pane
that last received `pointerdown` or `focusin`; default is pane A (`useActivePane`, shell card).

**Treatment: a 1px inset ring on the active pane, nothing on the inactive one.**

```
active:    ring-1 ring-inset ring-muted-foreground/70
inactive:  (no ring)
```

Measured (method in §9.3): `muted-foreground` at 70% over `panel` is **3.22:1** in light and **4.54:1** in
dark, clearing WCAG 1.4.11's 3:1 for a state indicator. Plain `ring` (`--ring`) would fail light mode at
2.34:1 — that token is a focus-ring colour for controls on `background`, not for large quiet regions.

**Why it cannot shift layout.** `ring-inset` is a `box-shadow`, painted inside the pane's own 1px edge; the box,
the flex basis and every child's position are identical in both states. Add `transition-shadow duration-150`
on the pane so the change is not a jump; no other property is transitioned.

**Why it reads as quiet.** 1px, neutral grey, inset, and it does not touch the content: the pane's 16px padding
separates it from the header and the cards. It is a different language from the card's keyboard focus ring
(`ring-2 ring-primary ring-offset-2`, `BookmarksGrid.tsx:67`), so "pane owner" and "focused card" are never
confused. Core content is not dimmed and no text colour changes, so contrast is untouched.

**Keyboard path to verify.** Tab into pane B's first card → B's ring appears, A's disappears; `j` moves in B
only. Click any card in A → ring returns to A. Arrow keys never cross the seam.

**Screenshot check.** 1440 dual, light and dark: two shots, one with the pointer in each pane; diff the two
images — the only difference must be the 1px ring and no other pixel may move.

---

## 5. Pane B empty state and the mirror marker

### 5.1 Empty (no list chosen)

`secondaryListId === null` — reachable, not the default, because enabling mirrors the routed list (§5.2).

- Centred in the pane's scroll area, filling it (`h-full` wrapper + `Empty`'s own `flex-1 justify-center`).
- `Empty` / `EmptyHeader` / `EmptyMedia variant="icon"` / `EmptyTitle` / `EmptyDescription` from
  `apps/web/components/ui/empty.tsx` — no new markup.
- Icon: lucide `Columns2` inside `EmptyMedia variant="icon"` (size-10, `rounded-lg bg-muted`).
- Copy: title "Choose a list for this pane" (`shuffler.pane_b_empty_title`); description "Pick a list in the
  sidebar on the right." (`shuffler.pane_b_empty_description`).
- No CTA button: the only way to fill pane B is the right-hand tree, and a button that just points at it adds
  a second mental model.

**Loading (before the lists cache resolves):** `BookmarksGridSkeleton`
(`apps/web/components/dashboard/bookmarks/BookmarksGridSkeleton.tsx`) in the same box, so the pane never
flashes empty-then-filled.

### 5.2 Mirror-on-enable marker

Enabling dual mode copies the routed list into `secondaryListId` (`adr/0001`, AC-A3), so pane B is a **clone of
pane A** at the moment it appears. The marker says so, and disappears the moment the user picks a different
list in tree B:

- Condition: `secondaryListId === routedListId`.
- Placement: last item of the list header's meta row (`ListHeader.tsx:74–100`, after
  `ListCollaboratorsIcons`), so it is inside the header text block and adds no row and no height.
- Component: `Badge variant="outline"` from `apps/web/components/ui/badge.tsx` with `className="text-muted-foreground"`,
  lucide `Columns2` at `size-3`, copy "Same as left pane" (`shuffler.mirrored`).
- Why not `variant="secondary"`: `secondary` is `bg-secondary`, which equals `--panel` **exactly** in light mode
  (both `210 40% 96.1%`, ratio 1.00) and sits only 1.15:1 above it in dark (`0 0% 10.5%` against `0 0% 3.9%`;
  11% is `--accent`, not `--secondary`) — the pill would be an invisible rectangle. `outline` at least draws
  `border-border` around the text, and the text itself is 6.28:1.
- The badge is read-only, `pointer-events-none`, `aria-hidden` on the icon; the visible text is the accessible
  name, so no `aria-label` is needed.
- No icon animation, no "linked" chain icon: the state is informational, not a control.

`ListHeader` gains one pass-through prop for this, `trailing?: React.ReactNode` (§12). Pane B renders
`<ListHeader initialData={node.item} trailing={<MirrorBadge />} />` — the same component as pane A, reused, not
replaced (AC-4), which is also what keeps both panes' headers pixel-identical in x.

**Screenshot check.** 1440 dual, light and dark, three states: (1) just enabled — badge present in both panes'
row 2, titles equal; (2) after picking another list in tree B — badge gone from pane B only; (3) reload — badge
returns (B mirrors A again) and dual mode is off (`adr/0001`).

---

## 6. Privacy column

`PRIVATE_TAG = "private"` (`adr/0003`). The column exists in **list** and **compact** layouts; grid and masonry
get a corner badge instead. Indicator only — it is not a control.

### 6.1 The 16px column

- Width `w-4` (16px), `shrink-0`, `flex items-center justify-center`.
- Glyph: lucide `Lock`, `size-3.5` (14px), `text-muted-foreground` (`#4c5b70` on card white = **6.87:1** light;
  `#a8a8a8` on `#121212` = **7.92:1** dark).
- **The column renders on every row**, tagged or not; untagged rows render the empty slot. That is what keeps
  title `x` identical (AC-B6) without any measurement or reservation computation.
- Accessible name: the slot carries `role="img"` + `aria-label` "Private" (`privacy.badge`) when tagged, and
  `aria-hidden` when empty. Screen readers therefore get one extra label per private row and nothing for the
  rest.

### 6.2 List layout (`BookmarkLayoutAdaptingCard.tsx:577–581`)

The title currently sits alone in the text column. Wrap it:

```
<div class="flex min-w-0 items-start gap-1.5">
  <span class="mt-0.5 flex w-4 shrink-0 items-center justify-center …">  ← lock or empty
  <div class="min-w-0 flex-1">{title}</div>                              ← CARD_TITLE_CLASS unchanged
</div>
```

`CARD_TITLE_CLASS` is `flex-none shrink-0` (`icons.tsx:9–10`), so the new `min-w-0 flex-1` wrapper is what
allows `line-clamp-2` to still work inside a flex row. Excerpt, note preview and tags stay where they are —
they now align to the *title's* left edge (22px in from the column), not to the card's, which is the point.

### 6.3 Compact layout (`BookmarkLayoutAdaptingCard.tsx:763–800`)

Insert the same 16px slot between the type icon (favicon / note / asset) and the title, reusing the row's
existing `gap-2`:

```
[pl-3] [type icon 16] [privacy 16] [title flex-1] … [actions] [meta] [date] [toolbar]
```

Title `x` is then `12 + 16 + 8 + 16 + 8 = 60px` for **every** compact row. The row does **not** fit as drawn
at 1280 or 1440: measured in the app at `73978dd1` a 1280 compact row is 294px (content box 276) and the fixed
cluster — type icon 16 + privacy 16 + hover-actions slot 96 + domain footer 82.8 + date 88 + toolbar 64 — is
already over the box, so the title renders at 0px and the row overflows by 131px (73px at 1440); from 1920 the
row fits (row 614, title 163). Record `t_bb2e08f1` hides the URL domain text and the date in dual-pane compact
rows so the tags slot fits (see `compact-tag-overflow.md` §1.4).

Do **not** put the slot before the favicon: it would separate the type icon from the title and create a
floating 16px hole at the row's leading edge.

### 6.4 Grid and masonry: corner badge (`BookmarkLayoutAdaptingCard.tsx:670–690`)

- Position: `absolute left-1.5 top-1.5 z-40` — 6px in from the card's top-left corner, a 20px box (`size-5`).
- Surface: the existing floating-tile recipe, reused verbatim from `TOOLBAR_TILE_CLASS`
  (`BookmarkLayoutAdaptingCard.tsx:335`): `border bg-background/90 shadow-sm backdrop-blur-sm`, `rounded` at
  `size-5` (20px) — the same box as the owner avatar (`size-5`, `BookmarkOwnerIcon.tsx:23`), which leaves
  4px of air a side around the 12px `size-3` glyph.
- Glyph: `Lock` `size-3` (12px), `text-foreground` (17.3:1 over a mid-grey image at 90% white).
- Collision rule: `OwnerIndicator` also uses the leading corner (`left-2 top-2`, `BookmarkLayoutAdaptingCard.tsx:668`)
  and is hover-only (`opacity-0 … group-hover:opacity-100`). When a card is private **and** in a shared list,
  the owner avatar shifts to `left-8` for that card only. Both are 20px, `z-40`, no overlap, no reflow.
- Grid cards do not get the 16px column; there is no title rail to align to and the badge must not eat a
  banner.

### 6.5 The `private` tag chip

`TagList` will keep rendering the literal `private` tag, because it is a real tag (`adr/0003`). Do not filter
it out: hiding it needs a second rule and the chip explains the lock in layouts where the lock is far away.
Tagged rows therefore show the lock **and** the chip; that is accepted, not a bug to fix later.

**Screenshot check.** 1440 dual, list layout, light and dark, reveal on: one private row and one normal row —
compare the measured `x` of both titles (must be 22px from the text column's left edge, identical) and the
lock's vertical centring against the first title line. Repeat in compact; then grid with a private card in a
shared list to see the badge/avatar pair.

---

## 7. Reveal toggle

**Placement.** In the list header's right-hand cluster, immediately before the `ListOptions` trigger
(`ListHeader.tsx:103–109`).

```
[icon 64] [title + meta]                                  [ Reveal ] [ ⋯ ]
```

**Component.** `Toggle` from `apps/web/components/ui/toggle.tsx` (Radix `Toggle` → real `aria-pressed`,
`data-state`), wrapped in the existing `Tooltip` pattern used by
`apps/web/components/dashboard/ViewOptions.tsx:152–163` (`Tooltip` → `TooltipTrigger asChild` → `DropdownMenuTrigger`).

| Property | Value |
|---|---|
| Variant | `variant="outline"` (quiet `border-input` square) |
| Size | `size="default"` + `className="w-10 px-0"` → **40 × 40px** (`h-10` from `toggleVariants.size.default`; `cn` is `twMerge`, so the passed `px-0` wins over the variant's `px-3`, and `w-10` fixes the width). The adjacent `Button variant="ghost"` (`ListHeader.tsx:105–107`) passes no `size` prop, so it resolves to `default` = `h-10` (`packages/shared-react/components/ui/button.tsx:31`): both boxes are 40px tall and the `items-center` cluster has no 4px step |
| Icon | `Eye` when revealed, `EyeOff` when hidden, `size-4`, `text-muted-foreground` |
| On state | `data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:border-primary` |
| Copy | hidden → "Show private bookmarks" (`privacy.reveal_show`), revealed → "Hide private bookmarks" (`privacy.reveal_hide`); same string on the `aria-label` and the tooltip |
| Default | off (`karakeep-show-private`, `adr/0003`) |

**On-state judgement.** `toggleVariants` already contains `data-[state=on]:bg-accent`, which is a **no-op in
light mode**: `--accent` and `--panel` are the same value (210 40% 96.1%), contrast 1.09:1. A reveal toggle
that looks off while it is on is a privacy failure, so the on state must be unambiguous: filled `primary`
(same "selected" language as `SelectionCheckbox`, `icons.tsx:22–27`), 16.3:1 in light and 4.13:1 in dark, icon
in `primary-foreground`. Off is transparent with a hairline border.

**Why icon-only.** At 1280 the pane's interior box is 303px and the header already spends 64px on the list
icon, 16px on the gap, 40px on this toggle and 48px on the overflow button (`size-6` icon + `px-3` a side,
40px tall — `ListHeader.tsx:105–107`). A text label would push the `text-2xl` title into a harder truncation
than it already has. The tooltip and `aria-label` carry the words. The button is always
present, on or off, so toggling reflows nothing.

**Dual mode quirk, accepted:** both panes reuse `ListHeader`, so two identical toggles appear, both bound to
one global `useRevealPrivate()` state. They flip together. That is correct (one store, `adr/0003`) and cheaper
than a per-pane override nobody asked for. Note it in the review so it is a decision, not a surprise.

**Screenshot check.** 1280 dual, light and dark: off state (outline square, `EyeOff`) and on state (filled
`primary`, `Eye`); confirm the title's x and the row's y are unchanged between the two shots, and that the
private row appears only in the on shot.

---

## 8. Scroll

**Independent scroll containers.** Each pane is its own scroll root; `main` no longer scrolls. `main` keeps
its block layout (§1.1) and only gains `sm:overflow-hidden`:

```
main        sm:overflow-hidden            ← was sm:overflow-y-auto; SidebarLayout.tsx:29 only
  └ div     flex h-full min-h-0 w-full    ← the pane row
     ├ section  flex min-h-0 min-w-0 basis-1/2 flex-col overflow-hidden p-4 border-e border-border
     │   └ div  sidebar-scrollbar min-h-0 flex-1 overflow-y-auto
     │          [scrollbar-gutter:stable_both-edges]
     └ section  same, without the border
```

- `min-h-0` on the section and on the scroll div is load-bearing: without it the flex child refuses to shrink
  below content height and the pane pushes `main` open instead of scrolling.
- Pane A and pane B therefore page independently (`AC-A7`), and scrolling A never moves B's header.
- The header stays inside the scroll container, so it scrolls with the list, exactly as today's single pane
  header does. No sticky header: it would need a background and a shadow to avoid cards scrolling under it,
  which is a new visual language for no requirement.

**Scrollbar treatment — no double gutter.**

- Reuse the existing `.sidebar-scrollbar` rule (`tooling/tailwind/globals.css:84–117`, last declaration `:116`,
  closing brace `:117`): 6px width, transparent
  track, thumb transparent until `:hover`/`:focus-within`, 15% then 25% `muted-foreground`, plus the Firefox
  `scrollbar-width: thin` / `scrollbar-color` pair. **No new CSS class** — reusing a class named "sidebar" on a
  pane is a naming debt, not a styling one; renaming it is out of scope.
- `scrollbar-gutter: stable both-edges` (Tailwind arbitrary property, no new CSS) makes both panes reserve the
  6px gutter **always**, on both edges. Consequences, all wanted:
  - the 50/50 boxes are untouched (the gutter is reserved inside the padding box, not taken out of
    `basis-1/2`), so the split stays exactly 348/348 at 1280;
  - when pane A has 20 cards and pane B has 3, both still reserve 6px, so content columns do not shift by 6px
    between panes and the seam's air is symmetrical (22px each side);
  - because the thumb is transparent until hover, the reserved strip is the same colour as the panel and never
    reads as a second gutter stacked on the 16px padding;
  - a pane that gains or loses overflow does not reflow its rows.
- Overlay-scrollbar platforms (macOS, and Chrome's overlay flag) ignore `scrollbar-gutter`; there the gutter is
  free and nothing changes visually. Verified as a no-op, not a mitigation.

**Screenshot check.** 1440 dual: pane A scrolling mid-list, pane B at top — one thumb area in A, none painted
in B, both panes' first card at the same `y`; then compare the seam's left/right air at 400% zoom with A
overflowing and B not.

---

## 9. Token and primitive map (AC-3)

### 9.1 Everything used, and where it already lives

| Visual | Primitive | Source |
|---|---|---|
| Panel background of both panes | `bg-panel` | `main`, `SidebarLayout.tsx:29`; token `panel`, `tooling/tailwind/base.ts:26` |
| Pane divider | `border-e border-border` | `border` token, `tooling/tailwind/base.ts:21` / `tooling/tailwind/globals.css:33` |
| Pane frame + radius | `sm:rounded-xl sm:border` | `SidebarLayout.tsx:29`, unchanged |
| Active-pane ring | `ring-1 ring-inset ring-muted-foreground/70` | ring utility already used app-wide; tokens `tooling/tailwind/base.ts:23`, `tooling/tailwind/globals.css:25` |
| Shuffler row | `SidebarItem` + `bg-accent/50 text-foreground` | `SidebarItem.tsx:47–48` (the class string; `active` prop arrives with §3.3) |
| Pane scrollbars | `.sidebar-scrollbar` | `tooling/tailwind/globals.css:84–117` |
| Pane gutter | `[scrollbar-gutter:stable_both-edges]` | Tailwind arbitrary property, no new CSS |
| Reveal toggle | `Toggle` + `Tooltip` | `apps/web/components/ui/toggle.tsx`, `apps/web/components/ui/tooltip.tsx` |
| Reveal on state | `bg-primary text-primary-foreground` | `primary` tokens; same language as `SelectionCheckbox`, `icons.tsx:22–27` |
| Lock glyph | lucide `Lock` + `text-muted-foreground` | `muted-foreground`, `globals.css:25` |
| Grid corner badge surface | `border bg-background/90 shadow-sm backdrop-blur-sm` | `TOOLBAR_TILE_CLASS`, `BookmarkLayoutAdaptingCard.tsx:335` |
| Empty pane B | `Empty`, `EmptyHeader`, `EmptyMedia variant="icon"`, `EmptyTitle`, `EmptyDescription` | `apps/web/components/ui/empty.tsx` |
| Mirror marker | `Badge variant="outline"` | `apps/web/components/ui/badge.tsx` |
| Section separators in the sidebar | `Separator` | `apps/web/components/ui/separator.tsx`, unchanged |

### 9.2 Primitives that are **NEW**

1. **Shuffler pressed leading bar** — `absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary`. New shape, existing
   token, no layout cost. Optional (see §2).
2. **Privacy 16px column** — a reserved empty 16px slot in list/compact rows. New spacing idea, existing
   spacing scale (`w-4`), no new token.
3. **Privacy corner badge** on grid cards — new position (`left-1.5 top-1.5`) reusing the existing floating-tile
   recipe.
4. **Active-pane inset ring** — new *usage* of `ring-inset`, not a new primitive; documented because the app
   currently only rings cards and controls.
5. **Reveal on-state override** — `data-[state=on]:*` overrides on `Toggle` because the component's own
   `data-[state=on]:bg-accent` is invisible in light mode (§7).

No new colour token, no new font size, no new radius, no new shadow. Nothing here needs a `tailwind.config.ts`
change.

### 9.3 Contrast measurements (how the numbers above were produced)

Relative luminance and ratio computed from the HSL custom properties in
`tooling/tailwind/globals.css:5–70`, WCAG 2.1 formula. Alpha colours are flattened onto the surface behind
them first.

| Pair | Light | Dark | Verdict |
|---|---:|---:|---|
| `muted-foreground` on `panel` (active ring @70%) | 3.22 | 4.54 | ✔ ≥ 3:1 state indicator |
| `ring` (plain) on `panel` | 2.34 | 4.13 | ✘ fails light — do not use for the pane ring |
| `muted-foreground` on `card` (lock glyph) | 6.87 | 7.92 | ✔ |
| `border` on `panel` (divider, card edges) | 1.13 | 1.15 | decorative, intended to be this quiet |
| `primary` on `panel` (reveal on state) | 16.3 | 4.13 | ✔ |
| `accent` on `background` (nav rows, pressed row) | 1.09 | 1.21 | subtle by design; the leading bar carries the state |
| `accent/50` on `background` | 1.05 | 1.08 | effectively invisible — this is why §2 adds the bar and §7 overrides the on state |
| `foreground` on `background/90` over a 35%-luma image (corner badge) | 17.3 | 18.0 | ✔ |
| `secondary` on `panel` (why the mirror badge is `outline`, not `secondary`) | 1.00 | 1.15 | ✘ identical in light (`--secondary` and `--panel` are the same `210 40% 96.1%` triple), 1.15 in dark — invisible |

## 10. Changes vs today (AC-5)

Every row is a deliberate divergence; anything not listed here must look exactly as it does today.

| # | Where | Today | With the Shuffler | Why |
|---|---|---|---|---|
| 1 | `main`'s inner wrapper | `container p-4`, one column, `main` scrolls | dual: pane row, `p-4` per pane, `main` is `sm:overflow-hidden` | two independent scroll roots (§8) |
| 2 | Content inset | 16px (`p-4` beats `container`'s 32px) | 16px + 6px reserved gutter | unchanged inset, plus the pane gutter (§8) |
| 3 | Global nav | Home, Search, Tags, Highlights, Archive, Wrapped | + one 36px *Shuffler* row **between Archive and Wrapped** (after Archive when Wrapped is absent), xl-only | the control (§2) |
| 4 | Nav height below the list | Separator, `AllLists`, version — after the last nav entry (Wrapped when present, otherwise Archive) | same sections, unmoved, but pushed down 44px at ≥1280 by row 3 | side effect of row 3; nothing shifts below 1280 |
| 5 | Panel interior | one surface, no seams | one surface + 1px full-height hairline | two panes, one frame (§3) |
| 6 | List/compact rows | title flush to the text column / after the type icon | title shifted 22px (list) / **24px** (compact) right for **all** rows (`60px − 36px`, §6.3) | reserved privacy column, constant `x` (§6) |
| 7 | Grid/masonry cards | nothing in the top-left corner except the hover-only owner avatar | persistent lock badge; owner avatar moves to `left-8` on private rows of shared lists | grid has no title rail (§6.4) |
| 8 | List header | `[title/meta] … [⋯]` | `[title/meta] [Reveal 40px] [⋯]`; a 20px "Same as left pane" badge in pane B's meta row | reveal + mirror marker (§7, §5.2) |
| 9 | Grid columns | from `window.innerWidth` | in dual mode, from the pane's width (`floor(w/168)`, ≤ user setting) | 6 columns in a 303px pane is unreadable (§1.3) |
| 10 | Bulk affordances | checkboxes/bulk bar on every grid | unchanged in pane A, absent in pane B (`ownsBulkState=false`) | `adr/0002` — behaviour, listed because it is visible |
| 11 | Everything below 1280 | as today | as today: no control, no second sidebar, no ring, single-pane pixels identical | AC-A8 |

### 10.1 i18n keys the coder adds (English only; values are the copy in this document)

| Key | Copy | Section |
|---|---|---|
| `shuffler.toggle` | Shuffler | §2 |
| `shuffler.mirrored` | Same as left pane | §5.2 |
| `shuffler.pane_b_empty_title` | Choose a list for this pane | §5.1 |
| `shuffler.pane_b_empty_description` | Pick a list in the sidebar on the right. | §5.1 |
| `privacy.badge` | Private | §6.1 |
| `privacy.reveal_show` | Show private bookmarks | §7 |
| `privacy.reveal_hide` | Hide private bookmarks | §7 |

`lists.privacy.private` already exists (`ListHeaderComponents.tsx:27`) and means **list** privacy — do not
reuse it for the bookmark tag; the clash would be read as a bug.

---

## 11. Files this spec touches (extension only — AC-4)

Nothing here replaces `Sidebar`, `SidebarItem`, `UpdatableBookmarksGrid`, `BookmarksGrid` or
`BookmarkLayoutAdaptingCard`; every item is an added prop, an added child, or an added sibling.

| File | Change | Owner card |
|---|---|---|
| `apps/web/components/shared/sidebar/SidebarLayout.tsx` | dual branch in `main` + pane row; `sm:overflow-hidden` | shell |
| `apps/web/components/shared/sidebar/Sidebar.tsx` | optional `navInsertAfter?: { path: string; item: React.ReactNode }` — a slot emitted as a sibling `<li>` immediately after the entry whose `path` matches (Archive), so the Shuffler row lands above Wrapped; omitted = today's markup | shell |
| `apps/web/components/shared/sidebar/SidebarItem.tsx` | `onSelect?: () => void` + `active?: boolean` + `<button type="button">` branch; default `Link`/pathname path unchanged (requirements §3.3). **The Shuffler row is unbuildable without it** | selection — `t_285295f5` (already landed on `karakeep/shuffler-selection` @ `4c68755b`) |
| `apps/web/components/dashboard/panes/ShufflerToggle.tsx` | **new** client component (the nav is a server component). Renders the slot node: `<li className="hidden xl:block">` + the controlled `SidebarItem` (`onSelect={toggleDual}` / `active={isDual}`, §2). Passed to `Sidebar` as `navInsertAfter={{ path: "/dashboard/archive", item: <ShufflerToggle /> }}` | shell — **not in its current file list**, add it |
| `apps/web/components/dashboard/bookmarks/UpdatableBookmarksGrid.tsx` | add `ownsBulkState?: boolean` (default `true`) to the props at `:21–30` and forward it to `<BookmarksGrid>` at `:79`; without it the `ownsBulkState={false}` in §12 / requirements §3.4 has nowhere to land. Note: `itemsPerPage` is declared in the type (`:29`) but never destructured or forwarded — pre-existing, leave it alone | shell |
| `apps/web/components/dashboard/bookmarks/BookmarksGrid.tsx` | dual-mode column clamp; honour `ownsBulkState={false}` (no checkboxes, no bulk bar) | shell |
| `apps/web/components/dashboard/bookmarks/SecondaryBookmarksPane.tsx` | new: `ListHeader` + grid, mirror badge | shell |
| `apps/web/components/dashboard/lists/ListHeader.tsx` | reveal toggle; `trailing?: React.ReactNode` | privacy |
| `apps/web/components/dashboard/bookmarks/BookmarkLayoutAdaptingCard.tsx` | privacy column + corner badge | privacy |
| `apps/web/components/dashboard/bookmarks/PrivacyBadge.tsx` | new | privacy |

## 12. Interface contract between the two coder cards

They share `ListHeader.tsx` + `SecondaryBookmarksPane.tsx` in opposite directions, so this must be explicit:

```ts
// ListHeader.tsx — added by the privacy card, consumed by the shell card.
export default function ListHeader({
  initialData,
  trailing,          // rendered last in the meta row (line ~99), no separator, may be null
}: {
  initialData: ZBookmarkList;
  trailing?: React.ReactNode;
}): JSX.Element;
```

```ts
// SecondaryBookmarksPane.tsx — shell card, renders:
<>
  <ListHeader initialData={node.item} trailing={<MirrorBadge />} />
  <UpdatableBookmarksGrid … ownsBulkState={false} />
</>
```

If the privacy card ships `ListHeader` without `trailing`, the shell card must not add it (file ownership) —
in that case the mirror marker waits for a follow-up card, and the pane is still correct, just unlabelled.

## 13. Screenshot script (what "verified" will mean for the coder cards)

This is a docs-only ticket with no dev server, so nothing below was run here; it is the acceptance script the
shell and privacy cards owe their reviewers.

Six shots, all against the seeded dev data (`dev-env` skill), each in light **and** dark:

| # | Viewport | State | Confirms |
|---|---|---|---|
| 1 | 1280 | dual, list layout | §1 arithmetic, §3 divider, §4 ring, §6 column |
| 2 | 1440 | dual, grid layout | §1.3 column clamp, §6.4 corner badge |
| 3 | 1920 | dual, compact layout | §1 arithmetic at the widest required width, §6.3 `x` |
| 4 | 1440 | dual, reveal off → on | §7 toggle states, private row appears, nothing reflows |
| 5 | 1440 | dual just enabled, then after choosing another list in tree B | §5.2 mirror marker appears/disappears |
| 6 | 1280 | single pane | §10 row 11: pixel-identical to the base branch |

Acceptance for visual review: 1 and 6 are the only shots where a pixel diff against the base branch is
allowed to differ *inside* the pane; 6 must not differ at all.
