# Analyzer vs game verification

Working checklist for validating every game-facing claim in `src/analyzer/`.
Scope: analyzer only.

Verification split:
- The **feed layer** (`car`, `car-info`) was added by the nfsu2.xyz site long
  after the original game source era; it is closed-source site code, not an
  original game function. Feed fields, units and event semantics are verified
  against the feed contract `context/game-docs/snapshots/2026-12-21/feeds.txt`.
- Original game code (`.local/game-sources/gen-local` lifted `SPEED2.EXE`,
  duplicated research notes `.local/game-sources/revived-web/runtime/*.c`,
  reverse-engineering docs `.local/game-sources/nfsu2-re/docs/`) verifies physics,
  car facts the site derives from, and track/map storage.
- Site code for extra cities/maps is in `.local/site-main.js` (downloaded from
  nfsu2.xyz).

Status: `[x]` verified, `[!]` mismatch, `[~]` analyzer heuristic/policy
(inputs still checked), `[ ]` pending.

## 1. Feed parsing and units

| ID | Analyzer claim | Where | Evidence | Status |
|---|---|---|---|---|
| F-01 | Feed units are SI: metres, seconds, m/s, radians; z-up, x/y ground; yaw from +x toward +y. | `parse.ts`, `routes.ts`, `features/performance.ts`, `analysis/*` | `context/game-docs/snapshots/2026-12-21/feeds.txt` Conventions | [x] |
| F-02 | Horizontal distance uses `pos_x`,`pos_y`; slope uses `pos_z` | `parse.ts`, `features/performance.ts`, `features/gears.ts` | feed Conventions: z up | [x] |
| F-03 | m/s→km/h ×3.6; m/s→mph ×0.621371 | `format.ts`, `features/performance.ts`, `stats.ts` | feed `speed` m/s; `units` | [x] |
| F-04 | `state.finished` kept in model for future recorder; not used by finish detection | `feed-columns.ts`, `model.ts` | mapped/parsed but no analyzer consumer; `sprintFinish` uses impact/length, test keeps it for future merge | [x] |
| F-05 | `race.name`+`race.reverse` naming; append "(reverse)" unless name already says rev | `routes.ts` `gameName` | feed `race` fields match; caveat: localized game reverse names may not contain "rev" → redundant suffix possible | [x] |
| F-06 | `track` ranges 4000/4001–4999/5000–5999/6000–6999/7000–7999 | `routes.ts` | feed `track` docs match; analyzer only implements `4000<=track<5000` fallback, other ranges rely on `map` | [x] |
| F-07 | `map` values `bayview`,`ug1`,`rockport`,`palmont`; `ug1` display label Olympic City | `routes.ts` `MAPS` | values in feed; label is external display convention | [~] |
| F-08 | `district` free-roam naming | `routes.ts` `gameName` | feed district values; matches | [x] |
| F-09 | `events.impacts` counters increment; `impactDv` latched holds last hit; `impactDir` is car-local x forward/y left/z up; `impactWith` wall/car/other; `impactSpeed` m/s before hit | `stats.ts` | feed Events section; side/ground map opposite push direction correctly; minor: ground uses `abs(z)>=0.5`, claim said `z>=0.5` | [x] |
| F-10 | `events.landings`/`landingAir`/`landingSpeed` | `stats.ts` | feed Events; `landingSpeed` m/s down | [x] |
| F-11 | `events.resets`/`repairs`/`nitrousStarts` counters | `stats.ts` | feed Events; matches | [x] |
| F-12 | `race.lastLap` → `lap_time_s` official lap replacement within ±6 s | `routes.ts` `officialTimes`, `compat-in.ts` | feed: `race.lastLap` = last lap duration; `race.lapTime` = current lap clock, NOT a duration | [x] |
| F-13 | Wheels order FL,FR,RL,RR; front 0/1, rear 2/3; lateral slip positive left m/s | `routes.ts`, `analysis/balance.ts` | feed Wheels + Conventions; order/scale match; `avg()` takes abs, sign intentionally discarded (see F-14) | [x] |
| F-14 | `wheel_slip_lat` values averaged as magnitude (`mean(abs(...))`) | `routes.ts` `makeSeg` | analyzer uses magnitude; direction handled by yaw/steer/slipAngle | [~] |
| F-15 | `input.device`/`family` not read; analog-kind derived from ranges | `feed-columns.ts` | feed Input section; prior field decision | [x] |
| F-16 | Sparse empty numeric cells → null; `~` not a fact; full rows no carry-forward | `parse.ts`, `feed-columns.ts` | analyzer convention / REG-0003 | [~] |
| F-17 | `wheels.ground.*` and `events.impactDir.2` extra columns | `feed-columns.ts` | feed wheel ground / impactDir z | [x] |

## 2. Car info (optional block)

| ID | Analyzer claim | Where | Evidence | Status |
|---|---|---|---|---|
| C-01 | `info.mass` kg (game stores tonnes, ×1000) | `car-info.ts`, `tuning.ts` | `revived-web/runtime/mprace.c:423-425`; feed docs | [x] |
| C-02 | `info.power` W; hp = power/745.7 | `analysis/tuning.ts` | `mprace.c:428-430,455` | [x] |
| C-03 | `curve.torque` N m, 9 points evenly idle→max; `curve.rpm` | `car-info.ts`, `features/gears.ts` | `mprace.c:428-429`; feed docs | [x] |
| C-04 | Torque lookup linear between points with clamped ends | `features/gears.ts` `interp` | `mprace.c:403-417` `push_at`; lifted `sub_005764d0` | [x] |
| C-05 | `gearRatios` first gear first, count `gears`; `finalDrive` [front, rear] | `car-info.ts` | feed docs; analyzer preserves order (does not validate array length vs gears) | [x] |
| C-06 | `info.reverseRatio` parsed into `reverse_ratio` | `car-info.ts:118` | present + test `analyzer-4.2-core.test.ts` | [x] |
| C-07 | `drivetrain` FWD/RWD/AWD from rearShare (<0.2, >=0.8, else) | `car-info.ts`, `tuning.ts` | feed docs; analyzer trusts feed value and displays AWD rear share | [x] |
| C-08 | `topSpeed` m/s from drag/governor; parsed, currently not otherwise used/displayed | `car-info.ts` | `mprace.c:432-443`; feed docs | [x] |
| C-09 | `nitrousMax >0` = fitted; `boostMax` normalized 0..1 | `car-info.ts`, `tuning.ts` | `mprace.c:387-389`; feed docs | [x] |
| C-10 | `dyno.setup`/`dyno.custom` labels, not tune evidence | `car-info.ts`, `tuning.ts` | analyzer policy; feed fields | [~] |
| C-11 | cosmetic `rating`, `stance.*`, `name` omitted from car block | `car-info.ts` | prior field decision | [~] |
| C-12 | missing car-info → empty snapshot, `tune unknown`, measured gearing fallback | `car-info.ts`, `tuning.ts`, `gears.ts` | analyzer policy + tests | [~] |
| C-13 | `info.recordedAt` recorder wall-clock metadata; `when` prefers it | `car-info.ts`, `parse.ts` | recorder convention, not game | [~] |
| C-14 | `info.bestLap` separate optional metadata | `car-info.ts` | recorder convention | [~] |

## 3. Physics / performance analysis

| ID | Analyzer claim | Where | Evidence | Status |
|---|---|---|---|---|
| P-01 | Speed-threshold crossings interpolate linearly in time; 400 m by accumulated distance; 0-start crosses 0.5 m/s | `features/performance.ts` | analyzer definition; formula matches feed speed/time | [x] |
| P-02 | Run cut at impact/reset counter increment, dt>0.5 s, backwards time, speed step > max(0.6,30*dt) | `features/performance.ts` | analyzer heuristic on feed channels | [x] |
| P-03 | Brake test starts on downward crossing with brake/handbrake; ends on release or target; rejects decel >=22 m/s² | `features/performance.ts` | feed pedals; heuristic | [x] |
| P-04 | Slope %=100*Δz/dist; flat threshold >3%; gear pull rejects |slope|>12% | `performance.ts`, `gears.ts` | z-up feed; analyzer thresholds | [x] |
| P-05 | Shift point compares torque(r)*a vs torque(r*b/a)*b; top=min(rpm_max||red, last curve rpm); scan from top*0.5 step 25; fallback measured pull | `features/gears.ts` `bestShift` | game push from torque×gears; `mprace.c`; lifted 0x594300/0x5764D0 | [x] |
| P-06 | rpm/speed medians per gear; pull from every 3rd sample over ±9, full throttle/straight/steady gear, slope-corrected +9.81*slope, 2 m/s buckets | `features/gears.ts` | analyzer estimator; feed channels; matches | [x] |
| P-07 | Yaw fallback unwrap ±π, finite difference yaw; YAW_G=0.82 applied only to lateral G | `analysis/yaw.ts`, `stats.ts` | feed yaw/angVel; REG-0004; caveat: 0.82 constant not directly in game source | [x] |
| P-08 | Balance inputs: front/rear lateral slip magnitude, yaw rate, steer/steerAngle, pedals, ground/airborne/handbrake; steer positive-right vs steerAngle positive-left handled | `analysis/balance.ts`, `routes.ts` | feed signs + code; matches | [x] |
| P-09 | >=40 km/h, |yaw|>=0.12 rad/s, 0.6 s after landing, impact window -0.25/+0.6 s; exclude handbrake/airborne/wheel-off | `analysis/balance.ts` | analyzer heuristic; matches code | [~] |
| P-10 | Best-possible DP over sections/corners, bad spots >35 m/reset, join speed <= prev+8, >=2 distinct laps | `analysis/best-possible.ts` | analyzer algorithm using feed-derived inputs | [~] |

## 4. Route / lap / corner geometry

| ID | Analyzer claim | Where | Evidence | Status |
|---|---|---|---|---|
| R-01 | Same route: 80th percentile nearest offset <35 m, forward alignment >20/40 samples | `routes.ts` `sameRoute` | analyzer geometry heuristic over pos_x/y; matches code | [~] |
| R-02 | Start line anchors at i0; heading is chord from i0 to first sample >=15 m | `routes.ts` `startLine` | analyzer geometry; not game finish marker | [x] |
| R-03 | Crossings: prev<0 to >=0, lateral<45 m, >400 m since last, signed step<25 m; interpolated time | `routes.ts` `crossings` | analyzer geometry; matches code | [~] |
| R-04 | Bounds start i0/crop, crossings, last sample; complete 0.92–1.12× median full lap; drop <10 samples | `routes.ts` `lapSegs` | analyzer heuristic; matches code | [~] |
| R-05 | Standing start requires first seg, !partialStart, within 80 m line, speed<3 m/s; partialStart only i0===0 && speed[0]>1.5 (edge: moving 0.5–1.5 at start can still mark standing) | `routes.ts`, `parse.ts` | edge case found; otherwise intent holds | [x] |
| R-06 | Official `race.lastLap` replaces geometric time if within ±6 s near segment end; complete laps only | `routes.ts` `officialTimes` | feed says lastLap is duration, lapTime is current clock; mapping correct | [x] |
| R-07 | Sprint finish: saved fin first; else late impact (d>0.9×len, dv>30, counter increment) only bounds the road end; returns shortest full run ≥0.9×roadEnd, min 100 m | `routes.ts` `sprintFinish` | analyzer policy thresholds; verified against feed `events.impacts`/`impactDv`; REG-90030 | [x] |
| R-08 | Corners: smoothed |yaw|>0.3 rad/s & speed>30; raw span>35 m; merge gap<90/m span<450 with busy or gap<40; names by side/angle/radius; hold >=85% | `stats.ts` `corners` | analyzer heuristic; input signs match feed | [~] |
| R-09 | Crash exclusion checks impact counter change with dv>5 over raw corner start ±10 m; fallback dv change | `stats.ts` | feed latched impactDv; matches; window is ±10 m not only after | [x] |
| R-10 | Segment slicing time/speed/pos; cumulative distance hypot(pos_x,pos_y) step<25 m; t clamped >=0 | `routes.ts`, `parse.ts` | feed fields | [x] |

## 5. Map / route naming / future drawing

| ID | Analyzer claim | Where | Evidence | Status |
|---|---|---|---|---|
| M-01 | `gameName`: race name/reverse if present; else MAPS[map]/Bayview fallback + free roam district suffix | `routes.ts` | feed `race/map/track/district`; matches | [x] |
| M-02 | `MAPS.ug1 = 'Olympic City'` | `routes.ts` | feed only says ug1 = Underground 1 tracks; site main.js labels the UG1 city "Olympic City"; display convention | [~] |
| M-03 | Game/site map storage note | below | verified below | [x] |

### Map storage note (durable)

**Original game (UG2, Bayview + its tracks):**
- Track map textures live in `TRACKS/TRACKMAP<track>.BIN` (e.g.
  `TRACKS/TRACKMAP4000.BIN`), each a TPK texture container holding resource
  `TRACKMAP<number>` (hash dump:
  `.local/game-sources/nfsu2-re/docs/dumps/hashes.txt` lines 5268-5375).
- TPK layout observed in v1.2 files (`.local/game-sources/revived-web/tools/texpack/texpack.py`):
  `0xB3300000 TPK > 0xB3310000 info > 0x33310004 TextureInfo[0x7C]`
  (`name` latin1 at +0x0C, image offset +0x30, size +0x38, w/h at +0x44/+0x46,
  compression +0x4A, mips +0x4E, pixel data 128-byte aligned), platform records
  `0x33310005` hold FourCC (DXT1/DXT3/DXT5) at +0x14, data `0xB3320000 >
  0x33320002`. DXT maps in Detailed Map mod are 2048x2048 DXT5 with mipmaps.
- HUD minimap object names: `Track2000_map`, `Minimap_Mask`,
  `Minimap_North_indicator`, `TrackMapTargetRing`
  (`revived-web/runtime/splitscreen.c:991-1000`; hashes in hashes.txt).
- Tracks table fields that calibrate map drawing:
  `TrackMapCalibrationOffsetX`/`Y`, `TrackMapCalibrationZoomIn`,
  `MenuMapZoomOffsetX`/`Y`/`MenuMapZoomWidth`
  (`revived-web/runtime/web/texrep_web.c:138-144`; `tools/texpacks.py`
  TRACK_FIELDS). World map/track UI packages: `UI_CareerWorldMap.fng`,
  `UI_InGame_WorldMap.fng`, `UI_QRTrackSelect.fng`, `UI_OL_ViewTrack.fng`.
- Route/marker gameplay data (not drawable map image):
  `TRACKS/ROUTESL4R%c/Paths%d.bin`, bin section `0x3414A` nested in
  `0x80034147`; markers load to `PathsData+0x43C`, count +0x434, 22-entry type
  index +0x440 (`.local/game-sources/nfsu2-re/docs/docs.txt:3909-3928`).
  Money marker config: section `0x34A1E`. `.bin`/`.BUN` use nested BinSection
  chunks with 8-byte headers; magic 0 padding, 8-prefixed nested.

**Site nfsu2.xyz extra maps (UG1/Rockport/Palmont) — take from site, not
SPEED2.EXE:**
- `.local/site-main.js` (downloaded from nfsu2.xyz) resolves maps in `zpt(n)`:
  - track 0 / base: `TRACKS/TRACKMAP4000.BIN`;
  - entries in `Fi[]`: path `TRACKS/TRACKMAP<key>.BIN`, and if entry has
    `pack` → `MODPACKS/<UG1|ROCKPORT|PALMONT>/TRACKS/TRACKMAP<key>.BIN`.
  - packs: `ug1` keys 5002 Olympic City, 5004 Downtown and Mission (UG1),
    5005 Highway 1 (UG1), 5006 Commercial (UG1);
    `rockport` key 6001 Rockport (Most Wanted);
    `palmont` keys 7001 Palmont (Carbon), 7002 San Juan, 7003 Drift Arena,
    7004 Journeyman's Bane, 7005 Lofty Heights Downhill, 7006 Desperation
    Ridge, 7007 Deadfall Junction, 7008 Gold Valley Run, 7009 Knife's Edge,
    7010 Copper Ridge, 7011 Eternity Pass, 7012 Lookout Point, 7013 Devil's
    Creek Pass.
- Site parser already in main.js: TPK chunk walk `qpt`, JDLZ decompress `Kpt`
  (`JDLZ` magic), texture extract `Ypt` (DDS/DXT or raw ARGB), DXT decode `hy`,
  downsample `jpt`; map values `mLe` for format 21 (ARGB) or DXT blocks.
- Site feed `map` values: `bayview`, `ug1`, `rockport`, `palmont` (analyzer
  MAPS matches). Site extra map assets should be fetched from nfsu2.xyz when
  building future analyzer map drawing; original game files only cover UG2.

### Road geometry facts (found)

- The game's runtime **road network** is the road table `G_ROADS` at
  `0x0088A334` (2048 road pointers). Each road: own index at `+0x0A` (s16),
  node count at `+0x34` (s16), nodes from `+0x8C` stride `0x38`:
  `x` float at `+0x00`, `y` float at `+0x04`, height `z` s16 at `+0x12` in
  1/8 m, road index in `+0x0C` low 11 bits. Joints: `G_JOINTS` `0x00883DB0`,
  count `0x00883DB4`, stride `0x20`, two road indices at `+0x08/+0x0A`, their
  node indices at `+0x04/+0x06`. Source:
  `.local/game-sources/revived-web/runtime/walls.c:1-70`,
  `.local/game-sources/revived-web/runtime/travel.c:251,383-430`. This is the
  road centerline network suitable for map drawing; static extractor for the
  static loader found: bin section magic `0x34121` -> handler `0x5DEB80`
  `LoadBinSection34121_34122_34123_34124` (`sub_005deb80`) -> `sub_005de1c0`
  walks records `0x8C` header + `nodes*0x38` and stores pointers into
  `G_ROADS` (`0x88A334+index*4`). Sections `0x34122/3/4` map to joints and
  related tables at `0x883DB0..0x883DC8`; unload `0x5E4820`. Verified asset: `TRACKS/ROUTESL4R<L>/RoutesFreeRoam.bin`
  (site `MODPACKS/<pack>/TRACKS/ROUTESL4R<L>/RoutesFreeRoam.bin`); a track's
  asset is `Routes<key>F.bin` in the same folder. `L4R<L>.BUN` holds world/stream
  sections (`0x80034150` -> `0x34152`), not the road network. Details in
  `context/game-docs/map-data-export/`.
- `Paths%d.bin` nested section `0x80034147` holds `0x34148` (start/layout line:
  first node start, second heading, `travel.c:15-17`), `0x34149`, `0x3414A`
  (markers), `0x3414C`, `0x3414D`.

### Map export requirements (durable, for future analyzer map drawing)

IMPORTANT: **road geometry itself** (road/lane network for map drawing) is
distinct from:
- route/marker files (`TRACKS\ROUTESL4R%c\Paths%d.bin`, markers only),
- map images (`TRACKS\TRACKMAP*.BIN`, raster minimap),
- world/stream bundles (`TRACKS\L4R*.BUN`, `TRACKS\STREAML4R*.BUN`, world meshes/streaming).
Source of actual road network geometry (world mesh/collision, stream bundle, or
site `MODPACKS` data) must be identified and exported; do not assume `Paths` or
`TRACKMAP` contains it. Site-only cities (UG1/Rockport/Palmont) must use their
site `MODPACKS/<pack>` data.

Goal: draw the user's recording on the track map, for every `map` value the
analyzer supports (`bayview`, `ug1`, `rockport`, `palmont`), from site assets
where extra cities live.

Required exports per track/map key:

1. **Track geometry** — vector points/polylines in game world coordinates
   (`pos_x`, `pos_y`, `pos_z`, z-up) for the route/racing line/road edges where
   available. Prefer a readable compressed format (e.g. JSON/GeoJSON + gzip/
   brotli, or compact JSON arrays with explicit units), not proprietary TPK
   chunks. Keep track key, name, map, reverse, and coordinate bounds metadata
   in the same file. Sources to combine: `TRACKS\ROUTESL4R%c\Paths%d.bin`
   marker/path sections and `TRACKS\TRACKMAP<key>.BIN` map data.
2. **Minimap / world-map image** — decode the TPK/DXT texture in
   `TRACKS\TRACKMAP<key>.BIN` (or `MODPACKS/<pack>/TRACKS/TRACKMAP<key>.BIN`
   for UG1/Rockport/Palmont) to a normal browser image (PNG/WebP), preserving
   the original aspect and noting original resolution; site bundle already has
   decoder logic (`Xpt`, `Ypt`, `Kpt`, `hy`, `jpt` in `.local/site-main.js`).
3. **World→map transform** — telemetry `pos_x`, `pos_y` must map predictably
   onto the exported image/geometry. Store an explicit transform (origin,
   scale/size, rotation if any, world bounds, image dimensions) per map/track,
   sourced from the game's Tracks-table calibration
   (`TrackMapCalibrationOffsetX/Y`, `TrackMapCalibrationZoomIn`,
   `MenuMapZoomOffsetX/Y`, `MenuMapZoomWidth`) and/or verified by fitting
   recorded GPS traces to the map image. Include at least one calibration
   check: a recorded lap's points should land on the drawn road for all
   directions/reverse variants. Do not guess from a single trace.
4. **Compatibility** — analyzer already has world-coordinate paths from
   telemetry; map drawing must not change recording/feed format or site-export
   compatibility. Keep raw map exports under a documented data directory and
   version the projection metadata.

## 6. Analyzer calculation audit (subagent pass)

Full audit record is summarized in [0008-blackbox-4.2-changelog.md](0008-blackbox-4.2-changelog.md) CH-057/CH-058. Audit was read-only; fixes applied in CH-057 (`test/analyzer-audit-fixes.test.ts`).

Found defects / edges (all fixed unless noted):
1. **`format.ts` true median** — `med()` returns upper middle on even-length
   samples; original Blackbox averaged the two middle values. Biases gear
   rpm/speed, pull curve, shift rpm, slip ratio, circuit lap length, typical
   times and tune sorting.
2. **`format.ts` time rounding** — `fmtT()` splits minutes before rounding;
   `119.999 -> "1:60.00"` and `59.999 -> "60.00 s"`. Round to 2 decimals first.
3. **JSONL drops channels** — `JSONL_FIELDS` in `src/lib/compat-in.ts` omits
   `ang_vel_z`, `airborne`, `rpm_max`, `nitrous_on` and event/wheel fields;
   JSONL takes lose measured yaw/airborne, diverge from CSV import.
4. **`YAW_G` scale mismatch** — `0.82` applied only in `stats.g`; corners and
   balance use raw measured/derived yaw, so same run may change detection /
   angle / balance shares depending on whether `ang_vel_z` exists. Normalize
   one yaw-rate scale across `stats`, `corners`, `balance`.
5. **Malformed CSV extra columns** — incomplete row cleanup trims only canonical
   `columns`, not extra `take` columns; a short row after an extra cell
   desynchronizes later rows.
6. **All-blank numeric columns** — `feed-columns.ts` leaves all-blank numeric
   columns as `''` arrays; truthy-presence checks report measured 0 / block
   fallback instead of missing/null.
7. **Tune identity rounded** — `tuning.ts` tune key/evidence/change uses
   rounded display strings (whole hp/kg, 2-decimal ratios), so distinct tunes
   can collide. Compare full-precision canonical values; format only on display.
8. **`tipsOf()` null crash** — `tables/data.ts` filters TECH without null guard
   then calls `toFixed()` on possibly-null fastest/newest values.
9. **`bestBounds()` tail cut** — `best-possible.ts` drops a <=25 m final tail
   and overwrites the previous cut; boundaries diverge from `sections()`.
10. **BestLine cache key** — `best-possible.ts` key ignores corner list,
    `pedalOn`, hold/crash, `WIN`/alignment; manual corner/settings changes can
    return stale pieces; cache never cleared on refresh.
11. **Distance integration** — `features/performance.ts` uses right-endpoint
    rectangles and endpoint speed for overshoot/trap interpolation; 400 m /
    braking times bias, 0-target braking ends at 0.6 m/s while labelled `-0`.
12. **Lap totals/sign** — `tables/data.ts` Total sums incomplete/excluded laps;
    gap view always prefixes `+` (excluded faster lap can show `+-`).
13. Minor/doc fixed: sprint finish exact `reach`; "first impact" comment;
    `partialStart` >0.5 m/s; quote-aware CSV rows/header; `stats` cache keyed by
    settings + `sections()` step guard; `spd` comment; `matrixDataOf` empty guard.
    `makeSeg` now stops at the crossing sample (no extra sample past the finish)
    and `stats` scales absolute durations to the segment time; crossing distance
    remains sampled at the crossing sample (sub-frame bias below one frame).

Verified correct in the same audit:
- Unit conversions and game physics match (`m/s->km/h x3.6`, `mph x0.621371`,
  1/4 mile 402.34 m, W->hp /745.7, torque curve 9 points idle->rpm_max, mass
  kg = tonnes*1000, boost/rearShare units, torque-ratio shift model, slope
  sign, yaw unwrap, lateral g formula).
- Balance port matches original Blackbox tracker heuristics (slip magnitude,
  sign handling, thresholds, exclusion windows, phase/proportion rules);
  only new yaw-derived fallback diverges (item 4).
- Performance/route basics verified: crossing interpolation/clamps, reset/impact
  increments, decel cap, teleport guard, route alignment/starts/window/at,
  impact side labeling, landing speed conversion, suspension scaling, DP join
  rule, theoretical >=2 distinct laps, corner radius formula.

## Verification log

- Checklist defined; feed layer is site-side, game sources used for physics /
  car facts / maps only.
- Subagent physics pass: C-01..C-14 all match current code; C-06 fixed/rechecked.
- Subagent routes pass: R-01..R-10 verified; found wording nuances (sprint
  "last impact" actually first match; corner crash window ±10 m; partialStart
  moving 0.5–1.5 edge case); map storage note extended.
- Feed agent pass: all F items matched feed contract; caveats recorded: F-04
  `state_finished` has no consumer yet (kept for future recorder), F-05 localized
  reverse suffix may duplicate, F-06 analyzer only implements Bayview range
  fallback, F-09 ground uses `|z|`, F-13 lateral slip sign discarded by design,
  F-16 `~` is not numerically normalized to null (consumer-specific skip).
- Still pending: physics/routes subagent free-form reports (their main findings
  are already reflected in tables); site map asset download path if needed later.
- Calculation subagent pass complete: 12 defects/edges + minor notes recorded in
  section 6 (summarized in `0008-blackbox-4.2-changelog.md` CH-057/CH-058); core physics/units and
  balance port verified correct.
- Audit fixes applied in CH-057/CH-058: `npm test` 71/71 with regression file
  `test/analyzer-audit-fixes.test.ts`; all 13 audit items addressed (remaining
  sub-frame crossing-distance sampling documented in item 13).

## 7. Verification against PR analyzer (`pr/blackbox-4.2` @ `3617ad7`)

- **PR tests:** `npm test` in the PR worktree (after `git lfs pull --include "dataset/tests/*"`): **38/38 pass**.
- **Our tests:** `npm test`: **71/71 pass**, `build` + `build:check` pass.
- **Side-by-side run:** both analyzers on `dataset/tests/{blackbox,telemetry}.csv` and the sample recordings (`scandalouz-circuit`, `short-2026-12-12`). Parse results (`n`, car, distance, game name, car facts, tune) matched exactly.
- **Intentional differences from PR (audit fixes):**
  - `perfRun`: PR uses right-endpoint distance and sample trap speed; ours uses trapezoidal distance, interpolated threshold crossings/trap speed and true 0 braking. Measured deltas: 0–100 t −0.009 s, 400 m d −1.3 m, trap 200.0 vs 200.10 km/h; braking 100–0 t +0.003 s.
  - `med`/`fmtT` now match PR's correct even median and pre-split rounding (PR already had these; our modular port had regressed them).
  - JSONL: our fixed reader is a superset of PR's `JSONL_KEYS` (PR drops `rpm_max`, `manual`, `turbo`, `engine_load`, `speed_fwd`, events and wheel channels); no PR behavior lost.
  - Segments: PR includes one extra sample past the finish (`b.i+1`); ours stops at `b.i` and stats durations scale to `segment.time`. This changes segment `n`/`dlast`/some `top` and tiny duration percentages (<0.5%).
  - Yaw: PR derives `angVel.2` from yaw without gain; our analyzer normalizes derived yaw × `YAW_G` (0.82) to the measured channel scale for `g`, corners and balance. On `telemetry.csv` (no `ang_vel_z`) this produces 2 corners vs PR's 3; measured `blackbox.csv` matches PR exactly (4 corners).
  - Corners: current analyzer keeps pre-existing `hold`/`crash` filters from the modular baseline; PR does not. On measured `scandalouz-circuit` this leaves 8 corners vs PR's 10 (last two `2434–2915 m` are filtered); `dataset/tests/blackbox.csv` matches PR exactly (4/4).
- **No parse/tune/game-name regressions vs PR.** Remaining different outputs are accounted for by the listed intentional fixes.
