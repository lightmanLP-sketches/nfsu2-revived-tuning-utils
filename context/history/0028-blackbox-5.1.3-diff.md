# BLACKBOX 5.1.3 feature documentation — diff vs 4.2 and `experimental/main`

- **New spec:** `context/history/0021-specs/BLACKBOX-5.1.3-feature-documentation.pdf`
  - 59 pages, 15,267,929 bytes, created 20 Dec 2026
  - sha256 of 4.2 copy (private) was `d3f6b12c922148e7d55e72044b0bd4fc4e91241eebf1dca24e687fb2f934bf2e`,
    identical to `context/history/0021-specs/BLACKBOX-4.2-feature-documentation.pdf`;
    the duplicate private 4.2 copy was removed, the repo copy stays in history.
- **Previous spec:** `context/history/0021-specs/BLACKBOX-4.2-feature-documentation.pdf` / `.txt`
  - 46 pages, 11,044,041 bytes, created 19 Dec 2026
- **Code baseline:** `experimental/main` @ `8bb6f35` (manifests report **4.2.1**)
- **Text extract used for the diff:** `.tmp/bb513.txt`

## Short answer

The 5.1.3 document is the **same 4.2 documentation reissued for BLACKBOX 5.1.3**:
sections 01–13 are the same, with additions throughout. Relative to the last
known PDF, 5.1.3 adds a new data layer from the game (BLACKBOX 4.3+), sector
splits on the live delta, the game's track outline and sectors in the analyzer,
race results sheets, race story, Dyno card / Setup advice (experimental),
Declutter, and many smaller analyzer features. Relative to the current
`experimental/main` (4.2.1), almost all of this 4.3–5.1.3 functionality is
**not implemented yet**.

## Repo housekeeping done

- Deleted `.local/private/BLACKBOX-4.2-feature-documentation.pdf` (exact duplicate
  of the LFS-committed file in `context/history/0021-specs/`).
- Kept `context/history/0021-specs/BLACKBOX-5.1.3-feature-documentation.pdf`.

## 1. New data recorded from the game (BLACKBOX 4.3+, game feed from 19 Dec 2026)

Not present in 4.2 / not in `experimental/main`:

- `info.dyno.sliders.*` — Dyno sliders, −1…1: springs, shocks, sway bars,
  lowering, steering, final drive, gears, nitrous, brake bias, tire grip,
  downforce, ECU, turbo.
- `info.upgrades.*` — parts fitted, level 0–3 each.
- Per wheel: `wheels.grip.0..3` (1 = full grip on dry tarmac), brake torque,
  brake temperature (°C).
- Surface under each wheel.
- Lap flags: `race.lapValid`, `race.standingStart`, `race.aborted`,
  `race.routeKey`.
- Game sector crossings: `sector.lap`, `sector.n`, `sector.ms`, `sector.lapMs`,
  `sector.bestMs`, `sector.deltaMs`, `sector.pb`, `sector.valid`.
- Game track outline on the first row: `info.route.points` (up to 256 points,
  x/y metres, same frame as `pos`), length, closed flag, sector line positions.
- Driver name in the game standings: `info.driver` (used to find your row in a
  race sheet).
- Standings feed is requested by BLACKBOX for sector times and the track outline
  (races only).

Storage / runtime changes:

- From 4.3 every setting lives in extension/userscript-manager storage, never in
  the game site's storage; old settings migrate automatically on first 4.3 start
  and are removed from the site.
- Userscript runs in its manager's isolated world; settings in manager storage.
- Widget exports up to 64 MB (CSV, JSON, text, PNG, PDF, video, zip), web pages
  such as the interactive report are saved from the extension/standalone.
- Recordings from before 4.3 still load, with fallbacks: grey road built from
  your laps, your own sections instead of game sectors, Setup advice in words
  without slider values, no ideal line.

## 2. Recorder

- Same recording, best-lap offer, auto start/stop, CSV columns as 4.2, plus:
  - Dyno sliders, upgrades, tyre/brake data, surface, lap flags, game sectors and
    game outline in the CSV (see above).
  - "Save delta times" on the overlay side; storage moved off the game site.
  - `Declutter in the game` (recorder menu, off by default): hides notes and tips
    in recorder and live menus plus the overlay fit hint; warnings and update
    prompts stay.
  - Update flow references `nfsu2-blackbox-5.1.3.zip`; update check described the
    same as 4.2 (Back up, Download, What's new, Later, Skip).

## 3. Live overlay

- **Sector splits on the Delta part**: at each of the game's three sector lines
  the split shows for ~4 seconds (time and gap to your best of that sector this
  session): purple = new best, green = quicker, amber = slower, marked not clean
  if the game says so. Then the live delta returns. Three small pips after DELTA
  show this lap's sectors so far. Both Full and Compact looks; toggle
  `Flash the game's sector times` under Delta times.
- **Last sector at the finish line**: split arrives with the lap time; Full shows
  it on the lap flash's bottom line for 2.5 s, Compact shows split for 2 s then
  the lap.
- **Revs colouring**: green below peak torque, amber in the power band, red when
  it is time to change up — from the car's torque curve and gearing for the
  current gear (shift lights flash); scale ends at the limiter, not the red line.
- Delta times section additions:
  - Race against: best / ideal / newest / picked lap; picked lap applies only in
    its own race and car.
  - Save delta times toggle; saved-list folding, lap names, Keep 10 fastest,
    Delete race, Clear all, free-roam runs legacy group, daily 500 MB check.
  - Backup/restore delta times file (`blackbox-delta-times-<date>.json`);
    restore merges, never deletes.
- `Declutter in the game` hides notes/tips in the overlay menu.

## 4. Analyzer (new in 5.1.3 vs 4.2)

### Game data driven

- **The game's own road**: outline from recordings 4.3+, smoothed at standard
  16 m width (game gives no width), widened where lines go wider, with sector
  lines and direction arrow. Used on every map, Corners and Replay. Without an
  outline: grey road from the reference lap.
- **Ideal line (generated)** — opt-in checkbox (off by default, needs the game's
  road) in Corners and Replay: minimum-curvature line solved on the road centre
  line with a standard-width corridor, widened where your laps went, minus 1.5 m
  for the car; dashed white, with its limitations note; spreads with
  Line difference ±2 / ±4.
- **Zoom on every map**: `+ - Fit`, Ctrl+wheel or pinch, drag; owned Line width
  per map. Also on Overview, Laps & sections, Head to head, Tune vs tune and the
  own-stretch picker.
- **Game sectors**: default section columns on circuits recorded with 4.3; lines
  sit exactly where the recordings crossed the game's sector lines; cells use the
  game's own sector times; new-best marker and not-clean laps never best of a
  column; Sector consistency card (best, typical, spread, gain, best possible
  from best sectors).
- **Overview additions**:
  - `Most to gain` (recordings 4.3+): game sector where typical time is furthest
    from your best, with best possible lap from best sectors.
  - `Race story` (Full view): place and gaps to cars ahead/behind through the
    race, every place gained/lost.

### Race results

- New screen/data type: signed online-race result sheets from nfsu2.xyz
  (game F9 → Friends & crews, last five; link/JSON or CSV). Drop in with
  recordings.
- Shows track, mode, laps, date, every driver's place, car, total time, gap,
  DNF/DQ, best laps, points, `Signed sheet` badge (signature shown, not verified
  offline).
- Pairs your recording to a sheet (same track and laps, recorded around the
  sheet time): by `info.driver` (4.3+), else by race clock at finish, else by
  place and car; marks row `you`, adds `Vs you` and `Open my recording`.
  Without a recording, `Your name in race sheets` in Settings marks your row.
- Up to 50 sheets kept in browser; Remove per sheet; race story shown under each
  paired sheet; Overview line with finishing place.
- `Races without a result sheet` list for online-race recordings without a sheet.

### Screens

- **Corners**:
  - Display panel (under player, remembered): Lines whole / So far; Camera free /
    Follow one car (drag or Fit leaves it); Car tags; Inputs boxes; Dashboard;
    Brake points, Slowest points, Full throttle points, Tightest point, Sector
    lines, Direction arrow; Slow motion at apex (within 25 m of that car's slowest
    point); speed from Replay's 0.1×–8× slider.
  - Tightest point per bend (diamond + dashed bar + label outside road); S-bends
    and double-tightening corners get one per bend.
  - **Apex verdict**: early / on apex / late by metres from the road centre
    (or slowest point without the game's road); >8 m = early/late; only one-way
    corners ≥40°, within 40 m of the tightest point; not for S-bends/sweepers.
  - Tires on the cars (colours as in replay, on by default).
  - Line difference ±2 / ±4; line width shared with Replay/maps.
- **Charts & map**:
  - Map values add `surface` and `brake heat` (4.3+); game road under the lap
    with sector lines (S1 | S2…) and direction arrow.
  - Key moments grouped into one pin (3+) that lists them.
- **Driving & car**:
  - New `Tires and brakes` charts from 4.3+: grip and brake temperature per
    wheel along a lap (right wheels dashed), surface under each axle, hottest
    brakes, real brake force split, time off the road per lap; wheel keys toggle
    lines; surface strip.
  - Balance: oversteer share = countersteering (>3°), body slip over the setting
    (6° default), or rear slipping > front by 2° while body rotated past half the
    setting; understeer = front slip angle over rear by the setting (4° default)
    while steering with fronts past 5°; exclusions: airborne, 0.6 s after landing,
    0.25 s before–0.6 s after a hit, handbrake, any wheel off ground, <40 km/h,
    yaw <0.12 rad/s. Balance by corner phase (entry/mid/exit).
  - Keyboard steering recognised (no full-lock advice).
- **Tuning (experimental)** — new:
  - **Dyno card** per tune (4.3+, experimental): power, weight, drive, top speed,
    turbo, nitrous, measured brake force split, rating; engine dyno readout
    (peak power/torque + rpm), torque/power curves with past-redline shaded;
    transmission top speed at rev limit per gear, ratios, final drive, rev limit
    and red line; parts fitted as level pips (Unique mark); Dyno slot and stance
    as labels. Slider values are *not* shown (mapping to in-game Dyno screens is
    unknown) — only whether sliders changed and which. Save Dyno card as PNG,
    Copy as text.
  - **What each change did**: each tune change vs the tune before, best vs best:
    lap, sections, slow/medium/fast corners, top speed, balance.
  - **Setup advice** (experimental): rule-based suggestions from your newest
    recording of the car: lock-ups per axle / brake force split, brake fade,
    under/oversteer by phase and speed, wheelspin, suspension at end of travel,
    time off the road, full steering lock, rev limiter in top gear, full-throttle
    time vs ECU, nitrous dry/left over. Each item: measured value, change to try
    (one at a time), current slider value, confidence (Strong / Likely / Worth a
    try). No conflicting suggestions; end-of-range settings not pushed; missing
    upgrade noted; `How this advice is made` explains limits.
  - Tunes told apart by power, torque curve, weight, drive, gear ratios, final
    drive, nitrous, turbo, Dyno sliders and parts fitted (4.3+), plus typed
    suspension values; Dyno slot and stance are labels only.
- **Settings / UI**:
  - `Declutter` (analyzer, off by default): hides all `?`, descriptions under
    titles, notes, disclaimers; Help & guide still has everything.
  - `Clear...` in top bar: tick categories (recordings with notes and Ask Claude
    answers, race sheets, notes and typed setups only, groups and marks,
    settings), Undo for a few seconds.
  - `Your name in race sheets` setting.
- **Keys**: in game `1–9` jump to screen, `[` `]` previous/next screen; analyzer
  `Space` play/pause, step 1 s / prev–next corner, `R` restart, `Z` zoom charts
  out, `?` quick help, `Esc` close.
- **Export / Ask Claude**:
  - Images add the Dyno card (picture or plain lines) of the share card's
    recording.
  - Ask Claude ready questions add `Check the setup advice`, `Race review`
    (when recording was made in an online race), `Practice plan`.
  - Summary now includes Setup advice items, online races (place changes and race
    sheet), keyboard-steering flag, plus the previous sections.
  - Prompt rules expanded: get up to speed on NFSU2 handling/Dyno settings and
    race-engineering practice, search web where possible, say what was looked up
    and assumed; tune changes as Dyno area, direction, first step, what to check
    next time.

## 5. Maths / glossary additions

- Apex (tightest point from game road smoothed through points every ≥25 m over
  ~12 m; measured from road centre; ±8 m verdict; ±40 m / S-bend exclusions).
- The road (standard 16 m width when game outline present).
- Game sectors (placed where recordings crossed them, one-frame delay accounted
  for; times are the game's own).
- Brake force (front vs rear brake torque without handbrake; positive brake bias
  moves force to the rear).
- Slip angles (`atan(sideways slip × speed)` per axle; cross-checked against body
  slip, yaw rate and steering angle).
- Oversteer / Understeer / Left out of balance / Corner phase definitions.
- Impacts vs bumps; hard hits threshold.
- Tunes identity (incl. sliders and upgrades from 4.3).
- Race sheets pairing rules (time window −1 min…+20 min around recording, track
  and laps match, total time within 0.4 s of race clock at finish, else place and
  car; fields sanitised: names cut to 40 chars, non-numbers = 0).
- Late starts: clock and finish distance taken from standstill-start recordings.
- Glossary entries added: Average brake pressure, Brakes at, Braking while turning,
  Full-lock presses, Gained, rpm per km/h, Rough road %, Speed at the limit,
  Tire side slip, Grip circle, Gearing, Engine, Events, Race story, Races without
  a result sheet, Sector consistency, Setup advice, Setup differences, Tires and
  brakes, Tunes tried, What each change did, Your own setup values, etc.

## 6. Gap against `experimental/main` (4.2.1)

Already in code:

- 4.2 feature set (recorder, live overlay, analyzer screens/export/themes, delta
  times, best-lap offer, updater, etc.).
- 4.2.1 patch: limiter `rpm_max` (engine card, shift points % of limit, rev-limit
  stats, replay dials) and live engine rev bands; manifest 4.2.1.
- Post-4.2.1 local fixes: live reversed parts layout, overlay hidden while
  waiting, anchored settings menu, compact recorder panel, previous-take marker
  at end of CSV name, background pause/bridge traffic reduction, replay fixes.

Not present in code (documented in 5.1.3 only):

- All 4.3+ feed fields (Dyno sliders, upgrades, per-wheel grip/brake temp/brake
  torque, surface, lapValid/standingStart/aborted/routeKey, `sector.*`,
  `info.route.points`, `info.driver`) and standings-feed requests.
- Overlay sector splits on delta and flash toggle; delta-times storage/backup/
  declutter changes.
- Game road/outline, game sectors, ideal line, zoom/line width on every map,
  apex verdict, tightest points, corner player Display options.
- Overview Most to gain / Race story; Race results screen and race sheets.
- Tires and brakes charts; refined balance math.
- Dyno card, What each change did, Setup advice.
- Declutter, Clear... with Undo, Your name in race sheets, extra keyboard
  shortcuts.
- Ask Claude new questions and expanded summary/prompt rules.

Search confirmed absent in `src/`: `sector`, `routeKey`/`route_key`,
`lapValid`/`lap_valid`, `upgrades`, `declutter`, `setup advice`,
`ideal line`, `race sheet`/`race results`, `Dyno card`, `tightest`,
`brakeTemp`/`brake_temp`, `sector consistency`, `race story`.
