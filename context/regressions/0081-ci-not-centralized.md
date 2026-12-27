# REG-0081 — CI was not centralized and master failed building experimental with master node_modules

- **Status:** fixed
- **Area:** build / CI / centralized rebuild, worktree dependencies
- **Source:** Actions run `52051284094` (master, `Bump patch version to 4.3.1`) and the pre-fix `.github/workflows/ci.yml` / `build-pages.yml`
- **Guard:** `src/meta/tests/targets.test.ts` — "build channels, release assets and the Pages site keep their fixed layout"

## What regressed

The rebuild pipeline was duplicated instead of centralized: both `master` and
`experimental/main` carried their own `.github/workflows/build-pages.yml` and their
`ci.yml` called the local copy. Actions therefore listed two workflows named `CI`
(one of them callable-only) and an experimental push never signalled the pipeline
stored on `master`.

The master build job also symlinked the triggering branch's `node_modules` into both
channel worktrees. When the run started from `master`, the experimental worktree
(workspace packages `@nfsu2/*`) was built with master's old flat `node_modules`;
esbuild failed with 19 unresolved `@nfsu2/*` imports and the build stopped before
publishing the site or releases.

## Fix

- `master` owns the only `build-pages.yml` (renamed `CI pipeline`), triggered by
  `repository_dispatch` (`event_type: rebuild`) and `workflow_call` (PR checks).
- Both branches keep only a lightweight `ci.yml`: push/workflow_dispatch sends the
  `repository_dispatch` signal with `source_branch` and `source_sha`; pull requests
  call `build-pages.yml@master` for checks.
- The central check job checks out `source_sha` from the signal.
- Each worktree runs its own `npm ci` instead of sharing the triggering branch's
  `node_modules`; the unused root `npm ci` in the build job was removed.
- Python build tools use `3.14`, matching `pyproject.toml` (`>=3.14,<4`), and the pip
  cache key is scoped to `3.14`.
- `context/history/0035-0035-ci-architecture.md` describes the centralized signal design.
