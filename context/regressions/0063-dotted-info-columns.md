# REG-0063 — Car-info columns kept legacy dotted names

- **Status:** fixed
- **Area:** blackbox / recorder, telemetry compat, analyzer
- **Source:** src/blackbox/recorder/Recorder.ts, src/common/telemetry/compat/format/blackbox/InfoColumns.ts, src/analyzer/car-info.ts
- **Guard:** `src/meta/tests/recorder-track-data.test.ts` — "car-info columns are snake_case, never dotted (REG-0063)"; `src/meta/tests/compat-adapters.test.ts` — "legacy dotted info columns normalize to snake_case in both containers (REG-0063)"

## What regressed

The recorder still wrote the optional car-info snapshots as legacy dotted names
(`info.power`, `info.gearRatios.0`, `info.dyno.sliders.frontSprings`), although v3/v4
telemetry already used site snake_case. Dynamic `info.*` columns bypassed the versioned
compat tables and kept the old spelling in recordings, compressed metadata and the
analyzer.

## Fix

Current recorder writes canonical snake_case car-info columns: `info_power`,
`info_gear_ratios_0`, `info_dyno_sliders_front_springs`, `info_upgrades_engine`,
`info_route_track`, `info_driver`, etc. `recorded_at` and `best_lap` stay as they are.
Legacy v1/v2/v3/v4 text takes with dotted `info.*` columns are normalized to the same
canonical names on read by compat and by the analyzer reader; compressed metadata is
normalized the same way. There is one naming table in
`src/common/telemetry/compat/format/blackbox/InfoColumns.ts`.
