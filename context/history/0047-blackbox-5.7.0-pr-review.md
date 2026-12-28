# BLACKBOX 5.7.0 PR review — running summary

PR: **BLACKBOX 5.7.0** (`pr/blackbox-5.7.0`, bundle branch `blackbox-5.7.0`), 9 commits on base
`555a5d2` (`experimental/main`, 5.6.0). Side-car manual pictures (`manual-files/resources/user_manual/images/`)
and the released feature PDF (`BLACKBOX-5.7.0-feature-documentation.pdf`) accompany the bundle.

Review runs commit by commit: cherry-pick each PR commit onto `experimental/main`, adapt in numbered
`Review N:` commits, keep `.tmp/review-current-commit.md` for the current commit. Checks after each step:
`npm run typecheck`, `npm test`, affected builds.

## Initial whole-PR overview (before commit-by-commit review)

9 PR commits, 102 files, +2637/-320, plus manual side-car pictures and PDF. No telemetry recording fields,
locked format versions or compat manifests change: **build fix, live overlay/menu behavior, widget option,
analyzer reading/UI (lost ground, race starts, Dyno sheet), free roam delta timing, versions, manual**.
No commits outside the PR need reconciling at start: base `555a5d2` is the current
`experimental/main` head and the PR is a fast-forward series on it.

1. **Build flag fix (REG-90018, `60f3b44`)**
   - `src/meta/scripts/build.mjs`: merges caller `define` with `__PROFILE__` instead of letting
     `...options` replace the whole object, and `assertBuildFlagsReplaced` fails the build when any
     output still holds a flag. Fixes 5.6.0 outputs stopping on "`__PROFILE__` is not defined".
2. **Live overlay See-through / Backing split and layout (`516e3ee`, ISSUE-0017)**
   - `live/types.ts`, `live/store.ts`, `live/compat/LiveSettingsCompat.ts`: `alpha` + `plate` replaced by
     `opacity` (whole widget, min 0.15) and `backing` (background only), with live settings compat
     migration (`LIVE_SETTINGS_VERSION`); menu/controls, paint, stack layout, free layout and widget host
     updated; borderless hover shows outline/name; wide layout keeps part sizes (`stack-layout.ts`).
   - Common panel CSS, Blackbox theme look, dev-tools and recorder-panel test updated; manual chapter 05.
3. **Widget Corner setting (ISSUE-0005, `11ecc8e`)**
   - `common/ui/widget-corner.ts`, `blackbox/targets/widget/settings.ts` + `widget.json`,
     `live/targets/widget/host.ts`, build manifest wiring and targets test: widgets get a hand-set Corner
     that matches the site's Arrange overlays; issue note added.
4. **Lost ground in maps/laps (ISSUE-0009, REG-90019, `d0452a4`)**
   - `analyzer/analysis/lost-ground.ts`: displacement steps and resets are not road and add no distance;
     affected parse/routes/model/share-card/replay road, driven-road, track-centre, game-tracks, draw and
     UI cropper; new `analyzer-lost-ground.test.ts`, REG-90019, manual troubleshooting/issue notes.
5. **Race starts and standing starts (ISSUE-0008, ISSUE-0013, `42966e5`)**
   - `analyzer/analysis/standing-start.ts` shared pull timing (`Pull`, `isInterrupted`, `STANDING_MPS`),
     `race-start.ts` reworked, new `start-rating.ts` (rating against best same car/tune, phases to 100 m),
     `features/performance.ts` reuses the shared pull; race-starts feature/screen, help/UI text, tests
     updated and `analyzer-race-start.test.ts` extended; manual chapter 08.
6. **Dyno research decisions and Ask Claude game sheet (ISSUE-0006, ISSUE-0010, `d1a7486`)**
   - `analyzer/features/game-sheet.ts` (all game statements with history sources, analyzer-only items and
     unknowns), `features/gearbox.ts` (automatic-gearbox shift revs from a recording), tune planner uses
     the game's slider steps and reports automatic/online conditions, Ask Claude data/context updates,
     tests `analyzer-ask-data` / `analyzer-game-tuning`; history 0045, issue notes, manual chapters 08/09.
7. **Free roam delta times (ISSUE-0011, `92246a3`)**
   - `meta/scripts/roam_gates.py` + generated `delta/roam/gates-data.ts` (267 fixed Bayview gates from
     the game's road network), `RoamGates`, `RoamStore` (best/newest per car and stretch under shared
     settings storage), `RoamTracker`; delta runtime/tracker/message/geometry/race-tracker wiring,
     PageBridge state `stretch`; Blackbox `dRoam` setting (default on) and delta section/backup/restore
     (`roam` field in delta backup and settings export, version numbers unchanged); live delta widget
     and braking point/menu/widget host; build wiring, `delta-free-roam.test.ts`, history 0046, issue
     notes, manual chapters 06/13.
8. **Versions (`8c53021`)**
   - analyzer, blackbox and live 5.7.0; delta and common 5.2.0; `src/user_manual/screenshots.py` version.
9. **Manual free roam picture (`a29b17c`)**
   - Manual chapter 06 references the new `e-delta-roam.jpg`; the picture and the other four refreshed
     manual images arrive in the bundle side-car.

## Branch state and overlap with newer `experimental/main`

Base is `555a5d2`; there are no `experimental/main` commits outside the PR at review start. Recheck
the whole log at finalization if `experimental/main` moves during review.

## Status

- Initial whole-PR overview written; commit-by-commit review starts with PR commit #1 `60f3b44`.
- Reviewed through PR commit #1 `60f3b44`: cherry-picked clean as `fc5e7ab`; no code adaptation needed. `assertBuildFlagsReplaced` plus merged `define` in `bundleOutputs` fix the 5.6.0 `__PROFILE__` start failure; REG-90018 and index row kept with PR ID. Typecheck clean, build ok for all targets (5.6.0), 428/429 tests pass — only `history-index` fails while HIST-0045/0046 are pending in later PR commits #6/#7 (this review record is HIST-0047, after the whole PR). Commit `Review 1: record clean cherry-pick of build flag fix`.
- Reviewed through PR commit #2 `516e3ee`: cherry-picked clean as `c6cb597`; no code adaptation needed. Live settings version 4 replaces `alpha`/`plate` with `opacity`/`backing` (migration in `src/live/compat/LiveSettingsCompat.ts`), `stack-layout.ts` balances two columns while keeping free-layout part sizes, paint/controls/CSS use `--bxl-backing`/`--bxl-opacity` and `embedded`; borderless hover outline/name/grip, `ISSUE-0017` fixed, tests and manual chapter 05 updated. Typecheck clean, build ok at 5.6.0, 431/432 tests pass (only temporary `history-index` gap until PR #6/#7). Commit `Review 2: record clean cherry-pick of live overlay opacity/backing and wide layout`.
- ISSUE-0017 visual verification in Firefox Playwright (built userscript: Backing 0/1, See-through 1/0.15, menu open, borderless hover, stacked/free/wide, single widgets): Backing, See-through, borderless hover and wide max-scale column width passed; found and fixed follow-ups. Free-layout pieces `tyres`, `g-force`, `race` get per-part `minimal` state (`LiveSettings.minimal: Record<string, boolean>`, optional `Narrow` checkbox) and optional `WidgetDefinition.minimalWidth` (176/220/176): free pieces render narrower with corner labels closer, no overlap; state kept for future wide reuse but wide keeps normal width. Graph got `side` look ("Speed and pedals side by side": left half speed/rpm, right half throttle/brake, same 8-second window compressed). Single part with two columns enabled no longer stretches: `OverlayPainter.draw()` computes width share from `state.columns` (guarded by test). `stack-layout.ts` supports per-part widths and keeps single part in two columns at one column width. Issue record appended; tests green except temporary `history-index` gap until PR #6/#7. Visual checks: 0 issues, screenshots in `.tmp/visuals/issue0017-fixes/`. Commit `Review 3: verify ISSUE-0017 visuals and fix minimal free pieces, graph side look, single-part wide width`.
- Reviewed through PR commit #3 `11ecc8e`: cherry-picked as `c4dab59` for evaluation, then **rejected and reverted** (`Review 4`). The PR's manual **Corner** setting (both widget targets, `widget-corner.ts`, build/tests) duplicates Arrange overlays' anchor choice by hand; the site does not pass an anchor/position to the widget, so adding a second manual setting creates a second source of truth and does not fix ISSUE-0005. Reverted the code; ISSUE-0005 records the rejection decision and says widgets follow an anchor automatically only when the site provides one. `npm run typecheck` clean; tests pass except temporary `history-index` gap until PR #6/#7. Commit `Review 4: reject manual widget Corner setting, revert PR #3`.
- Reviewed through PR commit #4 `d0452a4`: cherry-picked clean as `f51e713`; no code adaptation needed. Analyzer-only change: `analysis/lost-ground.ts` marks `LOST` (falls/resets, left out of distance, road, outline, trail, share card and cropper) and `FLOWN` (long flights: count as distance, never widen road); `Run`/`Segment.offTrack` flows through parse/routes/align; recordings without `track`/`map` pick a game map by road coverage (`mapByRoads`, 80% of 40 sampled places), without that map's barriers. Issues/regressions preserved with PR IDs: ISSUE-0009 fixed, REG-90019 and index row. Game-source check (law #8): `context/game-docs/snapshots/2026-12-21/feeds.txt` defines `pos` (world centre, m), `speed`/`vel` (m/s), `airborne` ("no wheel on ground"), `resets` (monotonic road resets whose resets distance excludes), matching LOST/FLOWN semantics and why `events_resets` alone cannot locate the fall; `context/game-docs/map-data-export/README.md` confirms road geometry comes from the original game runtime road network, so `mapByRoads` matches real roads and drops race-specific barriers for unknown tracks. Typecheck clean, build ok at 5.6.0, 440/441 tests pass including new `analyzer-lost-ground` (Junction recording loses its fall); only temporary `history-index` gap until PR #6/#7. Commit `Review 5: record clean cherry-pick of analyzer lost-ground and course map matching`.
- Extra user-requested fix during review: analyzer credits now say `BLACKBOX Analyzer 5.1.0` on the start screen and side-menu footer (`src/analyzer/ui/start.ts`, `src/analyzer/screens/nav.ts`); commit `474ff1e Analyzer: label the credits as BLACKBOX Analyzer`.
- Reviewed through PR commit #5 `42966e5`: cherry-picked clean as `672de72`; no code adaptation needed. Race starts and performance tests now share `analysis/standing-start.ts` (`Pull` trapezoid speed integration, `whenAt`/`whenFast`, `isInterrupted`); race starts add `movedAt`, `to10`, `lifted`, `noseUp` from `wheel_ground_*`, `hydraulics_mode` from countdown, nitrous refill, and new `analysis/start-rating.ts` (`rateStarts` vs best same car/tune, 4 phases, `seenAt` observations only); UI adds Rating/phase/Seen tables and cross-links between Start and Performance tests; ISSUE-0008 fixed, ISSUE-0013 conclusion, manual chapter 08 updated. Game-source check (law #8): `context/game-docs/snapshots/2026-12-21/feeds.txt` confirms `speed`/`pos` units (m/s, m), `wheels.ground` contact booleans (nose-up = front up + rear down), `hydraulics.mode` (`off`/`pressurize`/`bounce`), `nitrous` 0..2 bottles, `race_time_s` race clock, and monotonic reset counters; no game constants are invented — all timing comes from recorded `time_s`/`speed_mps`, preserving the existing performance results. Typecheck clean, build ok at 5.6.0, 443/444 tests pass including new rating/seen tests; only temporary `history-index` gap until PR #6/#7. Commit `Review 6: record clean cherry-pick of shared start measurement and start rating`.
- Reviewed through PR commit #6 `d1a7486`: cherry-picked as `fe9e53e`; only conflict was `context/history/INDEX.md` (both sides appended a history row), resolved keeping PR's HIST-0045 row before our HIST-0047 row. No code adaptation needed. Added `features/game-sheet.ts` (FROM_THE_GAME with record paths checked by test, FROM_THE_ANALYZER, NOT_KNOWN) wired into Claude prompt with `conditionsNote` (automatic gearbox shift revs, online race) and race-start phase tables; `features/gearbox.ts` reads automatic upshift revs from full-throttle shifts out of first gear; tune planner now steps by game presses (`stepOf`: ECU/turbo/nitrous graph = 1/10 range, other sliders = 3% span) and shows per-recording conditions; ISSUE-0006/0010 fixed, ISSUE-0007 note kept open, HIST-0045 added, manual chapters 08/09 updated. Game-source check (law #8): `.local/game-sources/revived-web/runtime/tunegraph.c` confirms ECU/turbo columns are sliders whose step is a tenth of the range; 3% span for other sliders comes from HIST-0045 save measurements (no separate game-source formula); `automaticShifts` only measures recorded `rpm`/`gear`/`manual`/`throttle` (no gearbox model). Typecheck clean, build ok at 5.6.0, 446/447 tests pass including game-sheet record check, stepOf and automatic gearbox tests; only temporary `history-index` gap until PR #7 adds HIST-0046. Commit `Review 7: resolve history index conflict and record dyno/game-sheet cherry-pick`.
- Reviewed through PR commit #7 `92246a3`: cherry-picked as `9a63e6d`; only conflict was `context/history/INDEX.md`, resolved keeping PR's HIST-0046 row before our HIST-0047 row. No code adaptation needed. Free roam now times Bayview streets by 267 fixed gates (`src/delta/roam/gates-data.ts`, generated deterministically by `src/meta/scripts/roam_gates.py` from `RoutesFreeRoam.bin`), with separate `RoamGates`/`RoamStore`/`RoamTracker`; `DeltaTracker` keeps race laps in `RaceTracker` and roam stretches apart; total delta sums compared stretches, stops >3 s/resets/turns/car changes/races end a run, 4 km/5 min and 1.3x detours are excluded; `DeltaRuntime` adds `setRoam/roam/clearRoam/backupRoam/restoreRoam`; Blackbox settings gain `dRoam` (default on) with section UI and settings-file roaming backup; live delta widget shows roam notes/splits and standalone widget exposes `delta_roam`. ISSUE-0011 fixed with conclusion, HIST-0046 added, manual chapters 06/13 updated. Game-source check (law #8): `context/game-docs/snapshots/2026-12-21/feeds.txt` confirms `track` 4000 = Bayview roam (4001–4999 races) and `map: 'bayview'`; `context/game-docs/map-data-export/README.md` confirms `TRACKS/ROUTESL4R<L>/RoutesFreeRoam.bin` is the region road network and `TRACKMAP4000.BIN`; gate widths/spacing/height are documented generator heuristics, not game constants, and the binary format is not re-verifiable locally because the game file is absent from `.local/game-sources`. Typecheck clean, build ok for all targets (5.6.0), 457/457 tests pass including the new `delta-free-roam` suite; temporary `history-index` gap is closed. Commit `Review 8: resolve history index conflict and record free-roam delta cherry-pick`.
- Reviewed through PR commit #8 `8c53021`: cherry-picked clean as `7809c9a`; no code adaptation needed. Versions move to analyzer/live/blackbox `5.7.0`, shared common/delta `5.2.0`, keeping major 5; `src/user_manual/screenshots.py` lowers planned slider presses from 20 to 7 to match the game-press planner from #6. Typecheck clean, 457/457 tests pass, build reports `5.7.0` for blackbox and live outputs. Commit `Review 9: record clean cherry-pick of 5.7.0 version bump`.
- Reviewed through PR commit #9 `a29b17c`: cherry-picked clean as `e012775`; no code adaptation needed. Manual chapter `06-delta-times.html` gains the free roam delta picture/description; typecheck clean, 457/457 tests pass, build ok at 5.7.0. Commit `Review 10: record clean cherry-pick of free-roam manual chapter picture`.

## Finalization (2026-12-29)

All 9 PR commits reviewed on `experimental/main`; 10 numbered review commits plus two non-PR side commits were applied. Final state:

- **Integrated:** #1 build flags (`fc5e7ab`), #2 live overlay opacity/backing/wide layout (`c6cb597` + `Review 3` visual fixes), #4 lost ground/course map (`f51e713`), #5 race starts/start rating (`672de72`), #6 dyno research/game sheet (`fe9e53e`), #7 free roam delta (`9a63e6d`), #8 versions 5.7.0/5.2.0 (`7809c9a`), #9 manual free roam picture (`e012775`).
- **Rejected:** #3 manual widget Corner setting — reverted in `Review 4` (`e3e026d`); ISSUE-0005 records why (second source of truth; follow a site-provided anchor only).
- **Non-PR changes checked and kept:** `474ff1e` labels analyzer credits as `BLACKBOX Analyzer`; `74a6710` brings the five refreshed manual pictures as Git LFS pointers (the released PDF is not committed; it is historical storage only). No PDF was added to the repository.
- **Whole-result refactoring pass:** new roam code is split into `RoamGates`/`RoamStore`/`RoamTracker`, `DeltaTracker` keeps race and roam trackers separate, and new files have explicit types and no debug/TODO/`any` leftovers; no further refactor was needed. Rechecked changes not in the PR against the initial overview.
- **Final checks:** `npm run typecheck` clean; `npm test` 457/457 pass; `npm run build` ok at 5.7.0 across targets; `.venv/Scripts/python.exe src/user_manual/build.py` builds `BLACKBOX-5.7.0-feature-documentation.pdf` (71 pages). Working tree clean after final commit.
