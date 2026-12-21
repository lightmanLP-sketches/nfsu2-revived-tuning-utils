# AGENTS.md

Project-wide working notes for this repository.

## Project

NFSU2 tuning utilities built on the game page's `car` feed: Blackbox recorder, Accel Meter, live overlay, and the standalone/in-app Analyzer. See `README.md` for the user-facing overview.

## Commands

- `npm test` — bundle `src/meta/tests/*.test.ts` with esbuild and run them with `node --test`.
- `npm run typecheck` — TypeScript check for `src/blackbox` and `src/lib`.
- `npm run build` — build all outputs into `build/`.

`build/` is a CI artifact; nothing under it is committed. Built userscripts live in `build/<tool>/script/` locally and `build/<channel>/<tool>/script/` in CI — that layout must not move.

## Context and records

- Start at [`context/INDEX.md`](context/INDEX.md).
- History and long-form write-ups live under `context/history/`; index at `context/history/INDEX.md`.
- Regressions live under `context/regressions/`, one file per regression, indexed at `context/regressions/INDEX.md`.
- When you find a new regression or guard, add a record under `context/regressions/` and update the index. Keep IDs stable.

## Principles

- Follow OOP, Clean Code and Clean Architecture (Robert C. Martin / Uncle Bob) principles when reviewing and refactoring.
- Reject architectural destruction: shared-scope concatenation masquerading as modules is not decomposition. Prefer real module boundaries, explicit dependencies and encapsulated state.
- Preserve behavior and keep or add a regression guard for every fix.
- Keep sources readable; minification belongs to the build.
- Do not modify `src/common/telemetry/compat-in.ts` or its conversion semantics unless explicitly requested.
- Keep teardown guards in the analyzer when closed.
- Repo-local commands only; do not delete the user's untracked files.
