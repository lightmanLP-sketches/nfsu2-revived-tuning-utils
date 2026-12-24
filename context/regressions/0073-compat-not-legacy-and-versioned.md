# REG-0073 — Compat was treated as "legacy" and parsed ad hoc inside a core service

- **Status:** fixed
- **Area:** architecture / compat, delta storage, settings and format migrations
- **Source:** src/delta/DeltaRepository.ts, src/delta/compat/DeltaBestRecordsCompatV1.ts, src/common/telemetry/compat/CompatFormatAdapter.ts, src/blackbox/settings/store.ts, src/common/storage/IndexedDbBackend.ts, src/live/types.ts
- **Guard:** `src/meta/tests/compat-boundaries.test.ts` — "delta old best-record storage is versioned compat, not ad-hoc legacy parsing"; "telemetry compat adapter and migration names are explicit compat, not legacy"

## What regressed

Migrating an older storage shape (delta best laps stored under `nfsu2-blackbox-best`)
was described and named as `legacy` and the old-format parsing sat directly in
`DeltaRepository` beside current storage code. The same vague "legacy" naming was
used for compat entry points such as the format adapter and storage/settings
migrations.

That blurs a real architectural boundary. Old formats are **compat**, not general
legacy: they have an owner, a version and an explicit migration path.

## Rule

For any compat code (old file/storage/settings shapes, old feed/adapter surfaces):

- It is compat, not "legacy"; name files, classes, fields and migrations as compat.
- It lives in the owning module's `compat/` area, or in `src/common/.../compat` when
  the format is shared across tools. Core services call the compat boundary instead
  of embedding raw old-key parsing.
- It is explicitly identified and versioned (for example
  `DELTA_BEST_RECORDS_COMPAT = { id: 'delta-best-records', version: 1 }`).
- If migrating, it has a real migration step: read/validate the old shape, convert
  to the current shape, write/merge through the current owner and clear the old
  key only after success.

## Fix

Delta best-lap storage compat moved to
`src/delta/compat/DeltaBestRecordsCompatV1.ts` with explicit id/version; `DeltaRepository`
now reads/writes/clears through it instead of raw `LEGACY_KEY` parsing. The telemetry
compat adapter is `CompatFormatAdapter.ts` (`CompatAdapterOptions`), settings migration
is `migrateCompatSettings`, IndexedDB run migration is `migrateCompatRuns`, and the live
add-on tuple style type is `CompatPartStyle`.
