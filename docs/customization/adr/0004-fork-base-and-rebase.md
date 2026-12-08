# ADR-0004 — fork base 0.36.0, feature branches, rebase onto upstream

Status: accepted · Date: 2026-12-07 · **Branch layout below superseded 2026-12-08 by `adr/0007`**
(`main` is the fork trunk, `upstream/main` is absorbed by merge; `requirements.md` §6.2/§6.4 AC-D1–D2
revised). The release gate in this ADR stands.

## Context

`thin` runs 0.35.0; the clone sits at 0.36.0 (`7e5d87b0`). The fork's changes are confined to `apps/web`.
Upstream ships frequently and moves `apps/web` (Next 16.4.6, React 19.3.0, tRPC 11) under the fork.

## Options

| Base | Pros | Cons |
|---|---|---|
| 0.35.0 (deployed) | clean rollback; UI ships against the exact running version | the patch series must soon be rebased over a Next/tRPC bump |
| **0.36.0 (chosen)** | one migration cost; fork starts from current upstream | first deploy is two changes at once: upgrade + fork UI |
| Upgrade thin to stock 0.36 first | three clean steps | fork cannot ship until the upgrade is proven; slowest |

## Decision

Fork from 0.36.0. The first fork deploy doubles as the 0.35 → 0.36 upgrade, gated on a dated SQLite `.backup`,
a restore rehearsal (423 bookmarks / 27 lists), then the deploy, with rollback = previous image + `.bak`.

Branch layout (**superseded by `adr/0007`** — `main` is the fork trunk, `upstream` is fetch-only,
feature branches rebase onto `upstream/main`; the one-commit-per-feature rule still stands):

- `upstream` → `karakeep-app/karakeep`; `origin` → `davepuchyr/karakeep` (`origin` currently has no `upstream`).
- `main` tracks upstream; fork work on `fork/<feature>`, **one commit per coherent feature** (not squashed).
- `integration` = upstream `main` + all fork branches; images are cut from `integration` only.
- Image tag `v<upstream>-kf<rev>` (e.g. `v0.36.0-kf1`).

Release gate: `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm -r test` pass; integration rebased on the
latest upstream tag; smoke test (login, one list, one drag-move, one privacy toggle) against a restored db copy.

## Consequences

- Two changes ship in one incident; the backup is the only real safety net, so it is not optional.
- Squashing would make future rebases resolve the same conflicts repeatedly; keep commits granular.
- Deploys go through `systemctl restart karakeep` (the unit wraps `podman-compose`); never stop containers directly.
