# Analyzer merge tracker — pr/blackbox-4.2

Working branch: `experimental/main` (all analyzer port work is committed there; `merge/blackbox-4.2` is only the old backup at `a788c1e`).
Reference/backlog: `backlog/blackbox-4.2-remainders` (= `pr/blackbox-4.2`).
Full per-commit feature table: [0006-blackbox-4.2-updates.md](0006-blackbox-4.2-updates.md).

This file is the live feature ledger for the **analyzer-only** migration. Every
feature the PR analyzer adds is listed by source commit and marked:

- **DONE** — ported into proper TS modules, wired and covered by tests.
- **PARTIAL** — data/pure logic ported, UI/wiring still to do.
- **PENDING** — not started (still only on `backlog/blackbox-4.2-remainders`).
- **REJECTED** — deliberately not taken (violates a project rule).

Current status: core analyzer, settings/themes, display layer, all analyzer
screens, charts, ghost replay, help/guide, export/share and corner stage are
ported and committed on `experimental/main` (`a788c1e`, `29a0bd9`, `605f571`,
`7bf6e2d`, `9d9de57`, `0376e5f`). `npm test` = 43/43 pass; build + Playwright
smoke/interaction checks report 0 page errors. Remaining:
the optional PR host `env.page`/theme handshake (deferred; main's own hosts are
kept untouched).

## Architecture decisions

- **REJECTED**: `scripts/analyzer-parts.mjs` / shared-scope concatenation of
  `src/analyzer/parts/**/*.js` from `abcba05`. Analyzer updates are ported into
  real ES/TS modules under the `experimental/main` analyzer architecture.
- **REJECTED**: deletion of `src/lib/compat-in.ts` / `compat-out.ts` (from
  `7e87d5d` / `abcba05`). Conversion semantics are kept.
- **REJECTED**: deletion of the regression tests (`clamp-window`,
  `start-alignment`, `theme-swap`, `jsonl-take`) from `4c5d16a` / `abcba05`.
- Guard added: `test/analyzer-architecture.test.ts` (REG-0023).

## Feature ledger

- **REJECTED — CSV compression**: no `ON_CHANGE`/`onlyChanges`/`~` sticky carry (REG-0003). Analyzer `carrySticky`/`STICKY` removed; only optional car-info is a one-row first-row block (CH-031).
- **REJECTED / unnecessary in analyzer**: `units`, `input.device`, `input.family`, `race.length`, `race.position`, `state.race`, `state.countdown`, `state.paused`, `state.driving` (CH-023/024/027/028). `state.finished` stays mapped; `race.lapTime`/`race.raceTime` are future blackbox recorder items (documented, not mapped here).
- **Optional car data block**: `src/analyzer/car-info.ts` separates optional car-info facts (`info: CarInfo | null`) and take metadata (`recorded_at`/`best_lap`) from feed columns; canonical snake_case names; `reverse_ratio` kept; `info.name` and cosmetic rating/stance dropped; `Dyno slot` (`dyno_setup`/`dyno_custom`) kept as a displayed non-counted label (CH-053). Format: one full snapshot row at take start and at each car/tune change (CH-029/034); current analyzer reads the first snapshot only.

### Commit `abcba05` — Analyzer: reading laps and the analysis

| Feature | Status | Where / note |
|---|---|---|
| Reject shared-scope parts join; keep modular TS architecture | DONE | `test/analyzer-architecture.test.ts`; REG-0023 fixed (CH-002/012/013) |
| Future recorder fixes (record `state.finished`, `race.lapTime`, `race.raceTime`; pause capture instead of `state.paused`; do not record other `state.*`/`race.length/position/reverse/racers/bestLap/drift*`; see `0005-blackbox-pr1-review-2.md`) | NOTE | deferred to blackbox merge |
| Extra feed columns for 4.2 recorder (mapped analyzer fields: `race.reverse`, `state.finished`, `track`, `map`, `district`, `info.*`, `wheels.ground.*`, `events.impactDir.*`) | DONE (strict; `units`/`input.*`/unused `race.*`/`state.*` omitted; CH-023/024/028) | `feed-columns.ts` + `parse.ts` |
| Sticky slow-changing columns carried forward (`~` clears) | REJECTED | REG-0003: CSV not compressed; `carrySticky`/`STICKY` removed (CH-031); only car-info optional one-row block kept |
| Car facts `info.*` -> `run.info` (power, torque, gearing, dyno, stance) | DONE | `takeInfo` + `run.info` (CH-007) |
| Input kind detection (analog pedals/steering) | DONE | `inputKind` -> `run.input` (CH-007) |
| Pedal/steering calibration dead zones and top points (accepted analyzer-side) | DONE | `parse.ts` + Settings UI/reparse wired to current `S` (CH-007/015/032) |
| Yaw rate rebuild when `angVel.2` absent | DONE | `analysis/yaw.ts`, re-exported by `stats.ts` (CH-009/010) |
| Events `Bump` vs `Impact` (ground/landing/kerb vs wall/car) | DONE (unit conversion to review) | `stats.ts` events (CH-009) |
| Corner turn names (Hairpin/Chicane/S-bend/Esses/Kink/Tight/Fast/Long) | DONE | `stats.ts` corners (CH-009/022) |
| Manual corners (stretches picked by hand) | DONE (data, map-click picker, km inputs, Add/Show/Delete) | `stats.ts` `allCorners`, `screens/corners.ts`, `ui/actions.ts` (CH-009/019/020) |
| Corner detail average speed | DONE | `stats.ts` `detail().avg` (CH-009) |
| Best possible stitching with bad spots + join constraint (DP) | DONE | `analysis/best-possible.ts`, `screens/overview.ts` (CH-010/015) |
| Expanded `STATS` (part throttle, avg brake, trail braking, steering movement, nos used) | DONE | `stats.ts` + `app/library.ts` (CH-009/011) |
| Balance by axle slip angle (over/understeer + corner phases) | DONE | `analysis/balance.ts`, `screens/car.ts`, `tables/data.ts` (CH-010/015) |
| Tune identity from car facts + typed setup; tune changes/labels | DONE | `analysis/tuning.ts`, `screens/tuning.ts`, `tables/data.ts` (CH-010/015) |
| Tuning performance tests (0–100, etc., braking, 400 m) | DONE | `features/performance.ts`, `screens/tuning.ts` (CH-010/015) |
| Gears & shifting (engine curve/ratios or measured pull) | DONE | `features/gears.ts`, `screens/driving.ts` (CH-010/015) |
| Route names from game (`gameName`: race/reverse/free roam/district) | DONE | `routes.ts` + `app/library.ts` (CH-008/011) |
| Trim start/finish stretch (`trimSeg`) | DONE (`trimSeg`, finish field/Auto, exact Start & finish dialog with match-time) | `routes.ts`, `ui/cropper.ts`, `ui/listeners.ts`, `ui/frame.ts` (CH-008/020) |
| Late-start recordings clock/finish from standstill recordings | SUPERSEDED by modular `syncStarts`/`clamp` | PR `startOffsets` asserts raw route clocks and conflicts with start-alignment guard; kept current alignment |
| Screen options / Display menu / hidden-section bar | DONE | `display/options.ts`, `ui/toolbar.ts`, `ui/frame.ts` (CH-015) |
| Sortable tables (any column, remembered, note) | DONE | `display/tables.ts`, `tables.ts`, `ui/listeners.ts` (CH-015) |
| Long tables cap + fold lists + find box | DONE | `display/tables.ts`, `display/laps.ts` (CH-015) |
| Laps panel (show here vs count everywhere, quick picks) | DONE | `display/laps.ts`, `ui/toolbar.ts` (CH-015) |
| App handle/internals for tests | PARTIAL (existing app internals/tests kept; PR handle API not added) | `app/index.ts` (CH-019) |
| Teardown guards for document handlers | DONE | `ui/listeners.ts`, `ui/start.ts`, stage getTorn (CH-015/019) |

### Commit `f6b6157` — Analyzer screens: results, laps and comparisons

| Feature | Status | Where / note |
|---|---|---|
| Overview: tip of the session | DONE | `screens/overview.ts` (CH-015) |
| Overview: leaderboard with Set-reference | DONE | `screens/overview.ts` (CH-015) |
| Overview: where to find time / best possible card | DONE | `screens/overview.ts` (CH-015) |
| Overview: personal bests across routes/cars | DONE | `screens/overview.ts` (CH-015) |
| Laps & sections single grid (value/column/row modes) | DONE | `screens/laps.ts` (CH-015) |
| Section values switcher (time/gap/avg/min/max speed) | DONE | `screens/laps.ts`, `tables/data.ts` (CH-015) |
| Where the time goes / time lost per section | DONE | `screens/laps.ts` (CH-015) |
| Recordings rename/delete folded list | DONE | `screens/laps.ts` (CH-015) |
| Head to head updates (watch, map diff, charts, corner rows) | DONE | `screens/versus.ts`, `screens/chartmap.ts` (CH-015/016) |
| Tune vs tune mode selector + auto groups by tune/file/car/manual | DONE | `screens/tune.ts`, `ui/presets.ts`, `ui/listeners.ts` (CH-019) |
| Charts & map updates (derived channels, chart picker, readout) | DONE | `screens/chartmap.ts`, `screens/charts.ts` (CH-016) |
| Key moments (numbered pins / clustered moments) | DONE | `app/index.ts`, `app/replay.ts` (CH-017) |

### Commit `e612c6a` — Analyzer screens: corners

| Feature | Status | Where / note |
|---|---|---|
| Corner close-up stage (road, zoom/pan, lines) | DONE | `stage/corner.ts`, `replay/road.ts`, `screens/corners.ts` (CH-019) |
| Line widening ×2/×4 with smooth clamp | DONE | `replay/road.ts`, `stage/corner.ts` (CH-019) |
| Corner speeds / average speed through corners | DONE | `screens/corners.ts` (CH-015/019) |
| Corner strip + loss colouring | DONE | `screens/corners.ts` (CH-019) |
| Pick your own stretch (manual turns) | DONE | `screens/corners.ts`, `ui/actions.ts` (CH-015/019/020) |
| Start & finish to the metre dialog | DONE | `routes.ts`, `ui/cropper.ts` (CH-008/020) |
| Corner PDF/PNG/CSV exports hooks | DONE | `save/csv.ts`, `report/emit.ts`, `ui/actions.ts` (CH-015/019) |

### Commit `234d015` — Analyzer screens: driving, car and tuning

| Feature | Status | Where / note |
|---|---|---|
| Technique table with tip warnings | DONE | `screens/driving.ts`, `tables/data.ts` (CH-015) |
| Input detected summary | DONE | `screens/driving.ts` (CH-015) |
| Gears & shifting screen | DONE | `screens/driving.ts`, `features/gears.ts` (CH-015) |
| Balance by corner speed and corner phase | DONE | `analysis/balance.ts`, `screens/car.ts` (CH-015) |
| Grip circle | DONE | `screens/car.ts` (CH-015) |
| Suspension travel + events | DONE | `screens/car.ts` (CH-015) |
| Tuning screen (car data, changes, time trend) | DONE | `screens/tuning.ts` (CH-015) |
| Performance tests section | DONE | `screens/tuning.ts`, `features/performance.ts` (CH-015) |
| Manual suspension setup values + Copy | DONE | `screens/tuning.ts` (CH-015) |

### Commit `575319f` — Ghost replay

| Feature | Status | Where / note |
|---|---|---|
| Cameras (track/follow/chase/battle, click car) | DONE | `app/replay.ts`, `replay/draw.ts` (CH-017) |
| Tire colours (slip/slide/spin/lock/grip) + legend | DONE | `replay/draw.ts`, `app/replay.ts` (CH-017) |
| Race tower, tags, dashboard, splits | DONE | `replay/draw.ts`, `app/replay.ts` (CH-017) |
| Nitrous flames, tire smoke, braking red | DONE | `replay/draw.ts` (CH-017) |
| Key moments timeline + stacked menu | DONE | `app/replay.ts` (CH-017) |
| Speed slider 0.1×–8× with snap/reset | DONE | `app/replay.ts` (CH-017) |
| Slow motion at key moments | DONE | `app/replay.ts`, `replay.ts` (CH-017) |
| Fullscreen/Minimize, play bar inside stage | DONE | `app/replay.ts` (CH-017) |
| Waiting/ended states for late-start/ended recordings | DONE | `replay.ts` stateAt/carState (CH-017) |
| Replay styles (`63-replay-controls.css`) | DONE | merged into `src/analyzer/app.css` (CH-014/017) |

### Commit `3d379b8` — Analyzer export and sharing

| Feature | Status | Where / note |
|---|---|---|
| PDF reports: summary/full/corners, contents, bookmarks | DONE (main report modules retained; corner PDF hooks wired) | `report/*`, `pdf/*` (CH-015/019) |
| PNG pictures (leaderboard/sections/laps/groups/corners) | DONE | `report/images.ts`, `ui/actions.ts` (CH-015/019) |
| Corner PNG/PDF/CSV exports | DONE | `save/csv.ts`, `report/emit.ts`, `screens/corners.ts` (CH-015/019) |
| Interactive report page | DONE | `save/report-page.ts`, `screens/share.ts` (CH-015/019) |
| Ghost replay video + replay page | DONE | `save/video.ts`, `save/replay-page.ts`, `screens/share.ts` (CH-017/019) |
| Share card (selector, download, copy) | DONE | `report/images.ts`, `screens/share.ts`, `ui/actions.ts` (CH-019) |
| Backup/restore recordings/names/setups/notes/groups | DONE | `save/backup.ts`, `settings/personal.ts` (CH-015/019) |
| Image style theme/light | DONE | `report/theme.ts`, `screens/share.ts` (CH-015/019) |
| Ask Claude ready questions + richer summary/prompt | DONE | `claude.ts`, `features/history.ts` (CH-021) |
| Site-format CSV | DONE | `save/csv.ts`, `screens/share.ts` (CH-019) |

### Commit `fc43c2f` — Analyzer settings, themes, help and guide

| Feature | Status | Where / note |
|---|---|---|
| View levels (Simple/Detailed/Full/Custom + Customise) | DONE | `settings/levels.ts`, `ui/presets.ts`, `screens/settings.ts`, `screens/nav.ts` (CH-015) |
| Units + section length + thresholds | DONE | `screens/settings.ts`, `ui/listeners.ts` (CH-015) |
| Pedal/steer calibration | DONE | `parse.ts` + Settings UI/reparse wired to current `S` (CH-015/032) |
| My presets + settings file import/export | DONE | `settings/personal.ts`, `screens/settings.ts` (CH-015) |
| Six themes + custom themes + theme maker + AI template | DONE | `theme/themes.ts`, `theme/apply.ts`, `theme/editor.ts`, `screens/settings.ts` (CH-015) |
| `?` tips beside everything | DONE | `help/tips.ts`, `help/content.ts` (CH-018) |
| Help & guide page | DONE | `help/guide.ts`, `screens/nav.ts` (CH-018) |
| Theme stylesheets | DONE | merged into `src/analyzer/app.css` (CH-014/015) |

### Commit `1d4df90` — host mounting (analyzer part only)

| Feature | Status | Where / note |
|---|---|---|
| Shadow-root host mounting / `mountAnalyzer` API | DEFERRED (main own viewer/widget hosts kept untouched per analyzer-only rule; PR `env.page`/theme handshake not applicable to modular host) | `blackbox/targets/*`, `app/index.ts` (CH-019) |
| Extension/userscript/widget target glue | DEFERRED to targets session | `src/blackbox/targets/*` |

### Commit `4c5d16a` — build/test checklist (analyzer part only)

| Feature | Status | Where / note |
|---|---|---|
| Reject shared-scope parts join | DONE (decision recorded) | no `scripts/analyzer-parts.mjs` |
| CSS parts join (`scripts/css-parts.mjs`) | DEFERRED to build session | build |
| Typecheck (`npm run typecheck`, `tsconfig.blackbox.json`) | DEFERRED to build session | build/CI |
| Restore/extend analyzer regression tests | DONE (43/43 pass) | existing tests + `test/analyzer-architecture.test.ts` + `test/analyzer-4.2-core.test.ts` (CH-012) |

### Commit `33edb3c` — docs (analyzer part only)

| Feature | Status | Where / note |
|---|---|---|
| `src/analyzer/README.md` matching final module map | DONE | module map written (CH-020) |



### Patch 4.2.1 — Revs from the car's own engine

| Feature | Status | Where / note |
|---|---|---|
| Time on the rev limiter uses `rpm_max` (real limiter), 0.985 threshold (CH-026) | DONE | `stats.ts` (`limit` field, `rpm_max` presence) |
| Engine card: torque & power vs rpm, peak torque/power, point-by-point table (CH-026) | DONE | `screens/driving.ts` (`engineCard`, `engineChart`) |
| Best shift point up to the limiter; gearing table speed at the limiter; measured fallback (CH-026) | DONE | `features/gears.ts` (`max`, `bestShift`), `screens/driving.ts` |
| Shift points table shows % of the limiter (CH-026) | DONE | `tables/data.ts` (`shiftTableOf`) |
| Replay/HUD dials scale to the limiter (CH-026) | DONE | `replay/draw.ts`, `app/replay.ts` |
| Help text for Engine + Speed at the limit (CH-026) | DONE | `help/content.ts` |
| Live overlay rev bands (`core/engine.ts`, `live/kit.ts`, dial/rpm/speed parts), manifest 4.2.1 (CH-026) | DEFERRED | live overlay/targets remain on `backlog/blackbox-4.2-remainders`; no live files on this branch |

## Files added/changed so far

- `src/analyzer/settings/defaults.ts` — `PAL`, `SETUP`, `DEF` + 4.2 keys (DONE, wired into `app/index.ts`).
- `src/analyzer/theme/themes.ts` — theme list, examples, AI template, `cleanTheme`, `hex6`, `themeList`, `customBase` (DONE pure model; not wired to UI/CSS yet).
- `src/analyzer/feed-columns.ts` — extra column map, sticky carry, `takeInfo`, `inputKind`, `inputRanges`, `applyCalibration` (DONE).
- `src/analyzer/parse.ts` — extras/sticky/info/calibration/input/when/green (DONE).
- `src/analyzer/routes.ts` — `t0`, `trimSeg`, `routeSegs` trim, `gameName` (DONE).
- `src/analyzer/stats.ts` — Bump/Impact, stats fields, turn names, manual corners, detail avg/thresholds (DONE).
- `src/analyzer/analysis/{yaw,balance,best-possible,tuning}.ts` — new modules (DONE).
- `src/analyzer/features/{performance,gears}.ts` — new modules (DONE).
- `src/analyzer/app/library.ts` / `app/index.ts` — adapters/defaults wiring (DONE).
- `test/analyzer-architecture.test.ts`, `test/analyzer-4.2-core.test.ts` — new tests; `npm test`: 43/43 pass.
- `context/history/0006-0006-blackbox-4.2-updates.md` — full per-commit PR updates table.
- `context/history/0008-0008-blackbox-4.2-changelog.md` — detailed per-change audit log.
- `context/history/0007-0007-blackbox-4.2-analyzer-merge.md` — this ledger.
- `context/regressions/0023-analyzer-shared-scope-concat.md` — marked fixed with guard.

## Follow-ups / later checks

- [ ] **Understeer/oversteer on real game takes:** accepted `analysis/balance.ts` as looking fine, but later check on real recordings how understeer/oversteer looks and whether the default thresholds fit. Defaults verified equal to PR 4.2: `overAngle = 6°` (body slip angle) and `underDeg = 4°` (front slips more than rear while steering); in-code thresholds also match PR (countersteer >3°, fronts >5°, steer >0.3, |yaw| > 0.12 rad/s, speed ≥40 km/h, label 12% / 1.3, phase ≥15 samples, min 30 samples).

- [ ] **Delta times for free roam (PR `26dd605`):** goal — make the live delta times work in **free roam**, not only in races: live delta to best/newest/picked/ideal lap, saved runs/bests, backup/restore, menu section and braking point. Today free roam is not timed by the game (no lap counter/finish time), so PR leaves the delta and braking point out there and lists only legacy free-roam runs for deletion. Keep the race behavior working and extend it to free roam.

- [ ] **Hydraulic boost at start (launch):** game/telemetry investigation recorded in [0014-hydraulics-launch.md](0014-hydraulics-launch.md). Hydraulics are allowed in drag/free roam (blocked in drift/Street X); action starts 0.22 s after press only at ≤10 mph (press accepted below 30 mph). No direct torque/grip multiplier: geometry/suspension/wheel contact plus Racebreaker nitrous refill on counted burnout/hydraulic style action; guide warns wheelie often fails to count. Feed can show `hydraulics.state`/`mode`, pitch, wheel susp/ground/spin and nitrous jumps; internal style event/timer are not in telemetry. Analyzer mapping of `hydraulics.state`/`mode` and Launch analysis remain unimplemented; verify on real takes first.
- [ ] **Recorder side (blackbox merge): write sparse car-info snapshots** — one complete `info.*` row at take start and at each car/tune change; blanks between. Task added to `0005-blackbox-pr1-review-2.md`.
- [x] **Analyzer side: row-scoped car/tune snapshots** — `car-info.ts` (`takeCarInfos`, `infoAt`), `parse.ts` (`info_snapshots`, first `info` fallback), `analysis/tuning.ts` (segment active snapshot, `tuneName` across all run snapshots), `features/history.ts` (Tuning cards/notebook split into tune episodes), grouping callers (`laps.ts`, `presets.ts`, `data.ts`), `features/gears.ts` and `claude.ts` scan all snapshots. CH-035.
- [x] **Routes / defaults / themes review** — routes `trimSeg`/`gameName` match PR (`ug1` → Olympic City intentional); fixed replay Common/Full hint mode mismatch and theme `accentFor` default-accent fallback (`#6f8cf0` → `DEF.accent`); CH-038.
- [x] **Laps matrix parity:** `matrixDataOf`/`matrixTableOf` in `tables/data.ts`; `screens/laps.ts` full PR `sectionGrid` (time/gap/ref/avg/top/min, speed sort, start-protected corners); `csv-matrix` action; Overview Simple hides Best possible controls/details; CH-039.
- [x] **Corners parity:** key moments open close-up (auto `momentBtn`/`openMoment`), arbitrary `stretch` + `cornerAuto` view state, prev/next over all corners, clear stretch on actions, save picture over allCorners; CH-040.
- [x] **Driving & car merge:** `part()` shell headings + `data-part` jump links; Car & grip section now rendered in Driving & car; tab renamed; old Shift points/tips leftovers removed; CH-041.
- [x] **Tuning parity:** `Time trend` chart restored, older recordings use shared `fold` with newest-first order/search, stale Dyno copy removed; CH-042.
- [x] **Export & backup parity:** `csv-site` action, share-card scroll preservation, removed duplicate Images `png-card`, aligned Ghost replay copy, deduplicated table listeners; CH-043.
- [x] **Ask Claude review:** prompt and recording-table wording match optional car data; snapshot-aware rows retained; CH-044.
- [x] **Settings & presets / Help & guide:** theme-maker table split, effective accent in picker, reload-analyzer row, theme save/cancel scroll preservation; Help & guide reviewed; CH-045.

- [x] **Whole-analyzer cleanliness pass (CH-046):** analyzer tree typechecks clean with no unused locals/parameters; removed dead stubs/screen (`setups`), stale exports/deps and no-op returns; fixed missing `takeSettings` import in backup, `TD()` wiring for table producers (`startAffected`, `balanceText`, `carFacts`), and restored corner close-up module (`report/corner-closeup.ts`); added wiring/backup/close-up guards. `npm test` 56/56, build/build:check pass, smoke 0 errors.

- [x] **Typed module contracts (CH-047):** named `contracts.ts` types replace untyped `any` dependency bags across `screens/*` and `tables/data.ts`; `TableDeps` named in table producers; analyzer `tsc --noUnusedLocals --noUnusedParameters` clean; tests 56/56, build/build:check pass, smoke 0 errors.

- [x] **Zero explicit `any` in analyzer (CH-048):** typed every module boundary, DOM/canvas helper and app/replay wiring; `tsc` clean, tests 56/56, build/build:check pass, smoke 13 tabs / 0 errors.

- [x] **OOP controllers pass (CH-049):** converted 8 stateful factory helpers (`ScreenCache`, `AnalyzerStorage`, `DisplayOptions`, `RecordingRuns`, `ReferenceLap`, `RecordingLoader`, `Cropper`, `ThemeEditor`) to classes with injected dependencies and encapsulated state; tests 56/56, build + smoke clean.

- [x] **OOP controllers pass 2 (CH-050):** `TablesDisplay`, `LapsPanel` and `ScreenFrame` converted to stateful classes; tests 56/56, build + smoke clean.

- [x] **OOP controllers pass 3 (CH-051):** `ClaudeAsk`, `AppListeners`, `ReplayController` and `SessionLibrary` converted to classes with explicit dependencies; tests 56/56, build + smoke clean.

- [x] **Environment module (CH-052):** `AnalyzerEnvironment` extracted from `app/index.ts`; tests 56/56, build + smoke clean.
