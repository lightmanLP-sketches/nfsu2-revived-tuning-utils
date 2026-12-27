# Context index

Central place for durable project knowledge.

- [History](history/INDEX.md) — longer reference documents and write-ups.
- [Regressions](regressions/INDEX.md) — one file per regression, with stable `REG-NNNN` IDs.
- [Issues](issues/INDEX.md) — developer and user complaints, with their source (`developer`/`user`).
- [Formats](formats/README.md) — one locked manifest per telemetry format version, the pending change list (`formats/CHANGES.md`), and the reasoning for every added field.
- [Flows](flows/INDEX.md) — task flows to follow for matching kinds of work (PR merge, refactoring, visual changes).
- [Game docs](game-docs/INDEX.md) — nfsu2.xyz documentation snapshots and practical notes (widget Playground/original sandbox testing, map data export).

## Conventions

- Keep one regression per file in `regressions/NNNN-slug.md` and add it to `regressions/INDEX.md`.
- Regression IDs are stable; do not renumber old entries.
- Record what regressed, where it came from, its status (`open`/`fixed`) and its guard (test or explicit "none").
- User and developer complaints go to `issues/NNNN-slug.md` and `issues/INDEX.md`; source is `developer` or `user`, never `agent`.
- Put long investigations and historical context in `history/` and link them from the regression record instead of duplicating the whole document.
- History records are numbered `HIST-NNNN` in `history/INDEX.md` and named `history/NNNN-slug.md` (directories `NNNN-slug/`, CSVs `NNNN-slug.csv`) in ascending date order (older = lower number, new work takes the next number at the end; check the date before assigning). Numbers are unique and stable: never reuse a number and never duplicate a record for the same work — extend or supersede the existing record and link the old one.
