# REG-0074 — `.gitignore` `parts/` pattern hid live source and broke CI

- **Status:** fixed
- **Area:** build / CI / gitignore
- **Source:** `.gitignore`, `src/live/parts/part.ts`
- **Guard:** `src/meta/tests/gitignore-source-paths.test.ts`

## What regressed

`.gitignore` carried the generic Python packaging rule `parts/`. It matched the
real source tree `src/live/parts/` and silently ignored `src/live/parts/part.ts`.
Other live parts were already tracked, so local typecheck/tests could pass from
the working tree; CI checked out the pushed tree, esbuild could not resolve
`./part`, and `npm test` failed on all ten live parts.

## Why this is a regression class

`part` / `parts` trees have repeatedly been regression points in this repo:

- `src/analyzer/parts/` was a shared-scope concatenation regression (REG-0023).
- `src/live/parts/` was a loose callback/state regression (REG-90001).
- This `.gitignore` rule hid that live tree again.

We do not write `part` or `parts` ignore patterns in `.gitignore`; source
directories with those names are normal code and must stay visible to git.

## Fix

- Removed `parts/` from `.gitignore` (no `part`/`parts` ignore entries).
- Tracked `src/live/parts/part.ts` (`2c602d5`).
- Guard test fails if `.gitignore` ignores `part` or `parts` path segments.
