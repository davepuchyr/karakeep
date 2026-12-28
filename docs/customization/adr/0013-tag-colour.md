# ADR-0013 — a tag carries a background colour

Status: accepted · Date: 2026-12-28 · Amends: `requirements.md` Scope line ("No drizzle migration … no change
to the v1 REST API") and `adr/0007` AC-D5 → `requirements.md` §13 · Trigger: owner request, card `t_ef986066`
· Governing record: kanban card `t_ef986066` (premise table, D1–D9, contract, acceptance)

## Context

Owner request: *"Suggest a color on tag creation and display a color picker. Use a pallette that has hundreds
of colors that are discernable to the human eye."*

Verified against the tree (record `t_ef986066`):

| Fact | Evidence |
|---|---|
| No colour column | `packages/db/schema.ts:510-537` — `bookmarkTags {id, name, normalizedName, createdAt, userId}` |
| Tags are inserted in three places | `packages/trpc/models/tags.ts:64` (dialog / tRPC / REST / CLI / MCP), `packages/trpc/routers/bookmarks.ts:1383` (attach-by-name), `apps/workers/workers/inference/tagging.ts:465` (AI worker) |
| No colour in any tag payload | `packages/shared/types/tags.ts:18-41` (`zBookmarkTagSchema`, `zGetTagResponseSchema`, `zTagBasicSchema`) |
| Five web tag renderers, all neutral | `TagPill.tsx:88`, `MultiTagSelector.tsx:21-26`, `TagList.tsx:36-52` (list + grid cards), `TagsEditor.tsx:562-569` (AI chips hard-coded `bg-purple-500`), `TagHeader.tsx:35` |
| No picker, no palette | `apps/web/components/ui/` has no colour-picker component; Tailwind 3.4 (`apps/web/package.json:115`) colours are build-time classes, not runtime data |
| Palette probe | OKLCH grid → sRGB hex, greedy selection at minimum pairwise OKLab distance (72 hues × 12 lightness × 4 chroma, 3418 in-gamut candidates): ΔE 0.03 → **593 swatches**, min pairwise ΔE 0.0300, worst-case best-of-black/white WCAG contrast **4.59:1** |

The owner chose the generated OKLCH palette (593 swatches), a deterministic name-derived suggestion assigned
server-side at every insert, an editable colour after creation, and the tag colour winning over the purple AI
chip.

## Decision

The normative contract is the record `t_ef986066` (D1–D9, `## Contract (normative)`, `## Acceptance`). In
summary:

### D-1 — Storage
`bookmarkTags.color text` (nullable, `#rrggbb`); `NULL` = today's neutral look. One drizzle migration
(`0099_tag_color`), no backfill.

### D-2 — Palette
A committed constant in `packages/shared/utils/tagPalette.ts`: `TAG_PALETTE` of 593 `{bg, fg}` entries
(min pairwise OKLab ΔE ≥ 0.03; `fg` black or white at WCAG ≥ 4.5), plus `isTagColor` and
`suggestTagColor(name)` (FNV-1a over the normalised name → palette index). No runtime colour maths, no new
dependency.

### D-3 — Every insert gets the suggestion
`Tag.create`, attach-by-name and the AI worker all store `suggestTagColor(name)` when no colour is supplied,
so the two dialog-less creation paths are not colourless.

### D-4 — API compatibility
`color` is optional on create/update, optional-nullable in every tag response schema: old clients ignore it,
a new client treats a missing value as `NULL`, and a new client sending `color` to an old server has it
stripped (accepted: the colour is dropped until the server is upgraded).

### D-5 — Surfaces
The colour paints on every web surface that renders a tag chip (the five above). Mobile, extension, CLI and
MCP keep the neutral rendering. Compact bookmark rows (`t_2eaa744a`) reuse `TagList`.

### D-6 — Picker and editing
`CreateTagModal` shows the picker with the suggested swatch pre-selected; `RenameTagModal` becomes the tag
edit dialog (name + colour + "No colour" clearing to `NULL`).

### D-7 — Fork boundary
This is the fork's second change outside `apps/web` (after `adr/0011` D-4): one additive nullable column,
additive shared type fields, and the suggestion in the three insert sites. It stays minimal and
self-contained for upstream rebases.

## Consequences

- `requirements.md` §13 records the amendment; the Scope clause "No drizzle migration … no change to the v1
  REST API" is superseded only for the one nullable column and the additive tag fields.
- Existing tags render exactly as before until coloured; no backfill, no visible change for `NULL`.
- A colour is a plain hex in the database and API — readable by any consumer, stable if the palette is ever
  regenerated.
- Tag merge keeps the `intoTagId` tag's colour; the merged-away rows' colours are dropped with the rows.

## Amendment — duplicate colours

Date: 2026-12-28 · Request card `t_ca59b036` · Governing record: kanban card `t_ca59b036` (D1–D12, contract,
acceptance)

Owner request: *"Don't allow duplicate colors to be selected for tags.  Disable colors in the tag color picker that
are already assigned."*

- A colour is unique per user across tags: the picker disables any swatch whose colour another of the user's tags
  holds (the edited tag's own colour stays enabled), and `suggestTagColor(name, taken)` probes forward to the first
  free palette entry so the three insert sites never assign a colour in use.
- A new additive tRPC query `tags.usedColors` returns the caller's distinct non-null colours for the web picker.
- Explicit colours from API/CLI/MCP clients are stored as sent; no database constraint, no migration, no backfill of
  existing duplicates. This amends `requirements.md` AC-E3 and AC-E6 (see AC-E8).
