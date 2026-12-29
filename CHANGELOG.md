# BLACKBOX 5.11.0 — user changelog (from stable 4.3.1)

The preview is a major upgrade: the recorder, live overlay and analyzer now work together as a complete toolkit, with much more of the game’s real data, a built-in manual, and many reliability fixes. Existing 4.3.1 recordings, settings and delta times carry over.

---

## Recorder

- **Smaller recordings by default.** Takes now save as a compressed ZIP (about 8× smaller than CSV). CSV and JSONL are still available in the recorder menu, and the Converter can switch a take between formats.
- **More of what the game actually sends.**
  - The game’s sector lines and sector times.
  - The track outline and road data.
  - Fitted parts and Dyno slider values.
  - Your driver name for matching race results.
  - More race details: laps, position, gaps, lap validity, standing start, aborted race and route key.
  - Per-wheel grip, brake torque and brake temperature.
  - Wheel surfaces, so the analyzer knows what a wheel is on.
- **New best-lap offers.** In races, the recorder spots a new best for that race and car and offers **Save CSV**, **View**, **Not a real lap** or dismiss. The last three offers are kept; optional auto-save saves new best laps by themselves. Short/glitched laps are ignored, and **Not a real lap** removes a bad best from delta times.
- **Better saving.** Save shows a “Saving” state, asks for the file name/save location at the right time, and saves long takes without freezing the game. While a new take records, the previous take remains available as **Save (last)**.
- **Better recording control.** Auto-start when the car moves (off / once / always), stop after a period off-throttle with a quiet prompt, and a take stops itself before becoming too long.
- **View opens takes faster**, straight into the analyzer without rebuilding the file first.

---

## Live telemetry overlay

### Delta times and braking point

- **Race delta is much smarter:**
  - Keeps a **best** and a separate **standing-start best** for every race and car.
  - Can race against your **best**, **ideal lap**, **newest lap** or a **picked lap**.
  - Uses the game’s own facts: clean/not-clean laps, standing starts, quit races and route keys.
  - Protects against glitch laps, names laps, deletes single laps or whole races, and keeps the 10 fastest per car/race.
  - Save delta times on/off, back up and restore them, with a daily size check.
- **Braking point is richer:** BRAKE, TAP, HANDBRAKE, LIFT, THROTTLE and NOS cues, with configurable warning distance.
- **Sector splits flash on the delta** at the game’s sector lines, with a new-best/slower colour and this lap’s sector pips.
- **Free-roam delta in all four cities** — Bayview, Olympic City, Rockport and Palmont. Streets are split into fixed stretches; each stretch is timed by car and direction, the big number is your total since setting off, and a short line shows how each stretch went. Stops, resets, turns, car changes and races end the run.
- **Master switch** to disable all delta timing, braking point and live delta output without deleting saved times.
- **Live delta and braking point appear only when relevant**, and stay hidden when you turn them off.

### Overlay itself

- **Much fuller parts list:** delta, braking point, dial, speed/gear, RPM bar, pedals, boost/nitrous, tire slip, G-forces, race/lap and the last-8-seconds graph — each with multiple looks.
- **Presets:** Minimal, Racing, Everything, No speedo.
- **Layout improvements:** free-layout parts are resizable from their corners, wide two-column layout keeps part sizes, and each part trims its box to what it actually draws.
- **Easier to read:** separate **Backing** (background darkness) and **See-through** (whole overlay fading), borderless hover with outline/name/resize corner, **Values only**, RPM zones based on the car’s power band and shift point, and 60/30/15 FPS refresh.
- **Idle hiding:** the overlay hides itself in menus, shops, Photo mode and while the game HUD is hidden.
- **Menu search** filters the overlay’s settings as you type, and **Declutter** hides notes and tips.
- **Lock** lets clicks pass through to the game; **Shift + record key** locks/unlocks the recorder and overlay together.

---

## Analyzer

### New screens and analysis

- **Race results:** load race sheets (CSV or signed JSON), see places, cars, times, gaps, DNF/DQ, best laps and points, paired with your own recording where possible.
- **Laps & sections:** the game’s own sector lines and sector times, sector consistency, section-by-section grids and time-loss views.
- **Head to head:** compare any two laps side by side with charts, maps and corner-by-corner breakdowns.
- **Tune vs tune:** compare two groups of laps by tune, recording or car, with setup differences.
- **Corners:** full close-ups, per-bend tightest points, apex verdicts, off-road pop-ups, tire colours, sector lines, direction arrow, inside room, and an optional generated ideal line.
- **Charts & map:** the game’s real road under your laps, wider map support, heat maps, key-moment pins and a map key.
- **Replay:** the game’s own road with real widths and barriers, ghost-race cameras, speed control, fullscreen layout fix, off-road pop-ups, tire colours, key moments, and **city streets around free-roam drives in all four cities**.
- **Driving & car:** technique tips, race starts with a rating against your best same-car/tune start and phase breakdown, performance tests, gears and shifting, balance, surfaces, tires and brakes.
- **Tuning (experimental):**
  - **Dyno card** using the game’s own slider values, torque/power curves, gears, parts, brake balance and “what changed”.
  - **Tune planner** that moves the game’s Dyno sliders and shows the resulting power, gears, top speed and brakes using the game’s own rules and slider steps.
  - **Setup advice** based on measured issues, with a clear “likely / worth a try” confidence and slider values where recorded.
  - **Game save support:** load a save backup, view each car’s tune, plan changes and write one tune into a copy of the save.
  - Automatic-gearbox and online-race conditions are taken into account.

### Analyzer improvements

- **Stays responsive while loading:** loading is done in the background with a **Stop** button, the analyzer window opens before heavy work finishes, and the game stays controllable.
- **Smoother replay:** painting is cached and batched, so playback no longer lags.
- **Falls and resets are no longer drawn as road:** they do not add distance or fake map blobs. Older recordings without map data are matched to the right track by their course.
- **More reliable numbers:** road widths, barriers, tuning values and gear data come from the game’s own files/code. Unsupported or invented readings were removed.
- **Exports and sharing:** summary/full PDF reports, PNG pictures, interactive HTML reports, spreadsheets, corner PDFs/PNG/CSV, replay videos and standalone replay pages, share cards, game-session exports, backup/restore, and theme-styled exports.
- **Ask Claude:** ready-made questions, richer data summaries, an explicit “from the game / analyzer’s own reading / not known” sheet, and a paste-ready offline version.
- **Easier navigation:** Simple/Detailed/Full/Custom views, Declutter, Clear… with Undo, units and calibration, saved presets, sortable tables, collapsible long lists, searchable lists, exact start/finish trimming, circuit mode, Full/Common start alignment, and a Laps panel with quick picks.
- **Guided tour:** offered once to newcomers, and always under Help & guide.
- **Power on the road (experimental):** the power that really sped the car up, measured on your drives, beside the engine's curve (Driving & car).
- **Help inside the app:** updated Help & guide, column explanations under `?`, and a “what’s new” note after updates.

---

## Shared settings and storage

- **One shared storage** across extension, userscript and standalone analyzer: settings and recordings are no longer kept in separate stores.
- Settings, themes, overlay setup, keys and delta times all move with the **settings file** (export/import).
- Older settings, delta times and recordings are migrated automatically on update.
- **Full illustrated PDF manual** added for the whole BLACKBOX suite.

---

## Fixes worth knowing

- **WASD no longer hangs while you drive.** Nothing is stored while the car moves; new delta times are written once it stands. The free layout no longer waits for the graphics card.
- Saving ZIP/telemetry no longer freezes the game; long saves yield to the game and input.
- Best-lap saves and free-roam delta saves no longer block driving input.
- Analyzer loading, Viewer opening and replay responsiveness fixed.
- Lost ground after falls/resets no longer corrupts routes, distances or maps.
- Hidden or switched-off overlay parts are no longer drawn.
- Borderless, wide-layout, free-layout sizing and settings-search menu fixes.
- Race starts and performance tests now share the same timing method.
- Analyzer title now shows the take name without a duplicated file extension.
- **Accel Meter is retired/archived**; its job is covered by the new Live Telemetry overlay.

---

## Compatibility notes

- **Old recordings still open.** 4.3.1 takes, site exports, CSV and JSONL work; older recordings simply show fewer details where newer fields are missing (for example, the game’s road, sectors or fitted parts).
- **Default save format changed** from CSV to compressed ZIP. You can still select CSV or JSONL in the recorder menu.
- Features marked **experimental** include game-save editing, the tune planner/setup advice, race-start analysis and road-edge measurements.
