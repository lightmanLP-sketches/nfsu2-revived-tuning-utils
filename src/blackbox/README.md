# NFSU2 Blackbox

Records the game page's read-only `car` feed: **every message, every car field,
exactly as sent**. No sampling, no calculations, no derived columns. One row per
car message (one per game frame, about 60 a second). By default a take is saved as
a compressed ZIP (`meta.json`, `telemetry.parquet`, and `track.json` when the game's
track outline is in the take); CSV and JSONL can be selected in the recorder's ⚙ options.

Use it to compare tunings: each row has `gear`, `rpm`, `speed`, `speedFwd`,
`throttle`, `brake`, `clutch`, `accel.0` (forward acceleration, m/s²),
`boost`, `nitrous`, plus the rest of the car's own fields.

## Install (Chrome / Edge / Firefox, Manifest V3)

1. Build the unpacked extension: `npm install && npm run build` at the repo root.
2. Chromium: open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, click **Load unpacked** and pick `build/blackbox/extension`.
3. Firefox temporary: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and pick `build/blackbox/extension/manifest.json`. Lasts until Firefox restarts.
4. Reload the game page (`https://nfsu2.xyz/...`).
5. Wait for Play, then press **Record**. Press **Stop** to finish the take, then **Save** to download it.

When you click the **Save** button, Blackbox asks for a file name. The suggestion
says where and what you drove: the race (and whether it runs in reverse) or the
district in free roam, then the car and the time, for example
`Olympic Square reverse - 240SX 2026-12-14_23-30-05`. With nothing known it is
`nfsu2-blackbox-<time>` as before. The saved file uses the name you confirm and the
extension of the selected format (`.zip` by default, `.csv` or `.jsonl` otherwise).

The take does **not** download on Stop. Stop finishes the take and the Save
button downloads it when you want it (one take is kept at a time: the next
Stop replaces it). While a new take is recording, the Save button still holds the
**previous** take: the Save button then reads **Save (last)** (amber), its tooltip
names it as the previous take, and its file name says so:
`<name> - previous` (or `nfsu2-blackbox-<time>-prev`) with the selected extension.
The feed only runs while a
game is loaded; the panel shows `no feed` until the page answers.

**View** opens the analyzer with that same take already loaded, in a window
over the game - not full screen. Drag it by its title bar, resize it from the
bottom-right corner; it remembers its place and size. Like CSV, it is enabled as
soon as a take exists
(the previous one while a new take records). Close returns to the game, Escape
closes it too.

## Output formats

Each take can be saved in three formats, chosen in the recorder's ⚙ options:
compressed ZIP (default), CSV or JSONL. The compressed ZIP stores the metadata in
`meta.json`, the rows in `telemetry.parquet`, and the game's track outline (when present)
in its own `track.json`; CSV and JSONL carry the same columns and rows as below.

Columns are the feed message's own fields, flattened:

| Feed | Column |
|---|---|
| `speed` | `speed` |
| `accel[0]` | `accel.0` (x forward, y left, z up) |
| `wheels.spin[2]` | `wheels.spin.2` (0 FL, 1 FR, 2 RL, 3 RR) |
| `wheels.surface[0]` | `wheels.surface.0` |
| `events.shiftsUp` | `events.shiftsUp` |

First row: the column names. Every row after it: one car message, cells
separated by commas, CRLF line endings. Nothing else in the file - no comment
lines, no JSON, no quotes. Only the game's own values.

Only the car's own fields are recorded, plus the additions approved in the
field-coverage table. `recorder/RecorderFields.ts` holds the whitelist in
`CAR_FIELDS` - a name keeps that field and everything under it, so `wheels`
brings `wheels.spin.2` and `events.shiftsUp` is listed by itself. Besides the
car, the whitelist keeps `hydraulics` (the site's telemetry names
`hydraulics.state` and `hydraulics.mode`) and the additions listed in
`recorder/RecorderFields.ts` (`EXTRA_FIELDS`): `race.driftScore`, `race.kind`, `race.lap`,
`race.lastLap`, `race.name`, `race.progress`, `track`, `map`, `district`,
`state.finished`, `race.lapTime`, `race.raceTime`, the lap facts (`race.reverse`,
`race.laps`, `race.length`, `race.position`, `race.routeKey`, `race.standingStart`,
`race.lapValid`, `race.aborted`, the gaps ahead and behind) and the game's `sector`
crossings (`recorder/TrackData.ts`; see `context/history/0024-0024-blackbox-5-port.md`).
Everything else is left out: the feed envelope (`nfsu2`,
`v`), other `state.*` fields (pause is capture-only, not a column), `units`,
`input.*`, `police`, `camera`, `traffic`, `rain`, `wet`, the police counters
in `events`, and any other `race.*` field. A field the game adds later is ignored until it is
added to the whitelist.

Every column is written on every row, at the full precision the feed sends. In
CSV the file is plain text, not compressed: unchanged values are not blanked and
there is no `~` sentinel.

## Optional car data (sparse snapshots)

Car facts from the game's `car-info` message are **not** feed columns and are
**optional**: a take has them only when the recorder got a `car-info` message
for the car being driven. When they exist, the recorder writes a complete
snapshot as snake_case `info_*` columns on the first row, and again on **every row where
any recorded car fact differs from the last snapshot**; rows in between leave
`info_*` blank. A take can therefore hold several tunes or cars, and each diff gets
a fresh full snapshot. This is the only accepted one-row-per-change
exception; all other columns stay plain full CSV with no blanking or `~`.
A take without matching car-info writes no car-fact columns at all - the
analyzer then reports that the optional car data is absent. Legacy recordings with
dotted `info.*` columns remain readable through compat; new recordings never write dots.

- **Take metadata (separate from car data):** `recorded_at` is the recorder's
  wall-clock start, written once on the first row whenever a take exists;
  `best_lap` is an optional extra fact on that row. Neither is game telemetry.
- **Car facts kept:** `info_drivetrain`, `info_rear_share`, `info_mass`,
  `info_power`, `info_top_speed`, `info_gears`, `info_gear_ratios_*`,
  `info_reverse_ratio`, `info_final_drive_*`, `info_curve_rpm_*`, `info_curve_torque_*`,
  `info_nitrous_max`, `info_boost_max`, `info_dyno_setup`, `info_dyno_custom`,
  `info_dyno_sliders_*`, `info_upgrades_*`, `info_route_*`, `info_driver`.
- **Not kept:** `info_name` (the car name comes from the feed's `carModel`),
  and cosmetic labels `info_rating` and `info_stance_*` (`stance` may only
  change looks). `info_dyno_setup`/`info_dyno_custom` are recorded as a tune
  label (shown, not counted as a tune change).
- The analyzer reads the optional block in `src/analyzer/car-info.ts` using
  snake_case canonical names (`drivetrain`, `rear_share`, `mass`, `power`,
  `top_speed`, `gears`, `gear_ratios`, `reverse_ratio`, `final_drive`, `curve_rpm`,
  `curve_torque`, `nitrous_max`, `boost_max`, `dyno_setup`, `dyno_custom`,
  `sliders`, `upgrades`), with `recorded_at`/`best_lap` as separate metadata.

## Compatible CSVs

The analyzer reads the site's built-in Telemetry recorder export, which the smaller Lap recorder
CSV is a subset of, as well as Blackbox takes. Both are read into the
same columns (`time_s`, `speed_mps`, `pos_x`, `slip_deg` and so on), so takes of
either kind can be dropped together and compared directly:

- a Telemetry recorder or Lap recorder file needs nothing; its columns already are
  those columns;
- a Blackbox take is renamed on the way in (`time` to `time_s`, `pos.0` to
  `pos_x`, `wheels.slipLong.2` to `wheel_slip_long_2`), and its radians become
  degrees for `slip_deg` and `steer_deg`.

A take is stored in those columns, so a saved backup or shared report opens
without the converter. Columns a file does not carry stay missing, so the stats
that depend on them (wheelspin, lock, g, crashes) read as unavailable rather
than wrong.

**Export tab → Other loggers → CSV** writes the runs on screen back out
in the site's built-in Telemetry recorder export columns.

## Notes

- **Start when the car moves** auto-starts a recording once the car is driving
  and moving faster than 1 m/s (3.6 km/h) - not when it spawns on the grid.
  The panel has modes `off`, `once` and `every time`, a `stop after N s off
  throttle` checkbox (with a quiet Save pop-up), and a ⚙ options menu for
  presets, visible buttons, opacity, scale, borderless/slim/shrink, lock,
  reset position, timings and the record/lock shortcut. While the game is
  paused, no rows are appended.
- **Live button / overlay**: part of the panel markup for the userscript and
  extension hosts, hidden unless the separate live telemetry module is present
  and running. That module lives outside Blackbox in `src/live/` and draws its
  parts on its own canvas, with stacked or free layouts and an add-on API
  (`window.SLPTuningUtils_NFSU2Live.addPart`). The widget target has no Live
  button and no overlay; live telemetry is delivered as a telemetry-only widget,
  and the recorder works without it. In the widget target, lap times and delta are
  shown only by the Blackbox widget (`targets/widget/lap-delta-view.ts`), switched
  by `show_lap_times` / universal `delta_enabled` under "Lap times and delta"; the
  widget also has the `force_english` setting.
- **Fonts/assets**: Saira Semi Condensed and icons live under
  `resources/blackbox` (Git LFS); the extension ships fonts as files, while the
  userscript and widget inline them in the bundle.
- **Full screen**: the game puts `#stage` in the browser's top layer, where no
  `z-index` can reach over it. The panel is therefore moved inside whatever
  element the game fullscreens (and back to the page when full screen ends), so
  it stays visible and draggable while playing.
- Rows are held in memory and the file is built on Stop, so a long session uses
  some memory (300,000 rows is about 1 h 20 min at 60 Hz; it stops there and
  keeps the take, ready for the Save button).
- **No autosave**: Stop never downloads anything by itself. Download the take
  with Save before starting a new recording, since the next Stop replaces it.
- The panel never takes keyboard focus (its buttons and checkbox are skipped by
  Tab and give focus back on click), so the game keeps receiving every key.
- **View** embeds `analyzer.html` in an iframe in a movable window and sends it the
  take over `postMessage`; the page's data stays in this browser. The analyzer
  reads and stores the take exactly as if the file had been dropped on it, and
  already-loaded takes are not added twice.
- Nothing is sent anywhere and nothing on the page is changed; the only input is
  the page's documented read-only feed.

## Files

Each piece is its own module; the folders say what a module is about.

| Folder / file | What it does |
|---|---|
| `manifest.json` | name, version, author, matches; permissions and icons for the extension |
| `targets/` | extension, userscript and widget entry points, analyzer viewer/host, analyzer page handoff |
| **recorder/** | the data, no screen |
| `recorder/Recorder.ts` | recording, CSV export, dynamic columns, auto start, idle stop and optional sparse `info_*` snapshots |
| `recorder/RecorderFeed.ts`, `recorder/RecorderFields.ts` | feed subscription and the field whitelist / approved extra fields |
| `recorder/LapRecordGuard.ts`, `recorder/PlaceFormatter.ts` | stored lap validation and descriptive file-name formatting |
| `recorder/BestLapRecorder.ts` | best-lap capture to a take, saved in the telemetry or best-lap format (`SLPTuningUtils_NFSU2BestLap`) |
| **../delta/** | shared delta domain service (`SLPTuningUtils_NFSU2Delta`) |
| `delta/DeltaRuntime.ts`, `delta/DeltaTracker.ts` | page API, feed wiring, timing and targets |
| `delta/DeltaLapStore.ts`, `delta/DeltaGeometry.ts`, `delta/DeltaIdealBuilder.ts` | saved laps, route geometry/window and ideal lap |
| **ui/** | the recorder panel and its menus |
| `ui/panel.ts`, `ui/control.ts` | panel markup, buttons, prompts and recorder wiring |
| `ui/panel-drag.ts` | dragging, minimizing, full screen |
| `ui/options.ts` | recorder ⚙ menu settings |
| `ui/best-offer.ts` | ★ New best row on the recorder |
| `ui/updater.ts` | once-per-launch update check and update row |
| `ui/start.ts` | host-free startup: delta, best-lap, feed, recorder, panel, settings and options |
| **settings/** | shared settings (`SLPTuningUtils_NFSU2Common`) |
| `settings/index.ts`, `settings/contracts.ts` | wires shared sections and typed contracts, publishes Common/Theme services to the page bridge |
| `settings/store.ts` | shared store (`nfsu2-blackbox-common`) and migration |
| `settings/live-settings.ts` | the live overlay's settings, asked for over the page bridge (Settings file, reset) |
| `../common/storage/` | where every setting is kept: the extension's or userscript manager's storage, never the page's `localStorage` |
| `../common/ui/page-mount.ts` | the one place on the page the windows are put in (the site's extension overlay) |
| `settings/context.ts` | shared context, mounts, listeners and change notification |
| `settings/menu.ts` | section menu and synchronization across copies |
| `settings/keys.ts` | record/save keys |
| `settings/themes.ts`, `theme-look.ts`, `theme-maker.ts`, `theme-section.ts` | themes, CSS application, editor and theme section |
| `settings/delta-section.ts`, `size-check.ts` | delta settings UI and daily storage check |
| `settings/settings-file.ts`, `util.ts` | export/import/reset all and helpers |
| **analyzer/** | modular analyzer loaded by the View hosts (see `src/analyzer/README.md`) |
| **common/** and **resources/blackbox** | project-bound shared pieces: telemetry compatibility (`common/telemetry/compat-in.ts`, `compat-out.ts`, `reverse-tracks.ts`), feed relay/page bridge (`common/feed.ts`, `common/bridge/`), browser helpers (`common/io/`, `common/ui/`) and LFS fonts/icons |
| **lib/** | generic helpers only (`lib/csv.ts`): column flattening and CSV export |
| **live/** | separate live telemetry module built from `src/live/targets/` (see `src/live/README.md`) |
