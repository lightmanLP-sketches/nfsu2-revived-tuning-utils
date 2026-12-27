# BLACKBOX 4.2 analyzer port — detailed changelog

Audit log of every change made while porting the analyzer parts of
`pr/blackbox-4.2` onto `merge/blackbox-4.2` (from `experimental/main`).
Feature-level status lives in
[0007-blackbox-4.2-analyzer-merge.md](0007-blackbox-4.2-analyzer-merge.md).

Format per entry: **ID — title**, then what changed, source, why, files,
behavior impact, and anything to correct/review.

---

## CH-001 — Branches and merge tracking

- **What:** Created `merge/blackbox-4.2` from `experimental/main` (working
  branch). Created `backlog/blackbox-4.2-remainders` pointing at
  `pr/blackbox-4.2` (`33edb3c`) to retain every unmerged commit/part.
- **Why:** Analyzer-only session; recorder/settings/live/updater/targets/landing/
  build/docs stay on the backlog branch for separate sessions.
- **Files:** none (git branches).
- **Behavior impact:** none yet.
- **Review:** Branch names can be renamed if you prefer different ones.

## CH-002 — Rejected the shared-scope analyzer join and compat-in deletion

- **What:** Decided not to take `scripts/analyzer-parts.mjs`,
  `scripts/css-parts.mjs` as the analyzer source strategy, or
  `src/analyzer/parts/**/*.js` shared-scope files. Decided not to take the
  deletion of `src/lib/compat-in.ts` / `compat-out.ts`. Decided to keep the
  existing analyzer regression tests.
- **Source:** PR commits `4c5d16a`, `abcba05`, `7e87d5d`; project rules in
  `AGENTS.md`; REG-0023.
- **Why:** Shared-scope concatenation is not module decomposition; compat-in
  semantics and regression guards must be preserved.
- **Files:** no source files changed by this decision; recorded in
  `context/history/0006-0006-blackbox-4.2-updates.md`.
- **Behavior impact:** PR analyzer features are ported into real ES/TS modules
  rather than adopting the parts rewrite.
- **Review:** If the intent was instead to adopt PR's analyzer wholesale and
  re-modularize it, this decision is the one to reverse.

## CH-003 — Extracted analyzer settings defaults and extended them with 4.2 keys

- **What:** Moved `PAL`, `SETUP` and `DEF` out of `src/analyzer/app/index.ts`
  into `src/analyzer/settings/defaults.ts`. Added 4.2-era setting keys:
  `unitsPicked`, `custom`, `level`, `tabs`, `lapView`, `lapOrder`, `secView`,
  `bestMode`, `bestJoin`, `bestScope`, `matrixRows`, `matrixCols`, `boardAll`,
  `lapbar`, `gshow`, `disp`, `tsort`, `pedalOn`, `fullAt`, `overAngle`,
  `underDeg`, `thrDead/thrMax/brkDead/brkMax/strDead/strMax`, `tyres`,
  `slowmo`, `slowrate`, `marks`, `vcam/vslow/vq/vfps`, `groupsAuto`, `manual`,
  `refs`, `trim`, `mine`, `pdf`, `perfNos`, `perfFlat`, `tracksHint`, `tab`,
  `route`.
- **Source:** PR `abcba05` `parts/core/basics.js` (`DEF`), `fc43c2f`
  `screens/settings.js`, `234d015`, `575319f`.
- **Why:** New analyzer features need these settings; extracting them starts
  breaking up `app/index.ts` and removes the inline literal.
- **Files:** `src/analyzer/settings/defaults.ts` (new).
- **Behavior impact:** None yet — `app/index.ts` still defines its inline
  `PAL`/`SETUP`/`DEF`; wiring to the new module is pending. Values for existing
  keys match the old defaults (`theme: 'dark'`, `accent: '#6f8cf0'`,
  `startMode: 'inner'`, old `under: 1.5`, `over: 0.75` kept). New keys are
  additive.
- **Review:** Should analyzer default theme become `ug` / accent `#b6f12a` as
  in PR 4.2 (changes current look), or stay dark until themes are wired?

## CH-004 — Added pure theme-file model (six looks, AI template, validation)

- **What:** New module `src/analyzer/theme/themes.ts` containing `THEMES`,
  `THEME_COLORS`, `THEME_EXAMPLES`, `BASE_IDS`, `hex6`, `cleanTheme`,
  `themeTemplate`, `themeList`, `customBase`.
- **Source:** PR `b6157a2`/`abcba05` `parts/core/basics.js` theme section.
- **Why:** Analyzer themes/custom theme/AI template are part of analyzer
  settings; this is the pure logic half (no DOM/CSS yet).
- **Files:** `src/analyzer/theme/themes.ts` (new).
- **Behavior impact:** None yet — not imported by the app. Theme validation
  rejects a file missing any of the ten colours with the same messages as PR.
- **Review:** Names and error wording copied from PR; adjust if you want
  different UX copy.

## CH-005 — Added analyzer-only feed column map and run transforms

- **What:** New module `src/analyzer/feed-columns.ts` with:
  - `EXTRA_SOURCE`: `race.reverse`→`race_reverse`, `race.length`→`race_length`,
    `race.position`→`race_position`, `track`, `map`, `district`, `units`,
    `input.device`→`input_device`, `input.family`→`input_family`,
    `state.race/countdown/finished/paused/driving`→`state_*`,
    `wheels.ground.0..3`→`wheel_ground_0..3`,
    `events.impactDir.2`→`events_impact_dir_z`.
  - `info.*` columns kept by prefix (`isInfoColumn`).
  - `carrySticky(c)`: blank = unchanged, `~` = cleared, for `race_kind`,
    `race_name`, `race_reverse`, `race_laps`, `race_length`, `track`, `map`,
    `district`, `units`, `input_device`, `input_family`.
  - `takeInfo(c)`: extracts `info.*` into a run's `info` object and deletes the
    raw `info.*` columns.
  - `inputKind(c)`: analog-vs-digital pedals/steering detection.
  - `inputRanges(c)` / `applyCalibration(c, cal)`: pedal/steer calibration.
- **Source:** PR `abcba05` `parts/core/parsing.js` + `7e87d5d` recorder fields.
- **Why:** The 4.2 recorder writes fields `compat-in.ts` does not carry
  (race place data, car facts, wheel ground, impact z); analyzer features need
  them. Kept outside `compat-in.ts` to preserve its conversion semantics.
- **Files:** `src/analyzer/feed-columns.ts` (new).
- **Behavior impact:** None yet — `parse.ts` does not import it until the next
  step.
- **Review:** Column canonical names were invented to fit the existing
  `snake_case` pattern; check if you prefer raw feed spellings (`race.reverse`)
  or other names. `race.name`/`race.laps` are already mapped by `compat-in.ts`,
  so they are deliberately not duplicated here.

## CH-006 — Added overflow-safe `amax` / `amin` helpers

- **What:** Added `amax(list, lo?)` and `amin(list, hi?)` in
  `src/analyzer/format.ts`.
- **Source:** PR `abcba05` `parts/core/basics.js`.
- **Why:** `Math.max(...list)` overflows the call stack on very long takes
  (PR supports takes up to 300,000 rows).
- **Files:** `src/analyzer/format.ts`.
- **Behavior impact:** Purely additive; nothing calls them yet.
- **Review:** None.

## CH-007 — parse.ts wired to the 4.2 extras and run transforms

- **What:** `src/analyzer/parse.ts` now:
  - resolves and keeps analyzer-only extra columns beside compat-in columns in
    `openReader` (`resolveExtraColumns`, `isExtraColumn`);
  - runs `carrySticky(c)` then `takeInfo(c)` in `buildRun`, so blank sticky
    cells carry forward and `~` clears, and `info.*` is lifted into `run.info`
    (raw `info.*` removed from `c`);
  - records `r.seen = inputRanges(c)` before calibration, then applies
    `applyCalibration(c, rec.calibration || DEF)`;
  - adds `r.input = inputKind(c)`, `r.why`, `r.date`, `r.trim`, `r.when`
    (parsed from `info.recordedAt || rec.date`);
  - detects race countdown green light into `r.green` and moves `r.i0` there
    when `state_countdown` has a 1→0 transition and >200 m remain;
  - `record()` persists `why`, `date`, `trim` as well.
- **Source:** PR `abcba05` `parts/core/parsing.js`, `7e87d5d` recorder extras.
- **Why:** 4.2 features (car facts, route names, health/trim, calibration,
  input detection) need these values; kept default calibration values from
  `DEF`.
- **Files:** `src/analyzer/parse.ts`.
- **Behavior impact:** Feed takes gain extra columns; `makeRun` applies default
  dead-zone calibration (throttle/brake/handbrake 1.5–99.5%, steer 0.4–100%).
  All existing tests still pass.
- **Review:** Default calibration is now applied on every run load. If that
  should wait for the Settings screen instead, set calibration defaults to
  0/100 or pass no calibration until wired.

## CH-008 — routes.ts: trim stretch, game route names, `t0`

- **What:** `makeSeg` now stores `t0`. `routeSegs` checks
  `g.runs.find(r => r.trim)?.trim`, stores `g.trim`, and maps every segment
  through new `trimSeg(s, t)`. Added `gameName(r)` from canonical
  `race_name`, `race_reverse`, `map`, `track`, `district` with `MAPS`.
- **Source:** PR `abcba05` `parts/core/routes.js`.
- **Why:** Start & finish to the metre and route names from the game.
- **Files:** `src/analyzer/routes.ts`.
- **Behavior impact:** No change unless a run carries `trim` (only a future
  start/finish UI sets it) or the new extra route columns are present.
- **Review:** `gameName` uses `race_reverse` value true/'true'/1; matches PR.

## CH-009 — stats.ts: Bump vs Impact, thresholds, turn names, manual corners, detail avg

- **What:**
  - `events()` now distinguishes `Impact` (wall/car/sideways) from `Bump`
    (ground push, kerb/ramp/landing) using `events_impact_with`,
    `events_impact_dir_z`, `events_landings`, `airborne`; landing info now
    converts landing speed ×3.6 to km/h (PR formula; units to review).
  - `stats()` uses settings `pedalOn`, `fullAt`, `full`, `hard` with
    fallbacks; adds `part`, `bavg`, `trail`, `move`, `nosUsed`, `balance`,
    `bal`; keeps old `us` ratio for current screens; gates pedal/channel
    metrics on channel presence (`null` when absent); uses `amax` for top/rpm.
  - Yaw rate moved to `analysis/yaw.ts` and re-exported from stats.
  - `corners()` accumulates turn angle, names corners descriptively
    (Hairpin/Long/Kink/Tight/Fast/Left/Right/S-bend) while keeping all REG
    fixes (hold/crash/merge/sign); `allCorners(auto, manual, len)` appends
    hand-picked corners; `cornerName` prints `M<k>` for manual corners.
  - `detail()` accepts settings, uses calibrated brake/full thresholds with
    the double-sample brake check, and adds `avg` speed (km/h).
- **Source:** PR `abcba05` `analysis/lap-stats.js`, `analysis/segments.js`;
  `e612c6a` manual turns.
- **Files:** `src/analyzer/stats.ts`.
- **Behavior impact:** Corner labels become descriptive; event list may label
  some hits as Bump; stats fields extended; existing `us` semantics kept.
- **Review:** The landing-speed conversion in `events()` hardcodes km/h because
  `events(s)` has no settings/units argument; decide whether to pass units/spd.
  Folders `piggyback` on existing regression fixes rather than PR's looser
  rules.

## CH-010 — New pure analysis/feature modules

- **What:** Added:
  - `src/analyzer/analysis/yaw.ts` — moved `yawRateOf`, `YAW_G` (re-exported
    from stats).
  - `src/analyzer/analysis/balance.ts` — `PHASES`, `balanceSamples`,
    `balanceOf`, `balanceText`; canonical columns, `slip_deg` already in
    degrees (no rad→deg factor), `steer_deg` countersteer threshold -3°,
    `wheel_ground_*`, yaw fallback.
  - `src/analyzer/analysis/best-possible.ts` — `createBestPossible(deps)` with
    `badSpots`, `bestBounds`, `bestLine` (DP, join ≤8 km/h), `theoretical`.
  - `src/analyzer/analysis/tuning.ts` — `carFacts`, `evidence`, `labelsOf`,
    `typedFacts`, `setupKeyOf`, `tuneKey`, `tuneName`, `labelChanges`,
    `tuneChanges`.
  - `src/analyzer/features/performance.ts` — `perfSpecs`, `perfRun`,
    `perfNames`, `perfList`, `perfBest`, `perfCell`.
  - `src/analyzer/features/gears.ts` — `interp`, `gearData`, `bestShift`.
- **Source:** PR analysis/tables/tuning/gears/performance parts.
- **Why:** Clean modules for 4.2 analysis features, DI-based and testable
  without a DOM; no shared-scope consumers.
- **Behavior impact:** New modules not yet used by screens; library now exposes
  adapters for them (see CH-011).
- **Review:** Column translations to canonical names are mechanical; check
  `perfCell` units and `balance` steering sign convention (PR comment says
  `steer` is opposite to `steerAngle`).

## CH-011 — Library/app wiring

- **What:** `src/analyzer/app/library.ts` now:
  - imports/handles `gameName` in route naming;
  - passes settings to `detail()`;
  - adds `STATS` rows: `part`, `bavg`, `trail`, `move`, `nosUsed`, `bal`;
  - exposes adapters: `bestPossible`, `balanceOf`, `allCorners`, tuning,
    performance and gear helpers.
  `src/analyzer/app/index.ts` now imports `PAL`, `SETUP`, `DEF` from
  `settings/defaults.ts` and the inline definitions were removed.
- **Source:** wiring for CH-003/008/009/010.
- **Files:** `src/analyzer/app/library.ts`, `src/analyzer/app/index.ts`.
- **Behavior impact:** App still builds/tests; current screens still use old
  rendering. `S` now carries the new default keys.
- **Review:** `app/index.ts` still has not been fully decomposed further; no
  behavior changes intended beyond new default keys.

## CH-012 — Tests added and updated

- **What:** Added:
  - `test/analyzer-architecture.test.ts` — REG-0023 guard: no
    `scripts/analyzer-parts.mjs`, no `src/analyzer/parts`, every analyzer TS/JS
    module has import/export, build must not reference analyzer-parts.
  - `test/analyzer-4.2-core.test.ts` — 11 tests covering extra columns/sticky/
    info/game names, calibration/inputKind, Bump vs Impact, corner turn names/
    manual corners, balance understeer, best-possible DP and single-lap rule,
    tunes/labels, performance 0–100, gear interp/bestShift, theme validation,
    settings defaults.
- **Verification:** `npm test` — 43 tests, 43 pass, 0 fail.
- **Review:** Test fixtures are synthetic; real dataset parity still needs a
  browser/bundle check once screens are wired.

## CH-013 — Regression record REG-0023 marked fixed with guard

- **What:** `context/regressions/0023-analyzer-shared-scope-concat.md` status
  `open` → `fixed`, guard
  `test/analyzer-architecture.test.ts`; index row updated.
- **Why:** The analyzer merge rejects the shared-scope join and guards the
  module architecture.
- **Review:** The original PR branch still contains the offending parts; this
  fix applies to the integration branch, as intended.

## CH-014 — Records/index updated

- **What:** Added `context/history/0006-0006-blackbox-4.2-updates.md`,
  `0007-blackbox-4.2-analyzer-merge.md`, `0008-blackbox-4.2-changelog.md`; linked them in
  `context/history/INDEX.md`.
- **Why:** Durable tracking across context compaction and later sessions.

## Known deviations / questions for correction

1. Current analyzer uses canonical column names while PR parts use feed names;
   all ported logic is translated to canonical names. Flag mapping changes.
2. Main's `syncStarts/clamp/shared` regression-fixed alignment is kept; PR's
   `startOffsets` late-start model is not ported yet (feature doc says late
   starts set clock/finish from standstill recordings — main's alignment covers
   the clock part; verify finish/offset parity).
3. Default analyzer theme/accent currently remain dark/#6f8cf0; switch to PR
   XYX/ug/#b6f12a only together with theme CSS.
4. Default calibration is applied in `makeRun`; confirm whether it should be
   active before the Settings calibration UI exists.
5. Landing speed in `events()` hardcodes km/h; decide units handling.
6. `stats.us` keeps the old front/rear slip ratio for existing screens, while
   new `balance`/`bal` follow PR semantics. Update old tables/screens when
   porting the new UI.

---

## CH-015 — Port analyzer screens and core UI (commits `29a0bd9`, `a788c1e`)

- **What:** Ported the 4.2 analyzer screens and view layer into real TS modules:
  - `screens/{overview,laps,corners,driving,car,tuning,settings}.ts` plus
    `screens/index.ts` wiring (new `tuning` tab, screen deps injection).
  - `display/{options,tables,laps}.ts` (Display menu, sortable tables, fold
    lists/find, Laps panel), `ui/toolbar.ts`, `ui/frame.ts` hooks.
  - `settings/{levels,personal}.ts`, `theme/{apply,editor}.ts`, settings UI
    (view levels, units, thresholds, calibration, presets, themes, reset).
  - `tables.ts` cell `warn`/`tip`, `tables/data.ts` 4.2 tables (`sectionTable`,
    `lapTimeTable`, `techTable`, `handlingTable`, `phaseTable`, `setupHistory`,
    `setupTable`, `eventTable`, `group*`), `ui/actions.ts`/`ui/listeners.ts`
    handlers.
- **Verification:** `npm test` 43/43; build succeeds; Playwright smoke visits
  every tab with 0 errors; interaction test covers overview/laps/corners/driving/
  tuning/settings controls.
- **Review:** `detail` thresholds flow through screen deps; no `sel.*` leaks in
  screens.

## CH-016 — Derived chart channels, chart picker, versus map (commit `605f571`)

- **What:** Added `screens/chartmap.ts` (chart picker, map mode, readout), wired
  `sel.S.charts` and chart-channel toggles through `ui/listeners.ts`; versus map
  uses the fixed overlay mode. Smoke test 0 errors; new channels render.

## CH-017 — Ghost replay cameras, trails, HUD, timeline, controls (commit `7bf6e2d`)

- **What:** Rewrote `replay.ts` as facade over `replay/road.ts` and
  `replay/draw.ts`; added `app/replay.ts` (playbar, rate slider with snap/reset,
  camera/trail/HUD/cards/loop/tire controls, fullscreen, key-moment ticks and
  menu, gap graph, video options) and wired `app/index.ts`, `save/video.ts`,
  `ui/listeners.ts`, `index.html` select theme.
- **Verification:** `npm test` 43/43 including `start-alignment` and
  `clamp-window`; build + `.tmp/replay_test.py` (canvas, ticks, HUD cards, rate
  2× / double-click 1×, playback advances) 0 errors.

## CH-018 — Help tooltips and Help & guide tab (commit `9d9de57`)

- **What:** Added `help/content.ts`, `help/tips.ts` (question-mark markers,
  hover/click/focus `#tip`), `help/guide.ts` (guide tab), registered `guide` in
  nav/levels, and wired `help.addHelp()` into `afterRender`.
- **Verification:** `.tmp/help_test.py`: 22 help marks, visible tip, guide has
  9 sections / 61 glossary rows / brand mark, 0 errors; smoke visits all 13 tabs.

## CH-019 — Tune groups, export/share, corner stage (commit `0376e5f`)

- **What:**
  - `screens/tune.ts`: mode selector (By tune/By recording/By car/Manual),
    `groupsAuto` persistence, line sets `gshow` best/avg/both, setup diff and
    tune-aware group list; `ui/presets.ts` `autoFill` uses `tuneKey/tuneName`.
  - `screens/share.ts`: theme/light image style, video camera/quality/fps/
    slowmo/speed controls, site-format CSV copy, share-card lap selector and
    async PNG/copy-card; `report/images.ts` honors `S.cardKey`; `ui/actions.ts`
    adds `copy-card`.
  - Corner stage: new `stage/corner.ts` (road band, widened lines ×1/×2/×4,
    markers, cars playing through corner, zoom/pan, line style, highlight,
    tire toggles), wired through `screens/corners.ts`, `app/replay.ts`,
    `replay.ts`/`replay/draw.ts` exports and `screens/index.ts`.
- **Verification:** `npm test` 43/43; build succeeds; Playwright
  `.tmp/groups_export_test.py` and `.tmp/corner_test.py` report 0 page errors
  (corner stage canvas 1140×640, playback advances, ×4 and solo highlight;
  export controls render share card image).
- **Pending within this batch:** manual-corner map-click picker and exact
  start/finish cropper dialog remain partial; host `env.page`/theme handshake
  and `src/analyzer/README.md` remain.

## CH-020 — Manual corner map picker, exact start/finish dialog, README

- **What:**
  - `screens/corners.ts`: manual-card canvas using `drawMap`, click-to-pick
    start/end with circuit wrap-around cut and input sync, `m.id` remove key;
    `ui/actions.ts` `madd` warns >1.5 km, sets `cornerSel` and persists trim.
  - `routes.ts`: `routeSegs(g, crop, applyTrim = true)` optional raw segments.
  - `ui/cropper.ts` + `index.html` dialog/button/summary + `app/index.ts`,
    `ui/listeners.ts`, `ui/frame.ts`: Start & finish dialog with From/to km,
    measured time, all-item table, Auto, Apply (writes `run.trim`) and
    "Set finish to match" binary solver; `cropsum` in top bar.
  - `src/analyzer/README.md`: final module map.
- **Verification:** `npm test` 43/43; build + smoke 0 errors; Playwright
  `.tmp/manual_test.py` (map card add/remove) and `.tmp/cropper_test.py`
  (open, edit inputs, apply, auto) 0 errors.
- **Notes:** host `env.page`/theme handshake deferred (main's own hosts are
  outside analyzer-only merge and kept untouched); Ask Claude copy audit remains.

## CH-021 — Ask Claude 4.2 copy/data + recording history module

- **What:** `features/history.ts` (`createHistory`) owns `runHistory`,
  `metrics` (with average corner minimum from detected corners), `notebookTable`
  and `dated`; wired into Tuning cards and CSV (`csv-notebook`), Ask Claude and
  report image tables. `claude.ts` now ports PR `extraData` (best possible,
  every-corner detail, perf tests, gearing/car facts, notebook history, notes),
  full PR brief/channel notes, 9 `QUESTIONS`, extra trace and `buildPrompt`.
- **Verification:** `npm test`; build; `.tmp/smoke.py` 0 errors; `.tmp/ask_test.py`
  9 questions, brief 15868 chars with DATA/best possible/phase table, notebook
  CSV exports (average corner minimum filled), 0 errors.
- **Fixed:** removed placeholder `cs=[]` in Tuning metrics; removed local
  duplicate tuning calculation in favour of shared history module.

## CH-022 — Multi-part corner naming (Chicane / S-bend / Esses)

- **What:** `stats.ts` corners adopts PR 4.2 piece merging/naming: raw steering
  pieces keep side and angle; adjacent pieces merge only across a short gap when
  the driver is braking/off throttle or same-side pieces meet, keeping the FIX 8
  strict guard against unrelated fusions; turn names cover `Chicane L-R`,
  `S-bend L-R`, `Esses (L-R-L)` alongside Hairpin/Long/Kink/Tight/Fast.
- **Notes:** PR `startOffsets` deliberately not wired into `routeSegs`: the
  modular start-alignment guard asserts raw clocks before `syncStarts`, which
  already aligns late/window starts; wiring it broke 5 start-alignment tests.
- **Verification:** `npm test` 44/44 (new Esses unit test); build + smoke 0 errors.

## CH-023 — `units` field rejected as unnecessary

- **Decision:** the `units` feed column is not needed outside the analyzer and
  the analyzer does not use it either; the recorder will not record it.
- **Removed:** `feed-columns.ts` `units` map and `units` from `STICKY`;
  `unitsPicked` setting/whitelist/listener and the Settings note promising the
  game's own unit from the recording.
- **Kept:** the user's speed-display setting `units` (`kmh` / `mph`).

## CH-024 — `input.device` / `input.family` rejected as unnecessary

- **Decision:** the recorder does not record `input.device` or `input.family`;
  the analyzer does not need them either. `input.family` had no consumer;
  `input.device` was only a cosmetic device label in the Driving summary, and
  was read from the wrong (pre-mapping) key anyway. Analog/on-off control
  detection is `inputKind` / `inputRanges` from the control channels.
- **Removed:** `input.device`/`input.family` from `feed-columns.ts`
  (`EXTRA_SOURCE`, `STICKY`); device label from `screens/driving.ts`.
- **Docs:** noted in `0005-blackbox-pr1-review-2.md`; the PR 4.2 feature document
  mentioned input device only in the recorder CSV appendix, not as analyzer
  requirement.

## CH-026 — Patch 4.2.1: revs from the car's own engine

- **Source:** `.tmp/blackbox-4.2.1-github-fix.zip` (`0001-Revs-from-the-car-s-own-engine-4.2.1.patch`).
- **Analyzer changes ported:**
  - `stats.ts`: time on the rev limit counts against `rpm_max` (limiter) with
    `rpm_redline` fallback, ≥0.985; `limit` present if either column exists.
  - `features/gears.ts`: track `max` (`rpm_max`), best shift scans up to the
    limiter and engine curve ceiling (`min(max/red, curve top)`), fallback safe.
  - `screens/driving.ts`: Engine card with torque/power vs rpm canvas, peak
    torque/power text, point-by-point table; gearing table uses limiter speed;
    shift advice uses the new shift point; chart labels.
  - `tables/data.ts`: shift points show `% of the limit` using `rpm_max`.
  - `replay/draw.ts`, `app/replay.ts`: HUD/dashboard dials use `rpm_max` first.
  - `help/content.ts`: Engine help entry, Gearing/Speed at the limit wording.
  - `test/analyzer-4.2-core.test.ts`: limiter/shift unit test added (45/45).
- **Deferred:** non-analyzer live overlay files (`src/blackbox/core/engine.ts`,
  `live/kit.ts`, dial/rpm/speed parts) and manifest 4.2.1 remain on the
  remainder branch for the live/targets session.

## CH-027 — Restore `state.*` columns after erroneous removal

- **Correction:** `d40f422` removed `state.*` mappings and the countdown start
  without approval. `state.race`, `state.countdown`, `state.finished`,
  `state.paused`, `state.driving` are restored in `feed-columns.ts`;
  `parse.ts` again handles `state_countdown` → `r.green`/`r.i0`; test guard
  added for parsing and green-light start. CH-025 is withdrawn (removed).
- **Also fixed left-over cleanup:** `units` removed from `EXTRA_SOURCE` too
  (earlier commit removed only its `STICKY` entry).
- **Future recorder fixes recorded** in `0005-blackbox-pr1-review-2.md`: do not
  record `state.paused` (pause capture instead), `state.driving`,
  `state.replay`, `state.race`, `state.countdown`; record `state.finished`
  when the recorder merge happens. No code changes for recorder now.

## CH-028 — Field review: future recorder policy and analyzer strict whitelist

- **Future blackbox recorder decisions documented** in
  `0005-blackbox-pr1-review-2.md` (`Future recorder fixes`):
  - keep/record later: `state.finished`, `race.lapTime`, `race.raceTime`;
  - do not record: `state.race`, `state.countdown`, `state.paused`,
    `state.driving`, `state.replay`, `race.racers`, `race.bestLap`,
    `race.driftPending`, `race.driftMultiplier`, `race.reverse`,
    `race.length`, `race.position`; paused capture is paused, not flagged;
  - existing approved columns remain; `units`, `input.device`,
    `input.family` stay rejected.
- **Analyzer cleanup (only explicitly rejected fields):** removed
  `race.length`, `race.position`, `state.race`, `state.countdown`,
  `state.paused`, `state.driving` mappings (`feed-columns.ts`), `race_length`
  from `STICKY`, and countdown/`r.green` parsing (`parse.ts`);
  `state.finished` stays mapped. Test guard replaced with strict dropped-column
  assertions.
- **Untouched:** `scratch userview-tracking notes (removed) ` (user view), recorder code, and
  `race.lapTime`/`race.raceTime` are only documented for later, not added to
  analyzer or recorder here.
- **Verification:** `npm test` 46/46; build passes.

## CH-029 — Optional car data block, site-style names, optional metadata

- **New `src/analyzer/car-info.ts`:** car facts from the game's `car-info`
  message are a separate optional block. `takeCarInfo()` returns `null` when
  the take has no matching car-info facts; consumers fall back explicitly
  (measured gearing, unknown tune, "no optional car data" note).
- **Metadata separated:** `recorded_at` (recorder wall-clock start, always
  possible on the first row) and `best_lap` (optional extra fact) are not car
  data; `run.when` uses `recorded_at || rec.date`.
- **Field names follow the site's `suggested` snake_case style:**
  `drivetrain`, `rear_share`, `mass`, `power`, `top_speed`, `gears`,
  `gear_ratios`, `reverse_ratio`, `final_drive`, `curve_rpm`, `curve_torque`,
  `nitrous_max`, `boost_max` (mapped from `info.*` columns).
- **Removed:** `info.name` (car name comes from `carModel`); cosmetic labels
  `info.rating`, `info.dyno.setup`, `info.dyno.custom`, `info.stance.*`, plus
  the label code/UI notes. `top_speed` and `gears` stay in the car data block.
- **Write-on-change plan:** the recorder writes car facts only when they
  appear/change (blank otherwise, `~` clears); the analyzer reader takes the
  first real value and ignores blanks/`~`.
- **Blackbox plan/docs:** `src/blackbox/README.md` section "Optional car data
  (blackbox merge plan)" and `0005-blackbox-pr1-review-2.md` Future recorder fixes
  document the recorder side (recorder code untouched here).
- **Verification:** `npm test` 46/46; build passes.

## CH-030 — Sticky review: blank numeric cells become null

- **Parity fix with PR parsing:** after `carrySticky`, numeric columns that
  began part way through a take now turn blank cells into `null` instead of
  keeping `''` (sticky columns excluded; text-only columns untouched), via
  `blankNumericToNull()` called in `parse.ts` buildRun.
- **Verified:** `STICKY` matches the field decisions (`race_kind`, `race_name`,
  `race_reverse`, `race_laps`, `track`, `map`, `district`); blank carries,
  `~` clears; new regression test in `test/analyzer-4.2-core.test.ts`
  (`npm test` 47/47).

## CH-031 — Reject CSV on-change compression; car-info is the sole one-row exception

- **Correction of history review 2 / REG-0003:** CSV is not a compressed
  format. The analyzer's sticky carry-forward (`STICKY`, `carrySticky`, blank =
  unchanged, `~` = cleared) is removed; feed rows must hold every value on
  every row and blank/`~` cells are never carried forward. New regression test:
  `CSV rows are not compressed: blanks and ~ are not carried forward`.
- **Only exception:** optional car-info facts (`info.*`) are written once on
  the first row when a matching car-info exists; the analyzer's
  `src/analyzer/car-info.ts` reads that optional one-row block (first real
  value, ignoring blanks/`~`), and returns `null` when absent.
- **Kept:** `blankNumericToNull` still turns sparse empty numeric cells into
  `null` (missing value, not text/zero) — not compression.
- **Docs updated:** `src/analyzer/README.md`, `src/blackbox/README.md`,
  `0005-blackbox-pr1-review-2.md` Future recorder fixes, REG-0003 guard note.
- **Supersedes:** CH-029/CH-030 wording about write-on-change/sticky columns.
- **Verification:** `npm test` 48/48; build passes.

## CH-032 — Calibration accepted as analyzer-side adjustment; wire Settings into parsing

- **Decision:** keep the optional analyzer-side controller calibration. It
  only post-processes the already-recorded `throttle`/`brake`/`handbrake`/
  `steer` channels (below dead zone = 0, above top = 1/full lock); CSV and
  recorder stay unchanged. `inputKind` is the Driving label; `inputRanges`
  (`run.seen`) feeds the Settings hints.
- **Wiring fix:** `makeRun(rec, calibration)`, `makeRunInSlices(rec, pause,
  calibration)` and `buildRun` now accept the calibration (default `DEF`).
  `app/index.ts` passes the current `S` on load, `reparseAll` and settings-file
  load, so Settings calibration values actually reach `applyCalibration`
  instead of always using defaults.
- **Verification:** new test `calibration from settings reaches makeRun and
  changes parsed inputs`; `npm test` 49/49; build passes.

## CH-033 — Best possible: summary and group tables use the DP line too

- **Fix:** `app/library.ts` imported the old `stats.theoretical` (simple sum of
  section minima) for the Best possible summary tile, `aggregate().theory` and
  group tables, while Overview/Claude used `createBestPossible().bestLine`
  (bad-spot exclusion + 8 km/h join DP). The library now wires
  `theoretical` to `bestPossible.theoretical(list, S.bestMode, S.bestJoin)` so
  all displays use the same DP result, as in PR 4.2.
- **Verification:** unit test now checks `bp.theoretical(...)` equals the DP
  result; `npm test` 49/49; build passes.

## CH-034 — Car-info format: one snapshot row per car/tune state

- **Correction:** a take can hold several tunes (and theoretically a car change).
  Car-info is an optional sparse block written as a complete `info.*` snapshot
  on the take's first row and again on the one row where the car or tune
  changes; rows between stay blank. It is the only accepted one-row-per-change
  exception; other CSV columns remain full (REG-0003).
- **Docs:** updated `src/blackbox/README.md`, `0005-blackbox-pr1-review-2.md`,
  `src/analyzer/car-info.ts` comment.
- **Follow-up (durable ledger):** analyzer currently reads the first snapshot
  into `run.info`; needs row-scoped snapshots and per-lap/segment active tune
  for tune keys, grouping, Tuning/history, gears and Claude.

## CH-035 — Analyzer: row-scoped car-info snapshots and tune episodes

- **Reader:** `takeCarInfos()` returns every complete `info.*` snapshot with its
  row index (`CarInfoSnapshot`); `takeCarInfo()` stays as first-snapshot helper;
  `infoAt(run, row)` selects the state active at a sample.
- **Parse:** `run.info_snapshots` stores all snapshots, `run.info` remains the
  first for fallback; old/single-row takes still work.
- **Tune identity/display:** `tuning.ts` resolves segment active info (run
  calls use their own `.info`); `tuneName()` enumerates every tune snapshot of a
  car in chronological order; `Tuning` history/cards/notebook split a recording
  into episodes when the active tune changes; Tune vs tune presets, matrix
  rows, setup history and group setup tables pass segments; gears and Claude
  scan all snapshots (multi-snapshot runs show each tune in Claude's car-data
  table).
- **Docs/ledger:** `src/analyzer/README.md` and
  `src/blackbox/README.md` describe the sparse snapshot row format; blackbox
  merge task note added to `0005-blackbox-pr1-review-2.md`.

## CH-036 — Performance tests scoped to tune episodes

- **Fix:** `perfRun` accepts optional `perfFrom`/`perfTo` sample range (included in cache key); tune-episode views in `features/history.ts` set the range to their own laps, so a multi-tune recording's Tuning card/notebook performance metrics no longer include acceleration/braking from another tune's part of the take. Normal single-tune runs still scan the whole run.
- **Verification:** new test checks full-run vs clipped episode range; `npm test` 50/50; build passes.

## CH-037 — Stats/corners follow PR units and Balance semantics

- **Fix:** `stats()` now sets `us` to the PR 4.2 balance share (`balanceOf().q`, oversteer minus understeer) and keeps the old front/rear slip ratio as `slipRatio`; `STATS` exposes `us` as **Balance** (old `Front/rear slip` row and duplicate `nosUsed` row removed).
- **Units:** `events(s, units)` formats landing speed with `spd`/`unit` and caches per unit; the library adapter passes the current `S.units`, so mph/kmh event text is correct.
- **Tests:** landing event text in km/h and mph; `npm test` 52/52; build and smoke 0 errors.

## CH-038 — Routes/defaults/themes review fixes

- **Replay start label:** PR copy tested `startMode === 'common'`, but the analyzer's persisted modes are `inner`/`outer` (UI labels Common/Full); the replay hint always said "Full". It now shows "Common" for `inner` and "Full" for `outer`, matching the Start select and alignment tests.
- **Theme accent on canvas:** `accentFor()` defaulted its "user still has default accent" sentinel to the old `#6f8cf0`, while `DEF.accent` is `#b6f12a`. As a result `paletteFor()` ignored per-theme accents whenever the analyzer used the default accent. It now falls back to `DEF.accent`, so CSS and canvas agree; test checks menu accent fallback and explicit override.
- **Routes/settings review:** `routes.ts` matches the PR for `t0`, `trimSeg`, `routeSegs` trim and `gameName`; `MAPS.ug1 = 'Olympic City'` remains the intentional approved difference. `settings/defaults.ts` keeps `startMode: 'inner'` (existing alignment model), all 4.2 defaults and old keys. Theme files/template/list/editor match the PR; no embed handshake on this analyzer-only branch.
- **Verification:** `npm test` 52/52; `npm run build` passes.

## CH-039 — Laps section matrix parity and Overview Simple mode

- **Laps matrix (`screens/laps.ts`):** replaced the incomplete local grid with PR 4.2 `sectionGrid` behavior. Matrix now evaluates `time`, `gap`, `ref` (against reference/fastest), `avg`, `top` and `min` per cell, skips standing-start-affected corners, marks best by measure (max for speed, min for time), sorts speeds in the right direction, colors cells by PR scale, shows “Best of each” only for time, adds the corner tooltip and the reference/fastest choice, and uses `csv-matrix` for CSV.
- **Shared matrix producer (`tables/data.ts`):** added `matrixDataOf` (best per recording/tune/car, corner start protection) and `matrixTableOf`; `screens/laps.ts` and `app/index.ts` wire them through existing deps; `report/images.ts` adds the `matrix` CSV/image table; `ui/actions.ts` adds `csv-matrix`.
- **Overview (`screens/overview.ts`):** Simple view now hides the Best possible controls and “Which lap supplies each piece” details like PR, leaving the headline result.
- **Tests:** new test checks matrix rows, best-per-car collapse, corner start protection and matrix CSV table; `npm test` 53/53, build passes, smoke 0 errors.

## CH-040 — Corners: key moments open the close-up (corner or stretch)

- **Key moments:** PR `momentBtn`/`openMoment` was missing (buttons still called `watchBtn`, sending users to the replay while help said “Watch opens the close-up”). `app/index.ts` now encodes `data-moment`, decodes it in `ui/listeners.ts`, sets the picked pair + leader, stops replay, and opens the Corners screen with autoplay and cleared solo highlight.
- **Arbitrary stretch:** `View`/viewState gain `stretch` and a one-shot `cornerAuto`; `screens/corners.ts` renders either the stretch (`{a,b,title}`) or selected corner, highlighting no strip button while a stretch is open; `stage/corner.ts` consumes `cornerAuto` (`solo=null`, `autoplay=true`).
- **Navigation and cleanup:** `cprev`/`cnext` wrap over `allCorners()` (including hand-picked stretches), clear `stretch`, and `mshow`/`corner`/`madd`/refresh clear or reset it; `saveCornerPicture` uses `allCorners()` so manual stretches can be saved.
- **Review:** manual stretch picker, average-through-corner section and speed/loss/consistency sections match PR (apart from intentional local start-alignment behavior).
- **Verification:** `npm test` 53/53, build passes, smoke 0 errors.

## CH-041 — Driving & Car: merged screen, part headings and jump links

- **Missing merged screen:** PR 4.2 merges `driving`/`gears`/`car` into one **Driving & car** tab (`OLD_TABS.car` and `OLD_TABS.gears` already point to `driving`), but our `driving.ts` only rendered technique + gears; `car.ts` (`Car & grip`: balance, phase, grip circle, suspension, events) was unreachable because `TABS` no longer includes `car`. `driving.ts` now calls the car view after gears, and the tab label is `Driving & car`.
- **Part headings & jump links:** added `part()` to the screen shell (`<div class="parthead"><h2 class="part" id="part-...">`), used it for `Technique`, `Gears & shifting` and `Car & grip`; the Driving heading links use `data-part` and `ui/listeners.ts` jumps to the part. Existing `PARTHELP`, `.parthead` CSS and Display section scanning already expected these.
- **PR cleanup:** removed the old `Shift points` section (now covered by Gears & shifting, though `shiftTable` remains for reports/Ask Claude) and the old technique tips card; the Driving view now matches PR structure.
- **Verification:** `npm test` 53/53, build passes, smoke 0 errors.

## CH-042 — Tuning: Time trend graph, folded older recordings and copy cleanup

- **Time trend restored:** PR `tuning.js` draws `Best` and `Typical` time per recording with dashed orange markers at tune changes (`tuneChanges`). The modular Tuning screen was missing the whole section; added `timeTrend()` in `screens/tuning.ts` using the screen `fit`/`card`/`text`/`getTheme` helpers, `fmtT` axis labels and predicted marks.
- **Older recordings fold:** replaced the broken inline `<details>` ordering (it put oldest two on top and folded the rest ascending, and never used the shared fold controller) with `tableUI.fold(...)`: newest two stay open, older cards go into `fold` with `newest first`, `Find a recording, tune or note`, and the same remembered open state as other folds. Wired `fold` from `app/index.ts` → `screens/index.ts` → Tuning.
- **Copy:** removed the stale Dyno-values sentence now that cosmetic car fields are dropped; car data/tunes wording stays consistent with `car-info.ts`.
- **Verification:** `npm test` 53/53, build passes, smoke 0 errors.

## CH-043 — Export & backup screen: site CSV action, share-card scroll and duplicate listener cleanup

- **Site format CSV action aligned to PR:** Export & backup button now uses `data-act="csv-site"` (handler aliases `saveCompatCsv()`); retained `csv-compat` as an alias so older state does not break.
- **Share card rerender keeps scroll:** changing the share-card lap select now saves/restores the page scroll position, matching PR behavior instead of jumping to the top.
- **Images card parity:** removed duplicate `Share card` PNG button from the Images grid; the dedicated Share card box already owns `png-card`. Aligned the Ghost replay description with PR.
- **Removed duplicate table listeners:** `toggle`/`pointer*` handlers were registered twice in `ui/listeners.ts`; now registered once.
- **Verification:** `npm test` 53/53, build passes, smoke 0 errors.

## CH-044 — Ask Claude prompt and car-data wording aligned with optional car info

- **Prompt copy:** removed the obsolete "cannot see the Dyno values" phrase (dyno/stance/rating cosmetics are no longer part of `car-info.ts`); the brief now says the recorder cannot see suspension sliders and that car data is optional in any take.
- **Recording table wording:** empty car data now reads `none (no car-info for this take)` instead of implying only older recorders lack it.
- **Preserved behavior:** question list, prompt structure, snapshot-aware car-data/tune rows, copy/download/ask/stop flow and Claude-depth handling remain unchanged.
- **Verification:** `npm test` 53/53, build passes, smoke 0 errors.

## CH-045 — Settings & presets / Help & guide review

- **Settings layout:** theme maker now splits the Customise table at its original position (after Units/Theme/Your own theme, before Accent/thresholds), matching PR instead of being appended after all rows.
- **Accent picker:** settings now shows the theme-effective accent (`accentFor`), including per-theme skin accents and custom themes, instead of always showing raw `S.accent`.
- **Reload recovery row:** restored `Something looks wrong?` → `Reload the analyzer` (`reloadall` already existed in settings actions) with PR copy about keeping recordings/settings.
- **Theme maker scroll:** Save and Cancel now preserve page scroll across rerender, matching PR.
- **Help & guide:** reviewed `help/guide.ts`, `help/content.ts` and `help/tips.ts` against PR; copy already reflects optional car data without cosmetic labels, limiter-based gearing wording, and current view levels. No code changes needed.
- **Verification:** `npm test` 53/53, build passes, smoke 0 errors.

## CH-046 — Whole-analyzer cleanliness pass and wiring fixes

- **Typecheck/cleanup:** fixed `strict`/`noUnusedLocals`/`noUnusedParameters` errors across `src/analyzer` (0 errors on the analyzer tree): removed dead stubs/dead `setups` screen, stale deps/fields and no-op returns (`presets.snapshot/PKEYS`, `drawHud` no-op, dead drawing helpers), and pruned unused table/screen/library deps.
- **Wiring bugs found during cleanup:** `save/backup.ts` was missing the `takeSettings` import; `app/index.ts` `TD()` omitted `startAffected`, `balanceText`, `carFacts` and `carFacts` wiring; `app/index.ts` was missing `createCornerCloseup`/`closeupDraw` (added `report/corner-closeup.ts`); `analysis/tuning.ts` imported/used stale deps cleaned up; replay exports trimmed while restoring `stateAt` required by alignment tests.
- **Tests:** `test/analyzer-architecture.test.ts` now guards TD/table dependency wiring, settings-backup restore through `takeSettings`, and corner close-up line/marker drawing. `npm test` 56/56; `npm run build` and `build:check` pass; smoke 0 errors.

## CH-047 — Typed module contracts for screens and tables

- **No more `any` dependency bags:** replaced the untyped screen/table dependency signatures with named contracts in `contracts.ts` (`TableModel`, `TableBuilder`, `MatrixData`, `CornerRow`, `TunePair`, `CanvasFit`, `SegmentQuery`, `SelectedSegments`, `EscapeHtml`, `LabelText`, `NumberText`, `KmText`, `SpeedText`, `TimeText`, `UnitText`, `WatchButton`, etc.) and reused them across every screen and `tables/data.ts`.
- **Named table dependencies:** `tables/data.ts` now declares `TableDeps` and uses `deps` consistently instead of an untyped `d` bag; `groupPairOf` returns an explicit `TunePair | null`, and `matrixDataOf` returns `MatrixData`.
- **Type safety:** analyzer `tsc` passes with `--noUnusedLocals --noUnusedParameters` and zero errors; `any` count in screen contracts dropped from ~350 to ~240 (mostly remaining legacy `Seg`/dynamic table payloads).
- **Behavior preserved:** `npm test` 56/56, build/build:check pass, smoke 13 tabs / 0 errors.

## CH-048 — Finish analyzer typing: zero explicit `any` in `src/analyzer`

- **Full analyzer typing:** removed every explicit `any` from analyzer code (dependency bags, helpers, canvases, replay hooks, UI event plumbing, claude API, PDF context, theme/model data and app wiring). Shared types now live in `model.ts` / `contracts.ts` (including replay frame options/ease/moment shapes, table dependencies, chart/map contracts).
- **Typed runtime boundaries:** DOM lookups, event targets, file inputs, drag state, scope/host globals and the Claude bridge are typed without casts to `any`; deferred thunks stay deferred so late `const` bindings still initialize in order.
- **Fixes found during typing:** restored shell `clearTimer`/`getUndo` exposure in `screens/index.ts`; kept stage drawing primitives deferred after replay thunks; normalized `TableDeps.balanceText` as string; fixed `Scroll` interface overloads; corrected performance test name typing (`perfNames`).
- **Verification:** analyzer `tsc` clean, explicit-`any` check clean, `npm test` 56/56, `npm run build` + `build:check` pass, Playwright smoke opens 13 tabs with 0 errors.

## CH-049 — OOP controllers: stateful analyzer helpers converted to classes

- **Classes instead of factory closures:** `ScreenCache`, `AnalyzerStorage`, `DisplayOptions`, `RecordingRuns`, `ReferenceLap`, `RecordingLoader`, `Cropper` and `ThemeEditor` now own their state in class fields with typed constructors and methods; callers instantiate them directly.
- **Single state owner kept:** shared session state still comes through explicit injected dependencies (`sel`, `viewState`, etc.); no shared-scope module globals introduced. `RecordingStorage` exposed as interface; storage methods bound where passed as callbacks.
- **Cleanup:** `cropper` helper functions now live inside the dialog controller; `RecordingLoader` owns `pendingGroup`; `ThemeEditor` owns draft/before snapshots; `ReferenceLap` and `RecordingRuns` own binding-safe methods.
- **Verification:** analyzer `tsc` clean, `npm test` 56/56, build + smoke 13 tabs / 0 errors.

## CH-050 — OOP controllers: table, laps and screen-frame classes

- **TablesDisplay class:** table sorting memory, tall-row/fold state and pointer drag live in private fields; sort helpers, fold rendering and event handlers are methods instead of nested factory closures.
- **LapsPanel class:** per-lap count/show state, popup state and lap selection handlers encapsulated in `LapsPanel`; dependencies assigned once in constructor.
- **ScreenFrame class:** refresh/show-tab/render lifecycle and `switching` flag encapsulated in `ScreenFrame`; app binds its methods where callback identities are handed out.
- **Callers updated:** app/screens/listeners/actions now reference the classes directly; behavior and data flow unchanged.
- **Verification:** analyzer `tsc` clean, `npm test` 56/56, build + build:check pass, smoke 13 tabs / 0 errors.

## CH-051 — OOP controllers: Claude, listeners, replay and session library

- **ClaudeAsk class:** Ask Claude answers/draft/request state and all prompt, brief, copy and request methods live in one class; constructor registers the `V.ask` renderer. Inputs and outputs remain wired through explicit dependencies.
- **AppListeners class:** document/window handlers, drag/resize timers and teardown state are encapsulated; teardown and isTorn are bound when handed to the app host.
- **ReplayController class:** replay clock playback loop, camera/HUD state, timeline handlers, drag/zoom interactions and the Replay tab renderer now live in a class consuming `ReplayGraphics`; public graphics API and bound lifecycle methods are unchanged for the app.
- **SessionLibrary class:** route/lap/statistics adapters, corner cache, route rebuild and aggregate stats are methods over one injected selection; app binds its callbacks.
- **Verification:** analyzer `tsc` clean, `npm test` 56/56, build + build:check pass, smoke 13 tabs / 0 errors.

## CH-052 — Analyzer environment module

- **AnalyzerEnvironment class:** host document/scroll/listener bridge, embedded/report detection, shell snapshot, iframe message protocol, parent origin, settings load and persistence now live in `src/analyzer/app/environment.ts` instead of top-level app wiring.
- **App wiring:** `app/index.ts` receives one environment object and binds its accessors; storage-blocking checks delegate to the environment.
- **Verification:** analyzer `tsc` clean, `npm test` 56/56, build + build:check pass, smoke 13 tabs / 0 errors.


## CH-053 — Record and display the Dyno slot label

- **Optional car info:** `car-info.ts` now reads `info.dyno.setup` → `dyno_setup` and `info.dyno.custom` → `dyno_custom` inside complete snapshots; `info.name`, `info.stance.*` and `info.rating` stay out. `dyno` alone still counts as optional car data present, and `custom` parses `true`/`1`.
- **Tune labels:** `analysis/tuning.ts` adds `labelsOf` and `labelChanges`; `carFacts` shows `Dyno slot` (with `, custom` when true) while `evidence`, `tuneKey` and `tuneName` ignore it, so changing only the Dyno slot never splits a tune. Wired through `SessionLibrary`, `app/index.ts`, `screens/index.ts` and `screens/tuning.ts`; Tuning cards show the label and an “Also different, not counted” note.
- **Copy/docs:** Tuning, Tune vs tune, Help tips and analyzer/blackbox READMEs state that Dyno slot is a label, not counted; stance stays unrecorded as visual. `context/history/0005-0005-blackbox-pr1-review-2.md` merge task includes `info.dyno.setup/custom` in the future recorder snapshot; PDF diff marks Dyno fixed (stance remains intentionally absent).
- **Tests:** core test parses `info.dyno.setup`/`info.dyno.custom`, checks label display/change and that tune key/evidence ignore the label. `0009-field-coverage.csv` untouched.
- **Verification:** `npm test` 56/56, build + build:check pass, smoke 13 tabs / 0 errors.


## CH-054 — Restore replay keyboard shortcuts

- **Missing shortcuts:** the modular `AppListeners` port had dropped PR's replay keys. Restored `,` / `.` (step one frame at 1/60 s), `R` / `r` (back to start), `C` / `c` (cycle camera track → follow → chase → battle), and `+` / `=` / `-` (zoom replay camera), in addition to Space, arrows, Z, digits and brackets.
- **Replay API:** `ReplayController` exposes `cycleCam()` and public `camZoom()`; `app/index.ts` binds `replaySeek`, `replayCycleCam`, `replayZoom` into `AppListeners`.
- **Copy:** Settings → Keyboard lists the restored keys; PDF diff marks discrepancy 2 fixed.
- **Guard:** architecture test checks the listener branches, ReplayController methods and Settings copy.
- **Verification:** `npm test` 57/57, build + build:check pass, smoke 13 tabs / 0 errors.


## CH-055 — Fix View preset placeholder and Jump-to section labels

- **View selector:** removed the extra `<option value="">View: custom</option>` placeholder from `ui/frame.ts`; header now lists only the four levels (Simple, Detailed, Full, Custom), with the current level selected.
- **Jump to…:** `ui/toolbar.ts` now collects `h2.part,h3,.card>b`, skips headings inside `[hidden]`, strips `.qi` help badges from option text, indents non-part headings, and stores the heading list for the click handler (`jumpHeads` wired through `app/index.ts` → `ui/listeners.ts`) instead of querying a different selector.
- **Overview bars (discrepancy 3):** kept by user decision; browser verification confirms the Overview lap-time bars canvas draws all three lap colours (1140×210, 21,878 non-transparent pixels).
- **Tests/docs:** architecture guards cover the four-option selector and filtered jump list; PDF diff marks items 4–5 fixed and item 3 verified. `npm test` 58/58, build/build:check pass, smoke 13 tabs / 0 errors.

## CH-056 — Lap-time bars respect lapOrder and lapView

- `screens/charts.ts` `barsChart`: now matches PR `laps.js` behavior — sorts by `lapOrder` (`order` recorded vs `time` fastest first), supports `lapView` (`time`, `gap` to fastest, `avg` average speed with unit conversion), uses `max(1, bw-4)` bars, formats labels accordingly.
- `screens/overview.ts`: bars card title/subtitle now reflect settings (`fastest first` / `in order`; `gap to the fastest, seconds` / `average speed, higher is faster`).
- `report/parts.ts`: report lap-bars heading uses the same dynamic title/subtitle; `app/index.ts` passes `lapOrder`/`lapView` to report parts.
- New test `lap-time bars follow lap order and view settings` covers order time, gap and avg labels/heights. `npm test` 59/59; build/build:check pass; browser check: recorded order tops `[149,60,33]`, fastest-first `[33,60,149]`, gap `[184,149,33]`.

## CH-057 — Fix analyzer calculation-audit findings

- **Math/format:** `med()` averages the two middle values on even samples; `fmtT()` rounds to 2 decimals before splitting minutes/seconds.
- **Yaw normalization:** `analysis/yaw.ts` exposes `hasYawRate`/`yawRateChannel` (measured `ang_vel_z` or derived yaw × `YAW_G`); `stats`, `corners` and `balance` now share one scale. `stats` cache keyed by settings.
- **Import/parse:** JSONL `JSONL_FIELDS` keeps flat `ang_vel_z`, `airborne`, `rpm_max`, `nitrous_on`, event/wheel fields; malformed CSV rolls back every kept column (including extras); quoted CSV cells/headers use quote-aware split; `partialStart` uses 0.5 m/s. All-blank numeric columns become absent instead of measured zero; stats presence checks require actual values.
- **Tuning/tables:** tune keys and change detection use full-precision canonical facts while display stays rounded (collision falls back to exact); `tipsOf()` null-guards missing channels; lap totals sum complete non-excluded laps; gap sign formats negative.
- **Best possible/performance:** `bestBounds` preserves the final cut/short tail; cache key includes corners and segment window/clock state; `performance.ts` uses trapezoidal distance, interpolated start/threshold crossings, real 0-target braking and interpolated trap speed.
- **Routes/minor:** sprint `reach` requires actual finish; comment says first impact; `sections()` guards `step <= 0`; `matrixDataOf` empty-column guard; `spd` comment corrected. `makeSeg` sample-span/crossing bias remains open minor.
- **Tests/verification:** new `test/analyzer-audit-fixes.test.ts`; `npm test` 70/70, build/build:check pass.

## CH-058 — Finish calculation-audit edge fixes

- **Segments:** `lapSegs` stops at the finish crossing sample (`b.i`, not `b.i + 1`); segment sample span no longer extends past the interpolated lap time.
- **Stats durations:** absolute duration stats (`air`, `nos`, `spin`, `lock`, `hand`, `limit`, `coast`, `both`, `trail`) scale from summed sample dt to the segment's `time`, so official/trimmed lap times and boundary fractions stay consistent.
- **Tests/verification:** added duration-scaling guard; `npm test` 71/71, build/build:check pass. Verification doc marks all audit items addressed.

## CH-059 — Blackbox merge 4.2: typecheck, CI and module type declarations

- **Taken from `4c5d16a`:** added TypeScript devDependency and `npm run typecheck` (`tsconfig.blackbox.json`), `src/blackbox/types.d.ts` (window/target/delta/live globals plus `*.css`/`*.woff2` module declarations), `src/blackbox/virtual.d.ts` (`blackbox:styles`), and CI step running typecheck after tests.
- **Type fixes:** typed `PanelState` and pointer events in `src/blackbox/ui/panel-drag.ts` enough for `tsc` (no behavior change).
- **Rejected from PR:** `scripts/analyzer-parts.mjs` shared-scope analyzer join, its test/build plugin wiring, `test/support/analyzer.ts`, and deletion of analyzer regression tests; CSS-parts/assets/fonts/landing build pieces deferred to their matching merges.
- **Branch alignment:** analyzer commits moved to `experimental/main` (`22e5310` + this commit); `merge/blackbox-4.2` restored to prior backup `a788c1e`.
- **Verification:** `npm run typecheck` clean; `npm test` 71/71; `npm run build` and `build:check` pass.

## CH-060 — Move Accel Meter to archived sources

- **Move:** `src/accel-graph/` → `src/archived/accel-graph/`; relative imports to `src/lib` fixed for the new depth. Build continues to produce the legacy `build/accel-graph` paths via a `source` alias in `TOOLS`, so old widget/extension/release locations stay valid.
- **Docs/config:** root and archived README source paths updated; `tsconfig.blackbox.json` excludes `src/archived/accel-graph`.
- **Verification:** `npm run typecheck` clean; `npm test` 71/71; `npm run build` + `build:check` pass.

## CH-061 — Merge 4.2 landing page and hide archived Accel Meter

- **Landing:** took `src/landing/index.html`, `src/landing/landing.css` and five webp screenshots from `f8a1a39`; build fills version/hero/download slots and copies `src/landing/img` plus landing fonts/icon.
- **Hero CTA:** changed to just `Get it` and it anchors to `#get` instead of downloading directly.
- **Assets/LFS:** added `src/blackbox/assets/{fonts,icons}` from PR for landing fonts/icon; `/src/landing/img/**` and `/src/blackbox/assets/icons/**` tracked through Git LFS.
- **Accel hide:** `listed: false` on the archived tool; landing lists only Blackbox while build still produces Accel outputs for old URLs.
- **Verification:** `npm run typecheck` clean; `npm test` 71/71; `npm run build` + `build:check` pass.

## CH-062 — Reverse track naming works with localized game names

- **Cause:** game `track_name` returns localized `REVERSE_TRACK_NAME_<id>` when present; English-only `reverse` regex could append a second suffix to localized reverse names.
- **Fix:** added `src/lib/reverse-tracks.ts` with the 56 track IDs that have a game reverse-name table (from `nfsu2-re/docs/dumps/language_english.txt`); `gameName` and recorder `notePlace` skip the extra suffix for those tracks, with the existing English regex only as fallback for old/unknown files.
- **Tests:** added localized reverse-name checks in analyzer and recorder tests; `npm test` 71/71, `typecheck` + `build` + `build:check` pass.


## CH-063 — Merge 4.2 recorder core (aligned)

- **Taken from `7e87d5d`:** auto-start modes `off`/`once`/`always` with legacy `checked` mapping, `onAutoChange`, idle-stop hooks (`idleStopSeconds`/`holdIdleStop`/`onIdleStop`), dynamic later columns, pause capture skip, `car-info` feed routing and optional car-data snapshots. Reverse-aware file naming already landed in CH-062; PR live-filename throttling (#5) intentionally skipped because durable note says filename data need not be in CSV.
- **Aligned:** kept `compat-in/out` and full-row CSV (no `ON_CHANGE`/`~`); approved additions now include `state.finished`, `race.lapTime`, `race.raceTime`; pause uses `state.paused` only to skip rows, no column; optional `info.*` snapshots use car facts only (`CAR_INFO_FIELDS`: no name/rating/stance), written as complete snapshots on every row where any recorded fact differs from last snapshot, blank between; `info.recordedAt` on first row; `info.bestLap` via `extraInfo` hook. Dyno label included in snapshots but still not tune identity.
- **Verification:** `npm run typecheck` clean; `npm test` 75/75; `npm run build` + `build:check` pass.


## CH-064 — Move Blackbox raw resources to resources/blackbox

- Moved `src/blackbox/assets/fonts` and `src/blackbox/assets/icons` to `resources/blackbox/fonts` and `resources/blackbox/icons`; build landing/icon/font copying now reads `resources/blackbox`.
- `/resources/blackbox/**` is tracked in Git LFS (all files including fonts, license, icons).
- Verification: `npm run build` + `build:check` pass.


## CH-065 — Merge 4.2 recorder panel and menu (aligned)

- **Taken from `35d5753`:** new panel markup (Live button, auto-start select `off/once/always`, idle-stop checkbox), control flow (idle-stop pop-up with timeout/name, auto-mode sync, `window.NFSU2Rec` API, layout rows/columns), recorder ⚙ menu (`ui/options.ts`: presets, show/hide, opacity/scale, slim/shrink/borderless/lock/home, recording timings, toasts/hotkeys), drag/minimize/fullscreen updates, fonts (`ui/fonts.ts`, `ui/fonts-inline.ts`), and all panel CSS rules.
- **Aligned:** CSS stays one `ui/panel.css` (PR css-parts split not taken); fonts/icons live in `resources/blackbox` and are LFS; fonts load from resources in userscript/widget inline and extension file fetch with packaged manifest resources; ⚙ menu works standalone and leaves hooks for future `window.NFSU2Common` shared Keys/Theme/Settings sections; Live button remains in markup but hidden when live telemetry is absent, and is removed for the widget target (`live:false, drag:false`).
- **Verification:** `npm run typecheck` clean; `npm test` 78/78; `npm run build` + `build:check` pass.


## CH-066 — Merge 4.2 shared settings store, keys, settings file and reload (aligned)

- **Taken from `52e8b3d`:** `settings/store.ts` (`nfsu2-blackbox-common`, defaults/migration for keys, themes, delta targets, section state), `context.ts` (mounts/listeners/changed), `keys.ts` (rebindable record/save keys, Backspace off, conflict check), `settings-file.ts` (Export/Import/Reset all with `lapOk` validation and `chrome.storage` best laps), `core/lap-check.ts`, and `window.NFSU2Common` (`get/set/on/mount/refresh/restyle/exportAll`).
- **Adapted:** `menu.ts` mounts Keys, Settings file and Reload BLACKBOX in the recorder ⚙ menu; future themes/delta/updater/live sections are optional parts. `store.customThemes` keeps only valid id/object entries until theme validation lands. Shared settings are installed before `installOptions`, so Keys and Settings file appear in the panel menu; analyzer `bbx-settings` stays untouched/separate.
- **Verification:** `npm run typecheck` clean; `npm test` 81/81; `npm run build` + `build:check` pass.


## CH-067 — Merge 4.2 themes, theme maker and analyzer bridge (aligned)

- **Taken from `b6157a2`:** `settings/themes.ts` (six built-ins and all-tools sets, custom theme validation, AI template, export names), `theme-look.ts` (per-tool look, custom page CSS via `adoptedStyleSheets` with `<style>` fallback, `window.NFSU2Theme`), `theme-maker.ts` (manual colour editor), `theme-section.ts` (recorder menu section with custom themes, import/export/delete, AI template, all-tools picker), and all theme CSS merged into `ui/panel.css` (XYX, UG2, MINIMAL, RETRO, DIGITAL, CLAUDE, maker).
- **Aligned:** `store.ts` validates custom themes with `cleanTheme`; `settings/index.ts` wires look/maker/themes/file/menu and reload; recorder -> analyzer uses iframe `postMessage` when a frame exists and `nfsu2-blackbox-set-theme` CustomEvent for same-window script/widget hosts; analyzer host embeds initial theme/custom and posts `nfsu2-blackbox-theme`, `nfsu2-blackbox-theme-add`, `nfsu2-blackbox-reload`; analyzer `ThemeEditor.save` announces saved custom themes; extension viewer sends theme on READY and handles analyzer theme/reload messages; script/widget viewers bridge via host callback.
- **Verification:** `npm run typecheck` clean; `npm test` 85/85; `npm run build` + `build:check` pass.


## CH-068 — Merge 4.2 delta times as Blackbox recorder functionality (aligned)

- **Taken from `26dd605`:** `core/delta.ts` (race lap learning, standing/flying bests per race+car, newest/best/picked/ideal targets, lap storage/backup/restore, Keep 10 fastest/Clear all, pedal/handbrake/nitrous capture), `settings/delta-section.ts`, `settings/size-check.ts`, `test/delta-targets.test.ts`, and delta list CSS merged into `ui/panel.css`.
- **Alignment:** `installDelta()` is called by `startBlackbox` before the feed and shared settings, so lap timing is recorder functionality independent of live telemetry; the recorder ⚙ menu gets the Delta times section (`deltaSec`) alongside Keys/Themes/Settings file, while the live menu can still use it when present. `installSettings` syncs `dSave`/`dTarget`/`dPick` and starts the daily size check; lap-end events refresh open lists. Free-roam delta support remains required follow-up (task #12).
- **Verification:** `npm run typecheck` clean; `npm test` 94/94; `npm run build` + `build:check` pass.


## CH-069 — Merge 4.2 best-lap offer as recorder functionality (aligned)

- **Taken from `4c49258`:** `core/best-lap.ts` (silent race-lap recorder using lap start/end events from delta; new best becomes a CSV with `info.bestLap`; last three unsaved bests, `NFSU2BestLap` list/saved/remove/glitch/clear/on), `ui/best-offer.ts` (quiet ★ New best row: Save CSV / View / Not a real lap / ✕, older lines, Clear popup, `U` save key, auto-save option), and offer CSS merged into `ui/panel.css`.
- **Aligned:** `startBlackbox` calls `installBestLap()` after `installDelta` and before feed connect; `installBestOffer()` after settings/options wiring; offer uses shared `bestCsv`/`bestAuto`/`saveKey` settings and `window.NFSU2Rec`; `info.bestLap` remains optional metadata (analyzer `takeBestLap` already consumes it). Race-only, matching PR; free-roam delta follow-up remains.
- **Verification:** `npm run typecheck` clean; `npm test` 96/96; `npm run build` + `build:check` pass.


## CH-070 — Merge 4.2 updater (aligned)

- **Taken from `8f3bdc9`:** `ui/updater.ts` (once-per-launch manifest version check on `master`, numeric version compare, newer-version row with Back up → Download → What's new / Later / Skip, skip-version storage, `NFSU2Addons` note) and `test/updater.test.ts`.
- **Aligned:** wired `installUpdater()` after `installBestOffer`/`installOptions` in `startBlackbox`; checks shared `autoUpdate` setting; Back up uses `NFSU2Common.exportAll()`; update-row CSS already present in `ui/panel.css`; extension-only, userscript untouched.
- **Verification:** `npm run typecheck` clean; `npm test` 97/97; `npm run build` + `build:check` pass.


## CH-071 — Merge 4.2 live overlay core: window, menu and layouts (aligned)

- **Taken from `ac5f723`:** `src/blackbox/live/` modules for overlay state/settings (`store.ts`), drawing kit/looks/loop/painter, overlay window and controls (`index.ts`, `controls.ts`, `live-button.ts`, `menu.ts`, `fit-hint.ts`), free/floating layout (`free-layout.ts`), add-on API (`addons.ts`, `window.NFSU2Live.addPart`), dev tools, catalog and CSS for overlay/free layout/borderless/Live button merged into the single `ui/panel.css`.
- **Alignment:** kept real ES modules, shared settings (`window.NFSU2Common`, `liveLook`) and delta API; CSS remains one stylesheet (no CSS-parts shared-scope join). Core files are present but `installLive()` is wired with the parts commit so the overlay is functional and the Live button appears only when telemetry is actually installed.
- **Verification:** `npm run typecheck` clean; `npm run build` + `build:check` pass; tests unchanged 97/97.


## CH-072 — Merge 4.2 live overlay parts and wire overlay startup (aligned)

- **Taken from `784aa71`:** `src/blackbox/live/parts/` one module per part (`delta`, `dial`, `speed`, `rpm`, `pedals`, `boost`, `tyres`, `g-forces`, `race`, `graph`) and `parts/index.ts` registry; catalog exposes parts, looks, presets, drawing and alternate look callbacks.
- **Alignment:** preserved real ES modules and `window.NFSU2Live.addPart` extensibility. `startBlackbox` now installs the live overlay after shared settings (so its menu/Delta section and themes resolve) and before options (so the Live button appears when live telemetry is present), while widget hosts pass `live: false` and get no button. Recorder and delta remain functional without live.
- **Tests/verification:** added `test/live-overlay.test.ts` (catalog parts/looks/presets, store validation, startup order/guards); `npm run typecheck`, `npm test` 100/100, `npm run build` + `build:check` pass.



## CH-073 — Extract live telemetry module from Blackbox; prefix page globals (aligned)

- **Extracted module:** moved `src/blackbox/live/**` to `src/live/**`; live listens to the recorder's relayed `nfsu2-blackbox-feed` DOM event and reads shared page APIs, with no Blackbox source imports. `startBlackbox` no longer imports or installs live telemetry; the Live button remains in panel markup and stays hidden (`bx-no-live`) unless a separately installed live module publishes `window.SLPTuningUtils_NFSU2Live`. The live module removes that class when it attaches. Added `src/live/README.md`; `.gitignore` exception and `tsconfig.blackbox.json` include updated.
- **Global naming:** all project custom page globals/host flags now prefixed `SLPTuningUtils_`: `Live`, `Common`, `Delta`, `BestLap`, `Rec`, `Opts`, `Say`, `Theme`, `Addons`, `AskFileName`, `DeliverCsv`, `SaveFile`, `NO_LIVE`, `NO_STORE` (all with `SLPTuningUtils_NFSU2...` token; e.g. `SLPTuningUtils_NFSU2Live`, `SLPTuningUtils_NFSU2_NO_LIVE`). Kept host-provided `window.nfsu2Widget` and CustomEvent/storage keys unchanged for compatibility.
- **Tests/build:** `npm test` 101/101 (added global-prefix guard); `npm run typecheck` clean; `npm run build` + `build:check` pass; Blackbox userscript bundle shrank ~50 kB because live is no longer bundled.



## CH-074 — Live corner guide (braking point) in the separate live module

- **Taken from `35ea83c`:** `src/live/addons/braking-point.ts` (`cuesOf` corner cue detection and `installBrakingPoint` add-on: BRAKE/TAP/HANDBRAKE/LIFT/THROTTLE/NOS, 2/3/4 s lead, LIFT/THROTTLE-NOS toggles, stored `nfsu2-blackbox-braking` setting, legal old-lap tolerance) and `test/braking-point.test.ts`.
- **Aligned:** lives under `src/live/`, not Blackbox; uses `window.SLPTuningUtils_NFSU2Live.addPart`; installed by `installLive()` after the add-on API; no Blackbox source import. `nfsu2-blackbox-braking` added to recorder `RESET_KEYS` so settings export/import/reset handles it without coupling live code into Blackbox.
- **Tests/verification:** `npm test` 107/107 (run did hit the known flaky ideal-lap delta assertion once, then passed full rerun 107/107); `npm run typecheck` clean; `npm run build` + `build:check` pass.

## CH-075 — Merge 4.2.1 live engine rev bands (aligned)

- **Taken from `3617ad7`:** `src/live/engine.ts` (torque-curve peak, best upshift from gearing, limiter as the real rev limit), dial/RPM/speed rev-band rendering and `test/engine.test.ts`.
- **Aligned:** module lives under `src/live/` (separate telemetry, no Blackbox import); overlay consumes the live car-info message and degrades to rough limit shares without a curve. Analyzer engine card already uses the same source logic.
- **Verification:** `npm test` 112/112; `npm run build` + `build:check` pass.

## CH-076 — Align targets, extension manifest and analyzer handoff

- **Manifest:** updated `src/blackbox/manifest.json` to 4.2.1 with the fixed extension `key`, author, `storage`/`unlimitedStorage` permissions, HTTPS feed matches and 16/32/48/128 icons.
- **Extension build:** copies fonts and icons from `resources/blackbox` into the extension folder; `extensionManifest` keeps `key`, `permissions` and `icons`; `widgetManifest` and the userscript header take the manifest author, and the userscript header reads its `@match` list from the manifest.
- **Viewer/analyzer handoff:** extension viewer can open a handed-over take (or empty), closes/reopens on reload, and restricts analyzer `postMessage`/answers to the extension frame origin instead of `'*'`; userscript/widget analyzer hosts also handle an empty open (no CSV).
- **Deferred:** live telemetry re-attachment and a separate live widget build remain for the widget pass (per direction: widgets are fixed later).
- **Verification:** `npm test` 115/115; `npm run typecheck` clean; `npm run build` and `build:check` pass; committed userscript stub updated.

## CH-077 — Reattach live telemetry in extension and userscript targets

- Extension and userscript targets install the separate `src/live/` module after `startBlackbox` creates the recorder panel and shared settings; the Live button is revealed by `installLive`'s `SLPTuningUtils_NFSU2Live` publication. Blackbox widget keeps no live overlay (separate live widget deferred to widget pass).
- Verification: `npm test` 115/115, `npm run typecheck`, `npm run build`, `build:check` pass.


## CH-078 — Split live telemetry into its own extension and userscript

- **Targets:** added `src/live/targets/extension/index.ts`, `src/live/targets/script/index.ts` and `src/live/manifest.json`; build now emits `build/extensions/nfsu2-live-telemetry-extension.zip` and `build/scripts/nfsu2-live-telemetry.user.js`. Blackbox targets no longer import or install `installLive`. Live userscript is published without a legacy committed stub.
- **Shared common:** moved shared panel/overlay styles and font loaders to `src/common/ui/` (`panel.css`, `fonts.ts`, `fonts-inline.ts`), moved feed relay to `src/common/feed.ts`, and added `src/common/page-api.ts` for synchronous JSON DOM bridge services (`common`, `theme`, `delta`). Blackbox publishes services; live attaches when Blackbox panel appears and falls back between direct same-world globals and remote bridge.
- **Build:** `scripts/build.mjs` includes live as a listed tool with extension/userscript outputs and skips its widget; landing shows the separate live extension/userscript downloads. Widget pass remains deferred.
- **Docs/tests:** updated `src/blackbox/README.md`, `src/live/README.md`, target/live tests; `npm test` 115/115, `npm run typecheck`, `npm run build`, `npm run build:check` pass.

## CH-079 — Separate live extension/userscript bridge fixes (Firefox verified)

- **Cross-world fixes:** shared settings publish `data-slp-common-ready` after services mount; live waits for it before mounting its overlay menu, marks presence with `data-slp-live`/`data-slp-live-locked`, and the page bridge (`src/common/page-api.ts`, `src/common/feed.ts`) answers synchronous service calls and relays lock requests/ready events across content-script worlds.
- **Recorder behavior:** Live menu part visibility uses `bx-hide-live` separate from `bx-no-live`; Shift+lock asks the live bridge when live runs in another world; recorder works without live telemetry.
- **Build assets:** shared styles/fonts/icons are packaged only for `shared` tools (Blackbox and live); archived accel keeps its own stylesheet and shared assets stay off non-shared tools.
- **Verification:** `npm test` 118/118, `npm run build`, `npm run build:check`; Firefox Playwright verified separate Blackbox + live extension and userscript targets (live overlay mounts, feed/lock/settings bridge work, blackbox-only take has no live button issues).

## CH-080 — Blackbox/common OOP restructure

- **Recorder/delta modules:** replaced `src/blackbox/core/*` with `src/blackbox/recorder/` (`Recorder`, `RecorderFeed`, `RecorderFields`, `LapRecordGuard`, `PlaceFormatter`, `BestLapRecorder`) and `src/blackbox/delta/` (`DeltaRuntime`, `DeltaTracker`, `DeltaLapStore`, `DeltaGeometry`, `DeltaIdealBuilder`), each with one responsibility.
- **Settings/UI/targets/common:** converted settings sections, UI controllers and target viewers/hosts to typed classes; split common bridge into `src/common/bridge/PageBridge.ts` and `FeedBridge.ts`, browser download into `src/common/io/BrowserDownload.ts`, font loading into `src/common/ui/FontLoader.ts`. Removed `@ts-nocheck` from Blackbox/common.
- **Docs/tests:** README file map updated to the new module tree; tests updated to new modules. `npm run typecheck`, `npm test` 118/118, `npm run build`, `npm run build:check` pass.

## CH-081 — Separate project-bound common code from generic lib

- Moved telemetry compatibility out of `src/lib/` into `src/common/telemetry/`: `compat-in.ts`, `compat-out.ts`, `reverse-tracks.ts` (conversion semantics unchanged). Updated all analyzer/recorder imports and `AGENTS.md`.
- Moved the nfsu2.xyz CSP style shim to `src/common/ui/csp-style-shim.ts`; removed duplicate `src/lib/feed.ts` (archived accel now uses `src/common/feed.ts`).
- `src/lib/` now keeps only the generic CSV helper `csv.ts`. README/common map and history updated; `npm run typecheck`, `npm test` 118/118, `npm run build`, `npm run build:check` pass.

## CH-082 — CI publishes experimental/main under /experimental

- **Build channels:** `scripts/build.mjs --experimental` writes a landing page whose downloads point to `/experimental/scripts/` and `/experimental/extensions/`; published experimental userscripts use those URLs for `@downloadURL`/`@updateURL`, while committed legacy stubs keep pointing at the stable rolling release.
- **Workflow:** `.github/workflows/ci.yml` triggers on `master` and `experimental/main`. It builds both branches (stable in `site/`, experimental in `site/experimental/`), uploads only stable scripts/zips to the `latest` release, and deploys one combined Pages artifact so neither channel wipes the other.
- **Docs/tests:** README publishing section and targets regression test updated. `npm run typecheck`, `npm test` 119/119, `npm run build`, `npm run build:check` pass.

## CH-083 — Keep CSS text builds identical on Windows and Linux

- **Build:** `scripts/build.mjs` loads `.css` imports through `readText`, normalizing CRLF to LF, so the embedded CSS (and therefore committed userscript stubs) no longer differs between a Windows checkout and CI's Linux build.
- **Stubs:** rebuilt `build/nfsu2-blackbox.user.js` and `build/nfsu2-accel-meter.user.js` with LF output matching Linux.
- **Verification:** `npm run typecheck`, `npm test` 119/119, `npm run build:check` pass.

## CH-084 — Migrate old saved visual settings to the release look

- **Migration:** added `src/analyzer/settings/migrate.ts`; loading `bbx-settings` now resets the saved theme (and the old `#6f8cf0` default accent) once when `skin` is older than `DEF.skin`, then persists the migrated settings. Non-visual settings, a user-picked accent and custom theme files survive.
- **Wiring:** `AnalyzerEnvironment.readSettings()` exposes the raw saved JSON and `createAnalyzer` applies the migration before host theme overrides.
- **Tests:** added `test/analyzer-settings-migration.test.ts`; `npm run typecheck`, `npm test` 122/122, `npm run build`, `npm run build:check` pass.
