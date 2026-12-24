# REG-0074 — `.gitignore` `parts/` pattern hid live source and broke CI

- **Status:** fixed
- **Area:** build / CI / gitignore
- **Source:** `.gitignore`, `src/live/parts` (removed by the live refactor), `src/live/overlay`
- **Guard:** `src/meta/tests/gitignore-source-paths.test.ts`

## What regressed

`.gitignore` carried the generic Python packaging rule `parts/`. It matched a real
source tree under `src/live/parts/` and silently hid an untracked source module.
Local typecheck/tests could pass from the working tree; CI checked out the pushed
tree, esbuild could not resolve the module, and `npm test` failed for all live
overlay widgets.

## Why this is a regression class

Generic ignore rules for `part`/`parts` keep matching real source trees in this
repo. Do not write `part` or `parts` path segments in `.gitignore`; ignore only
specific generated paths.

## Fix

- Removed `parts/` from `.gitignore` (`2c602d5`); `part`/`parts` patterns are gone.
- Guard test fails if `.gitignore` ignores a `part` or `parts` path segment.
- The hidden `src/live/parts` tree was then replaced by `src/live/overlay`
  (see REG-0075), so no `parts` source directory remains in `src/`.
