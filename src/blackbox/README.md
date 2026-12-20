# NFSU2 Blackbox

Records the game page's read-only `car` feed as a plain CSV: **every message,
every car field, exactly as sent**. No sampling, no calculations, no derived
columns. One CSV row per car message (one per game frame, about 60 a second).

Use it to compare tunings: each row has `gear`, `rpm`, `speed`, `speedFwd`,
`throttle`, `brake`, `clutch`, `accel.0` (forward acceleration, m/s²),
`boost`, `nitrous`, plus the rest of the car's own fields.

## Install (Chrome / Edge, Manifest V3)

1. Build the unpacked extension: `npm install && npm run build` at the repo root.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode**.
4. **Load unpacked** → pick `build/blackbox/extension`.
5. Reload the game page (`https://nfsu2.xyz/...`).
5. Wait for Play, then press **Record**. Press **Stop** to save the CSV.

When you click the CSV button, Blackbox asks for a file name. The suggestion
says where and what you drove: the race (and whether it runs in reverse) or the
district in free roam, then the car and the time, for example
`Olympic Square reverse - 240SX 2026-12-14_23-30-05`. With nothing known it is
`nfsu2-blackbox-<time>` as before. The saved file uses the name you confirm and
a `.csv` extension.

The CSV does **not** download on Stop. Stop finishes the take and the CSV
button downloads it when you want it (one take is kept at a time: the next
Stop replaces it). While a new take is recording, the CSV button still holds the
**previous** take: the CSV button then reads **CSV (last)** (amber), its tooltip
names it as the previous take, and its file name says so:
`previous - <name>.csv` (or `nfsu2-blackbox-prev-<time>.csv`).
The feed only runs while a
game is loaded; the panel shows `no feed` until the page answers.

**View** opens the analyzer with that same take already loaded, in a window
over the game - not full screen. Drag it by its title bar, resize it from the
bottom-right corner; it remembers its place and size. Like CSV, it is enabled as
soon as a take exists
(the previous one while a new take records). Close returns to the game, Escape
closes it too.

## The CSV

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
field-coverage table. `core/recorder.ts` holds the whitelist in
`CAR_FIELDS` - a name keeps that field and everything under it, so `wheels`
brings `wheels.spin.2` and `events.shiftsUp` is listed by itself. Besides the
car, the whitelist keeps `hydraulics` (the site's telemetry names
`hydraulics.state` and `hydraulics.mode`) and the additions listed in
`core/extra-fields.ts`: `race.driftScore`, `race.kind`, `race.lap`,
`race.lastLap`, `race.name`, `race.progress`, `track`, `map` and `district`.
Everything else is left out: the feed envelope (`nfsu2`,
`v`), `state`, `units`, `input.*`, `police`,
`camera`, `traffic`, `rain`, `wet`, the police counters in `events`, and
any other `race.*` field. A field the game adds later is ignored until it is
added to the whitelist.

Every column is written on every row, at the full precision the feed sends. The
file is plain CSV, not a compressed format: unchanged values are not blanked and
there is no `~` sentinel.

## Optional car data (blackbox merge plan)

Car facts from the game's `car-info` message are **not** feed columns and are
**optional**: a take has them only when the recorder got a `car-info` message
for the car being driven. When they exist, write a complete snapshot as
`info.*` columns on **one row per car/tune state**: the first row of the take,
then again on the single row where the car or tune (any car fact) changes;
rows in between leave `info.*` blank. A take can therefore hold several tunes
or cars. This is the only accepted one-row-per-change exception; all other
columns stay plain full CSV with no blanking or `~`. A take without matching
car-info writes no car-fact columns at all - the analyzer then reports that
the optional car data is absent.

- **Take metadata (separate from car data):** `info.recordedAt` is the
  recorder's wall-clock start, written once on the first row whenever a take
  exists; `info.bestLap` is an optional extra fact. Neither is game telemetry.
- **Car facts kept:** `info.drivetrain`, `info.rearShare`, `info.mass`,
  `info.power`, `info.topSpeed`, `info.gears`, `info.gearRatios.*`,
  `info.reverseRatio`, `info.finalDrive.*`, `info.curve.rpm.*`, `info.curve.torque.*`,
  `info.nitrousMax`, `info.boostMax`, `info.dyno.setup`, `info.dyno.custom`.
- **Not kept:** `info.name` (the car name comes from the feed's `carModel`),
  and cosmetic labels `info.rating` and `info.stance.*` (`stance` may only
  change looks). `info.dyno.setup`/`info.dyno.custom` are recorded as a tune
  label (shown, not counted as a tune change).
- The analyzer reads the optional block in `src/analyzer/car-info.ts` using
  snake_case canonical names (`drivetrain`, `rear_share`, `mass`, `power`,
  `top_speed`, `gears`, `gear_ratios`, `reverse_ratio`, `final_drive`, `curve_rpm`,
  `curve_torque`, `nitrous_max`, `boost_max`, `dyno_setup`, `dyno_custom`),
  with `recorded_at`/`best_lap` as separate metadata.

## Compatible CSVs

The analyzer reads the site's session export, which the smaller lap recorder
column set is a subset of, as well as Blackbox takes. Both are read into the
same columns (`time_s`, `speed_mps`, `pos_x`, `slip_deg` and so on), so takes of
either kind can be dropped together and compared directly:

- a site export or lap recorder file needs nothing; its columns already are
  those columns;
- a Blackbox take is renamed on the way in (`time` to `time_s`, `pos.0` to
  `pos_x`, `wheels.slipLong.2` to `wheel_slip_long_2`), and its radians become
  degrees for `slip_deg` and `steer_deg`.

A take is stored in those columns, so a saved backup or shared report opens
without the converter. Columns a file does not carry stay missing, so the stats
that depend on them (wheelspin, lock, g, crashes) read as unavailable rather
than wrong.

**Export tab → Other loggers → CSV** writes the runs on screen back out as a
site session export.

## Notes

- **Start when the car moves** auto-starts a recording once the car is driving
  and moving faster than 1 m/s (3.6 km/h) - not when it spawns on the grid. It
  is one shot: firing unticks the option, so it never starts on its own again
  until it is ticked again. It does not stop on its own; press Stop when done.
- **Full screen**: the game puts `#stage` in the browser's top layer, where no
  `z-index` can reach over it. The panel is therefore moved inside whatever
  element the game fullscreens (and back to the page when full screen ends), so
  it stays visible and draggable while playing.
- Rows are held in memory and the file is built on Stop, so a long session uses
  some memory (300,000 rows is about 1 h 20 min at 60 Hz; it stops there and
  keeps the take, ready for the CSV button).
- **No autosave**: Stop never downloads anything by itself. Download the take
  with CSV before starting a new recording, since the next Stop replaces it.
- The panel never takes keyboard focus (its buttons and checkbox are skipped by
  Tab and give focus back on click), so the game keeps receiving every key.
- **View** embeds `analyzer.html` in an iframe in a movable window and sends it the
  take over `postMessage`; the page's data stays in this browser. The analyzer
  reads and stores the take exactly as if the file had been dropped on it, and
  already-loaded takes are not added twice.
- Nothing is sent anywhere and nothing on the page is changed; the only input is
  the page's documented read-only feed.

## Files

| File | What it does |
|---|---|
| `manifest.json` | MV3 manifest, content script on `nfsu2.xyz`; the analyzer page is a web-accessible resource so the panel can frame it |
| `feed.js` | sends `car-on`, re-sends until `feed-ready`, passes feed messages on |
| `csv.js` | flattening a message into columns, building the file |
| `blackbox.js` | the panel, recording, CSV download, analyzer preview |
| `blackbox.css` | panel and analyzer overlay styling |
| `analyzer.html` | analyzer interface and inert copy of the app source used when exporting interactive reports |
| `analyzer.js` | shared analyzer application, loaded externally for MV3 compatibility; supports standalone and isolated embedded modes |
| `compat-in.js` | reads a Blackbox take or another logger's CSV and rewrites it in the site's columns |
| `compat-out.js` | writes the runs on screen as the site's session export |
