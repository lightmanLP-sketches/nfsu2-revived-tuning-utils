# Context index

Central place for durable project knowledge.

- [History](history/INDEX.md) — longer reference documents and write-ups.
- [Regressions](regressions/INDEX.md) — one file per regression, with stable `REG-NNNN` IDs.

## Conventions

- Keep one regression per file in `regressions/NNNN-slug.md` and add it to `regressions/INDEX.md`.
- Regression IDs are stable; do not renumber old entries.
- Record what regressed, where it came from, its status (`open`/`fixed`) and its guard (test or explicit "none").
- Put long investigations and historical context in `history/` and link them from the regression record instead of duplicating the whole document.
