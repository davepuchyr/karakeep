# Compact view tag overflow: `+N` chip and hidden-tags pop-up — visual spec v1

Status: design artifact for review · Date: 2026-12-28
Governing contract: kanban record `t_7c9cfd7a` (D1–D6, contract, acceptance) + archived record `t_2eaa744a`
(its D1 renderer, D2 `showTags`, D3 placement, D5 gate and D6 interaction still stand; its D4 fade sentence is
superseded) + record `t_bb2e08f1` (dual-pane compact variant: the URL domain text and the date are hidden there
and the slot shows without the 832px gate — amends §1.1–§1.3, §4.5, §8.1 M14, §8.2 S10 and §10 of this
document).
Scope: the presentation of the compact row's tag overflow only — the `+N` chip and the hidden-tags pop-up. This
document writes **no code** and re-decides nothing in D1–D6: whole chips only, `+N` = hidden count, the pop-up
lists the hidden tags only, the 832px gate stays for single-pane rows (amended by `t_bb2e08f1` for dual-pane
compact rows, §1.4). Every class named below either exists in the tree at
`5b31f025` or is named here for the coder card `t_cfcc33ea` to create; colours are existing theme tokens only.

## 0. How to read this document

Each section gives **(a)** what is drawn, **(b)** the exact classes / tokens / numbers, **(c)** the source in the
tree, and **(d)** how to confirm it. Measurement basis (each fact verified in the tree at `5b31f025`):

| Fact | Value | Source |
|---|---|---|
| Chip box | `badgeVariants({ variant: "secondary" })` → `inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold` + `CARD_TAG_CLASS` → `text-nowrap text-[13px] font-normal leading-4 text-foreground/70`; neutral fill `bg-secondary`; `text-[13px]`/`font-normal` win over `text-xs`/`font-semibold` (tailwind-merge) | `apps/web/components/dashboard/bookmarks/TagList.tsx:11-107`, `icons.tsx:13-15`, `apps/web/components/ui/badge.tsx:6-26` |
| Chip height | border 1+1 + `py-0.5` 2+2 + `leading-4` 16 = **22px**; radius `rounded-full` → 11px on a 22px box; horizontal padding `px-2.5` = 10px each side; border transparent (1px each side) | same |
| Chip type | Inter (`next/font/google`, 400 default) at **13px / 16px**, normal weight, `letter-spacing: 0` | `apps/web/app/layout.tsx:18-21` |
| Compact row | root `min-h-10` = **40px**, `pl-3 pr-1` (12 + 4 = 16px), `gap-2` (8px), `relative isolate`, `[container-type:inline-size]`; `hover:bg-accent/50`; `group` | `BookmarkLayoutAdaptingCard.tsx:789-792` |
| Tags slot | `hidden min-w-0 shrink items-center gap-1 overflow-hidden whitespace-nowrap [mask-image:…] [@container_(min-width:52rem)]:flex` — after `<CompactRowActions>` (`:831`), before the domain footer (`:837`); `gap-1` = 4px; `52rem` = **832px** on the row's content box | `BookmarkLayoutAdaptingCard.tsx:832-836` |
| Row width (single pane) | viewport − sidebar (`w-60 xl:w-72`: 240 below 1280, 288 at ≥ 1280) − `main` `sm:me-2` 8 − `main` `sm:border` 2 − `container p-4` 32 | `Sidebar.tsx:41`, `DashboardShell.tsx:49`, `DashboardPanes.tsx:88` |
| Probe numbers (record `t_7c9cfd7a`) | fixed parts excluding title and domain = **344px** (incl. 16px padding; 328px without); title = row − 16 − 328 − domain; domain `example.com` = **98px**; single-pane row ≈ **952px** at 1280 | record `t_7c9cfd7a` → Premise corrections |
| Pop-up primitive | Radix `Popover` / `PopoverTrigger` / `PopoverContent`: portal, `z-50`, default `sideOffset` 4, `align` "center", `w-72 rounded-md border bg-popover p-4 text-popover-foreground shadow-md`, `outline-none`, `data-[state]` animate-in/out (`tailwindcss-animate`), `role="dialog"` | `packages/shared-react/components/ui/popover.tsx:1-30`, `tooling/tailwind/web.ts:3` |
| Card precedent | `NotePreview`: controlled `open`/`onOpenChange`, `PopoverContent className="w-96 max-w-[calc(100vw-2rem)]" align="start"`, `max-h-60 overflow-y-auto` | `apps/web/components/dashboard/bookmarks/NotePreview.tsx:30-65` |
| Tab stops today | title link / `KeyboardPreviewLink` + the options menu; tag chips `tabIndex={-1}`; the domain footer is `tabIndex={-1}` (`FooterLinkURL.tsx:33`), so not a tab stop | `BookmarkLayoutAdaptingCard.tsx:812-830`, `TagList.tsx:57,75` |
| i18n | `tags` namespace; `{{count}}` with `_one`/`_other` plural keys already in use | `apps/web/lib/i18n/locales/en/translation.json:1290-1325`, `:1301` |

Text widths in this document are Inter 400 advance widths measured from the font file (fontsource
`inter@latest latin-400-normal`, `unitsPerEm` 2048) summed at 13px, no kerning — the same family and weight
`next/font` renders. Contrast is WCAG 2.x relative luminance over the HSL tokens in
`tooling/tailwind/globals.css:6-70`, alpha composited in sRGB. Values that overlap `tag-colors.md §4` agree
within ±0.05 (compositing rounding); the numbers here are recomputed for the pairs this spec uses.

### 0.1 Acceptance traceability

| Acceptance row (card `t_a439f07b`) | Where answered |
|---|---|
| 1 — file covers chip, pop-up, states, copy, light/dark, measurement table | §1–§8 |
| 2 — `+N` chip: 22px, neutral, `+3`/`+12` widths, hover, focus ring, `+{{count}}` | §2 |
| 3 — pop-up geometry, anchor, clearance arithmetic, scrolling | §3, §4 |
| 4 — interaction timing and keyboard reachability | §5 |
| 5 — copy | §7 |
| 6 — light/dark tokens and contrast ≥ 4.5:1 | §6 |
| 7 — phone / narrow rows: slot never renders below 832px | §1.3, §4.5 |
| 8 — no code, no other file | whole document (spec only) |

---

## 1. What renders in the slot

### 1.1 Ordering

The row's tags slot renders, left to right: the visible prefix chips (whole chips, `TagList` on the trimmed
bookmark) and then, only when `N = bookmark.tags.length − shown.length ≥ 1`, the `+N` button. One
`flex items-center gap-1` (4px) line, same as today. No fade mask, no half chip: the wrapper loses
`[mask-image:…]` (D1) and nothing is clipped mid-chip because the fit rule (D4) never places a chip that does
not fit. The slot is still hidden below the 832px content-box gate in single-pane rows; dual-pane compact rows
show it at every width (§1.4).

### 1.2 The `+N` chip is the last flex item

- `shrink-0` so the count chip itself can never be squeezed or truncated.
- It has no `::after` tap-target expansion: the `max-sm:after:*` 44px hack on `TagList` chips is viewport-keyed
  and does not apply here; in single-pane rows the slot only exists at ≥ 832px of row content box, and
  dual-pane compact rows are desktop-only too (dual mode needs ≥ 1280).
- It is the row's only new tab stop. In DOM order the slot sits after `<CompactRowActions>` (`:831`) and before
  the domain footer (`:837`), so the row's tab order becomes: title link → `+N` → options menu. (The domain
  footer's `FooterLinkURL` is `tabIndex={-1}`, `FooterLinkURL.tsx:33`, so it is not a tab stop.) The visible
  tag chips stay `tabIndex={-1}`.

### 1.3 Gate (single-pane rows)

In single-pane rows the slot renders only when the row's **content box** is ≥ 52rem = **832px**. Row content box =
row width − 16 (`pl-3` 12 + `pr-1` 4). Below 1280 (`xl`) the sidebar is `w-60` = **240px**, not 288, so the
content box there is `viewport − 240 − 8 − 2 − 32 − 16 = viewport − 298`; the gate is reached at viewport
**1130**. At and above 1280 the sidebar is `xl:w-72` = 288px and the content box is `viewport − 346`:

| Single-pane viewport | Row width | Row content box | Slot renders? |
|---:|---:|---:|---|
| 1280 | 950 | 934 | yes (934 ≥ 832) |
| 1440 | 1110 | 1094 | yes |
| 1178 | 896 | 880 | yes, above the gate |
| **1130** (threshold) | 1130 − 282 = 848 | 832 | yes, exactly at the gate |
| 1129 | 847 | 831 | **no** — one px below |
| 390 (phone) | below gate | < 832 | **no** — no tags, no `+N`, no pop-up |
| 1280 dual pane (compact) | 294 | 276 | single-pane gate: **no**; dual-pane compact: yes (§1.4) |
| 1440 dual pane (compact) | 374 | 356 | single-pane gate: **no**; dual-pane compact: yes (§1.4) |
| 1920 dual pane (compact) | 614 | 596 | single-pane gate: **no**; dual-pane compact: yes (§1.4) |
| 2560 dual pane (compact) | 934 | 916 | yes (916 ≥ 832) — the slot already renders today |

So there is **no phone design**: at 390 the slot does not render at all and the `+N` chip and its pop-up
never exist in the DOM (D5 of `t_2eaa744a`, acceptance 7). The dual-pane row widths are measured in the running
app at `73978dd1` (`t_bb2e08f1` premise table): 294 / 374 / 614 / 934 at 1280 / 1440 / 1920 / 2560; the earlier
probe's 303 / 383 omitted the row's 1px border and the scrollbar gutter.

### 1.4 Dual-pane compact variant (record `t_bb2e08f1`)

In the dual-pane layout (`useDualLayout()` true, compact layout) the row keeps the same chips, `+N` chip and
pop-up, and changes what sits beside them (D1–D6 of `t_bb2e08f1`):

- **The 832px gate does not apply.** The slot wrapper is `flex` at every dual-pane width: `CompactView` reads
  `useDualLayout()` and sets `data-dual-compact="true"` on the row root. The fit rule (D4) still decides how many
  chips fit; when not even the `+N` chip fits, the slot renders nothing (D4 of `t_bb2e08f1`).
- **The URL domain text is hidden, the link icon stays.** `FooterLinkURL`'s domain span is `sr-only`
  (`group-data-[dual-compact=true]:sr-only`): the footer becomes the 12px `ExternalLink` glyph link (tooltip
  `Open original`, accessible name still the domain text, `tabIndex={-1}`). Measured footer width 82.8px at
  1280 and 105.1px at 1440+ before, 12px after.
- **The date column is not rendered** (`w-[5.5rem]`, 88px) in dual-pane compact rows.
- **Everything else is unchanged**: favicon, privacy column, hover-actions slot (96px, in flow), toolbar, and
  the title (`flex-1 min-w-0`, which keeps the remainder and can be 0).

Available width for the slot after the change (fit rule of D4, title at 0; measured at `73978dd1`, 1512 / 1728
computed from the linear row width):

| Dual-pane viewport | Row | Content box | Available | 2-tag seed row [research, docs] renders |
|---:|---:|---:|---:|---|
| 1280 | 294 | 276 | 24 | nothing (row fits, title 24px) |
| 1440 | 374 | 356 | 104 | `+2` alone (42.53) |
| 1512 | 410 | 392 | 140 | both chips (135.97) |
| 1728 | 518 | 500 | 248 | both chips (135.97) |
| 1920 | 614 | 596 | 344 | both chips (135.97) |
| 2560 | 934 | 916 | 664 | both chips (135.97) |

The pop-up is portaled, so the pane's `overflow-hidden` does not clip it even in a 294px row.

---

## 2. The `+N` chip

### 2.1 Geometry and classes

The chip is a neutral tag chip with the text `+{N}`. Nothing else changes: same 22px box, same 11px pill
radius, same 13px/16px Inter 400, same 10px horizontal padding, same 1px transparent border, same 4px gap to
the previous chip.

```jsx
<PopoverTrigger asChild>
  <button
    type="button"
    aria-label={t("tags.more_tags", { count: N })}   // "3 more tags"
    draggable={false}
    className={cn(
      badgeVariants({ variant: "secondary" }),
      "text-nowrap text-[13px] font-normal leading-4 text-foreground/70",  // = CARD_TAG_CLASS
      "shrink-0 cursor-pointer",
      "hover:bg-accent hover:text-foreground",
      "data-[state=open]:bg-accent data-[state=open]:text-foreground",
      "focus-visible:border-transparent focus-visible:outline-none",
      "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground",
    )}
  >
    {`+${N}`}
  </button>
</PopoverTrigger>
```

Why each override:

- `badgeVariants({ variant: "secondary" })` brings `inline-flex items-center rounded-full border px-2.5
  py-0.5 text-xs font-semibold transition-colors` plus its own focus ring
  (`focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50`). The `CARD_TAG_CLASS`
  string (`text-nowrap text-[13px] font-normal leading-4 text-foreground/70`) is the same one `TagList`
  passes, so the box is identical to a neutral tag chip; `text-[13px]`/`font-normal` override `text-xs`/
  `font-semibold` through tailwind-merge. Using the constant itself is preferred to copying its text.
- `focus-visible:ring-inset` + `ring-2` + `ring-foreground` replaces the primitive's 3px `ring-ring/50`
  (see §6.4: `--ring` on white is 2.56:1 and fails 3:1). The inset ring draws **inside** the 22px pill, so it
  is never clipped by the slot's `overflow-hidden` and needs no extra gutter in the row (D4's arithmetic stays
  exact).
- `hover:bg-accent hover:text-foreground` is the neutral tag chip's own hover recipe (`TagList.tsx:67`);
  `data-[state=open]` repaints the same thing while the pop-up is open, so the trigger reads as engaged.
- No `active:` style, no scale, no shadow: the chip is a chip.

Exact visible text: **`+` immediately followed by the digits**, e.g. `+3`, `+12`, built in JSX as
``{`+${N}`}``. No ellipsis glyph (`…` / `...`), no space, no "+" icon, no badge/dot. Digits are the printed
count `N` (untranslated); the pluralised accessible name comes from §7.

### 2.2 Width: `+3` vs `+12`

Chip width = 10 (px-2.5) + 10 + 1 (border) + 1 + text advance width. Digits are proportional (Inter does not
use tabular figures here), so the box grows with the digit count, not with the digit value:

| Text | Advance width at 13px Inter 400 | Chip width (22 + text) | Rounded |
|---|---:|---:|---:|
| `+1` | 13.89px | 35.89px | 36px |
| `+2` | 16.53px | 38.53px | 39px |
| **`+3`** | **16.63px** | **38.63px** | **39px** |
| `+4` | 17.00px | 39.00px | 39px |
| `+9` | 16.66px | 38.66px | 39px |
| `+10` | 22.09px | 44.09px | 44px |
| **`+12`** | **21.82px** | **43.82px** | **44px** |
| `+99` | 24.72px | 46.72px | 47px |
| `+100` | 30.29px | 52.29px | 52px |

So `+3` is **38.63px** wide and `+12` is **43.82px** (the 1-digit → 2-digit step is ~5px); the fit rule
measures the actual button per count (D4), which is why the `+N` chip is measured rather than assumed.
`+N` is never rendered for `N = 0`. The chip grows only with the digit count (a three-digit `+100` is 52.29px),
and how large `N` can get is bounded by how many chips the row can hold, not by the chip's own width.

### 2.3 States

| State | Fill / text | Classes | Contrast (§6) |
|---|---|---|---|
| Resting | `bg-secondary` / `text-foreground/70` | variant + `CARD_TAG_CLASS` | 7.49:1 light · 8.31:1 dark |
| Hover | `bg-accent` / `text-foreground` | `hover:bg-accent hover:text-foreground` | 18.26:1 light · 15.63:1 dark |
| Open (`data-state=open`, `aria-expanded=true`) | `bg-accent` / `text-foreground` | `data-[state=open]:…` | 18.26:1 light · 15.63:1 dark |
| Focus-visible | 2px inset ring in `--foreground`, border stays transparent | `focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground` | 18.26:1 light · 15.80:1 dark (ring vs `--secondary`) |
| Disabled | never — the chip only exists when `N ≥ 1` | — | — |

Hover/open has no transition of its own beyond the variant's `transition-colors`; the fill swaps in place, no
size change, no movement of the row.

### 2.4 What the `+N` chip must not be

- **Never tag-coloured.** No `tagColorStyle`, no inline `style`, no coloured branch; the chip is always the
  neutral secondary recipe, whatever colours the hidden tags carry.
- **Never text-truncated.** `text-nowrap` + `shrink-0`; the fit rule hides whole chips instead.
- **Never an overlay.** It occupies its own 22px pill box in the flex line (≈39–44 × 22px) and extends no hit
  area beyond it. The row's title link, its `hover:bg-accent/50`, its drag and its hover actions stay exactly
  as they are — the trigger only reacts when the pointer is on it (§5.4).

---

## 3. Row arithmetic: the slot's budget

### 3.1 Widths at the two required viewports

| Term | 1280 | 1440 | Source |
|---|---:|---:|---|
| Sidebar (`xl:w-72`; `w-60` below 1280) | 288 | 288 | `Sidebar.tsx:41` |
| `main` end margin `sm:me-2` | 8 | 8 | `DashboardShell.tsx:49` |
| `main` border `sm:border` | 2 | 2 | `DashboardShell.tsx:49` |
| `container p-4` | 32 | 32 | `DashboardPanes.tsx:88` |
| **Row width** | **950** | **1110** | viewport − 288 − 8 − 2 − 32 |
| Row padding `pl-3 pr-1` | 16 | 16 | `:789` |
| **Row content box** | **934** | **1094** | row − 16 |
| Fixed children and gaps, no slot (probe) | 328 | 328 | record `t_7c9cfd7a` |
| Extra gap when the slot is the 8th child (`gap-2`) | 8 | 8 | `:792` |
| Domain `example.com` (probe) | 98 | 98 | record `t_7c9cfd7a` |
| **Slot budget** (title at zero) | **500** | **660** | 934 − 328 − 8 − 98 · 1094 − 328 − 8 − 98 |
| Title when no tag slot renders (probe formula) | 508 | 668 | row − 16 − 328 − 98 |

> **950 vs the probe's ≈952.** The record's probe figures were taken at row ≈ 952px, i.e. without `main`'s
> 1px `sm:border` on each side. The layout arithmetic in the tree gives **950px** (close enough that the
> record wrote "≈"). This spec uses the conservative 950 / 1110; the coder measures the real row
> (`ResizeObserver`, D4) and never hard-codes either number. The probe's **344px** fixed part is confirmed by
> the children at the pointer-fine desktop breakpoint: favicon 16 + `PrivacyColumn` 16 + `CompactRowActions`
> 96 (`w-24`) + date 88 (`w-[5.5rem]`) + toolbar 64 (star 32 + options 32, both `size-8`) = 280, plus 6 gaps
> of 8 (7 children without the slot) = 48, plus 16 padding = **344**. Adding the slot adds one child and one
> 8px gap → 352, which is the 344 + 8 above.
>
> A classic (non-overlay) vertical scrollbar on `main` steals ~15px from the row. Not a design number: the fit
> rule reads the measured width, so it re-fits either way. Dual-pane rows (303 / 383) are below the gate.

### 3.2 Worked fit example (D4) at 1280 and 1440

Nine tags in payload order with the measured chip widths of §2.2 (and Inter 400 13px for the names):
`design` 63.20 · `reading` 68.53 · `work` 52.46 · `javascript` 81.60 · `inspiration` 85.87 · `recipes`
67.45 · `photography` 100.61 · `web-design` 95.36 · `productivity` 95.14. D4: prefix of `k` fits when
`Σ widths + 4k + (4 + width("+" + (9 − k))) ≤ budget` (the `4 +` term only when `k < 9`).

| Budget | `k` | Chips + gaps | `+N` chip | Total | Verdict |
|---:|---:|---:|---:|---:|---|
| 500 (1280) | 6 | 419.11 + 24 = 443.11 | `+3` 38.63, gap 4 → 42.63 | **485.74** | fits (14.26 slack) |
| 500 (1280) | 7 | 519.72 + 28 = 547.72 | — | 547.72 | over |
| 660 (1440) | 7 | 519.72 + 28 = 547.72 | `+2` 38.53, gap 4 → 42.53 | **590.25** | fits (69.75 slack) |
| 660 (1440) | 8 | 615.08 + 32 = 647.08 | `+1` 35.89, gap 4 → 39.89 | 686.97 | over |

At 1280 the row shows 6 chips + `+3`; at 1440 the same bookmark shows 7 chips + `+2`. The title
(`flex-1 min-w-0`) keeps whatever the slot does not use, as D4 states. If all nine tags fit (small names,
wide row) the `+N` chip is not rendered at all.

---

## 4. The pop-up

### 4.1 Anchor and placement

Controlled Radix `Popover` (`open` / `onOpenChange`), trigger = the `+N` button, content = the hidden tags.

```jsx
<PopoverContent
  side="bottom"          // panel below the trigger
  align="end"            // panel's right edge on the trigger's right edge
  sideOffset={4}         // 4px below the trigger's border box (primitive default, passed explicitly)
  collisionPadding={8}   // keep 8px from the viewport edge; Radix flips to top / shifts when short of room
  className="w-72 p-4"   // 288px wide, 16px padding (the primitive's own values, passed explicitly)
  onPointerEnter={…} onPointerLeave={…} onKeyDown={…}
  onOpenAutoFocus={(e) => e.preventDefault()}   // never steal focus on open (§5.2)
  aria-label={t("tags.more_tags", { count: N })}
/>
```

| Property | Value | Why |
|---|---|---|
| `side` | `bottom` | Keeps the panel below the chip line; `top` is the collision fallback |
| `align` | `end` | The trigger is the right-most item of the chip line; `end` grows the 288px panel leftwards over the tags, so it never leaves the row to the right (at 1280 the panel spans x = 689…977 inside a row of 305…1255; at 1440 x = 849…1137 inside 305…1415) |
| `sideOffset` | **4px** | The gap between the trigger's bottom edge and the panel's top edge |
| `collisionPadding` | **8px** | Keeps the flipped/shifted panel 8px off the viewport edge |
| `avoidCollisions` | default `true` | Radix flips `bottom` → `top` when there is not enough room below, shifts horizontally to stay in the viewport |
| portal | the primitive's portal, `z-50` | Layers above the row; `modal={false}` (Radix default) keeps the page and the row interactive while open |

### 4.2 Vertical clearance — the row's visible chips stay uncovered

The row is 40px tall and the chips are 22px, vertically centred (`items-center`):

| Y (from row top) | Value | Derivation |
|---|---:|---|
| Chip top | 9 | (40 − 22) / 2 |
| Chip bottom | 31 | 9 + 22 |
| Panel top (side `bottom`, sideOffset 4) | **35** | 31 + 4 |
| Row bottom | 40 | `min-h-10` |
| Panel's overlap with the row | **5px** | 40 − 35, over the empty bottom strip only |
| Clearance to the chip band | **4px** | 35 − 31 |

So the panel's top edge starts 4px below the lowest pixel of every chip in the row, and the 5px of the row it
does overlap is the empty strip under the chip line (no chip, no text, no control). The row's visible chips
stay rendered and uncovered, at 1280 and 1440 alike — the arithmetic depends on the 40px row height and the
22px chip, not on the row's width. The same holds if Radix flips the panel to the top: panel bottom = chip top
− 4 = **5**, so it sits above the row and covers none of the chip band either.

The panel does overlap the row *below* (5px into its top, plus the panel's own height). That is inherent to a
floating panel and is not the row whose chips the owner asked to keep visible.

### 4.3 Panel box

| Property | Value | Class / token |
|---|---|---|
| Width | **288px** fixed | `w-72` (primitive default) |
| Padding | **16px** all sides → content box **256px** | `p-4` (primitive default) |
| Radius | **6px** | `rounded-md` (primitive default) |
| Border | 1px `hsl(var(--border))` → `#e2e8f0` light / `#1b1b1b` dark | `border` |
| Fill | `--popover` → `#ffffff` light / `#161616` dark | `bg-popover` |
| Text colour (inherited) | `--popover-foreground` → `#020817` / `#f5f5f5` | `text-popover-foreground` |
| Shadow | `shadow-md` | Tailwind default: `0 4px 6px -1px rgb(0 0 0 / .1), 0 2px 4px -2px rgb(0 0 0 / .1)` |
| Elevation | `z-50`, portaled | primitive |
| Motion | primitive's `data-[state=open]:animate-in fade-in-0 zoom-in-95 slide-in-from-top-2` / closed reverse | inherited, no new decision |

The panel carries **no heading, no label text, no close button, no separator**: it is the count chip's
content, nothing else. A fixed 288px is chosen over content-width so the panel does not resize or re-wrap per
hidden set (trade-off in §9 row 2). The panel has no text of its own, so its surface contrast is carried by the
chips inside (§6).

### 4.4 The chips inside

The content renders `<TagList bookmark={{ ...bookmark, tags: hidden }} />` (D3) — the same chips, stored
colours through `tagColorStyle`, owner links to `/dashboard/tags/<id>`, non-owner plain `<span>`s, in
`bookmark.tags` order. Only the containers are new; the nesting is:

```
PopoverContent            w-72 p-4                                  288px panel, 16px padding
└─ scroll box             -m-1 max-h-[170px] overflow-y-auto overscroll-contain p-1 [scrollbar-width:thin]
   └─ wrap container      flex flex-wrap items-center gap-1.5
      │                   [&_a:focus-visible]:!outline-none
      │                   [&_a:focus-visible]:!ring-2
      │                   [&_a:focus-visible]:!ring-foreground
      │                   [&_a:focus-visible]:!ring-offset-2
      │                   [&_a:focus-visible]:!ring-offset-popover
      └─ <TagList bookmark={{ ...bookmark, tags: hidden }} />
```

- `flex-wrap` + `gap-1.5` (6px): chips wrap onto as many rows as needed, each at its 22px height; the row's
  own `gap-1` (4px) is untouched — this is the pop-up's rhythm, a hair roomier than the row's so wrapped rows
  read as separate lines.
- The `[&_a:focus-visible]:!…` descendant overrides restyle **only the focused chip** inside the pop-up: the
  shared `TagList` renders every chip with `tabIndex={-1}` and its neutral branch has no ring of its own (the
  badge base ring is `ring-[3px] ring-ring/50`, which fails 3:1 in light — §6.4). `!` is required because the
  chip's own `focus-visible:` classes have the same specificity as a descendant rule. `ring-offset-popover`
  replaces the coloured chip's `ring-offset-card` on this surface (both are opaque; light `#ffffff` = `#ffffff`,
  dark `#161616` vs `#121212` — a 2px band that still reads as the panel surface).
- **No `TagList` change** (D5): the overrides come from the container's classes and the chips stay
  `tabIndex={-1}`; keyboard reachability is handled by the keydown model in §5.3.

**Scrolling when there are many hidden tags.** The chips sit in a scroll viewport inside the panel:

```
-m-1 max-h-[170px] overflow-y-auto overscroll-contain p-1 [scrollbar-width:thin]
```

- The `-m-1 p-1` (4px) gives the 2px ring + 2px offset exactly the room it needs, so a focused chip at any
  edge of the scroll box is never clipped, while the chips' content box still lines up with the panel's 16px
  padding (16 − 4 + 4 = 16).
- `max-h-[170px]` = 4px top padding + **6 chip rows** (6 × 22 + 5 × 6 = 162) + 4px bottom padding = **170**
  (the scroll box's border box); its `-m-1` pulls 4px off each vertical side of that box in the panel's flow,
  so it contributes 170 − 8 = 162px of panel height. 6 × 6 = 36 chips is more hidden tags than any realistic
  bookmark, and six rows already fill most of the 256px content box. More than 6 rows scroll vertically inside
  the panel; the panel itself never grows past 16 + (170 − 8) + 16 + 2 = **196px** tall.
- A one-row panel is 16 + (30 − 8) + 16 + 2 = **56px** tall (scroll box 4 + 22 + 4 = 30, less the 8px negative
  vertical margin); two rows are 22 + 6 + 22 = 50, so the scroll box is 4 + 50 + 4 = 58, less 8 = 50 →
  panel 16 + 50 + 16 + 2 = **84px**; six rows hit the cap at **196px** (2px border included).
- `overscroll-contain` keeps wheel/trackpad scroll inside the panel; the panel does not chain-scroll the page.
  With a classic scrollbar the 15px track is inside the scroll box (chips wrap one sooner); with overlay
  scrollbars nothing moves.

### 4.5 Pop-up at the required widths and on phone

| Surface | Row / pane content | Slot | Pop-up |
|---|---|---|---|
| 1280 single pane | 934px content box | shown; budget 500px | `end`-aligned at x = 977, spans 689…977, top = row top + 35 |
| 1440 single pane | 1094px content box | shown; budget 660px | `end`-aligned at x = 1137, spans 849…1137, top = row top + 35 |
| 1280 dual pane (compact) | 276px content box | shown (§1.4) | `end`-aligned to the chip; portaled, inside the viewport |
| 1440 dual pane (compact) | 356px content box | shown (§1.4) | same |
| 390 phone | far below 832 | **hidden** (gate) | never opens |

There is no phone pop-up design because the trigger does not exist there. Dual-pane compact rows do have the
pop-up (§1.4).

### 4.6 Accessibility of the content

- `role="dialog"` comes from Radix `PopoverContent`; `aria-label` reuses the plural string
  (`"3 more tags"`), so the region is announced. `aria-haspopup="dialog"`, `aria-expanded`, `aria-controls`
  and `data-state` are Radix's on the trigger — do not duplicate them by hand.
- `modal={false}`: the content is non-modal, the page and the row stay interactive, and the row's visible
  chips stay rendered and hoverable while the panel is open.
- The pop-up is not a modal dialog: no Radix focus trap, no `aria-modal`, no `inert` on the page. Tab travel
  inside it is the explicit keydown cycle of §5.3, and Esc is always the exit.

---

## 5. Interaction states and timings

### 5.1 State machine

States: `closed` · `open` (with `pointerInside` and `focusInside` flags). Timers: `openTimer` (hover intent),
`closeTimer` (leave grace). All timers are cleared on `close()` and on unmount.

| Trigger | Timing | Action |
|---|---|---|
| `pointerenter` on the `+N` button | 0ms | `pointerInside = true`; cancel `closeTimer` (re-entering from the content keeps the panel open); if closed, `openTimer = setTimeout(open, 150)` — hover intent, cancelled by `pointerleave` before it fires |
| `focus` on the `+N` button, **keyboard only** (`:focus-visible` matches) | 0ms | `focusInside = true`; `open()` immediately; opens even if the pointer never came near; cancels `openTimer` |
| `focus` on the `+N` button from a pointer click | 0ms | ignored — no `focusInside`, no `open()`; the click toggle owns open/close (§5.1 note below) |
| `pointerleave` on the `+N` button | 0ms → **200ms** | `pointerInside = false`; cancel `openTimer`; if open and not `focusInside`, `closeTimer = setTimeout(close, 200)` |
| `pointerenter` on the content | 0ms | `pointerInside = true`; cancel `closeTimer` (this is the grace: the pointer has 200ms to cross the 4px gap and the panel's top 5px) |
| `pointerleave` on the content | 0ms → **200ms** | `pointerInside = false`; if open and not `focusInside`, `closeTimer = setTimeout(close, 200)` |
| `Esc` (Radix `onEscapeKeyDown`) | 0ms | `close()`; focus returns to the trigger (§5.5) and must not re-open the panel on that programmatic focus |
| focus leaves trigger **and** content while `focusInside` (`focusin` outside both refs) | 0ms | `focusInside = false`; `close()` immediately — no grace; focus is not pulled back |
| click on the trigger (`onOpenChange`) | 0ms | Radix toggle: a click while closed opens it and cancels any pending `openTimer`; a click while open closes it (clears `pointerInside`/`focusInside` so the pointer resting on the closed chip does not immediately re-open it) |
| pointerdown outside / focus outside (Radix) | 0ms | `close()` via `onOpenChange(false)` |

Values: **open delay 150ms** (pointer only; keyboard focus opens at once) · **leave grace 200ms** · **close
on Esc 0ms** · **focus-out close 0ms**. The 200ms grace is roughly 12× the time the pointer needs to cross a
4px gap, and short enough that a casual pass over the chip does not leave a panel hanging.

**Why keyboard-only focus-open.** A mouse click fires `focus` before `click`; if `focus` opened the panel,
Radix's click toggle would immediately see `open === true` and close it again (and on Safari/macOS a button
does not take focus on click, so the same click would leave it open — opposite behaviour per browser). Gating
the `focus` handler on `button.matches(":focus-visible")` (true for Tab and AT activation, false for a pointer
click in Chromium/Firefox) removes the race. The resulting click behaviour:

- **Touch / pen / AT activation** — no `:focus-visible` focus-open happens before the click; the Radix click
  toggle opens the panel from closed and closes it from open. A button with `aria-expanded` stays operable
  by click and AT (the toggle is deliberately not suppressed).
- **Mouse click on a closed chip** — if the pointer has rested ≥ 150ms the hover timer has already opened the
  panel, so the click closes it; a click before 150ms fires opens it and the handler cancels the pending
  `openTimer`. After a click-close the pointer is still inside the trigger, so the panel stays closed until
  the pointer leaves and re-enters (or the chip gets keyboard focus).
- **Keyboard focus (Tab)** — `:focus-visible` matches, so `focusInside = true` and the panel opens at 0ms
  with no click involved; the panel then stays open while focus is inside the trigger or content and closes
  when focus leaves both (0ms). This also means a pointer click never leaves `focusInside` set, so the
  pointer-leave grace still closes a click-focused trigger once the pointer leaves.

### 5.2 Focus on open

`onOpenAutoFocus` is prevented for every open, pointer or keyboard. The panel never pulls focus by itself:
a hover-open leaves focus wherever it was (e.g. the title link), and a focus-open leaves the focus ring on the
`+N` chip until the user travels. Radix's default (focus the first focusable inside, or the content itself)
would move focus on hover and would also make the trigger's ring flash away.

### 5.3 Keyboard model while open

The chips stay `tabIndex={-1}` (D5: `TagList` untouched), so travel into and inside the panel is explicit:

1. **Reach the trigger:** Tab moves the row's normal tab order to the `+N` button; `focus` opens the panel
   (0ms) and the inset focus ring shows on the chip.
2. **Enter the panel:** `Tab` (no Shift) on the trigger while open → `preventDefault()`, focus the first chip
   link inside the content (`contentRef.current.querySelector("a")` … `focus()`). Focus lands on the first
   hidden tag with its focus ring (§4.4). `Shift+Tab` on the trigger while open → `close()` and let the browser
   move focus to the previous tab stop (focus leaves both → closed).
3. **Inside the panel:** the content's `onKeyDown` handles `Tab` / `Shift+Tab`: `preventDefault()`, move to
   the next / previous chip in DOM order, wrapping at the ends. Every chip is reachable, the order is
   `bookmark.tags` order, and the focus ring is the `!ring-2 !ring-foreground !ring-offset-popover` ring above.
   Chips remain links: `Enter` navigates to `/dashboard/tags/<id>` (owner) — the panel closes because the
   route changes.
4. **Esc** closes from anywhere and returns focus to the `+N` button (so the next Tab continues from the row).
5. **Focus leaving both** (click elsewhere, Shift+Tab past the trigger, programmatic blur) closes at 0ms.
6. **Non-owner rows:** `TagList` renders `<span>` chips, not links. There is nothing focusable inside; Tab on
   the trigger while open is not intercepted (no `a` element), focus moves on and the focus-out closes the
   panel. A read-only pop-up.

If the coder prefers a different mechanism (e.g. temporarily making the chips tab stops via DOM), the
requirement is what matters: while the pop-up is open, Tab from the `+N` chip enters the hidden chips in order,
each shows a visible focus ring, and Esc returns to the `+N` chip.

### 5.4 Nothing blocks the row when the trigger is not in use

- The trigger is a 39–44 × 22px button in the slot; it has no `::after` expansion, no absolute overlay, no
  wrapper with `pointer-events`.
- The row's title link, its `hover:bg-accent/50` (`group`), its drag source and its hover actions
  (`CompactRowActions`, `z-[60]` inside the row's `isolate` stacking context) are untouched; hovering the
  title or the empty part of the row never opens the panel, because the handlers are on the button only.
- While the panel is open (`modal={false}`) the page and row remain interactive: a click on the title,
  another row or the toolbar works normally and closes the panel through Radix's outside dismissal. The panel
  covers only the 5px strip under the chip line (§4.2), so the row's visible chips are still hit-testable and
  clickable with the panel open.
- The pointer handlers are on the trigger and the content only; moving the pointer over the row's other
  chips, the title or the domain does not keep the panel open (only trigger or content cancel the close
  timer).

### 5.5 Re-open guard

Closing via **Esc** programmatically focuses the `+N` button (Radix's `onCloseAutoFocus`); that focus event
must not re-open the panel. Set a `suppressFocusOpen` flag before focusing and clear it on the next tick (or in
the trigger's `onFocus` handler, consume-and-return).

Radix's `PopoverContent` always focuses the trigger on close unless the handler calls `preventDefault()`.
Pass an `onCloseAutoFocus` that calls `e.preventDefault()` in every case and focuses the trigger only when the
close came from Esc, so:

- **Esc** — focus returns to the `+N` button (the guard above keeps the panel closed).
- **Pointer leave / leave grace** — focus is not touched (a hover-open must not rip focus from the title link
  or from wherever the keyboard user is).
- **Focus-out close** — focus has already moved on; it is not pulled back.
- **Outside click** — focus stays on what was clicked.

After an Esc close with the pointer still resting on the chip, the panel stays closed until the pointer leaves
and re-enters the chip or the chip is focused again.

---

## 6. Light and dark

### 6.1 Tokens used (all existing; none added)

| Token | Light | Dark | Used by |
|---|---|---|---|
| `--secondary` | `#f1f5f9` | `#1b1b1b` | `+N` chip fill, row/pop-up neutral chip fill |
| `--foreground` | `#020817` | `#f5f5f5` | `+N` text at 70% resting; full strength on hover/open; inset focus ring; pop-up chip focus ring |
| `--accent` | `#f1f5f9` | `#1c1c1c` | `+N` hover/open fill |
| `--popover` | `#ffffff` | `#161616` | panel fill; ring offset colour on pop-up chips |
| `--popover-foreground` | `#020817` | `#f5f5f5` | panel text (inherited; only chips draw text) |
| `--border` | `#e2e8f0` | `#1b1b1b` | panel 1px border |
| `--ring` | `#94a3b8` | `#3268f1` | **not used** by this spec (fails 3:1 in light, §6.4) |
| `tagColorStyle(t.color)` | palette pair | same pair | pop-up chips with a stored colour (unchanged) |

No `dark:` variant anywhere in this spec: every class reads the theme variable, so both themes use the same
recipe.

### 6.2 Contrast measurements (WCAG 2.x, alpha composited)

| Surface / state | Pair | Light | Dark |
|---|---|---:|---:|
| `+N` resting | `--foreground` @ 70% on `--secondary` (`#4a4f5b` on `#f1f5f9` / `#b4b4b4` on `#1b1b1b`) | **7.49:1** | **8.31:1** |
| `+N` hover / open | `--foreground` on `--accent` | **18.26:1** | **15.63:1** |
| `+N` focus-visible ring (inset) | `--foreground` on `--secondary` | **18.26:1** | **15.80:1** |
| Pop-up chip (neutral) | `--foreground` @ 70% on `--secondary` (text sits on the chip, not the panel) | **7.49:1** | **8.31:1** |
| Pop-up chip (neutral) hover | `--foreground` on `--accent` | **18.26:1** | **15.63:1** |
| Pop-up chip (coloured) | palette `fg` on palette `bg` via `tagColorStyle` | ≥ 4.5:1 (worst 4.59:1) | ≥ 4.5:1 (worst 4.59:1) |
| Pop-up chip focus-visible ring | `--foreground` ring, 2px offset in `--popover` | **20.01:1** | **16.60:1** |
| Panel border on panel (decorative, not relied on) | `--border` on `--popover` | 1.23:1 | 1.05:1 |
| Neutral chip fill on the panel (decorative) | `--secondary` on `--popover` | 1.10:1 | 1.05:1 |
| *(rejected)* primitive ring | `--ring` on `--popover` | 2.56:1 ✗ | 3.78:1 |

Every text pair is ≥ 4.5:1 in both themes; every focus ring is ≥ 3:1 (in fact ≥ 15:1). `tag-colors.md §4.2`
lists the same token pairs with rounding differences ≤ 0.05 (`19.99` / `16.62` for `--foreground` on
`--popover`, `18.25` / `15.60` for `--foreground` on `--accent`, `7.48` / `8.27` for `--foreground` @ 70% on
`--secondary`) — same method, same conclusion.

### 6.3 Chip shapes on the panel

The neutral chip fill (`--secondary`) is faint against the panel (`--popover`): 1.10:1 light, 1.05:1 dark.
That is not a regression and not a new risk: in the compact row today the same neutral chip sits on `--panel`
(`#f1f5f9` light → 1.00:1, i.e. exactly the same colour; `#0a0a0a` dark → 1.15:1). The pop-up's neutral chips
are therefore at least as legible as the row's, and every chip is identified by its text (≥ 7.5:1) and, for
coloured tags, by the palette fill. No ring or border is added to chips (non-goal: same chips).

### 6.4 Why not the theme ring

`--ring` on `--popover` is 2.56:1 in light and 3.78:1 in dark; the primitive's `focus-visible:ring-[3px]
ring-ring/50` on neutral chips is worse still. Every focus ring in this spec is `--foreground`
(≥ 15:1 in both themes), matching `tag-colors.md §4.2`/§4.4. The `+N` chip's ring is inset so the slot's
`overflow-hidden` (which remains for safety on the slot wrapper) can never clip it; the chips inside the
pop-up use the 4px gutter of the scroll box for the same reason.

---

## 7. Copy (English only)

Add to `apps/web/lib/i18n/locales/en/translation.json` under the existing `tags` namespace (`:1290`); no other
locale is touched here (other locales follow through `fill-translations`).

| Key | English value | Where used |
|---|---|---|
| `tags.more_tags_one` | **`{{count}} more tag`** | Accessible name of the `+N` button when `N = 1`, and `aria-label` of the content (i18next resolves the plural from `count`) |
| `tags.more_tags_other` | **`{{count}} more tags`** | Same for `N ≥ 2` (e.g. `"3 more tags"`) |

Call site: `t("tags.more_tags", { count: N })` — with `count: 1` i18next picks `_one`, otherwise `_other`
(the same `_one`/`_other` convention as `tags.items_count` at `:1301`).

- **Visible text is not a key**: it is ``{`+${N}`}`` rendered in JSX — `+3`, `+12`, digits only. No ellipsis
  glyph, no space, no punctuation. The count is a bare numeral, which needs no translation, and D5 budgets
  exactly two new English keys.
- **Accessible name** = the plural string (`"3 more tags"`), set with `aria-label` on the button (D2/D6). The
  visible `+3` is shorthand; the name carries the meaning. (Label-in-Name: the name contains the visible count
  `3` and the word "tags"; it does not contain the `+` sign — per D2 the plural copy is the name.)
- **Panel name** = the same string via `aria-label` on the content (`role="dialog"` from Radix).
- No other new strings: no `"show more"`, no `"hidden tags"`, no close label.

---

## 8. Measurement and screenshots

Run with the dev environment's seeded data (`dev-env` skill), compact layout, `showTags` on, pointer-fine
desktop; both themes. "Check" is what the coder reads or measures.

### 8.1 Measurements

| # | What to measure | How | Expected |
|---|---|---|---|
| M1 | `+N` button box for `+3` and `+12` | `getBoundingClientRect()` | height **22px**; width **38.63px** / **43.82px** (±0.5 due to hinting); `border-radius` computed → 9999px pill; `font-size` 13px, `font-weight` computed `400`, `line-height` 16px, `padding` 2px 10px, border 1px transparent |
| M2 | `+N` text | `textContent` | exactly `+3` / `+12`; no `…`, no `...`, no space; no SVG/icon child |
| M3 | `+N` colours | computed `background-color` / `color` | resting `#f1f5f9` / `rgba(2, 8, 23, 0.7)` light → composited `#4a4f5b`; dark `#1b1b1b` / `rgba(245, 245, 245, 0.7)` → `#b4b4b4`; no inline `style` attribute |
| M4 | Row geometry | row box + slot | row height **40px**; row `scrollWidth ≤ clientWidth` (never widens); chips **22px**; slot gap **4px**; `mask-image` computed = `none` |
| M5 | Slot budget at 1280 / 1440 | measure row content box, slot left, right blocks | content box **934 / 1094**; available **500 / 660** (± a few px from the scrollbar); the worked example in §3.2 yields 6 + `+3` at 1280, 7 + `+2` at 1440 |
| M6 | Maximality | try the next hidden chip | prefix + `+N` ≤ available; adding the next chip would exceed it (D4 acceptance 4) |
| M7 | Panel box | `getBoundingClientRect()` + computed style | width **288px**, `padding` 16px, `border-radius` 6px, border 1px `#e2e8f0` / `#1b1b1b`, `box-shadow` = `shadow-md`, `z-index` 50, `role="dialog"`, `aria-label` = plural copy |
| M8 | Placement | panel rect vs trigger rect and row rect | `panel.top = trigger.bottom + 4` → 4px below the 31px chip band; `panel.right = trigger.right`; panel vertical overlap with the row = 5px; at 1280 panel spans ≈ 689…977, at 1440 ≈ 849…1137 (within ±1) |
| M9 | Chips uncovered | `document.elementFromPoint` at the centre of each visible chip in the open row | returns the chip link/span, **not** the panel; panel rect does not intersect any chip rect (chip band y 9…31 relative to row) |
| M10 | Wrapping / scroll | hidden set of ≥ 20 tags | chips wrap in the 256px content box with 6px gaps; scroll box border-box height ≤ **170px** (6 rows = 162 + 8 padding); panel height ≤ **196px** (16 + (170 − 8 from `-m-1`) + 16 + 2); one row 56px, two rows 84px; `overflow-y` is `auto` and content scrolls; focus ring on an edge chip is not clipped |
| M11 | Focus rings | keyboard focus on the `+N` and on a pop-up chip | `+N`: inset 2px `--foreground` ring, no ring pixels outside the 22px box; pop-up chip: 2px `--foreground` ring with 2px `--popover` offset, visible in light and dark |
| M12 | Tab order / travel | Tab through the row, then into the panel | title → `+N` → options (the domain footer is `tabIndex={-1}`, not a tab stop); keyboard focus on `+N` opens; Tab → first hidden chip; Tab cycles chips; Esc closes and focus is back on `+N`; Shift+Tab from `+N` closes and leaves the row; a mouse click on `+N` does not double-fire open→close |
| M13 | Timing | instrument the handlers (or watch the `data-state`) | pointer enter → open after ≈150ms (not before); pointer leave → close after ≈200ms; re-enter within 200ms keeps it open; focus → open at once; Esc/focus-out → closed immediately |
| M14 | Gate | resize across the 832px content-box threshold; 390 viewport; dual-pane compact at 1280 / 1440 | single-pane rows: below the gate no chips, no `+N`, no panel in the DOM; 390 same; dual-pane compact: slot shown at 1280 and 1440 (§1.4), nothing rendered at 1280 (24px available), `+N` alone at 1440; `showTags` off: same; untagged rows unchanged |
| M15 | Accessible name | accessibility tree / `aria-label` | button name `"3 more tags"` (`"1 more tag"` for one hidden tag), `aria-expanded` toggles, `aria-haspopup="dialog"`, `aria-controls` points at the content id |
| M16 | Chips in the panel | DOM + computed style | same `TagList` markup as the row (same classes, `tagColorStyle` inline style on coloured chips, `href="/dashboard/tags/<id>"`, `tabIndex="-1"`), `bookmark.tags` order, non-owner renders `<span>`s |

### 8.2 Screenshots

Light and dark for every frame; before = `5b31f025`, after = branch.

| # | Frame | Viewport | State | Confirm |
|---|---|---|---|---|
| S1 | Compact row, tags fit | 1280, 1440 | all tags fit | every chip whole, no fade, no `+N` |
| S2 | Compact row, tags overflow | 1280, 1440 | ≥ 9 tags, `+N` present | whole chips + `+N` at the right end; no half chip; row 40px; title truncated as before |
| S3 | `+N` hover | 1280 | pointer over `+N` | chip bg → accent, text full foreground; row hover unchanged |
| S4 | Pop-up open (hover) | 1280 | pointer on `+N` → into panel | hidden tags only, stored colours, wrapping; row's visible chips still visible above the panel; 4px gap under the chip band |
| S5 | Pop-up open (pointer in panel) | 1440 | pointer inside the panel | panel stays open; pointer travel works; no clipping of chips |
| S6 | Keyboard focus on `+N` | 1280 | Tab to the chip | inset focus ring visible in both themes |
| S7 | Keyboard focus on first hidden chip | 1280 | Tab from `+N` | focus ring on the chip inside the panel; chip is a link |
| S8 | Many hidden tags (scroll) | 1280 | ≥ 20 hidden tags | panel capped at 196px, six rows visible, scrollbar, chips wrap |
| S9 | Collision flip | 1280 | row near the viewport bottom | panel flips above the row; the row's chip band is still uncovered |
| S10 | No `+N` on gate surfaces | 390 phone; a single-pane window below 1130 | — | no tag slot, no `+N`, no panel |
| S11 | Coloured + neutral mix in the pop-up | 1280 | hidden set with stored colours + neutral tags | `tagColorStyle` fills; neutral chips as in the row |
| S12 | `showTags` off / untagged row | 1280 | — | unchanged from `5b31f025` |
| S13 | Dual-pane compact, tagged rows | 1280, 1440, 1920 dual pane | 2-tag and 3-tag seed rows | 12px icon-only footer link (no domain text), no date; 1440 `+2` / `docs` + `+2`, 1280 no slot chip (row fits), 1920 both chips; row 40px, no overflow |
| S14 | Dual-pane compact pop-up | 1440 dual pane | hover `+N` | hidden tags only; panel opens inside the viewport, portaled, not clipped by the pane; row chips uncovered |

---

## 9. Deliberate decisions and trade-offs

| # | Decision | Why / alternative rejected |
|---|---|---|
| 1 | `+N` chip = `badgeVariants({ variant: "secondary" })` + `CARD_TAG_CLASS` + neutral hover/open | D2; identical box to a tag chip, never tag-coloured; hover copies the neutral chip's recipe so the chip does not feel like a different control |
| 2 | Panel fixed at 288px (`w-72`) instead of content-width | Stable anchor and wrap arithmetic; a 1-tag hidden set leaves whitespace, but the panel never resizes or re-wraps as the hidden set changes, and 288 is the primitive's default (the only other pop-up in the app, `NotePreview`, uses `w-96` for a single note) |
| 3 | `side="bottom"`, `align="end"`, `sideOffset={4}` | Puts the panel 4px below the chip band (row's chips stay rendered and uncovered), right edge on the trigger so the panel grows leftwards inside the row; top is Radix's collision fallback and clears the chip band by the same 4px |
| 4 | 6px gap between pop-up chips (`gap-1.5`), 4px ring gutter | A hair roomier than the row's 4px so wrapped rows separate; the gutter is exactly the ring's reach |
| 5 | Max 6 chip rows (`max-h-[170px]`) with internal scroll | Bounded panel (≤ 196px, scroll box 170 with `-m-1` contributing 162) keeps the row and its neighbours readable; 6 rows ≈ 36 chips covers realistic bookmarks; the scroll area uses `overscroll-contain` |
| 6 | Inset focus ring on the `+N` chip | The slot keeps `overflow-hidden`; an outside ring would be clipped on the chip's right edge and would require extra gutter in D4's arithmetic. Inset is never clipped and still 18:1/16:1 against the chip |
| 7 | Focus rings use `--foreground`, not `--ring` | `--ring` on white is 2.56:1 (fails 3:1); `--foreground` is ≥ 15:1 in both themes (same ruling as `tag-colors.md`) |
| 8 | Focus stays on the trigger on open; Tab enters the panel via keydown; Tab cycles the chips | Hover-open must not pull focus; `TagList` keeps `tabIndex={-1}` (D5) and portals break natural Tab order, so the trigger and content own the Tab handoff; Esc returns to the trigger (WCAG 2.1.2 — the cycle always has an exit) |
| 9 | 150ms open delay, 200ms leave grace | Hover intent stops the panel flashing as the pointer crosses the tag line; 200ms is ample for the 4px gap and the panel's 5px overlap strip |
| 10 | Click on the trigger toggles via Radix | Keeps a button with `aria-expanded` operable by click/touch/AT; hover and focus still open on their own |
| 11 | Pop-up chip focus ring via `[&_a:focus-visible]:!…` on the container | D5 keeps `TagList` untouched and the chips `tabIndex={-1}`; the container's descendant overrides give the neutral chips a visible ring (the badge base ring fails 3:1) without editing the shared renderer |
| 12 | Neutral chips have no extra border on the popover | Non-goal (same chips); the fill-on-panel contrast (1.10 light / 1.05 dark) is no worse than the row's own neutral chips on `--panel` (1.00 light / 1.15 dark) |
| 13 | No panel heading, close button or label text | The count chip already names the relationship; a heading would add a string outside the two-key copy budget |

---

## 10. Handoff to the coder card (`t_cfcc33ea`)

What the implementation must carry from this spec (the behaviour itself is D1–D6, unchanged):

- **`CompactTagRow.tsx`** — the `+N` button: `PopoverTrigger asChild`, `<button type="button">` with the
  classes in §2.1, text `` `+${N}` ``, `aria-label` from `tags.more_tags`, `draggable={false}`; `shrink-0`.
- **Radix Popover** — controlled `open`/`onOpenChange`; `PopoverContent` props from §4.1 (`side="bottom"`,
  `align="end"`, `sideOffset={4}`, `collisionPadding={8}`, `className="w-72 p-4"`, `onOpenAutoFocus` prevented,
  `aria-label`); `modal` left `false`.
- **Content** — §4.4 wrapper (`flex flex-wrap items-center gap-1.5` + the `[&_a:focus-visible]:!…` ring
  overrides) around the scroll box (`-m-1 max-h-[170px] overflow-y-auto overscroll-contain p-1
  [scrollbar-width:thin]`) around `<TagList bookmark={{ ...bookmark, tags: hidden }} />`; `TagList` itself
  untouched.
- **Interaction** — the state machine and timings in §5.1, the focus model in §5.2–§5.3, the Esc re-open guard
  in §5.5, `onPointerEnter`/`onPointerLeave` on both the trigger and the content.
- **Copy** — `en/translation.json` under `tags`: `more_tags_one` = `{{count}} more tag`, `more_tags_other` =
  `{{count}} more tags` (§7); no other locale, no other key.
- **Verify** — §8.1 M1–M16 and §8.2 S1–S12, light and dark, 1280 and 1440 single pane, plus 390 phone and a
  single-pane window below 1130 for the gate (M14/S10), and 1280 / 1440 / 1920 dual pane for §1.4 (S13, S14).
  The dev-environment seed data, not hand-made data.
- **Dual-pane compact variant (record `t_bb2e08f1`, §1.4)** — `CompactView` reads `useDualLayout()`, sets
  `data-dual-compact="true"` on the row root, renders the slot wrapper without the 832px gate, and does not
  render the date column; `FooterLinkURL`'s domain span gets `group-data-[dual-compact=true]:sr-only`;
  `CompactTagRow` renders nothing when not even the `+N` chip fits. Verify M14 and S10, S13, S14 at 1280 / 1440
  / 1920 dual pane, light and dark.
- **Not in this spec** — the fit measurement loop (D4), the removal of the slot's mask (D1), the 832px gate
  (single-pane rows) and `showTags` (unchanged), and anything outside `CompactTagRow.tsx` + the `CompactView`
  slot + `FooterLinkURL.tsx` + the two keys.

Unresolved items: none.
