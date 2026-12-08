# ADR-0007 — `main` is the fork trunk; `upstream/main` is absorbed by merge

Status: accepted · Date: 2026-12-08 · Supersedes: the *Branch layout* block of `adr/0004` and
`requirements.md` §6.2; revises AC-D1/AC-D2 in §6.4 · Related: `adr/0006` (the shell change that exposed
the drift)

## Context

ADR-0004 §6.2 asserted a topology the repository never had:

| ADR-0004 says | `git` says (verified 2026-12-08) |
|---|---|
| `upstream` → `karakeep-app/karakeep`, `origin` → fork | one remote only: `origin = https://github.com/davepuchyr/karakeep.git`. AC-D1 fails. |
| `main` tracks upstream `main` exactly, untouched | `main` carries the fork's work: `feat(web,trpc)` privacy filter, `feat(web)` move-on-drop, the ADR docs, CI changes. |
| fork work on `fork/<feature>` | fork work on `karakeep/<feature>` (8 branches), merged into `main`. |
| `git rebase upstream/main` on each fork branch (AC-D2) | unrunnable: no `upstream` remote exists. |

The ADR's release gate therefore cannot be executed as written, and any reviewer checking AC-D1/AC-D2
must fail the fork — not because a build is broken, but because the recorded contract describes a
repository that does not exist. A contract nobody can satisfy is worse than no contract; it teaches the
reviewer to ignore acceptance criteria.

The cost of "restoring" ADR-0004 (main as a pure mirror of upstream) is rewriting and force-pushing 14
published commits on a fork that is already tagged and deployed. That price buys nothing but a legible
`git log` for a solo maintainer who already knows which commits are whose.

## Decision

**`main` is the fork's trunk.** It is published, linear-by-policy history and is never rewritten.

### 1. Remotes

- `origin` = `https://github.com/davepuchyr/karakeep.git` — the fork; the only push target.
- `upstream` = `https://github.com/karakeep-app/karakeep.git` — **fetch-only**. Its push URL is set to the
  literal `no_push` so an accidental `git push upstream` is rejected by git rather than by luck.

```sh
git remote add upstream https://github.com/karakeep-app/karakeep.git
git remote set-url --push upstream no_push
git fetch upstream --prune --tags
```

### 2. How upstream enters the trunk

`main` is never rebased and never force-pushed. An upstream release lands as **one merge commit** on
`main` whose second parent is `upstream/main` at the released tag:

```sh
git switch main && git pull --ff-only origin main
git fetch upstream --tags
git merge --no-ff upstream/main          # one commit per upstream release, message names the version
```

Merge at the trunk is deliberate: conflict resolution belongs at the point where the whole fork is
present, once, not re-litigated on every feature branch.

### 3. Feature branches rebase onto upstream, not onto main

`karakeep/<feature>` stays the branch naming. Before a feature branch merges, it is rebased onto the
**current `upstream/main`**, so its conflicts are resolved in the files that branch owns (AC-D2):

```sh
git switch karakeep/<feature>
git rebase upstream/main
```

Squashing stays forbidden (ADR-0004 §6.2 still governs commit granularity): a squashed branch resolves
the same conflicts again at every upstream release.

### 4. `integration` is an assembly branch, rebuilt by rebase, never merged back

`integration` = the newest `upstream/main` + `main` + every open `karakeep/*` branch worth shipping. It is
rebuilt (reset + merge/rebase), never merged into `main`, and it is the **only** source of image tags:

```sh
git switch integration
git reset --hard upstream/main
git merge --no-ff main
git merge --no-ff karakeep/<feature>        # repeat per open branch
```

Images are cut from `integration` only (ADR-0004 §6.3 unchanged), tagged `v<upstream>-kf<rev>`.

### 5. What survives from ADR-0004

§6.1 (backup + restore rehearsal before deploy), §6.3 (the release gate: `pnpm typecheck`, `pnpm lint`,
`pnpm format`, `pnpm -r test`, rebase check, smoke test) and §6.4's spirit are untouched. Only the branch
layout and two acceptance criteria change — and §6.3's "integration rebased on the latest upstream tag"
becomes "rebuilt from `upstream/main`", which is what §4 above specifies.

## Revised acceptance criteria (superseding AC-D1 and AC-D2)

- **AC-D1′** `git remote -v` shows `origin` with a push URL and `upstream` with push URL `no_push`, and
  `git log -1 --format=%H upstream/main` resolves after a fetch.
- **AC-D2′** `git rebase upstream/main` on each `karakeep/*` branch applies cleanly, or fails only in
  files that branch owns.
- **AC-D6** `main` is never force-pushed; every upstream intake is a merge commit whose second parent is
  `upstream/main`.
- **AC-D7** No image is tagged from a `karakeep/*` branch or from `main`; tags come from `integration`
  rebuilt on the release's `upstream/main`.

## Consequences

- The release gate becomes executable, which is the point: AC-D1′/D2′/D6/D7 can all be checked by a
  reviewer with three commands.
- `main`'s log gains one merge commit per upstream release. Accepted: it marks release boundaries and is
  the only way to take upstream without rewriting published history.
- The fork's diff against upstream is no longer "one linear patch series". Rebase discipline moves from
  `main` to the feature branches, where it still pays for itself.
- Any future ADR that wants to assert a topology must include the command that proves it (AC-D1′ is
  written as a command, not as a sentence) — a contract that cannot be executed is a contract that will
  drift.
