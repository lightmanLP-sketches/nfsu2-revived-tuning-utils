# Telemetry format versions

Every telemetry format version has one file here, named by its format id
(`v1-blackbox.md`, `v2-blackbox.md`, `v3-blackbox.md`, `v4-blackbox.md`,
`site-telemetry-recorder-csv-v1.md`, `site-telemetry-recorder-jsonl-v7.md` … `v11.md`,
`site-lap-recorder-csv-v1.md`, `site-race-sheet-json-v1.md`,
`site-race-sheet-csv-v1.md`, `nfsu2-telemetry.md`).

Rules:

- A stable version is locked. Its field set (CSV columns, JSONL keys, canonical fields and
  recorder extras) is listed in its file and checked by
  `src/meta/tests/format-versions.test.ts`. Adding, removing or renaming a field in a stable
  version is a regression.
- Any field addition requires a new format version and approval. Do not slip a field into a
  stable version.
- During development a temporary version may accumulate the additions for one approval. It is
  marked `Status: temporary` in its file and in code (`RECORDER_FORMAT.status`), and must
  identify itself as temporary rather than look normal.
- Every added field gets its own row in the version file: meaning of the field, why it is
  added, what it is for, and why we cannot do without it. The last column must be grounded in
  real code: cite an existing `src/...` file or symbol and describe what that code actually
  does; if no code consumes the field, say so plainly instead of inventing a consequence.
- The running list of changes for the current integration is in
  [`CHANGES.md`](CHANGES.md). It is a table of every pending format change (newest at the top), one
  row per change with source commit, format change, fields and notes; keep it a table even when
  only fields changed.

Regression guard: `context/regressions/0042-format-fields-added-without-version.md`.
