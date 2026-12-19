# REG-0023 — Analyzer parts are concatenated into one shared-scope script

- **Status:** open
- **Area:** architecture / build
- **Source:** pr/blackbox-4.2 review — commit 4c5d16a through end of branch
- **Guard:** None — architectural regression awaiting decomposition.

## What regressed

The analyzer is split into 72 files under `src/analyzer/parts/`, but `scripts/analyzer-parts.mjs` concatenates them in a fixed `PARTS` order into one function, `createAnalyzer(env)`, with a prelude injecting `document`, `addEventListener`, `PAGE` and `HOST`. There are zero `import`/`export` statements in the parts.

The files share one top-level scope: no module boundaries, no encapsulated state, hidden cross-file coupling and order sensitivity. File splitting without decomposition is architectural destruction, not cleanup.
