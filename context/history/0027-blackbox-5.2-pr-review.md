# BLACKBOX 5.2 PR review — summary

PR: **BLACKBOX 5.2** (`pr/blackbox-5.2`), based on `experimental/main` (4.3.0).
Review runs commit by commit, cherry-picking/adapting each commit onto `experimental/main`.
Per-commit notes are kept in `.tmp/review-current-commit.md` while a commit is in review; this file is the running PR-level summary.

## Status

- Reviewed through PR commit **#15 `fbac8d1`** — The game's road for every take of a track.
- Next PR commit: **`45504dc` — Delta times in one settings menu**.
- The working `experimental/main` contains the review commits locally; remote `experimental/main` was reset to `master` (`e46e266`, tree = `v4`) so preview does not publish the unmerged PR review.
- Checks on the adapted tree: `npm run typecheck` clean, `npm test` 267/267, after #16 `45504dc`.

## Main review decisions

### Formats, versions and compat
- Telemetry format fields are locked to explicit versions; adding fields requires a new format version/manifest. During the PR work, new recorder fields accumulate in temporary `v4-blackbox` until approved, and the temporary status must be visible (not treated as normal release format).
- Every locked version has a manifest explaining each added field and why it cannot be omitted; justifications must cite real code behavior, not invented consequences (REG-0042, format-version guard).
- Compat is split by responsibility: containers (zip/JSONL/CSV), format adapters (site telemetry, site race sheet, Blackbox versions), pipelines. Analyzer reads external/site data through compat; no direct bypass (REG-0058, REG-0059).
- Default recorder save format is compressed ZIP; container writes the requested format version.
- Analyzer reads canonical names; do not rename site fields in adapters.

### Recorder
- Recorded sector crossings, track outline and fitted parts added within the approved field lists; sectors are latched only on crossing rows.
- `info.driver` (from the player's standings row) is metadata for race-sheet lookup, **not physics**.
- `info.rating` and `info.stance.*` are not recorded; rating has no meaning for our telemetry and stance is visual custom appearance.

### Settings / storage
- ISSUE-0001 / REG-0060: settings and recordings use one logical shared storage across builds; recorder owns the game-page store, live and analyzer reuse it through the bridge; standalone uses the same `kv:` schema in IndexedDB; no per-site/per-version stores.
- Writes are serialized, reads wait for pending writes, own-write echoes are ignored, storage calls have timeouts, bridge input is bounded.
- Settings migrations are versioned under analyzer settings compat; old page `localStorage` settings are moved without overwriting newer host values.

### Analyzer / non-physics policy
- Removed from the v5 analyzer: `info.rating` label/spec, `info.stance.*` parser/labels and the `Brakes glowing (s)` metric derived from `wheel_brake_glow_*`.
- REG-0061: fields removed from recording must not be displayed; data that is not game physics and has no practical benefit must be explicitly reported to the user as having no practical use (with only an invented/self-assumed use) and requires separate approval. Hidden/pending metrics live in `context/history/0026-0026-analyzer-v5-game-verification.md`; nonsense is not shown.
- `info.driver` is allowed only as race-sheet matching metadata; it is not part of physics verification.
- Review adaptations use canonical `RaceSheet.results` (not PR-local `sheet.rows`) and preserve our `sheetFinishedAt` and `MATCH_SCORE`.

### Build tooling
- `src/meta/scripts/build.mjs` stays one file (user decision: no module split); cleanup deduplicated converter bundling, CSS minification and zip entry/write helpers in place, preserving output layout and byte-determinism.

## Open points for the other reviewer
- `info.driver` from #11 `4328a5b` is recorded from the player's own standings row only; keep its role metadata-only for race-sheet lookup.
- Any further v5 metric/visual label that is not grounded in game physics should be added to the v5 game verification table first and hidden until checked.
- Do not merge `master` into `experimental/main`; branch flow is `experimental/main -> master` merge, `master -> experimental/main` rebase.
