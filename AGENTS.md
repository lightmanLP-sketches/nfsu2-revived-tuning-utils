# AGENTS.md

Project-wide working notes for this repository.

## Project

NFSU2 tuning utilities built on the game page's `car` feed: Blackbox recorder, Accel Meter, live overlay, and the standalone/in-app Analyzer. See `README.md` for the user-facing overview.

## Commands

- `npm test` — bundle `src/meta/tests/*.test.ts` with esbuild and run them with `node --test`.
- `npm run typecheck` — TypeScript check for `src/blackbox`, `src/live`, `src/common`, `src/lib`, `src/analyzer` and `src/converter` (see `tsconfig.blackbox.json`).
- `npm run build` — build all outputs into `build/`.
- `just user_manual` (or `python src/user_manual/build.py`) — build the feature manual (an English PDF and one HTML page in every language) from `resources/user_manual/` via `src/user_manual/` into `build/user_manual/`. Python dependencies are split by target into dependency groups in the repository's `pyproject.toml` (`user-manual` for the manual, `all` includes every target group).

`build/` is a CI artifact; nothing under it is committed. Built userscripts live in `build/<tool>/script/` locally and `build/<channel>/<tool>/script/` in CI — that layout must not move.

## Working rules

- Never commit downloaded original game files or third-party archives. Only our own exports belong in the repository, under `resources/`.
- Keep the build/target split intact: per-backend target folders for each tool, while widget splitting stays a build/target concern.
- Branch flow: `master` is the main release branch; `experimental/main` is the integrating branch. Moving the integrating branch into main is a **merge** (`experimental/main` -> `master`), never squash/rebase. Moving main into the integrating branch is a **rebase** (rebase `experimental/main` onto `master`), never merge `master` into `experimental/main`. Use `--force-with-lease` when the rebased integrating branch was already pushed.

## Versioning

- **Major** is shared by the whole project: it lives in `project.json` (`majorVersion`) and is bumped only for global updates.
- **Minor** marks new features. When two packages are updated together for compatibility between them, bump **Minor** on both packages.
- **Patch** marks fixes.
- Minor and patch are applied individually for every tool that ships its own artifact (for example `src/blackbox/package.json` and `src/live/package.json`), not as one project-wide value.

## Code standards

These apply to every new or refactored file, not only to code reviewed in a specific change.

- **Names carry meaning.** Use domain names that say what the value is (`lapDistance`, `collisionPoint`, `referenceSegment`), not cryptic abbreviations (`d`, `c`, `m`, `p`, `q`, `pts`) or historical letter soup. Standard short names are fine only for obvious local coordinates/loop indices (`x`, `y`, `index`) in tight math loops.
- **Clean, small modules.** One responsibility per class/function; keep large procedures split into named methods/helpers; avoid dead code, duplicated declarations, magic numbers and unexplained state. Comments explain *why*, not *what* the next line does.
- **Real OOP/architecture.** Put state and behavior in classes/prototypes or explicit typed modules with clear dependency boundaries; do not grow shared-scope or concatenation-based pseudo-modules. Compatibility code keeps one adapter class/version and one canonical type.
- **Typed production code.** `npm run typecheck` must pass for every change. Use explicit interfaces/types for public boundaries and data shapes; avoid `any`, unchecked casts, `@ts-ignore` and `@ts-nocheck` in production code. If a new source directory is added, add it to `tsconfig.blackbox.json` or explain why it is outside typecheck. Tests and perf scripts may use loose local fixtures but should still have readable names.
- **Regression guards.** Preserve existing behavior and add/update a test or recorded regression when fixing a bug or changing a contract.
- **No leftover debris.** No debug `console.log`, commented-out code, temporary scripts or generated artifacts in commits.

## Context and records

- Start at [`context/INDEX.md`](context/INDEX.md).
- Task flows live in [`context/flows/INDEX.md`](context/flows/INDEX.md) (`pr-merge.md`, `refactoring.md`, `visuals.md`); follow the matching flow for that kind of work.
- History and long-form write-ups live under `context/history/`; index at `context/history/INDEX.md`.
- Regressions live under `context/regressions/`, one file per regression, indexed at `context/regressions/INDEX.md`.
- Developer and user complaints live under `context/issues/`, one file per issue, indexed at `context/issues/INDEX.md`. Source is `developer` or `user`; never record agent complaints there.
- When you find a new regression or guard, add a record under `context/regressions/` and update the index. Keep IDs stable.

## Principles

- Follow OOP, Clean Code and Clean Architecture (Robert C. Martin / Uncle Bob) principles when reviewing and refactoring; the Code standards section above is binding.
- Reject architectural destruction: shared-scope concatenation masquerading as modules is not decomposition. Prefer real module boundaries, explicit dependencies and encapsulated state.
- Preserve behavior and keep or add a regression guard for every fix.
- Keep sources readable; minification belongs to the build.
- Do not modify `src/common/telemetry/compat-in.ts` or its conversion semantics unless explicitly requested.
- Keep teardown guards in the analyzer when closed.
- Repo-local commands only; do not delete the user's untracked files.
