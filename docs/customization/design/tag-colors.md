# Tag colour picker and coloured pills — visual spec v1

Status: design artifact for review · Date: 2026-12-28 · Amendment 1 (duplicate colours): 2026-12-28
Governing contract: [`docs/customization/adr/0013-tag-colour.md`](../adr/0013-tag-colour.md) (incl. Amendment —
duplicate colours) + [`docs/customization/requirements.md`](../requirements.md) §13 (incl. AC-E8) + kanban record
`t_ef986066` (D1–D9, contract, acceptance) + amendment record `t_ca59b036` (D2, D7, D8, D10; Contract → "Web
picker"). Line numbers refer to the tree at `f33a2a23`; references added by amendment 1 (§1, §2.4.1, §2.5, §6)
were verified at `1fbf8734`.
Scope: `apps/web` presentation only, plus the presentation of the shared palette (`TAG_PALETTE`) in the picker.
This document writes **no code** and re-decides nothing in D1/D2/D7/D9: storage, palette contents, suggestion
hash and API shape belong to the record. Every class below either exists in the tree today or is named here so
the web card can create it; dynamic colours are **inline style only** (Tailwind 3.4 JIT cannot emit runtime
hex classes).

## 0. How to read this document

Each section gives **(a)** what is drawn, **(b)** the exact classes / inline style / tokens, **(c)** the
component path and line, and **(d)** how to confirm it. The normative contract with the coder is
`t_d0437f29` → the child web card; this document supplies the geometry, state and contrast numbers that
contract leaves to the designer.

Measurement basis (each fact verified in the tree at `f33a2a23`):

| Fact | Value | Source |
|---|---|---|
| Dialog shell width | `w-[calc(100%-2rem)]`, cap `480px` (`size="sm"`) or `640px` (`size="lg"`) | `apps/web/components/ui/dialog.tsx:100-106` |
| Dialog padding | `p-6` = 24px all sides, so the inner content box is `width − 48` | `dialog.tsx:100` |
| `DialogBody` | `-mx-6 px-6` → same inner width as the shell; it is the one scrolling region | `dialog.tsx:147-160` |
| Dialog surface | `bg-popover` = `#ffffff` light / `#161616` dark (the surface every picker contrast number is measured against) | `apps/web/components/ui/dialog.tsx:100`, `globals.css:15,49` |
| Dialog breakpoint | Tailwind `sm` = 640px (default theme) | `tooling/tailwind/base.ts` |
| Theme tokens (light) | bg `#ffffff`, fg `#020817`, secondary/muted/accent `#f1f5f9`, muted-fg `#4c5b70`, border `#e2e8f0`, ring `#94a3b8` | `tooling/tailwind/globals.css:6-38` |
| Theme tokens (dark) | bg `#030303`, fg `#f5f5f5`, card `#121212`, popover `#161616`, secondary `#1b1b1b`, muted `#1a1a1a`, accent `#1c1c1c`, muted-fg `#a8a8a8`, border `#1b1b1b`, ring `#3268f1` | `globals.css:40-70` |
| Palette | `TAG_PALETTE`: 593 `{bg, fg: "#000000" \| "#ffffff"}` entries, ordered hue → lightness, min pairwise OKLab ΔE ≥ 0.03, every `contrast(bg, fg) ≥ 4.5` (probe worst case **4.59:1**) | ADR-0013 Context; record D3 |
| `tagColorStyle` | `{backgroundColor: bg, color: fg}` from the palette entry, `undefined` when `null`/unknown | record `## Contract` (Web rendering) |
| Surface files | `TagPill.tsx:87-97`, `MultiTagSelector.tsx:20-51`, `TagList.tsx:36-63`, `TagsEditor.tsx:562-569` (+ optimistic `:254-269`), `TagHeader.tsx:35-37` | verified at `f33a2a23` |

> **No dark-mode colour transform.** A stored `#rrggbb` is the same background in light and dark; only the
> surrounding chrome (neutral fallbacks, ring offsets, hover brightness) switches with the theme. The palette's
> paired `fg` is already WCAG-valid against that exact background in both themes, so a tag keeps its identity
> across the theme switch (AC-E1/AC-E5).

### 0.1 Acceptance traceability

| Acceptance row (record) | Where answered |
|---|---|
| 11 — tags page pill, coloured + neutral, light/dark | §3.1 (`TagPill`), §3.6 (`MultiTagSelector`), §4 contrast |
| 13 — dialog chips, human + AI, no `bg-purple-500` | §3.4 (`TagsEditor`), §5 copy |
| 14 — tag page header icon block + `Hash` in paired colour | §3.5 (`TagHeader`) |
| 15 — create dialog: suggestion moves until a pick sticks | §6.1 |
| 16 — edit dialog: seeded colour, change, "No colour" → `NULL` | §6.2, §2.6 |
| 17 — keyboard: Tab, arrows, Enter, hex `aria-label`, visible focus in light/dark | §2.4, §2.5 |
| 19 — before/after screenshots light/dark (tags page, bookmark card list + grid, create + edit dialogs) | §7 |
| D3 — picker grid geometry, dialog width arithmetic at 1280 and 390 | §2.1–§2.2 |
| D4 — five surface treatments + selected `MultiTagSelector` over a colour | §3 |
| Copy — exact English labels for picker and "No colour" | §5 |
| AC-E8 (amendment `1fbf8734`) — no duplicate colours from any automatic path | §1 (`disabledColors`), §2.4.1, §2.5, §6.1–§6.2 |
| D2 — picker disables in-use swatches, keeps the grid cell and the hex `aria-label` | §1, §2.4.1 |
| D3 — the editing tag's own colour is never disabled; selection never disabled | §2.4.1, §6.1–§6.2 |
| D7 — keyboard skips disabled swatches (arrows, Home/End, Tab, all-disabled case) | §2.5 |
| D8 — disabled resting treatment, measured contrast, accessible announcement | §2.4.1, §4.2, §4.5, §5 |
| Acceptance 6 — picker jsdom test (disabled attribute, arrow/Home/End/Tab behaviour) | §2.4.1, §2.5, §7 |

---

## 1. What the picker renders

The picker is `apps/web/components/ui/tag-color-picker.tsx`, a presentational client component:

```
props: {
  value: string | null;                 // current colour, null = neutral
  onChange: (value: string | null) => void;
  includeNoColor?: boolean;             // edit dialog only; default false
  labelId?: string;                     // id of the visible "Tag colour" label
  disabledColors?: ReadonlySet<string>; // amendment 1; default empty set
}
```

- `disabledColors` (amendment 1; record D2/D8/Governing contract "Web picker"): the set of colours already held
  by the signed-in user's other tags, as lower-case `#rrggbb` strings. A palette swatch is **disabled** when
  `disabledColors.has(entry.bg.toLowerCase()) && entry.bg !== value` — matching is by colour string, not by
  palette index, and the currently selected swatch (`value`) is never disabled (D3). "No colour" (`null`) is
  never disabled. Default is an empty set: every caller that omits the prop, and either dialog while the
  used-colours query is loading or has failed, renders today's fully enabled grid (fail-open, D6). A disabled
  swatch stays in the grid (§2.4.1) and is skipped by the keyboard model (§2.5).
- Iterates `TAG_PALETTE` **in array order** (hue → lightness). No hue metadata exists in the palette module,
  and the picker must not add any: layout is a single continuous index-ordered grid, so a regenerated but
  still hue-ordered palette lays out without code changes.
- Selection is a plain value: `value === entry.bg` selects that swatch; `value === null` selects "No colour"
  when `includeNoColor` is true. Unknown/missing `value` selects nothing (defensive: acceptance row 10).
- A swatch's visible fill is `entry.bg` via inline `style={{ backgroundColor: entry.bg, color: entry.fg }}`;
  its `aria-label` is `entry.bg` in the same lower-case `#rrggbb` form the palette stores.
- No tooltip, no search box, no recently-used row: the palette has 593 entries and the dialog must stay
  short. The selected swatch is scrolled into view on open (§2.4) so the suggestion/stored colour is the
  first thing seen.

---

## 2. Picker geometry

### 2.1 Grid tracks (the one rule that produces the arithmetic)

One CSS grid over all 593 swatches, each cell a square button, fluid columns:

```
grid grid-cols-[repeat(auto-fill,minmax(22px,1fr))] gap-2
max-sm:grid-cols-[repeat(auto-fill,minmax(30px,1fr))] max-sm:gap-2.5
```

- **Desktop / tablet (≥640px):** minimum track 22px, gap 8px (`gap-2`).
- **Phone (<640px):** minimum track 30px, gap 10px (`gap-2.5`).

Swatch button:

```
aspect-square w-full rounded-md border-0 p-0
transition-[filter] hover:brightness-95 dark:hover:brightness-110
```

Radius `rounded-md` (6px) reads as a tile at 30px and stays legible at 22px; no border, because the colour
itself is the surface. A disabled swatch keeps the same box (`aspect-square w-full rounded-md border-0 p-0`)
and drops the hover/transition classes (§2.4.1), so no cell moves or resizes when it becomes disabled.

### 2.2 Width arithmetic at the two required viewports

Dialog uses `size="lg"` (`max-w-[640px]`, `p-6`). The grid sits in a scroll wrapper that adds its own focus
ring gutter without changing the content width: `-mx-1 px-1 -my-1 py-1 overflow-y-auto overscroll-contain`
(negative 4px margin + 4px padding each side → content box equals the dialog inner box; the 4px padding is the
room the 4px selected ring needs so it is never clipped at the scroll edge).

**At 1280px viewport** — dialog width `min(1280 − 32, 640) = 640`, inner `640 − 2×24 = 592`:

| Term | Value |
|---|---|
| Columns `C` | `floor((592 + 8) / (22 + 8)) = floor(600 / 30) = 20` |
| Track width | `(592 − 19×8) / 20 = 440 / 20 = 22.0px` (each track `1fr`; `minmax(22px,1fr)` resolves at its minimum) |
| Grid width | `20×22 + 19×8 = 440 + 152 = 592` ✓ equals the inner width |
| Rows | `ceil(593 / 20) = 30` (29 full rows = 580, last row 13 swatches) |
| Grid height (uncut) | `30×22 + 29×8 = 660 + 232 = 892px` |
| Visible rows | scroll viewport `max-h-[292px]` = `10×22 + 9×8 = 220 + 72 = 292px` exactly 10 rows |

**At 390px viewport** — dialog width `390 − 32 = 358` (phone `<640`, so the phone track rule applies and
`max-w-[640px]` is irrelevant), inner `358 − 2×24 = 310`:

| Term | Value |
|---|---|
| Columns `C` | `floor((310 + 10) / (30 + 10)) = floor(320 / 40) = 8` |
| Track width | `(310 − 7×10) / 8 = 240 / 8 = 30.0px` |
| Grid width | `8×30 + 7×10 = 240 + 70 = 310` ✓ equals the inner width |
| Rows | `ceil(593 / 8) = 75` (74 full rows = 592, last row 1 swatch) |
| Grid height (uncut) | `75×30 + 74×10 = 2 250 + 740 = 2 990px` |
| Visible rows | scroll viewport `max-sm:max-h-[310px]` = `8×30 + 7×10 = 240 + 70 = 310px` exactly 8 rows |

In between (e.g. 500px viewport: dialog 468, inner 420) `auto-fill` picks `floor(428/30) = 14` columns of
`(420 − 13×8)/14 = 22.6px`: fluid, never overflowing. On a platform with classic (non-overlay) scrollbars the
scroll track takes ~8–15px, `auto-fill` drops one desktop column and widens the rest; there is still no
horizontal overflow. The arithmetic above is the content-box width, checked with the scrollbar overlaid or
absent.

### 2.3 Bounding the grid so the dialog stays usable

- The grid's scroll viewport is **bounded** (`max-h-[292px]` / `max-sm:max-h-[310px]`, `overflow-y-auto
  overscroll-contain`) so the name field, "No colour" and the footer stay visible without the dialog itself
  scrolling. Both dialogs still wrap their fields in `DialogBody` with `<form className="contents">`
  (`dialog.tsx:147`) for a viewport shorter than the dialog.
- All 593 swatches are rendered in the grid (no virtualisation, no paging): 593 buttons is well under the
  DOM budget of the existing command lists, and virtualising would break roving focus and scroll-to-selected
  for no measurable gain. This is a deliberate trade-off, §8 row 1.
- The scrollbar is styled `[scrollbar-width:thin]`; no custom thumb colour (the tag editor's scroll region has
  none either).

### 2.4 Selected swatch, focus ring, scroll-into-view

**Selected** (persistent while `entry.bg === value`; chosen so colour is not the only cue):

- Ring: `ring-2 ring-foreground ring-offset-2 ring-offset-popover`
- Glyph: centred `<Check className="size-3 max-sm:size-3.5" strokeWidth={3} aria-hidden />`, drawn in the
  swatch's paired `fg` via `currentColor` (set by the swatch's inline style). Contrast of the glyph against
  the swatch is the palette pair ratio, **≥ 4.5:1** by D3 (worst case 4.59:1), so it is legible on every
  swatch in both themes.

**Focus** (keyboard only, `:focus-visible`, on the focused cell whether or not it is selected):

- `outline-none focus-visible:ring-[3px] focus-visible:ring-foreground`
- Hugs the swatch (no offset), while the selected ring sits 2px out with a 2px popover-coloured gap: a focused
  selected swatch shows a 3px inner hug + gap + 2px outer ring, so the two states stay distinguishable.
- Contrast: `--foreground` against `--popover` is **19.99:1** light (`#020817` on `#ffffff`) and **16.62:1**
  dark (`#f5f5f5` on `#161616`); against `--card` **19.99:1** / **17.17:1** — all ≥ 3:1 (WCAG 1.4.11). Do
  **not** use `--ring` here: `#94a3b8` on white is only **2.56:1**.

**Scroll into view:** when the picker mounts/opens or `value` changes from outside, the selected cell is
scrolled to the nearest edge of the grid scroll viewport (`scrollIntoView({ block: "nearest", inline:
"nearest" })` on the cell). Never scroll the dialog or the page; cancel that scroll's side effect by calling
it only on the grid container's child (the browser scrolls the nearest scrollable ancestor, which is the
grid viewport because `body` is `overflow-y-auto` only on the dialog content — confirm the page does not
move in the keyboard test, §7).

### 2.4.1 Disabled (in-use) swatch (amendment 1 — D2, D3, D8)

**When disabled.** `disabled = disabledColors.has(entry.bg.toLowerCase()) && entry.bg !== value`. The selected
swatch is never disabled (D3), and "No colour" is never disabled (§2.6 unchanged).

**Markup** (component `apps/web/components/ui/tag-color-picker.tsx:176-210`):

```jsx
<button
  type="button"
  role="radio"
  aria-checked={false}
  aria-label={entry.bg}
  aria-description={t("tags.color_in_use")}
  disabled
  tabIndex={-1}
  className="…disabled classes below…"
  style={{ backgroundColor: entry.bg, color: entry.fg }}
>
  <Slash className="size-3 max-sm:size-3.5 text-foreground" strokeWidth={2.5} aria-hidden />
</button>
```

- The native `disabled` attribute takes the cell out of the tab order and prevents click, Enter and Space
  activation; the JSX either omits `onClick` or guards it (`if (disabled) return;`), so `onChange` is never
  called. `tabIndex={-1}` is belt-and-braces for the roving model; `aria-checked` is always `false`;
  `aria-label` stays the literal lower-case hex (Contract → "Web picker"); the in-use reason is announced
  from `aria-description` (§5).
- **Resting treatment — exact classes:**

```
relative flex aspect-square w-full items-center justify-center rounded-md border-0 p-0
cursor-not-allowed ring-1 ring-inset ring-muted-foreground
[background-image:linear-gradient(hsl(var(--popover)/0.5),hsl(var(--popover)/0.5))]
```

  plus the unchanged inline `style={{ backgroundColor: entry.bg, color: entry.fg }}`.
  - The 50% `--popover` overlay is the opacity/desaturation token: the swatch keeps its hue (so the grid's
    hue → lightness reading survives) but is half-veiled toward the dialog surface (`bg-popover`,
    `dialog.tsx:100`). It is a `background-image` gradient rather than `opacity-50` because `opacity` would
    also fade the inset ring and the glyph, which must keep their exact token colours; a CSS `filter`
    (e.g. `saturate(0.5)`) would shift `--muted-foreground`/`--foreground` by an engine-dependent amount. The
    gradient reads the theme variable, so the same class is correct in light and dark with no `dark:` variant.
  - `ring-1 ring-inset ring-muted-foreground` is the non-text boundary indicator (WCAG 1.4.11): `--muted-foreground`
    against the dialog surface `--popover` is **6.91:1** light and **7.61:1** dark (§4.5). The faded fill is
    not relied on for contrast — pale swatches stay near the surface luminance (measured 1.14:1–3.16:1 light
    and 1.13:1–4.36:1 dark across the 593 entries).
  - The centred `Slash` glyph (`lucide-react`, already imported at `:6`, same size as the `Check` glyph) in
    `--foreground` is the non-colour cue, drawn above the veil: its contrast against the veiled fill is
    **≥ 6.34:1** light and **≥ 3.80:1** dark across all 593 entries (§4.5). It is `aria-hidden` — the
    `disabled` attribute plus `aria-description` carry the state for assistive tech.
  - **No hover response:** no `transition-[filter]`, no `hover:brightness-95`, no `dark:hover:brightness-110`
    (an inert cell must not react to hover); `cursor-not-allowed` on desktop pointer instead.
  - **No focus ring:** `disabled` controls cannot receive focus and the keyboard model skips them (§2.5); do
    not apply `focus-visible:ring-*`.
  - **No check glyph, no selected ring:** disabled implies `entry.bg !== value`, so `selected` is false and
    the selected branch is untouched.
  - **Cell kept in the grid:** the `<button>` stays in the same grid cell with the same `aspect-square w-full`
    box, so the 593-cell arithmetic in §2.2 (20 columns of 22px at 1280, 8 columns of 30px at 390) and every
    swatch's index are unchanged; positions do not move when the used-colours set resolves or changes.

### 2.5 Keyboard model (acceptance row 17; amendment 1 — D7)

Roving tabindex over the whole radiogroup, in visual index order:

```
index −1 = "No colour" (only when includeNoColor; skipped when absent)
index  0..592 = TAG_PALETTE[0..592]
```

- Group: `role="radiogroup" aria-label={t("tags.color")}` on the content wrapper (the "No colour" row and
  the grid scroll viewport are inside the one group).
- Each swatch: `<button type="button" role="radio" aria-checked={selected} aria-label={entry.bg}>` with
  `tabIndex={focusedIndex === i ? 0 : -1}`. "No colour" is the same pattern with its text as accessible name
  (`aria-label` not needed; visible text "No colour"). Disabled swatches carry the `disabled` attribute and
  `tabIndex={-1}`, so they are out of the tab order and never receive focus.
- **Enabled test:** `enabled(i)` is true for `i === -1` when `includeNoColor`, and for `i` in `0..592` when
  the swatch at `i` is not disabled (`disabledColors.has(TAG_PALETTE[i].bg.toLowerCase()) &&
  TAG_PALETTE[i].bg !== value` is false).
- **Roving tab stop / Tab entry:** exactly one cell carries `tabIndex={0}` and it is always enabled — the
  selected swatch if enabled (it always is: selection is never disabled, D3), else the first enabled swatch
  in group order (`minIndex` → `maxIndex`, which is "No colour" at −1 in the edit dialog), else "No colour"
  when present (D7). Tab enters the group on that cell; a second Tab leaves the grid to the dialog footer.
  This supersedes the earlier "selected swatch, or index 0 if none" (index 0 may now be disabled).
- **Arrows (Left/Right step ±1; Up/Down step ±C) skip disabled runs:** compute the raw target from the
  focused index, then clamp it into `[minIndex, maxIndex]` (so ArrowUp from the first row clamps to −1
  "No colour" when present, and ArrowDown from the last row clamps to 592 — both as today). If the clamped
  target is disabled, keep stepping in the direction of travel (Left/Right ±1, Up/Down ±C) while the index
  stays inside `[minIndex, maxIndex]` and the cell is disabled, and focus the first enabled cell found. If
  the walk leaves the range, or the clamped boundary cell is itself disabled, **focus stays where it is** —
  arrows never wrap from one edge of the group to the other, and focus never lands on a disabled swatch.
  The column count `C` is read on keydown from the rendered grid
  (`getComputedStyle(gridEl).gridTemplateColumns.split(" ").length`, 20 at 1280 and 8 at 390). Arrows still
  **move focus only** — they do not change the selection; the focused cell scrolls into view
  (`block: "nearest"`).
- **Home / End:** focus the first / last **enabled** swatch: Home scans from `minIndex` upward (so "No colour"
  at −1 when `includeNoColor`, else the first enabled palette swatch), End scans from `maxIndex` downward
  and stops at `minIndex`; if no cell is enabled, focus stays.
- **Enter / Space / click** call `onChange` with the focused cell's value (`entry.bg`, or `null` for "No
  colour"); focus stays on the cell. Disabled cells cannot be activated (native `disabled` + no handler).
- **All-disabled create-dialog case (palette exhausted — all 593 colours in use):** the create dialog always
  has a palette-hex `value` (`suggestTagColor` returns the hashed index's colour when every entry is taken,
  D4), and the picker never disables the selected swatch (D3), so that suggestion stays enabled, is the
  roving tab stop, and is the only enabled palette cell; arrows, Home and End find no other enabled cell and
  leave focus on it, and the dialog can still be submitted with that colour (D4 exhaustion). The defensive
  case that is unreachable from either dialog — `disabledColors` covers all 593 entries, `value` is
  `null`/unknown, `includeNoColor={false}` — must still render the 593-cell grid without throwing: no cell
  holds `tabIndex={0}`, arrows/Home/End do nothing, and nothing is activatable (acceptance 6).
- The selected state is announced through `role="radio" aria-checked="true"` and the cell's `aria-label`
  (`#rrggbb`), satisfying "announced with its hex `aria-label`"; disabled swatches also expose
  `aria-description` (§5). No extra live region.

### 2.6 "No colour" (edit dialog only)

- Placement: **above the grid, pinned outside the scroll viewport**, as the first cell of the radiogroup —
  it must never be scrolled away, and putting it inside the 593-cell grid would shift the arithmetic in §2.2.
  Never rendered in the create dialog (the server always assigns a suggestion; D2/D6).
- Markup: `inline-flex h-9 max-sm:h-11 items-center gap-2 rounded-md border border-border bg-background px-2
  text-sm text-foreground` + `role="radio"` + the same selected/focus ring recipe as a swatch
  (`ring-2 ring-foreground ring-offset-2 ring-offset-popover` when `value === null`, focus ring
  `focus-visible:ring-[3px] focus-visible:ring-foreground`).
- Preview tile: `relative flex size-[22px] max-sm:size-[30px] items-center justify-center rounded-sm border
  border-border bg-secondary` containing `<Slash className="size-3.5 text-muted-foreground" aria-hidden />`.
  It echoes the neutral chip look today so "No colour" reads as "back to the neutral pill".
- Label: `t("tags.no_color")` → **"No colour"** (§5). Row margin below: `mb-3` before the grid.

---

## 3. Surface treatments (D4)

Two states per surface, plus the two special cases (count badge, selected pill). **Neutral (`color == null`,
`undefined`, or not a palette hex) must render today's classes byte-for-byte** (acceptance rows 10, 11, 16:
"No colour" returns the tag to today's neutral style everywhere). For a coloured tag the colour is carried by
`style={tagColorStyle(color)}` (`{backgroundColor, color}`) on the chip element; no Tailwind class may encode
the hex.

Common coloured-chip hover and focus rule (applies to every interactive coloured chip: `TagPill` link,
`MultiTagSelector` unselected button, `TagList` link, `TagsEditor` remove button, picker swatches):

- Hover changes **brightness**, never the background: `hover:brightness-95 dark:hover:brightness-110` with
  `transition-[filter]` (an inline `backgroundColor` wins over Tailwind's `hover:bg-*`, so a hover class that
  swaps the background would silently do nothing; brightness is theme-correct: slight darken in light, slight
  lighten in dark).
- Keyboard focus uses `--foreground` as the ring colour, never `--ring` (§2.4 contrast numbers), with an
  offset in the surface the chip sits on so the ring is separated from its own fill:
  `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2`.

### 3.1 `TagPill` — tags page pill (and anywhere else `TagPill` renders)

File: `apps/web/components/dashboard/tags/TagPill.tsx:87-97`. Data: add `color?: string | null`; passed from
`ZGetTagResponse.color` by `AllTagsView.tsx`.

**Neutral — unchanged byte-for-byte** (link at `:88`, count badge at `:95`):

```
link:  inline-flex items-center gap-2 rounded-full border border-border bg-secondary/60 py-1 pl-3 pr-1
       text-sm font-medium text-foreground transition-colors hover:border-foreground/15 hover:bg-secondary
       dark:border-white/[0.06] dark:bg-white/[0.04] dark:hover:border-white/[0.12] dark:hover:bg-white/[0.08]
badge: min-w-6 rounded-full bg-background px-1.5 py-0.5 text-center text-xs tabular-nums
       text-muted-foreground transition-colors group-hover:text-foreground dark:bg-white/[0.06]
```

**Coloured** (`color != null`):

- Link classes: `inline-flex items-center gap-2 rounded-full border border-transparent py-1 pl-3 pr-1 text-sm
  font-medium transition-[filter] hover:brightness-95 dark:hover:brightness-110 focus-visible:outline-none
  focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2
  focus-visible:ring-offset-background` + inline `style={tagColorStyle(color)}`.
- Geometry (`py-1 pl-3 pr-1`, gap 8px, text-sm font-medium, full radius) is identical to neutral, so pills
  in a row keep one baseline and height whether coloured or not. `border-transparent` keeps the 1px border
  box the neutral pill has (no 1px layout shift between neutral and coloured pills in the same row).
- Count badge: keep its geometry (`min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs tabular-nums`),
  **invert the pair**: inline `style={{ backgroundColor: fg, color: bg }}` — the palette's own foreground as
  the badge fill and the palette background as the badge text. This replaces `bg-background
  text-muted-foreground dark:bg-white/[0.06]` and drops `group-hover:text-foreground`; the badge's contrast is
  then exactly the palette pair ratio (≥ 4.5:1, worst case 4.59:1), symmetric in both themes.
- Dismiss button at `:100-109` is unchanged.

### 3.2 `MultiTagSelector` — bulk-edit pill (`unselected` and `selected` over a colour)

File: `apps/web/components/dashboard/tags/MultiTagSelector.tsx:20-51`. Data: add `color?: string | null`.

**Unselected, neutral — unchanged byte-for-byte** (`:25`, badge `:36`).

**Unselected, coloured** (`color != null && !isSelected`):

- Button classes: `inline-flex items-center gap-2 rounded-full border border-transparent py-1 pl-3 pr-1 text-sm
  font-medium transition-[filter] hover:brightness-95 dark:hover:brightness-110 focus-visible:outline-none
  focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2
  focus-visible:ring-offset-background` + inline `style={tagColorStyle(color)}`.
- Count badge: same inversion as `TagPill` — geometry `min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs
  tabular-nums`, inline `{backgroundColor: fg, color: bg}`, no `bg-background`/`text-muted-foreground`/
  `dark:bg-white/[0.06]`/`group-hover:text-foreground`.
- Selection check bubble (`:41-50`, `-right-1.5 -top-1.5 size-4 …`) unchanged: in bulk-edit mode a tag is
  either still unselected (shows the coloured pill) or selected (next rule).

**Selected, coloured** (`isSelected && color != null`) — the selected state keeps today's primary tint and is
not painted with the tag colour (record D4/contract: "selected keeps its primary tint"), but the colour stays
visible so bulk validation is still possible:

- Button classes: **today's selected classes unchanged** — `inline-flex items-center gap-2 rounded-full border
  py-1 pl-3 pr-1 text-sm font-medium transition-colors border-primary/40 bg-primary/10 text-foreground
  dark:border-primary/50 dark:bg-primary/15`. No inline style on the button.
- Add a leading colour dot as the first child, before the name:
  `<span aria-hidden className="size-2.5 shrink-0 rounded-full ring-1 ring-inset ring-black/10
  dark:ring-white/15" style={{ backgroundColor: bg }} />`. It is decorative (`aria-hidden`) — the tag name
  already identifies the tag. Dot fill is the tag's palette `bg`; ring is a soft edge so pale swatches do not
  vanish on the light `primary/10` tint and dark swatches do not vanish on the dark `primary/15` tint.
  The `gap-2` on the button already spaces it; the pill grows by 10px + 8px gap only in selected mode.
- Count badge and check bubble stay exactly as today's selected branch (`:34-35`, `:45`).
- Uncoloured tags in selected mode are unchanged (no dot).

### 3.3 `TagList` — bookmark card chip, list and grid layouts

File: `apps/web/components/dashboard/bookmarks/TagList.tsx:36-63`; `CARD_TAG_CLASS` in
`icons.tsx:14-15`. Both the owner link (`:36-52`) and the non-owner span (`:54-62`) render the chip; both are
fed by the same `bookmark.tags[]` payload whose `color` the bookmark join selects (`models/bookmarks.ts:683`).
List card (`BookmarkLayoutAdaptingCard.tsx:616,624`) and grid card (`:760`) use this one component — no second
renderer. Compact rows are a separate card (`t_2eaa744a`) and out of scope; when they show tags they will call
`TagList` and inherit this.

**Neutral — unchanged byte-for-byte** (owner):

```
badgeVariants({ variant: "secondary" })   // inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80
CARD_TAG_CLASS                            // text-nowrap text-[13px] font-normal leading-4 text-foreground/70
hover:bg-accent hover:text-foreground
relative max-sm:after:…                   // the 44px phone tap area, unchanged
```

Non-owner span: `badgeVariants({ variant: "secondary" })` + `CARD_TAG_CLASS`, unchanged.

**Coloured**:

- Owner link: `cn(badgeVariants({ variant: "secondary" }), "text-nowrap font-normal leading-4
  transition-[filter] hover:brightness-95 dark:hover:brightness-110 focus-visible:outline-none
  focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2
  focus-visible:ring-offset-card", "relative max-sm:after:…")` + inline `style={tagColorStyle(t.color)}`.
  `CARD_TAG_CLASS` is **not** applied as a class in this branch because its `text-foreground/70` would be
  overridden by the inline `color` anyway; its geometry (`text-nowrap text-[13px] font-normal leading-4`) is
  preserved verbatim above so the chip measures identically to a neutral one. `hover:bg-accent
  hover:text-foreground` is dropped (inline fill wins; brightness is the hover signal). The badge's
  `border-transparent` and its `px-2.5 py-0.5` geometry are kept: the chip keeps the same height and radius.
- Non-owner span: `badgeVariants({ variant: "secondary" })` with the same `text-nowrap text-[13px]
  font-normal leading-4` geometry + inline `style={tagColorStyle(t.color)}`; no hover, same focus ring class.
- The phone tap-area pseudo-element and the row fade (`CARD_TAG_ROW_CLASS`, `BookmarkLayoutAdaptingCard.tsx:77`)
  are untouched; the fade uses `from-card`, so a coloured chip still slides under the card-coloured gradient.
- Foreground contrast: the paired `fg` is set by inline `color` over the inline `backgroundColor`, so the chip
  text is the palette pair ratio (≥ 4.5:1) in both themes, not `foreground/70` on `secondary`
  (neutral measured 7.48:1 light / 8.27:1 dark, §4).

### 3.4 `TagsEditor` — dialog tag chips (human and AI)

File: `apps/web/components/dashboard/bookmarks/TagsEditor.tsx`. The **field variant** chip call
(`:561-570`, `chipClassName` at `:564-567`, `removeClassName` at `:569`) changes; `renderChip` itself is
`:360-390` (chip `<div>` at `:365`, `Sparkles` at `:367-376`, remove button at `:377-389`). The **inline
(preview) variant** call at `:472-483` is a preview surface and stays neutral (`bg-accent`), per record
non-goals ("preview and
watermark surfaces reuse `TagList`/`TagPill` when they show tags"); AI chips there are already `bg-accent`,
so no `bg-purple-500` remains anywhere in the file either way.

Field variant chip (`chipClassName` at `:564-567`):

| Tag state | Today (field variant) | Spec |
|---|---|---|
| Human, neutral | `bg-accent` on the shared geometry | unchanged byte-for-byte |
| AI, neutral | `bg-purple-500 text-white` | **`bg-accent`** (drop `bg-purple-500 text-white`; text inherits `text-foreground` from the dialog) + `Sparkles` stays |
| Human, coloured | n/a | geometry + inline `style={tagColorStyle(t.color)}`; no `bg-accent` |
| AI, coloured | n/a | geometry + inline `style={tagColorStyle(t.color)}`; no `bg-purple-500`/`text-white`; `Sparkles` stays |
| Optimistic temp human chip (`:254-269`) | `bg-accent` (no server row) | geometry + inline `tagColorStyle(suggestTagColor(name, usedColors))` when the used set is loaded, else `tagColorStyle(suggestTagColor(name))` (contract → "Web dialogs"; D9; amendment 1) — the shared suggestion so the chip does not flash neutral before the server row arrives, and it skips colours in use when it can |

- Shared geometry (unchanged): `flex min-h-8 rounded pl-2 pr-1 max-sm:min-h-11
  [@media(pointer:coarse)]:min-h-11`; the trigger wrapper supplies `gap-2 text-sm` (`:555-556`). Text is
  `min-w-0 truncate`; it inherits the chip's colour (paired `fg` when coloured, `currentColor` otherwise).
- `Sparkles` (`:367-376`, `size-4 shrink-0`) keeps no explicit colour class in the field variant so it
  inherits `currentColor`; on a coloured chip it is drawn in the palette's paired `fg` (≥ 4.5:1 against the
  chip) and remains the AI marker (D5). It is never hidden or replaced by a colour cue.
- Remove `X` button (`removeClassName` at `:569`) keeps `flex size-6 shrink-0 items-center justify-center
  rounded opacity-70 outline-none hover:opacity-100 max-sm:size-11 [@media(pointer:coarse)]:size-11` and its
  `focus-visible` ring; for coloured chips its focus ring must be readable on the chip fill, so pass
  `focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-0` instead of
  `ring-[3px] ring-ring/50` when the chip is coloured (`fg` on `bg` ≥ 4.5:1). The button is `aria-label`led
  `t("tags.remove_named", { name })` already.
- Neutral chip contrast unchanged: light `#020817` on `#f1f5f9` 18.25:1, muted-fg on accent 6.28:1; dark
  `#f5f5f5` on `#1c1c1c` 15.60:1, muted-fg on accent 7.19:1. Removing the purple removes the only chip whose
  text colour was not theme-token driven; `Sparkles` + the chip's presence in the AI option group remain the
  AI indicator (acceptance row 13).

### 3.5 `TagHeader` — tag page icon block

File: `apps/web/components/dashboard/tags/TagHeader.tsx:35-37`. Data: `initialData.color` /
`useQuery` `tag.color` already arrive via `ZGetTagResponse`.

**Neutral — unchanged byte-for-byte:**

```
flex size-16 shrink-0 items-center justify-center rounded-2xl bg-muted text-muted-foreground
<Hash className="size-8" />
```

**Coloured:**

- Block classes: `flex size-16 shrink-0 items-center justify-center rounded-2xl ring-1 ring-inset
  ring-black/10 dark:ring-white/15` + inline `style={tagColorStyle(tag.color)}`.
- `Hash` stays `size-8` and has no colour class, so it inherits the inline `fg`: the glyph is drawn in the
  palette's paired text colour, ≥ 4.5:1 against the block (worst case 4.59:1) in both themes.
- The inset `ring-1` is a decorative edge only (10% black light / 15% white dark) so near-white and
  near-black swatches keep a visible boundary on the page background; it is not relied upon for contrast —
  the glyph carries the meaning. Geometry (64×64, radius 16px, `shrink-0`) is identical to neutral, so the
  header's baseline does not move between a coloured and an uncoloured tag.

### 3.6 Summary: where colour is applied

| Surface | Element receiving `style={tagColorStyle(color)}` | Applied when | Untouched when neutral |
|---|---|---|---|
| `TagPill` | `<Link>` `:87` + count `<span>` (inverted pair) | `color != null` | today's classes byte-for-byte |
| `MultiTagSelector` | unselected `<button>` `:20` + count `<span>`; selected shows dot only | `color != null` | today's classes, selected branch, check bubble |
| `TagList` | owner `<Link>` `:36` / non-owner `<span>` `:54` | `t.color != null` | today's classes byte-for-byte |
| `TagsEditor` field chip | chip `<div>` inside `renderChip` `:394` for both `attachedBy` branches + optimistic temp chip | `t.color != null` | `bg-accent` (human and AI) |
| `TagHeader` | icon `<span>` `:35` | `tag.color != null` | `bg-muted text-muted-foreground` |

---

## 4. Contrast measurements

### 4.1 Coloured chips (the rule the palette guarantees)

Every coloured chip draws `fg` on `bg` from the same `TAG_PALETTE` entry (via `tagColorStyle`), so by D3 each
pair is **≥ 4.5:1** against the paired foreground, worst case **4.59:1** across all 593 entries. This covers:
`TagPill` name on fill; `TagPill`/`MultiTagSelector` count badge (the pair inverted: `fg` on `bg` — contrast is
symmetric, same ratio); `TagList` chip name; `TagsEditor` chip name, `Sparkles` and the remove `X`
(all `currentColor`/paired `fg`) and its focus ring; `TagHeader` `Hash` glyph; picker swatch `Check` glyph.
The picker swatch itself is a graphic; its boundary on the popover is defined by the grid spacing and the
selected/focus rings (below), not by the swatch colour.

### 4.2 Non-text indicators (WCAG 1.4.11, ≥ 3:1)

| Indicator | Pair | Light | Dark |
|---|---|---:|---:|
| Selected ring / focus ring (`--foreground`) on popover | `#020817` on `#ffffff` / `#f5f5f5` on `#161616` | **19.99:1** | **16.62:1** |
| Selected ring / focus ring (`--foreground`) on card (TagList) | `#020817` on `#ffffff` / `#f5f5f5` on `#121212` | **19.99:1** | **17.17:1** |
| Selected ring / focus ring (`--foreground`) on background (TagPill, MultiTagSelector) | `#020817` on `#ffffff` / `#f5f5f5` on `#030303` | **19.99:1** | **18.88:1** |
| Remove-`X` focus ring on coloured chip (`fg` on `bg`) | palette pair | ≥ **4.5:1** | ≥ **4.5:1** |
| Disabled swatch boundary ring (`--muted-foreground`) on popover (§2.4.1) | `#4c5b70` on `#ffffff` / `#a8a8a8` on `#161616` | **6.91:1** | **7.61:1** |
| Disabled swatch `Slash` glyph (`--foreground`) on veiled fill, worst swatch (§4.5) | `#020817` on `#828cd4` / `#f5f5f5` on `#528954` | **6.34:1** | **3.80:1** |
| *(rejected)* `--ring` on popover | `#94a3b8` on `#ffffff` | 2.56:1 ✗ | 3.79:1 |

This is why every coloured focus ring is `ring-foreground`: the theme's `--ring` token fails 3:1 in light mode
(2.56:1), so reusing `ring-ring/50` on chips or swatches would leave the focus ring invisible in light mode.

### 4.3 Neutral chips — today's measured pairs (unchanged, recorded so no regression)

| Surface / state | Light | Dark |
|---|---:|---:|
| `TagPill` neutral: fg on `secondary/60` over card | **18.94:1** | **15.72:1** (fg on white/4 over card) |
| `TagPill` neutral count badge: muted-fg on background | **6.87:1** | **6.14:1** (muted-fg on white/6 over pill) |
| `MultiTagSelector` unselected neutral | same as `TagPill` | same as `TagPill` |
| `MultiTagSelector` selected neutral: fg on `primary/10` over popover | **16.28:1** | **14.49:1** (`primary/15` over popover) |
| `MultiTagSelector` selected badge: fg on `primary/15` over pill | **12.00:1** | **11.10:1** (`primary/25`) |
| `TagList` neutral: foreground/70 on secondary | **7.48:1** (`#4a4f5b` on `#f1f5f9`) | **8.27:1** (`#b3b3b3` on `#1b1b1b`) |
| `TagList` neutral hover: fg on accent | **18.25:1** | **15.60:1** |
| `TagsEditor` neutral chip: fg on accent | **18.25:1** | **15.60:1** |
| `TagsEditor` neutral chip muted text (tooltip/placeholder): muted-fg on accent | **6.28:1** | **7.19:1** |
| `TagHeader` neutral block: muted-fg on muted | **6.28:1** | **7.38:1** |

All neutral numbers are recomputed from `tooling/tailwind/globals.css` HSL tokens converted to sRGB, with
alpha composited over the surface the token sits on (`secondary/60` over card for `TagPill`;
`primary/10` over popover, then `primary/15` over that for the selected badge; white/4 and white/6 over card
for the dark `TagPill`). They confirm the neutral fallback meets 4.5:1 in both themes before any colour is
applied — the reason "No colour" must restore these exact classes (acceptance row 16).

### 4.4 Focus ring visibility, both themes (acceptance row 17)

- Picker swatch focus ring: `#020817` 3px outside the swatch on `#ffffff` popover (19.99:1) in light;
  `#f5f5f5` on `#161616` (16.62:1) in dark. Never clipped: the grid scroll wrapper has 4px padding (`p-1`).
- "No colour" focus ring: same ring token on the same popover surface.
- Chip focus rings: `ring-foreground` with `ring-offset-2` in the surface colour (background for tags page
  pills, card for bookmark chips, offset-0 on the coloured chip's own remove button). All ≥ 16:1.

### 4.5 Disabled swatch contrast (amendment 1)

Method: sRGB relative luminance per WCAG 2.x with the hex tokens from `tooling/tailwind/globals.css`
(`--popover` `#ffffff` light / `#161616` dark; `--muted-foreground` `#4c5b70` / `#a8a8a8`; `--foreground`
`#020817` / `#f5f5f5`). The veiled fill of §2.4.1 is `0.5 × palette bg + 0.5 × --popover` per channel; the
ranges and worst cases below are measured over all 593 `TAG_PALETTE` entries.

| Indicator | Pair | Light | Dark |
|---|---|---:|---:|
| Disabled swatch boundary (inset `ring-1 ring-muted-foreground`) | `--muted-foreground` on `--popover` | **6.91:1** | **7.61:1** |
| Disabled swatch `Slash` glyph | `--foreground` on veiled fill, worst entry | **6.34:1** (`#0519a8` → fill `#828cd4`) | **3.80:1** (`#8dfc92` → fill `#528954`) |
| Veiled fill vs dialog surface (not relied on) | range over 593 entries | 1.14:1 – 3.16:1 | 1.13:1 – 4.36:1 |

Both relied-on indicators clear the 3:1 non-text minimum (WCAG 1.4.11) in light and dark: the ring draws the
tile boundary against the dialog surface, and the glyph supplies a shape cue so unavailability is not
conveyed by colour alone; it also stays ≥ 3:1 against the veiled fill (it is decorative, `aria-hidden`, and
the `disabled` attribute + `aria-description` carry the state for assistive tech). The numbers in §4.1–§4.4
are unchanged by this amendment (no token, ring or chip class moves).

---

## 5. Copy (English only, `en/translation.json`; other locales untouched)

Add under the existing `tags` namespace (`apps/web/lib/i18n/locales/en/translation.json:1290-1325`). British
spelling ("Colour"), matching existing `highlights.color` = "Colour" (`:171`).

| Key | English value | Where used |
|---|---|---|
| `tags.tag_color` | **Tag colour** | Visible `<FormLabel htmlFor>` above the picker in both the create and the edit dialog (id wired to the "No colour" button when present, else the grid wrapper via `aria-labelledby`) |
| `tags.color` | **Colour** | `aria-label` of the picker's `role="radiogroup"` wrapper |
| `tags.no_color` | **No colour** | Edit-dialog clear option (visible text, doubles as its accessible name) |
| `tags.edit_tag` | **Edit tag** | Title of the renamed edit dialog (replaces `tags.rename_tag` "Rename tag" in `RenameTagModal.tsx:85`; keep `tags.rename_tag` in the file — other locales and possible callers) |
| `tags.color_in_use` | **Colour already in use** | `aria-description` of a disabled (in-use) swatch in the picker (§2.4.1); never visible text, so no layout or copy change on screen — amendment 1; add to `apps/web/lib/i18n/locales/en/translation.json` only |

Swatch accessible names are the literal lower-case hex (`#rrggbb`), not translated (acceptance row 17:
"announced with its hex `aria-label`"). For a disabled swatch the name stays the hex (Contract → "Web
picker") and `aria-description` supplies the reason: a screen reader announces it as a disabled/unavailable radio
button named `#rrggbb` with description "Colour already in use". No name suffix and no visible tooltip are
added (the contract keeps `aria-label` as the hex). No new copy for "Suggested": the suggestion is simply the
pre-selected swatch (the owner asked for a suggestion, not a label).

Existing labels reused unchanged: create dialog title `tags.create_tag` = "New tag", description
`tags.create_tag_description`, field label `tags.tag_name` = "Tag name", buttons `actions.cancel` = "Cancel",
`actions.create` = "Create", `actions.save` = "Save". The tag-page menu item that opens the edit dialog
(`TagOptions.tsx:65-70`) changes its text from `actions.rename` ("Rename") to `actions.edit` ("Edit") and
keeps the `Pencil` icon; the menu's ordering and `openAfterMenuCloses` focus handoff are unchanged.

---

## 6. Dialogs

Both dialogs use `<DialogContent size="lg">` (640px cap; `dialog.tsx:104`), the same `p-6` shell, and
`<DialogBody>` around the fields with `<form className="contents">` so the header and footer stay pinned
(`dialog.tsx:147`). Fields, top to bottom: header → name `FormItem` → colour `FormItem` → `DialogFooter`.
The colour `FormItem` is not a form field of `react-hook-form`: colour lives in local state next to the form
so the same picker state serves both dialogs; the `FormLabel` is still rendered for the visual label and
`aria-labelledby` wiring.

**Used colours (amendment 1 — D3, D4, D5, D6).** Both dialogs read the used set through
`useTagUsedColors({ enabled: open })` from `packages/shared-react/hooks/tags.ts` (contract → "Web dialogs";
`staleTime: 0`, `enabled` true only while the dialog is open, so each open sees colours created since the last
one). While the query is loading or after it errors, `usedColors` is the **empty set** everywhere (fail-open,
D6): the picker disables nothing and `suggestTagColor` behaves as the one-argument call. Callers never pass
`disabledColors` from anything other than that set plus the per-dialog exclusion below.

### 6.1 Create dialog (`CreateTagModal.tsx:98-140`)

State: `color: string` (a hex; never `null` — no "No colour" in create) and `picked: boolean`.

- **Suggestion (D4):** while `picked === false`, `color = suggestTagColor(nameValue ?? "", usedColors)` — the
  suggestion starts at the name's FNV-1a index and probes forward past every used colour, so the pre-selected
  swatch is always a free colour when one exists. With an empty name it is computed from `""` (deterministic,
  same rule as the server for the empty string — the server will normalise the real name on submit; the
  pre-selection is only a preview). Because it is derived from `nameValue` and `usedColors`, it re-resolves
  once the used set arrives if the user has not picked yet; a pick (`picked === true`) sticks and is never
  overwritten (contract: "a pick sticks"). If all 593 colours are in use, `suggestTagColor` returns the hashed
  colour unchanged (D4 exhaustion); that colour is in `usedColors`, but the picker never disables the selected
  swatch (D3), so it renders enabled and selected (see §2.5 all-disabled case).
- **Open:** `picked = false` and `color` follows the suggestion above. The picker is rendered with
  `value={color}`, `includeNoColor={false}`, `disabledColors={usedColors}`; its pre-selected swatch scrolls
  into view (§2.4).
- **Typing a name** (name field changes): while `picked === false`, `color` is recomputed as
  `suggestTagColor(values.name ?? "", usedColors)` on every change, so the selected swatch moves with the
  name and skips used colours. Once `picked === true`, the name no longer moves the selection.
- **Picking a swatch** (click or Enter/Space on the picker): `color = hex; picked = true`. Disabled (in-use)
  swatches cannot be picked (§2.4.1); the pre-selected suggestion is never disabled.
- **Submit:** `createTag({ name, color })`. Cancel / Escape / overlay close: reset `picked = false`,
  `color` cleared, form reset; creates nothing (`CreateTagModal.tsx:85-90` behaviour kept).
- **Reset after success:** same as today (close, toast, `form.reset()`), plus `picked = false` so the next
  open starts from the fresh suggestion.
- Layout: the name field (`py-4` wrapper at `:111`) is followed by the colour label (`mb-2`) + picker; the
  dialog body scrolls only if the viewport is shorter than the dialog (~610px tall with the bounded grid).
- Acceptance row 15 is met by the three state transitions above; verify by typing "alpha" (selection jumps to
  `suggestTagColor("alpha", usedColors)`), typing again (selection moves), clicking a swatch, typing again
  (selection stays on the clicked swatch), submit. Amendment 1 adds: with another tag holding
  `suggestTagColor("alpha")`, typing "alpha" pre-selects the next free entry instead and that swatch is the
  one saved.

### 6.2 Edit dialog (`RenameTagModal.tsx:77-119` → tag edit dialog)

Props gain `color: string | null` (`tag` becomes `{ id, name, color }`, supplied by `TagOptions` from
`ZGetTagResponse` / `ZTagBasic`).

State: `color: string | null` seeded from `tag.color ?? null`.

- **Open / reset:** `useEffect` resets `{ name: tag.name }` and `color = tag.color ?? null` (same trigger as
  `:51-55`), so opening from the menu always shows the stored colour; a tag with `NULL` shows "No colour"
  selected.
- **Picker:** `value={color}`, `includeNoColor={true}`, `disabledColors = usedColors` minus the tag's own
  stored colour — built from the `tag` prop, not the live `color` state:
  `new Set([...usedColors].filter((c) => c !== tag.color?.toLowerCase()))` — so the tag's own colour stays
  enabled and selectable for the **whole dialog session** even after the user switches to another swatch and
  can switch back (D3). "No colour" is always enabled (never in the set, not a palette entry). The picker's
  own guard (`entry.bg !== value`) also keeps the currently selected swatch enabled. `onChange={() => setColor(v)}`
  — `v` is the hex or `null` for "No colour". The selected swatch (or "No colour") scrolls into view on open.
  While the used-colours query is loading or failed, `disabledColors` is empty (fail-open, D6).
- **Title:** `t("tags.edit_tag")` = "Edit tag".
- **Submit:** `updateTag({ tagId: tag.id, name: values.name, color })` — always sends `color` explicitly:
  a hex, or `null` when "No colour" is selected (contract: `null` clears to neutral; omitting would leave
  the stored colour untouched, which would make "No colour" a no-op). Name-only edits now still send the
  unchanged stored colour, which is the NOP the server defines for an equal value.
- **Cancel / Escape / overlay close:** reset form and `color` to the stored values; nothing saved.
- Acceptance row 16: open → current colour selected; pick another → Save → chip updates everywhere; reopen →
  open menu → pick "No colour" → Save → tag renders neutral (today's classes) on tags page, bookmark cards
  and tag header.
- Amendment 1: opening on a coloured tag shows that swatch enabled and selected even though the tag's colour
  is in `usedColors`; a colour held by another tag is disabled; switching to another swatch and back to the
  tag's own colour works; "No colour" clears to `NULL` as before.

---

## 7. Screenshots and manual checks (acceptance rows 11–17, 19)

Capture **before/after × light/dark × desktop 1280×800 / phone 390×844**, using the dev environment's seeded
data (`dev-env` skill), not hand-made data. Before = `f33a2a23` (all tags neutral); after = branch build with
a seed state of: one tag coloured via the edit dialog, one tag cleared with "No colour", one AI-attached tag,
one human tag, each attached to at least one bookmark.

| # | Frame | Viewport | State to reach | What to confirm |
|---|---|---|---|---|
| S1 | Tags page | 1280, 390 | one coloured tag, one `NULL` tag, bulk edit off, then on (selected state) | coloured pill = stored `bg` + paired `fg` + inverted count badge; `NULL` pill identical to "before"; selected coloured pill keeps primary tint + leading colour dot; rings visible in light and dark |
| S2 | Bookmark card — list layout | 1280, 390 | card with coloured + neutral + AI tags | chips show stored colours; neutral chip unchanged; phone row fade still overlays chips with `from-card`; 44px tap area intact |
| S3 | Bookmark card — grid layout | 1280, 390 | same card in grid | same chips, no overflow; grid chip colour matches list |
| S4 | Create dialog | 1280, 390, both themes | fresh open, then typed name, then picked swatch | picker with suggested swatch selected and scrolled into view; selection moves on typing; sticks after a click; grid tracks 20×22 (1280) / 8×30 (390); selected ring + check; focus-visible ring shown in a dedicated focused frame |
| S5 | Edit dialog | 1280, 390, both themes | opened from tag menu on coloured tag; then "No colour" selected | stored swatch selected on open; "No colour" pinned above the grid; selected "No colour" shows its ring; "No colour" absent from create dialog |
| S6 | Dialog tag editor (`TagsEditor`) | 1280, 390 | bookmark edit dialog with human + AI tags, one neutral AI tag for the D5 check | both branches show stored colour; `Sparkles` visible on AI chips in paired `fg`; grep the DOM/screenshot for `bg-purple-500` → absent |
| S7 | Tag page header | 1280, 390, both themes | coloured tag page and a `NULL` tag page | 64px block = stored `bg`, `Hash` glyph in paired `fg`, soft inset ring; neutral page identical to before |
| S8 | Create dialog — in-use swatch | 1280, 390, both themes | user has tag `books` = `#a6b86e`, then open create dialog and type `ai` | `#a6b86e` shows the disabled treatment (50% popover veil, muted inset ring, `Slash`, no hover change, not focusable); suggestion is the next free entry `TAG_PALETTE[212].bg` selected; grid still 20×22 (1280) / 8×30 (390); creating saves the free colour |
| S9 | Edit dialog — own colour vs in-use colour | 1280, 390, both themes | open the edit dialog on `books` (`#a6b86e`) while another tag holds a different colour | own `#a6b86e` enabled and selected, second tag's colour disabled; pick another swatch, then return to own colour (still enabled); "No colour" enabled and clears to `NULL` |

Automated/measurement checks to run alongside the screenshots:
- `document.querySelectorAll('[role="radio"]').length` in the edit dialog = 594 (593 + "No colour"), create
  dialog = 593 — unchanged by disabled swatches, which stay in the DOM and in the grid.
- `document.querySelectorAll('[role="radio"][disabled]').length` equals the number of `usedColors` entries that
  exist in `TAG_PALETTE`, minus the selected swatch when it is in that set (create: the suggestion is free
  except at palette exhaustion; edit: the tag's own colour is excluded); every disabled swatch carries
  `aria-checked="false"`, `aria-label="#rrggbb"`, `aria-description="Colour already in use"` and `tabIndex="-1"`,
  and has computed `background-image` containing `linear-gradient` and `cursor: not-allowed`.
- Grid width equals its scroll container's content width at both viewports (592 at 1280, 310 at 390) and
  `getComputedStyle(grid).gridTemplateColumns` has 20 / 8 tracks of 22px / 30px — also with disabled swatches
  present (positions do not move).
- Keyboard path: open create dialog → Tab to picker (lands on selected swatch) → arrows move focus only →
  Enter selects → `aria-checked="true"` and accessible name = hex; repeat in both themes with screenshots of
  the focused ring. With an in-use swatch present: Tab never lands on it; arrows step across it to the next
  enabled cell and stay put when none lies that direction; Home/End land on the first/last enabled swatch.
- For each rendered coloured chip, read `getComputedStyle(el).backgroundColor` / `.color`, look up the
  palette entry, and re-check WCAG ≥ 4.5:1.

---

## 8. Deliberate decisions and trade-offs

| # | Decision | Why / alternative rejected |
|---|---|---|
| 1 | 593 swatches in one continuous index-ordered grid, bounded scroll viewport, no virtualisation, no hue headers | The palette module exposes only the ordered array (D3/D9); deriving hue boundaries in the picker would be a second source of truth. Rendering all 593 buttons is cheap and keeps roving focus, `aria-checked` and scroll-to-selected simple. |
| 2 | Desktop 22px tiles / 20 columns; phone 30px tiles / 8 columns; fluid `auto-fill` between | Exact sums at the two required widths (592, 310) with zero slack; fluid in between so no viewport overflows. |
| 3 | Phone swatches are 30px, below the 44px touch guideline | 593 targets cannot all meet 44px in a 310px dialog without 3× the height and huge scrolling; the bounded grid, 10px gaps (40px pitch) and the keyboard model are the mitigation. Desktop pointer targets are 22px with 8px gaps (30px pitch), standard for a swatch palette. |
| 4 | Selected cue = ring **plus** `Check` glyph in paired `fg` | Check glyph contrast is the palette pair (≥ 4.5:1) on every swatch; the ring alone would rely on foreground-vs-swatch contrast, which can be low on dark swatches in light mode. |
| 5 | All coloured focus rings use `--foreground`, not `--ring` | `--ring` on popover is 2.56:1 light (fails 3:1); `--foreground` is 16.6–19.99:1 in both themes. Neutral surfaces keep today's `ring-ring/50` byte-for-byte. |
| 6 | Coloured hover = brightness filter, not a background swap | Inline `backgroundColor` beats `hover:bg-*`; brightness is theme-aware and keeps the stored colour recognisable. |
| 7 | Count badges on coloured pills invert the palette pair (`fg` fill, `bg` text) | Guarantees the badge's own ≥ 4.5:1 contrast on every swatch without a per-swatch badge token; keeps the badge's geometry and `tabular-nums`. |
| 8 | Selected `MultiTagSelector` keeps the primary tint and adds a 10px colour dot | Record D4/contract says selected keeps its primary tint; the dot keeps the stored colour visible during bulk selection without repainting the selection state. |
| 9 | AI chips with `NULL` colour become `bg-accent`, not `bg-purple-500` | Acceptance row 13 forbids `bg-purple-500`; `Sparkles` remains the AI marker (D5), including for old rows whose colour is `NULL` (row 2 migration). |
| 10 | Preview inline variant of `TagsEditor` stays neutral | Record D4 lists five surfaces; the inline variant is a preview surface and the non-goals say preview reuses `TagList`/`TagPill` when it shows tags. No `bg-purple-500` exists there today. |
| 11 | "No colour" is pinned above the grid, not a 594th cell | Keeps the 593-swatch arithmetic and keeps the clear option always reachable without scrolling; it is still part of the radiogroup (roving index −1). |
| 12 | Edit dialog title becomes "Edit tag" and the menu item "Edit" | The dialog now changes colour as well as name; keeping "Rename tag"/"Rename" would mislabel the control. Uses existing `actions.edit`; adds `tags.edit_tag`. |
| 13 | Create dialog pre-selection is computed locally with the shared `suggestTagColor` (even for an empty name) and sent on submit | Record D2/D6: the same pure function drives server default and client preview, so preview and persisted colour agree for the typed name; "sticks" flag prevents the suggestion from fighting an explicit pick. |
| 14 | TagList coloured chip does not apply `CARD_TAG_CLASS` and swaps `hover:bg-accent` for brightness | The inline `color` overrides `text-foreground/70` anyway; keeping the geometry tokens verbatim keeps chip height/line-height identical. Dropping the hover classes avoids dead classes that the inline style would defeat. |
| 15 | Dialog size `lg` (640px) with bounded grid rather than a taller scrollable `sm` dialog | At 480px the inner box is 432px: 20 columns would not fit at 22px (20×22+19×8 = 592 > 432) and 16 columns would shrink tiles to ~15px; 640px gives full-size tiles and an exact 20-column desktop grid. |
| 16 | `tags.color` / `tags.tag_color` / `tags.no_color` / `tags.edit_tag` English strings; other locales untouched | Contract (Copy): English is the source of truth, other locales follow separately. |
| 17 | Disabled swatch = 50% `--popover` gradient veil over its inline palette `bg`, inset `ring-1 ring-muted-foreground`, centred `Slash` in `--foreground`, `cursor-not-allowed` | `opacity-50` would fade the ring and glyph along with the fill; a CSS `filter` would shift token colours engine-dependently; the gradient reads the theme variable so one recipe serves light and dark. The ring is the 1.4.11 boundary (6.91:1 light / 7.61:1 dark) and the glyph the non-colour cue (worst case 6.34:1 light / 3.80:1 dark). |
| 18 | Disabled swatch keeps its grid cell and inline `bg`; no check glyph, no selected ring, no hover brightness, no focus ring | D2/D7: positions must not move (593-cell arithmetic §2.2) and the hue → lightness reading survives; hover/focus affordances on an inert cell would read as interactive; a disabled swatch is never selected (D3). |
| 19 | Keyboard: arrows/Home/End scan to the next enabled swatch, never wrap past the group ends; the single `tabIndex={0}` cell is always enabled; Home may land on "No colour" | D7: roving focus must never park on an unusable cell; wrapping across grid edges is not expected in a 593-cell grid; "No colour" (index −1) counts as enabled, so it is a valid Home target and Tab fallback in the edit dialog. |
| 20 | In-use reason announced via `aria-description` (`tags.color_in_use` = "Colour already in use"); `aria-label` kept as the hex | Contract → "Web picker" keeps `aria-label={entry.bg}`; a name suffix would break the hex accessible name acceptance row 17 checks; the native `disabled` control announces "unavailable" but not the reason; no visible tooltip or text is added (D2/D8 rejected a second surface). |
| 21 | "No colour" is never disabled and `NULL` may repeat | AC-E8: "`NULL` ('no colour') is not a colour and may repeat"; only palette colours can be in `disabledColors`. |

---

## 9. Handoff to the web card (`coder`)

Files and hooks this spec depends on (all owned by the web card, none edited here):

- `apps/web/lib/tagColor.ts`: `tagColorStyle(color)` → `{backgroundColor, color}` from `TAG_PALETTE`, or
  `undefined`. The surfaces must pass `style={tagColorStyle(color)}` **only when it is defined** so a neutral
  tag renders literally today's classes with no inline style.
- `apps/web/components/ui/tag-color-picker.tsx`: props and behaviour in §1 and §2; `disabledColors` (§1);
  disabled swatch state in §2.4.1; grid classes and rings in §2.1–§2.5; keyboard rules incl. disabled skipping
  in §2.5; "No colour" row in §2.6. (Amendment 1: `disabledColors` default empty set, `disabled` +
  `aria-description` + `tabIndex={-1}` + `Slash` glyph on disabled cells, roving tab stop always enabled.)
- `TagPill.tsx`, `MultiTagSelector.tsx`, `TagList.tsx`, `TagsEditor.tsx` (field variant + optimistic chip),
  `TagHeader.tsx`: §3 tables; thread `color` through props/payload (`ZGetTagResponse.color`, `ZBookmarkTag.color`)
  — neutral path byte-for-byte unchanged. `TagsEditor`'s optimistic chip uses `suggestTagColor(name, usedColors)`
  when the used set is loaded, else the one-arg call (contract → "Web dialogs"; D9).
- `CreateTagModal.tsx`, `RenameTagModal.tsx`, `TagOptions.tsx`: §6 behaviour and copy; `Actions.edit` label;
  `useTagUsedColors({ enabled: open })` from `packages/shared-react/hooks/tags.ts`; `disabledColors` wiring per
  §6.1/§6.2 (create = `usedColors`; edit = `usedColors` minus `tag.color?.toLowerCase()`); fail-open empty set.
- `packages/shared/utils/tagPalette.ts`: `suggestTagColor(name, taken?)` per amendment record D4 / contract
  (shared helper, not presentation; listed here only because §6.1 and `TagsEditor` call it).
- `apps/web/lib/i18n/locales/en/translation.json`: §5 keys only — including amendment 1's `tags.color_in_use`
  ("Colour already in use"); other locale files untouched.
- Verification: §7 frames S1–S9 before/after, light/dark, 1280 and 390; DOM checks; keyboard path.

Unresolved items: none. The palette's exact hue-band counts are not needed by this spec because the picker
lays out the ordered array; if the coder discovers the generated palette is not hue-ordered, stop and raise
it rather than sorting in the picker (the suggestion index is defined over `TAG_PALETTE` order).
