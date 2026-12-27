# Compat format design

Design for the versioned telemetry compat layer: per-version format adapters
that read and write CSV and JSONL through one canonical internal type.

Status: planned (todo #1, #3-#9). Existing `src/common/telemetry/compat-in.ts`
and `compat-out.ts` stay as the public facade until the adapters replace them.

## Goals

- Version every recorded telemetry format as its own module.
- One canonical internal field set (fixed in a schema/dataclass), snake_case in
  the site's `suggested` style; real units are SI (metres, seconds, m/s,
  radians internally, degrees at the export boundary where the site names it
  that way).
- Every adapter closes three things: reading the external shape into the
  canonical type, writing the canonical type back out, and mapping internal
  names/forms to the version's external names/forms.
- Every adapter reads **and** writes **both** CSV and JSONL.
- Both official naming sets (site CSV snake_case and `rig-telemetry` JSONL keys,
  including array forms) are accepted in **both** formats, plus legacy Blackbox
  feed names. Regression guards required.

## Package layout

```text
src/common/telemetry/compat/
  canonical.ts        canonical schema: field names, types, units, array axes
  adapter.ts          FormatAdapter base class / prototype contract
  v1-blackbox.ts      legacy Blackbox CSV (first recorded format)
  v2-blackbox.ts      current Blackbox CSV (feed names + EXTRA_FIELDS + info.*)
  v3-blackbox.ts      new Blackbox format (site CSV names + our extras)
  site-csv.ts         site session export CSV (default 36 + Full CSV)
  site-jsonl.ts       site rig-telemetry JSONL (header + snake samples)
  compressed.ts       our compressed format (see below)
  index.ts            facade / registry / format detection
```

No shared-scope concatenation; each module is a real ES module with explicit
dependencies. Each adapter is a class (or prototype) instance.

## Adapter contract

A per-version adapter exposes:

- `schema` — immutable canonical field list: canonical name, kind (number, flag,
  text, vector), units, axes.
- `externalNames` — tables mapping canonical field <-> external names per
  encoding (CSV columns, JSONL keys, array elements, `info.*` columns,
  `carInfo` header object).
- `read(input: string | stream): CanonicalTake` — external -> canonical. Accepts
  both CSV and JSONL input regardless of the adapter's native encoding.
- `write(take: CanonicalTake, encoding: 'csv' | 'jsonl'): string` — canonical ->
  external, in either encoding.
- `mapName(name, direction)` — explicit two-way translation between internal
  canonical names and the version's external names.

Detection: JSONL is recognized by the `{trace: 'rig-telemetry', ...}` header;
CSV is classified by header signature (v1/v2 Blackbox feed names with dots and
camelCase, v3 Blackbox snake set plus its signature, site CSV 36-column set).
`site-jsonl` also respects the header's own `version` field.

## Formats and versions

- **v1-blackbox** — legacy Blackbox CSV: feed field names as sent
  (`time`, `pos.0`, `wheels.slipLong.2`, `race.lastLap`), radians for angles.
  Read-only legacy support; no new takes written.
- **v2-blackbox** — current Blackbox CSV: feed field names + `EXTRA_FIELDS`
  (`race.driftScore`, `race.kind`, `race.lap`, `race.lastLap`, `race.name`,
  `race.progress`, `track`, `map`, `district`, `state.finished`,
  `race.lapTime`, `race.raceTime`) + `info.*` snapshots.
- **v3-blackbox** — new Blackbox format: base names taken from the site's CSV
  (`time_s`, `speed_mps`, `steer_deg`, `slip_deg`, ...) plus our extra fields
  in the same snake_case style. This is the migration target for recorder and
  Blackbox-internal names.
- **site-csv** — site session export: default 36 flat columns (the "lap
  recorder" subset) and opt-in Full CSV.
- **site-jsonl** — `rig-telemetry`: header
  `{trace, version, fields, rateHz?, carInfo?}` + one snake_case sample/line;
  arrays `pos`, `vel`, `vel_local`, `accel`, `ang_vel`, `wheel_*`.

## v3-blackbox field decisions

Included from the site's newer recording (outer right):

`race_standing_start`, `race_lap_valid`, `race_aborted`, `best_lap_s`,
`race_length_m`, `race_laps`, `race_route_key`, `race_gap_ahead_ms`,
`race_gap_behind_ms`, `race_position`, `race_reverse`, `area`,
`laps_completed`, `race_finishes`, `drive_split`, `drift_pending`,
`drift_mult`, `burnout`, `turbo_state`, `race_big_race`, `wheel_slip_fl..rr`.

Excluded:

- `input_device`, `input_analog`, `input_analog_throttle`,
  `input_analog_brake`, `input_analog_steer` — redundant with the analyzer's
  `inputKind` heuristic (no explicit device handling in analyzer).
- `carinfo_stance` — visual only.
- `carinfo_name`, `carinfo_plate`, `carinfo_rating` — cosmetic; `car_model`
  already identifies the car, and the analyzer intentionally does not keep
  `name`/`rating`.
- `race_racers` — event context only.
- Derived/low-value: `speed_kmh` (derived from `speed_mps`), `last_lap_s`
  (duplicates lap time).

Kept from ours (outer left): `car`, `lights`, `signals.*`, `body.*`, `horn`,
`neon.*`, `damage.*`, `wheel_spin_0..3`, `wheel_hot_brakes`,
`wheel_brake_glow_0..3`, `wheel_brake_torque_0..3`, `drift_on`,
`drift_handling`, `cruise_on`, `cruise_target`, `events_impact_dv`,
`events_impact_speed`, `events_impact_with`, `events_impact_dir_x/y/z`,
`events_landing_air`, `events_landing_speed`, `state_finished`,
`race_lap_time`, `recorded_at`, `best_lap` (take metadata).

## Non-name discrepancies to handle

- Array vs flat forms: JSONL `pos[]`, `vel[]`, `accel[]`, `ang_vel[]`,
  `wheel_*[]` vs flat CSV columns (`pos_x`, `wheel_slip_long_0`, ...).
- `carInfo` header object vs Blackbox `info.*` columns.
- Units: `steer_angle` / `slip_angle` radians vs `steer_deg` / `slip_deg`
  degrees; `car_model` may be a byte array in raw trace JSONL.
- Types: booleans as 0/1, blank/null vs 0.
- Fields present in the site export but absent from the current reader:
  v8/v9 JSONL fields (`drive_split`, `burnout`, `turbo_state`,
  `brake_temp_fl..rr`, `drift_pending`, `drift_mult`, `race_position`,
  `race_time_s`, `best_lap_s`, `last_lap_s`, `race_standing_start`,
  `race_lap_valid`, `race_aborted`, `race_route_key`, `race_racers`,
  `race_length_m`, `race_big_race`, `race_gap_ahead_ms`,
  `race_gap_behind_ms`, `input_analog*`), and legacy Blackbox names with no
  canonical pair (`velLocal`, `race.raceTime`, `race.lapTime`, `wheels.grip`,
  `events.lapsCompleted`, `events.raceFinishes`, `hydraulics.state`,
  `hydraulics.mode`).
- MW `mw.*` v10 fields are not exported by the site's session recorder; not
  part of any file format yet.

## Compressed format

Own compressed format, pinned to the **v3-blackbox** naming syntax, is a standard ZIP container with two files:

- `meta.json` — format version and take/car information (car facts, info
  snapshots, settings, route metadata);
- `telemetry.parquet` — the canonical frames as Apache Parquet (columnar,
  typed, built-in compression).

Both are real, widely supported formats (ZIP + JSON + Parquet); no custom
format and no CSV spelling. Lossless round-trip to the canonical type;
implemented as an adapter so CSV/JSONL can be converted to/from it.
Browser/JS reading for the converter page is part of #6 (fflate is already a
dependency).

Parquet duplicate/performance notes: Parquet is columnar, so readers only decode
the columns they project; dictionary/RLE encoding makes repeated flags and
near-constant columns cheap, while derived duplicates (`speed_kmh` from
`speed_mps`, `last_lap_s` from lap time) still cost decode time and memory.
Decide column exclusions by measured impact on write/read and analyzer hot
paths, not by file size alone; keep derived columns out of the stored frames
unless a profile shows a real win. Row-group size and compression codec (zstd vs
snappy) are part of the format design.

## Converter page

Standalone static web page published alongside landing/analyzer, using the same
adapters: load any supported format (CSV/JSONL/compressed, any version) and
export to any other supported format/version.

## Migration

- Implement the compat package and facade (#4).
- Add v2-blackbox adapter for current format (#9).
- Add v3-blackbox adapter (#5).
- Migrate all Blackbox-internal names to v3-blackbox and switch the recorder to
  write v3 (#1, #8); v1/v2 remain readable.
- Regression guards for both naming sets in both formats and for every adapter's
  CSV/JSONL read/write round-trip (#3).
- Field coverage table: `0017-field-coverage-v2.csv` records the per-field decisions
  and current reader coverage.
