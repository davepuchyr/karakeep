# Checklist 0008-2 — Browser verification: card-level drag (AC-C7…C10)

Run by the **same-card reviewer** on card `0008-1`'s worktree (`karakeep/card-drag`). This is not a separate
board card: the reviewer needs the coder's checkout, and a second worktree cannot check out the same branch.

Repo & base branch: `/home/hermes/src/karakeep` @ `karakeep/card-drag` (card `0008-1`'s worktree)
Governing contract:  `docs/customization/adr/0008-card-level-drag-source.md`; `requirements.md` §9
Files in scope:      `docs/customization/verification-0008.md` (new),
                     `docs/customization/verification-shots/0008-*.png` (new)
                     | out of scope: all application source — findings block card `0008-1`, never fixed here
Verify with:         `pnpm --filter @karakeep/web dev`, driven through a real browser (CDP `Input.*` /
                     `DataTransfer` injection), against a seeded dev instance
Review mode:         n/a — this checklist *is* the review step for `0008-1`

## Why this check exists

ADR-0008 §Consequences says AC-C7…C10 cannot be covered by jsdom: they are gesture-level facts about native
HTML5 drag (which element became the drag source, what landed in `dataTransfer.types`, whether a click
survived). The repo's own history (ADR-0005: AC-C5 failed in the browser while its unit tests passed) is the
precedent. Verify in a browser or the card is not done.

## Checks

| # | Check | Expected |
|---|---|---|
| 1 | Drag the **title** of a list-layout card onto a manual list row | move toast; `addToList` then `removeFromList`, one each |
| 2 | Drag the **banner image** of a masonry card onto a list | same as 1 |
| 3 | Record `dataTransfer.types` on a card-body dragstart | exactly the two karakeep MIMEs, no `text/uri-list`/`text/plain` (AC-C8) |
| 4 | Drag a card onto a page textarea (UploadDropzone / note editor) | no text inserted, no bookmark created |
| 5 | Drag in **compact** and **grid** layouts | same behaviour as list |
| 6 | Drag a **tag pill** inside a card onto another tag | tags merge; zero `lists.*` requests (AC-C9) |
| 7 | Enable bulk edit, click a card | selection toggles; no drag started from the card body (AC-C10) |
| 8 | In bulk edit, drag two selected cards by the handle | payload carries both ids; both move |
| 9 | Drag a card onto a **smart list** | zero mutations, inline rejection message |
| 10 | Drag a card in **pane B** (Shuffler) | single-id payload, move succeeds |
| 11 | Attempt text selection by dragging across a card title | selection does not occur — **expected**, documented in ADR-0008 D-3, not a defect |
| 12 | 390 px viewport / touch emulation | card drag inert, no JS error, handle still hidden |

## Deliverable

`docs/customization/verification-0008.md`: one row per check with PASS/FAIL, the observed evidence, and a
screenshot path from `verification-shots/0008-*.png`. Frozen checks are the regression set — if check 1 or 8
regresses later, AC-C1–C6 reopen.
