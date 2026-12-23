# Compat architecture plan

Status: in progress (2026-12-23). This is the working plan for splitting
`src/common/telemetry/compat/`; update it if findings change.

## Goal

Separate containers, format/version descriptors and final read/write pipelines.
No `canonical` jargon: the shared schema lives in `format/schema/TelemetrySchema.ts`
and types are `TelemetryTake` / `TelemetryColumns` / `TELEMETRY_COLUMNS`.

Every stable format version is locked in its own manifest under `context/formats/`.
Adding, removing or renaming a field needs a new version file with a row for every
added field (meaning, why added, what for, why we cannot do without it). During
development a temporary version may accumulate additions but must identify itself
as temporary. The running change list is `context/formats/CHANGES.md`.

## Target tree

```text
src/common/telemetry/compat/
├── index.ts                                   # public facade
├── container/
│   ├── TelemetryContainer.ts                  # common container contract
│   ├── csv/CsvContainer.ts                    # fast CSV parse/write, no field names
│   ├── jsonl/JsonlContainer.ts                # JSONL header + samples
│   └── zip/
│       ├── TelemetryZipContainer.ts           # ZIP: meta.json + telemetry.parquet
│       ├── ParquetFrameTable.ts               # columnar Parquet codec
│       └── ContainerMetadata.ts               # meta.json format/version/syntax
├── format/
│   ├── schema/TelemetrySchema.ts              # shared schema/units/meta-column rules
│   ├── blackbox/
│   │   ├── v1/BlackboxV1SourceTable.ts, BlackboxV1Format.ts
│   │   ├── v2/BlackboxV2SourceTable.ts, BlackboxV2Format.ts
│   │   └── v3/BlackboxV3SourceTable.ts, BlackboxV3Format.ts
│   └── site/
│       ├── telemetry/
│       │   ├── csv/v1/SiteTelemetryCsvV1SourceTable.ts, SiteTelemetryCsvV1Format.ts
│       │   └── jsonl/
│       │       ├── v7/..SiteTelemetryJsonlV7Format.ts
│       │       ├── v8/..
│       │       ├── v9/..
│       │       ├── v10/..
│       │       └── v11/..
│       └── lap-recorder/
│           └── csv/v1/SiteLapRecorderCsvV1SourceTable.ts, SiteLapRecorderCsvV1Format.ts
└── pipeline/
    ├── TelemetryPipeline.ts                   # dispatcher by (format, version, container)
    ├── blackbox/
    │   ├── v1/BlackboxV1CsvPipeline.ts, BlackboxV1JsonlPipeline.ts
    │   ├── v2/...
    │   └── v3/...
    ├── site/
    │   ├── telemetry/
    │   │   ├── csv/v1/SiteTelemetryCsvV1Pipeline.ts
    │   │   └── jsonl/v7..v11/SiteTelemetryJsonlVN Pipeline.ts
    │   └── lap-recorder/
    │       └── csv/v1/SiteLapRecorderCsvV1Pipeline.ts
    └── compressed/
        ├── v3-blackbox/CompressedV3BlackboxZipPipeline.ts
        └── v4-blackbox/CompressedV4BlackboxZipPipeline.ts   # temporary
```

Each pipeline is one format-version + container pair; no version branches inside
one pipeline. `TelemetryPipeline` only detects and dispatches.

## Site facts (checked 2026-12-23 from nfsu2.xyz)

- **Session recording export (telemetry recorder)** writes CSV (default 36 cols +
  opt-in Full CSV) and JSONL `rig-telemetry`. Current site `main.js` writes JSONL
  header `{ trace: 'rig-telemetry', version: 11, fields }` with 103 fields. Older
  JSONL versions exist (baseline v7 in our tests; docs mention v8 and v9 additions;
  v10/v11 followed).
- **Lap Recorder example widget** writes CSV only: `laps-<track>.csv`, 14 columns
  (`time_s,frame,track,lap,speed_kmh,rpm,gear,throttle,brake,steer,pos_x,pos_y,pos_z,slip_deg`).
- Site identifiers: JSONL header carries `trace` + `version`; CSV has no in-file
  version marker (only container header signature + external manifest).
- Duplicate site names for our fields: `shifts_up`/`shifts_down`/`impacts`/
  `impact_dv`/`impact_speed`/`impact_with`/`landings`/`landing_speed`/`landing_air`/
  `nitrous_starts`/`resets`/`repairs` vs our `events_*`; `dents` vs our
  `damage_dents`; site array `wheel_grip` vs our flat `wheel_grip_0..3`.
  Additional site fields not mapped by us: `hydraulics_state`, `hydraulics_mode`,
  `finish_reason`, `units`, `race_racers`, `last_lap_s`, `input_device`,
  `input_analog*`.

## Execution steps

1. Move schema to `format/schema/TelemetrySchema.ts` and rename types/constants
   (no `canonical` in names); update all imports.
2. Create container layer (`TelemetryContainer`, CSV/JSONL/ZIP classes), split
   compressed.ts into metadata/Parquet/ZIP classes; keep version 3 behavior.
3. Move format tables/adapters into `format/.../vN` folders; split site telemetry
   (CSV + JSONL v7..v11) from lap recorder CSV v1; handle site duplicate names.
4. Add per-format-version+container pipelines with optimized read/write; add
   `TelemetryPipeline` dispatcher.
5. Keep public facade `compat/index.ts` working; update project imports
   (`compat-in`, `analyzer`, `blackbox`, `converter`, `perf`, tests).
6. Split/update version manifests in `context/formats/` and `format-versions` test.
7. Run typecheck, tests, build (including `--experimental`).
8. Follow-up task: adapt the whole project to the new pipeline API and clean up
   the converter to use it.
