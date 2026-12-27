# BLACKBOX 4.2 PR — commit updates table and merge tracking

Source: `pr/blackbox-4.2` (21 commits, base `003abbb`, tip `33edb3c`).
Feature reference: `context/history/0021-specs/BLACKBOX-4.2-feature-documentation.pdf` (text extract
`context/history/0021-specs/BLACKBOX-4.2-feature-documentation.txt`).

## Session scope and branches

This session merges the **analyzer only**. Recorder, settings store, themes
cross-tool plumbing, delta times, best-lap offer, updater, live overlay, targets,
landing page, build/CI and docs are separate migration sessions.

| Branch | Purpose |
|---|---|
| `experimental/main` | Current working branch; untouched base. |
| `merge/blackbox-4.2` | Integration branch created from `experimental/main`; analyzer updates are ported here as real ES/TS modules (no shared-scope join). |
| `backlog/blackbox-4.2-remainders` | Points at `pr/blackbox-4.2`; holds every unmerged commit/part of commits for the other migration sessions. |
| `pr/blackbox-4.2` | Original PR, kept as reference. |

`context/history/0007-0007-blackbox-4.2-analyzer-merge.md` tracks the analyzer port and
exactly what was taken/left from each analyzer-related commit.

## Full updates table — every commit

Disposition: **ANALYZER** = in scope this session (port into modular TS, do not
take the parts concatenation); **DEFER** = separate migration session, kept on
`backlog/blackbox-4.2-remainders`; **MIXED** = part analyzer / part deferred.

| # | Commit | Subject | Area | New features / updates | Disposition |
|---|---|---|---|---|---|
| 1 | `4c5d16a` | Build: one place to join the analyzer files and the stylesheets; type checks and CI; tests for the new pieces | build / CI / analyzer tests | `scripts/analyzer-parts.mjs` joins `src/analyzer/parts/**/*.js` in fixed `PARTS` order into `createAnalyzer(env)` virtual module `analyzer:app`; `scripts/css-parts.mjs` joins numbered stylesheet files; `build.mjs`/`test.mjs` use both; `npm run typecheck` (`tsconfig.blackbox.json`, `src/blackbox/types.d.ts`); CI runs typecheck next to tests; Pages landing page built from `src/landing` with images/panel fonts; `listed: false` builds a tool without offering it; deletes old analyzer tests (`clamp-window`, `jsonl-take`, `start-alignment`, `theme-swap`) and adds `test/support/analyzer.ts`. | **MIXED**: the shared-scope parts join and test deletion are rejected (see REG-0023). Useful build/typecheck/CI pieces are deferred to the build session. |
| 2 | `f8a1a39` | Pages site: a BLACKBOX landing page; the Accel Meter archived | landing / site | New BLACKBOX landing page in XYX look: three tools with screenshots, downloads with versions, install/update instructions, userscript/analyzer-only options. Accel Meter archived (`listed: false`): still built and released so old install URLs keep updating. | **DEFER** (landing/site session). |
| 3 | `7e87d5d` | Recorder: record the race, the place and the car's facts | recorder / CSV / lib | Record race name, laps, position, lap times, track, map, district, speedometer units, input device; car facts on first row as `info.*` (power, torque curve, gear ratios, final drive, nitrous, boost, Dyno slot/custom, stance); auto start once/always; idle stop; file names say where/what was driven; numbers at full precision. Removes `src/lib/compat-in.ts` and `compat-out.ts` (conflicts with project rule — do not take deletion). Tests: auto-start, recorder-race-data. | **DEFER** (recorder session). Note: `experimental/main` already has the approved 3.3.0 recorder work; port review fixes, not the compat-in deletion. |
| 4 | `35d5753` | Recorder panel and menu | recorder UI | Panel buttons in rows of up to three, slim mode, shrinking while recording; drag/minimize/fullscreen; recorder ⚙ menu (presets Buttons/Standard/Everything; Show; Look: see-through, size, borderless, lock, reset position; Recording start/stop timings; Keys; Themes; Settings file); Saira font + icons; styles for recorder/analyzer window/readability/menu/sizing/scrollbars/spacing; `options.ts` menu model. | **DEFER** (recorder UI session). |
| 5 | `52e8b3d` | Settings: one store, keys, the settings file and Reload BLACKBOX | settings / cross-tool store | `nfsu2-blackbox-common` store (exposed as `window.NFSU2Common`), menu sections synced across open copies; Keys (record `Y`, save best `U`, rebindable, Backspace clears); Settings file Export/Import/Reset all; Reload BLACKBOX; validation on read (`core/lap-check.ts`) for every stored setting/theme/lap so bad/shared entries cannot break. | **DEFER** (settings session). |
| 6 | `b6157a2` | Themes: six looks, your own themes, the theme maker and the AI template | themes | Six looks: XYX, UG2, MINIMAL, RETRO, DIGITAL, CLAUDE; per-tool or one for all (`window.NFSU2Theme`); custom theme file (AI template) or hand-made theme maker (colour picker/#hex, base shapes); export/import theme JSON; validation with reasons; analyzer follows; recorder/overlay CSS for themes; theme-maker CSS. | **DEFER** (themes session). Analyzer must consume `NFSU2Theme`/theme files when analyzer theme work lands (part of analyzer settings/themes). |
| 7 | `26dd605` | Delta times in races: standing and flying bests, the ideal lap, back up and restore | delta times / live settings | Every race lap timed and kept until deleted (by lap, by race, Keep 10 fastest, Clear all); separate standing/flying bests per race+car; race against your best, newest, picked lap or ideal lap (fastest stretch of each track part stitched); saving on/off; Back up/Restore delta times alone; Delta times section in overlay menu (race→car→laps, Find box); daily 500 MB size check; laps keep pedals, handbrake, nitrous. `core/delta.ts`, `settings/delta-section.ts`, `size-check.ts`, `test/delta-targets.test.ts`. | **DEFER** (delta-times session). |
| 8 | `4c49258` | Best-lap offer: a new best lap saved as a CSV | best lap | Quiet recorder row `★ New best · Save CSV · View · ✕` that waits; last three kept; `U` saves newest; Clear popup; CSV carries `info.bestLap`; option to auto-save each new best; best lap keeps pedals/handbrake/nitrous; "Not a real lap" removal; "CSV was not caught" note. `core/best-lap.ts`, `ui/best-offer.ts`, CSS. | **DEFER** (recorder/best-lap session). |
| 9 | `8f3bdc9` | Updates: a check for a new version once each launch | updater | Extension compares its version with `master` manifest once per launch; newer version shows a recorder row: Back up (all settings/themes/delta times in one file), Download, What's new, Later, Skip; tick under Reload BLACKBOX disables; `ui/updater.ts`, `test/updater.test.ts`. | **DEFER** (updater session). |
| 10 | `ac5f723` | Live overlay: window, menu, layouts | live overlay | Live overlay settings, ⚙ menu, Live button with ⚙ + lock; stacked and free layouts (floating parts trimmed to drawn content); draw loop runs only while open; races-only parts; fit hint; add-on API `window.NFSU2Live.addPart`; test-only dev tools; lock/layout stay in sync across tabs/windows; presets Minimal/Racing/Everything/No speedo; overlay/free-layout/borderless/live-button CSS. | **DONE / EXTRACTED** (live overlay merged; CH-071/CH-072/CH-073). |
| 11 | `784aa71` | Live overlay parts, one file each | live overlay parts | Delta, dial (Full/Clean/Half), speed (Speed and gear/Stacked/One line), RPM (Bar/Shift lights), pedals (Bars/Upright/Number), boost & nitrous (Bars/Numbers/Rings), tire slip (Car with labels/Slip bars/Warnings only), G-forces (Circle/Bars/Numbers), race & lap (Full/One line), last-8s graph (Speed+pedals/Pedals/Speed); each in `src/live/parts/`, listed in `parts/index.ts`. | **DONE / EXTRACTED** (live overlay merged; CH-071/CH-072/CH-073). |
| 12 | `35ea83c` | Live overlay: the corner guide (braking point) | live add-on | Corner guide part following the chosen lap: BRAKE (lit while braking, with slowed-to speed), TAP, HANDBRAKE, LIFT, THROTTLE, NOS; corners only; settings 2/3/4 s ahead and LIFT/THROTTLE/NOS toggles; reads raw feed; plugs in through `addPart`; `addons/braking-point.ts`, `test/braking-point.test.ts`. | **DONE** (in `src/live/addons/`; CH-074). |
| 13 | `abcba05` | Analyzer: reading laps and the analysis | analyzer core/app | **Replaces the modular TS analyzer with shared-scope `parts/**/*.js`.** Functionality in this commit: parse takes (BLACKBOX CSV, site CSV/JSONL), runs/laps/routes, lap statistics, sections/corners, best possible, groups, drawing and table models, screen kit, app frame/loading/events/start-up, Laps and Display panels, base styles; shadow-root `host.ts`; updated `index.html`; single `test/analyzer.test.ts` with internals helper; deletes `src/analyzer/{app,claude,contracts,draw,format,groups,parse,replay,routes,stats,storage,tables}.ts`, `pdf/`, `report/`, `save/`, `screens/`, `ui/`, `tables/data.ts`, old CSS and old tests. | **ANALYZER** — take behaviour/features into modular TS; **reject** the parts concat and module/test deletion (REG-0023, REG-0004…0024 guards). |
| 14 | `f6b6157` | Analyzer screens: results, laps and comparisons | analyzer screens | Overview: tip of the session, leaderboard, where to find time, best possible, track, personal bests. Laps & sections: single grid (times/gaps/speeds, sections or corners, rows every lap/best per recording/tune/car, colour heat), where time goes, time lost per section, section map. Head to head: two laps corner-by-corner with charts/map/watch. Tune vs tune: two groups, best+avg, verdict, charts, sections, corners, setup diff, grouping by tune/recording/car/manual. Charts & map updates. Features: key moments, section values, lap grid, best-possible card. | **ANALYZER**. |
| 15 | `e612c6a` | Analyzer screens: corners | analyzer corners | Every corner in close-up (zoom, pan, play) on one grey track road; each lap's line coloured; braking/slowest/full-throttle points; lines widened smoothly ×2/×4 with clamping; average speed through each corner; corner entry/slowest/exit table; Pick your own stretch (manual turns); set timed start and finish to the metre with resulting time; corner exports hooks; `stage/road`, `stage/corner-stage`, `stage/corner-speeds`, `draw/corner-closeup`, `features/manual-turns`, `features/start-finish`, `screens/corners`. | **ANALYZER**. |
| 16 | `234d015` | Analyzer screens: driving, car and tuning | analyzer driving/car/tuning | Driving: Technique table, Gears & shifting (where to shift from engine curve/ratios or pull, actual shifts, gearing), balance (oversteer/understeer by slow/medium/fast corners and by corner phase from axle slip angles), grip circle, suspension travel/events. Tuning: every recording in order with car data, what changed, faster/slower, own suspension values with Copy, time trend, tunes tried, performance tests (0–100, 100–200, 0–200, 400 m, braking). Recording history, performance-tests feature, `screens/{car,driving,gears,tuning}`. | **ANALYZER**. |
| 17 | `575319f` | Ghost replay | analyzer replay | Ghost race: cameras (whole track, follow, chase, battle; click a car; race/same-spot start); tire colours (slip/slide/spin/lock/grip) + key; race tower with gaps; car tags; dashboard; splits; nitrous flames and tire smoke; braking red; timeline key moments (stacked moments list, close on same button/click elsewhere); Start: Full or Common; speed slider 0.1×–8× with ticks, snap to 1× and double-click reset; slow motion at key moments; fullscreen ↔ Minimize; play bar inside race view; waiting/ended states; link to replay page from corner. `replay/race-drawing`, `replay/race-clock`, `replay/timeline`, `screens/replay`, `styles/63-replay-controls.css`. | **ANALYZER**. |
| 18 | `3d379b8` | Analyzer export and sharing | analyzer export | Summary/full analysis PDF reports (selectable text, clickable contents, bookmarks), PNG pictures, CSVs, site session-export format, interactive single-file report with recordings embedded, ghost replay avatar video (WebM) or replay page, corner-by-corner PDF/PNG/CSV, share card (download/copy), backup/restore of recordings/names/setups/notes/groups, image style theme or light, Ask Claude (summary + ready questions + strict prompt guidance). `export/{pdf-writer,save-files,images,csv,reports,app-page,replay-video,backup}`, `features/ask-claude`, `screens/export`. | **ANALYZER**. |
| 19 | `fc43c2f` | Analyzer settings, themes, help and guide | analyzer settings/help/themes | Settings: View Simple/Detailed/Full/Custom + Customise, units, section length, thresholds (pedals, hard hit, oversteer, understeer), controller/wheel/pedal calibration (dead zones/full travel), My presets, settings file import/export, back to default; six themes + custom theme maker/AI template import/export; `?` tips beside everything worth explaining; Help & guide page; analyzer theme CSS (XYX/UG2/MINIMAL/RETRO/DIGITAL/CLAUDE + brand/help + theme-maker). `features/theme-maker`, `help/{tips,guide}`, `screens/settings`, theme styles. | **ANALYZER**. |
| 20 | `1d4df90` | BLACKBOX 4.2 STABLE: the extension, userscript and widget put together (version 4.2.0) | targets / manifest | Extension analyzer window (iframe `?embed=1`), userscript shadow-root analyzer, widget dock analyzer; `host.ts` mounting; manifest 4.2.0 with fixed key (same extension ID in any folder; update preserves settings/delta times); rebuilt userscript stub; removed `targets/script/shadow-document.ts`; start-up changes. | **MIXED**: `src/analyzer/host.ts` mounting belongs to the analyzer port; targets/manifest are **DEFER** (targets session). |
| 21 | `33edb3c` | Docs: what each folder and file is | docs | README refresh; `src/blackbox/README.md` every module; `src/analyzer/README.md` every file/parts folder. | **MIXED**: analyzer README updated in analyzer session; other docs deferred. |


## Patch 4.2.1 — Revs from the car's own engine

Source: `.tmp/blackbox-4.2.1-github-fix.zip` (one commit on top of 4.2 STABLE).
The game's `rpmRedline` is only the dial mark; the engine revs to `rpmMax` (the
limiter), and the torque curve goes to `rpmMax`.

| Part | Change | Port status |
|---|---|---|
| Analyzer Gears & shifting | Engine card (torque/power curve, peaks, table); best shift up to limiter; gearing at limiter; shift points `% of the limit` | **DONE** (`driving.ts`, `features/gears.ts`, `tables/data.ts`, `help/content.ts`, CH-026) |
| Analyzer stats/replay | "On the rev limit" uses `rpm_max`; replay dashboard and HUD dials scale to limiter | **DONE** (`stats.ts`, `replay/draw.ts`, `app/replay.ts`, CH-026) |
| Live overlay + manifest | Engine rev bands in `src/blackbox/core/engine.ts`, kit/dial/rpm/speed parts, manifest 4.2.1 | **DEFERRED** to live/targets remainder (not in analyzer branch) |

## Analyzer port status (experimental/main commits)

| Commit | Scope | Notes |
|---|---|---|
| `a788c1e` | Core, display layer, themes/settings | 4.2 columns/sticky/calibration, analysis/features modules, tables, themes/levels/presets |
| `29a0bd9` | Screens | Overview, laps matrix, corners, driving/gears, tuning, new `tuning` tab |
| `605f571` | Charts & map | Derived channels, chart picker, versus map |
| `7bf6e2d` | Ghost replay | Cameras, roads/trails, HUD, timeline, rate slider, video controls |
| `9d9de57` | Help | `?` tooltips + Help & guide tab |
| `0376e5f` | Tune/export/corners | Tune groups modes, share card/copy, video options, site CSV, corner stage |

Remaining analyzer gaps: Ask Claude copy audit; host `env.page`/theme
handshake deferred (main's own viewer/widget hosts kept untouched). Manual
corner map picker, exact start/finish cropper and analyzer README are done.
All non-analyzer PR 4.2 work remains untouched on
`backlog/blackbox-4.2-remainders`.

## Analyzer-related file footprint (for the analyzer session)

Analyzer commits: `abcba05`, `f6b6157`, `e612c6a`, `234d015`, `575319f`,
`3d379b8`, `fc43c2f`; plus analyzer pieces of `4c5d16a` (build/tests),
`1d4df90` (host mounting) and `33edb3c` (README).

Analyzer styles touched: `00-fonts`, `10-base` (renamed from `app.css`),
`20-xyx`, `21-readability`, `22-laps-on-screen`, `30-ug2`, `31-minimal`,
`32-retro`, `33-digital`, `40-comfort`, `41-brand-help-guide`, `50-claude`,
`60-laps-button`, `61-long-lists`, `62-theme-maker`, `63-replay-controls`.

## Important conflicts against project rules

- `abcba05` deletes `src/lib/compat-in.ts` (via `7e87d5d`) and its conversion
  semantics. **Do not take the deletion** (AGENTS.md rule).
- `abcba05` deletes the regression tests (`clamp-window`, `start-alignment`,
  `theme-swap`, `jsonl-take`) and reintroduces shared-scope concatenation.
  **Rejected**; the analyzer port must keep the guards and add REG-0023 guard.
- `7e87d5d` removes the approved fields/review fixes from `experimental/main`
  era; the recorder session must port only what is compatible with the
  `context/history/0009-0009-field-coverage.csv` approvals.
- `experimental/main` already contains commit `e03f70b` + review fixes for
  recorder race/place/car facts; PR commit `7e87d5d` is a parallel version.

## Unmerged remainder tracking

Everything not merged by the analyzer session stays reachable on
`backlog/blackbox-4.2-remainders` (equals `pr/blackbox-4.2` at `33edb3c`).
Per-commit files to pick up in later sessions:

- Build/CI/typecheck: `4c5d16a` (excluding `scripts/analyzer-parts.mjs` join).
- Landing: `f8a1a39`.
- Recorder + panel + best lap: `7e87d5d`, `35d5753`, `4c49258`.
- Settings store + themes plumbing: `52e8b3d`, `b6157a2`.
- Delta times: `26dd605`.
- Updater: `8f3bdc9`.
- Live overlay: `ac5f723`, `784aa71`, `35ea83c`.
- Targets/manifest: `1d4df90`.
- Docs: `33edb3c` (non-analyzer parts).

- `bb74bb1..HEAD` (CH-048): typed all analyzer modules and removed explicit `any`; no behavior changes, 56/56 tests.

- `c2c815f..HEAD` (CH-049): stateful analyzer helpers moved from factory closures to typed OOP classes.

- `03cfd76..HEAD` (CH-050): table display, laps panel and screen frame converted to OOP controllers.

- `b1194ad..HEAD` (CH-051): Claude, event listeners, replay controller and session library converted to OOP classes.

- `9c0b939..HEAD` (CH-052): host/embed/settings environment extracted into `AnalyzerEnvironment` class.
