# 09 — pr-diff-regress

- Subagent: `pr-diff-regress`
- Completed: `2026-12-24T07:12:50.041Z`
- Source order: 9

---

Reviewed the committed diff `fd5919c3cab15914ad1e3099e84c29c2dfc6a9b53..HEAD` only. The working tree contains uncommitted modifications to several `src/live` files; those were excluded from the review findings.

Concrete findings:

1. **Converter cannot open current recorder v4 ZIP takes** — `src/converter/converter.ts:84-86`
   `readAny()` hardcodes `compressedV3BlackboxZipPipeline` for every ZIP. The recorder now defaults to `writeZip(..., RECORDER_FORMAT.version)` with version 4 (`src/blackbox/ui/control.ts:252`), and `readZip()` already detects v4. Loading a current recorder ZIP in the converter throws the v3 version-mismatch error instead of reading it.

2. **Converter cannot detect current recorder v4 JSONL takes** — `src/converter/converter.ts:89`
   The converter dispatches text through `telemetryPipelines.detect(text)` (`src/common/telemetry/compat/pipeline/TelemetryPipelineRegistry.ts:57-73`), but the registry has no v4-blackbox JSONL pipeline. A v4 JSONL header (`version: 4`, `syntax: v4-blackbox`) matches none of the registered pipelines, so the converter falls back to `siteTelemetryCsvV1Pipeline` and fails with a CSV error. `blackboxV4JsonlAdapter` exists in `compat/index.ts` but is bypassed here.

3. **v4 JSONL export silently drops v4 race facts** — `src/common/telemetry/compat/index.ts:120-127`, `src/common/telemetry/compat/format/blackbox/v4/BlackboxV4SourceTable.ts:40-49`, `src/common/telemetry/compat/pipeline/text/JsonlTelemetryPipeline.ts:159-166`
   The v4 JSONL writer declares only `SITE_JSONL_V7` plus `V4_TEMPORARY_JSON_FIELDS` (only the seven `sector_*` fields). `JsonlTelemetryPipeline.columnNames()` writes only declared non-info columns, so v4 columns absent from site JSONL v7 are omitted: `race_laps`, `race_position`, `race_route_key`, `race_standing_start`, `race_lap_valid`, `race_aborted`, `race_gap_ahead_ms`, `race_gap_behind_ms` (and metadata such as `recorded_at` / `best_lap`). Saving with the recorder’s JSONL format therefore loses those recorded facts on round-trip.

4. **Braking-point add-on passes tuple styles into the typed catalog** — `src/live/addons/braking-point.ts:204`, `src/live/catalog.ts:70`, `src/live/menu.ts:52-54`
   `braking-point` registers `styles` as legacy tuples (`['lamps', 'Text and lamps', 38]`), while `LiveCatalog.registerAddon()` stores `[...part.styles]` unchanged and everywhere else expects `PartStyle` objects (`style.id`, `style.label`, `style.height`). In the live menu the style `<select>` renders `value="undefined"` / label `undefined`, and `lookFor()` / `heightFor()` cannot resolve the selected look correctly for the corner guide.

5. **Delta part is hidden during sector-split flashes in non-`ok` states** — `src/live/catalog.ts:21-23`
   `catalog.ready.delta` only returns true for `delta.flash`, `status === 'ok'` or `'off'`. The new live sector split feature flashes on `sector` messages regardless of delta status, including when delta is `learning`/`idle` (e.g. the first lap with no saved reference yet). `OverlayPainter.shownIds()` hides the delta part whenever `ready.delta(delta)` is false, so the freshly received sector split is not displayed in exactly those states.

6. **Dragging a trimmed free-layout part uses a stale null crop** — `src/live/free-layout.ts:26-42`
   `piece()` reads `const existing = this.ctx.pieces.get(id)` at creation time (`undefined`) and the `pointerdown` handler later computes `const crop = existing?.crop || { x: 0, y: 0 }`. The `existing` closure variable never becomes the live piece; after trimming, dragging starts with crop `(0,0)` instead of the current crop. Because `placePiece()` adds the current crop offset to `state.pos`, the piece jumps by its crop offset on the first drag movement.

7. **Public live add-on `theme` field changed from string to function** — `src/live/addons.ts:27`, `src/live/types.ts:183-188`
   Before this refactor the add-on drawing kit exposed `theme` as a string value (`theme: ctx.theme()`); the new drawing kit exposes `theme: () => ctx.theme()` and the type declares `theme(): string`. Existing third-party add-ons using the documented `window.SLPTuningUtils_NFSU2Live.addPart` API and comparing `k.theme === 'claude'`/`'min'` now silently get a function instead of a string. No compatibility adapter was kept.

8. **Standalone analyzer no longer migrates old `bbx-settings` from page localStorage** — `src/analyzer/standalone.ts:14,22`
   Both `storage.open(['bbx-settings'], host, null)` and `storage.open(['bbx-settings'], backend, null)` explicitly pass `page = null`. `SettingsStorage.open()` only calls `takeFromPage()` when both `backend` and `page` are present (`src/common/storage/SettingsStorage.ts:36-37`). Previously the analyzer read `bbx-settings` directly from `localStorage` (`src/analyzer/app/environment.ts:81`). After upgrading, an existing standalone/extension analyzer page starts with defaults instead of its saved settings and leaves the old `bbx-settings` entry untouched; passing the default page storage would migrate it.
