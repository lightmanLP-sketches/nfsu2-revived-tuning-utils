# Analyzer

BLACKBOX Analyzer: the standalone analyzer page and the analyzer rendered inside
the widget/userscript. All state for one analyzer lives in `app/index.ts`; the
rest of the tree is organized as small ES/TS modules with explicit dependencies
(factories take the structs they need from `contracts.ts`, never shared globals
or concatenated source files).

## Entry points and shell

- `standalone.ts` — mounts the analyzer against the page's own document.
- `index.html` / `app.css` — page shell (top bar, dialogs, dock/view containers)
  and the single merged analyzer stylesheet (all 4.2 theme variants included).
- `contracts.ts` — `Sel`, `View`, `Clock`, `Themeish`, `Scope` accessor
  structs passed between modules so state keeps one owner.
- `draw.ts` — canvas primitives, theme palette, map/diff/pedal/section drawing,
  projectors, table image layout and line charts.
- `format.ts` — number/time/speed/unit formatters and helpers.
- `storage.ts` — localStorage/local database wrapper; `settings/` holds default
  settings (`defaults.ts`), view levels (`levels.ts`) and validated settings-file
  import/export (`personal.ts`).

## Reading and analysis

- `parse.ts`, `feed-columns.ts` — CSV/JSONL readers; compat resolves all
  recording/feed columns to canonical names, while `feed-columns.ts` handles
  dynamic `info_*` car-fact columns, input detection, pedal/steering calibration and persistence of recordings.
  Feed CSV rows are plain and full: every column is written on every row; the
  analyzer has no blank/`~` carry-forward (CSV is not a compressed format,
  REG-0003). `blankNumericToNull` only turns sparse empty numeric cells into
  `null`.
- **`car-info.ts` — optional car data block.** Car facts from the game's
  `car-info` message are separate from feed columns and may be absent (old
  recorder, built-in site Telemetry recorder export, or no matching car-info): `takeCarInfos()` returns
  all row-scoped snapshots (one complete snapshot row on the take's first row
  and at each car/tune change), and `infoAt()` the active one at a sample;
  when absent they return `null` and screens/analysis degrade gracefully
  (measured gearing fallback, unknown tune, "no car data" note). `recordedAt` /
  `bestLap` are separate take metadata read by `takeRecordedAt`/`takeBestLap`,
  not car data and not stored on `CarInfo`. Canonical field names are
  snake_case like the site's `suggested` columns (`rear_share`, `gear_ratios`,
  `reverse_ratio`, `final_drive`, `curve_rpm`, `curve_torque`, `nitrous_max`,
  `boost_max`, `dyno_setup`, `dyno_custom`); legacy dotted `info.*` names are normalized to `info_*` by compat; `info_name` and cosmetic
  stance/rating fields are not kept. `Dyno slot` is shown as a label, not
  counted as tune evidence (`analysis/tuning.ts` `labelsOf`/`labelChanges`).
  Car facts are the sole optional one-row block: one complete snapshot row at
  take start and at each car/tune change; blank/`~` cells never count as facts.
- `routes.ts` — grouping recordings into routes, lap/sprint slicing, start and
  finish trimming (`trimSeg`), late-start alignment (`syncStarts`/`clamp`), game
  route names (`gameName`).
- `stats.ts` — per-lap statistics, events (`Bump`/`Impact`), corners and corner
  names (including manual corners), section splits, segment/detail queries.
- `groups.ts` — tune group aggregation (best/average) and verdicts.
- `analysis/` — `yaw.ts`, `balance.ts`, `best-possible.ts` (dynamic programming
  ideal lap with bad-spot and join constraints), `tuning.ts` (tune identity,
  setup facts, changes).
- `features/` — `performance.ts` (0–100, 100–200, 0–200, 400 m, braking),
  `gears.ts` (engine curve/gearing or measured pull, shift points).
- `app/library.ts` — adapters wiring the analysis functions to the current
  settings/route; `app/index.ts` builds all controllers and owns the state.

## Screens and controls

- `screens/shell.ts`, `screens/nav.ts`, `screens/index.ts` — tab registry and
  shared screen chrome (`h`, `add`, `card`, `selected`); the tab list is
  `overview`, `laps`, `versus`, `groups`, `corners`, `charts`, `replay`,
  `driving`, `tuning`, `export`, `ask`, `settings`, `guide`.
- `screens/{overview,laps,versus,tune,corners,chartmap,driving,car,tuning,share,settings}.ts`
  — the analyzer screens; `screens/{charts,map}.ts` are shared display helpers
  retained from the modular baseline (there is no separate Setups tab: tuning
  owns setups).
- `display/` — `options.ts` (section show/hide + Display menu/more bar),
  `tables.ts` (sortable tables, folded long lists, find box), `laps.ts` (laps
  panel and quick picks).
- `ui/` — `frame.ts` (render loop, tab switch, toolbar, dock), `listeners.ts`
  (all delegated DOM handlers), `actions.ts` (export/view/ask actions),
  `busy.ts` (busy overlay, split/columns layout), `runs.ts`, `toolbar.ts`,
  `start.ts` (boot and Blackbox iframe bridge), `loading.ts`, `presets.ts`,
  `reference.ts`, `nitrous.ts`, `settings-actions.ts`, `cropper.ts` (exact
  start/finish dialog), `tour.ts` (global and local guide controller, placement).
- `help/` — `content.ts` (guide/tips copy), `tips.ts` (`?` markers and floating
  `#tip`), `guide.ts` (Help & guide screen and local guide controls), `tour-steps.ts`
  (global tour steps), `local-guides.ts` (per-screen and Start & finish guides).
- `tables/` — `tables.ts` core cell/table HTML builder, `tables/data.ts` all
  screen/export table descriptors.
- `theme/` — `themes.ts` (theme models/custom theme validation), `apply.ts`
  (CSS theme palette application), `editor.ts` (theme maker UI state).

## Replay, stage and export

- `replay.ts` — replay timing (duration, alignment, `clipOff`, `carState`,
  `momentTimes/Now`), facade over `replay/`.
- `replay/road.ts` — one wide road band per track and line widening ×2/×4 with
  smooth clamping; `replay/draw.ts` — cars, trails, HUD, tower, nitro/tyres,
  braking effects, key-moment pins.
- `app/replay.ts` — replay screen controls (cameras, trails, rate slider,
  timeline, HUD, gap graph, video options).
- `stage/corner.ts` — interactive corner close-up stage (zoom/pan, play,
  highlight, line style, tires).
- `report/` — report layout/parts/docs/emit, PDF writer (`pdf/`), PNG images and
  share card (`images.ts`), image theme swap (`theme.ts`), route line/coverage,
  corner close-up (`corner-closeup.ts`).
- `save/` — CSV/corner exports (`csv.ts`), backup zip (`backup.ts`), browser/host
  file delivery (`host.ts`), interactive report (`report-page.ts`), replay page
  (`replay-page.ts`), ghost replay video (`video.ts`).
- `claude.ts` — Ask Claude ready questions, summaries and prompt builder.

## Build and tests

- Build/typecheck glue and the in-page hosts live outside this folder (see
  `src/meta/scripts/build.mjs`, `src/blackbox/targets/*`); analyzer sources stay readable
  and are bundled/minified only at build time.
- Analyzer tests live in `src/meta/tests/` (`analyzer-architecture.test.ts` guards real
  module boundaries / rejects shared-scope concatenation; `analyzer-4.2-core.test.ts`
  covers the 4.2 analysis features, plus the existing regression suites).
