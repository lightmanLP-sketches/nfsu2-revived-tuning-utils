# v4-blackbox approval and lock

- Date: 2026-12-24
- Todo: #20
- Decision: promote `v4-blackbox` from the temporary development version to a locked stable version.

## What changed

- `RECORDER_FORMAT.status` is now `stable`; `context/formats/v4-blackbox.md` is a locked manifest with explicit `Locked CSV fields`, `Locked JSONL fields`, and the existing justified added-field rows.
- Removed the `temporary` wording and symbols: `EXTRA_FIELDS_V4`, `V4_COLUMN`, `BLACKBOX_EXTRAS_V4`, `V4_COLUMNS`, `V4_JSON_FIELDS` (renamed through LSP rename and callers updated).
- Stable v4 JSONL no longer writes `header.temporary`; it keeps its own `syntax: v4-blackbox` marker and still writes dynamic `info_*` columns via explicit format options (`writeSyntax`, `includeInfoColumns`).
- Labels/ids: compressed v4 label has no "temporary"; `blackboxV4JsonlAdapter` id is `v4-blackbox-jsonl`.
- `format-versions.test.ts` now locks v4 CSV and JSONL fields against the manifest as a stable format and checks `EXTRA_FIELDS_V4`/`V4_COLUMN` parity.
- No field was added or removed in this lock: the approved v4 field set is frozen.

## Verification

`npm run typecheck`, `npm test` (304 pass), `npm run build` pass.
