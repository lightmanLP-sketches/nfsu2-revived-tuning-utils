# BLACKBOX 5.12.0 PR review — running summary

PR: **BLACKBOX 5.12.0** (`blackbox-5.12`, prepared branch `blackbox-5.12.0`), 29 original
commits on base `80a3ea0` (`experimental/main`, 5.9.0 review state), plus the side-car
manual picture commit `332fb8f Manual: pictures for 5.12.0` (11 new images as Git LFS
pointers). Current base at review start is `experimental/main` `49c4be1a` (`datasets`).

Review runs commit by commit: cherry-pick each PR commit onto `experimental/main`, adapt
in numbered `Review N:` commits, keep `.tmp/review-current-commit.md` for the current
commit. Checks after each step: `npm run typecheck`, `npm test`, affected builds.

## Initial whole-PR overview (before commit-by-commit review)

29 PR commits, 284 files, +89336/-1543, including the side-car manual pictures. No
recording fields, locked format versions or compat manifests change: this is a broad
5.10.0/5.11.0/5.12.0 feature and stabilization release.

1. **Controls free while driving (`13821deb`, ISSUE-0030, REG-90021/90022, HIST-0056)**
   - `DrivingGate` deferres storage writes while the car moves; userscript storage no
     longer rewrites the whole store on every change; free-layout parts are measured on
     an off-screen canvas instead of reading back the on-screen canvas; keyboard focus
     returns to the game when a control of ours releases it.
2. **Analyzer first screen in slices (`fb91d76`, ISSUE-0018)**
   - Cooperative preparation of roads, barriers and road widths before the first View
     frame; map drawn in its own frame.
3. **Analyzer guided tour (`6fc1939`, ISSUE-0014, REG-90023)**
   - New tour steps, card UI and settings, offered once to newcomers; userscript window
     keeps messages/explanations visible and can load a file while driving.
4. **Analyzer power on the road (`577e2a9`, ISSUE-0007)**
   - New `analysis/road-power.ts`, `screens/road-power.ts`, tests and Driving & car
     section; Dyno and Tuning are untouched.
5. **Analyzer tables carry data (`176748c`)**
   - Table rows become typed data instead of HTML; handling limits checked; delta target
     tests wait for storage instead of a fixed 30 ms.
6. **Standalone analyzer library migration (`b2eb363`, REG-90024)**
   - Former analyzer database is copied once to the shared database and kept; write is
     committed immediately on a closing page.
7. **Versions and release text (`1e16ad1`, `471b9b8`, `9b9218b`)**
   - Versions 5.10.0 / 5.11.0 / 5.12.0 (major 5), changelog/README/manual updates.
8. **Free roam laps and canyon runs (`ef3a4c7`, ISSUE-0021/0028, REG-90025, HIST-0058)**
   - Free roam loops are kept as race laps and named from gates; canyon runs timed
     end-to-end uphill/downhill and standing/rolling; reset marks unclean; ideal lap
     built from the fastest halves and used again with a route key.
9. **Replay city streets (`f0254ca`, ISSUE-0026/0029, HIST-0059)**
   - Streets fade out in the road's own colour instead of being cut; roundabouts kept
     whole with their middle open; streets crossing/parallel filtering refined.
10. **One settings window (`38c5b0b`, `e8d3c8c`, ISSUE-0020, HIST-0060)**
    - Shared settings window in `src/common/ui/settings-window.ts` with pages, search,
      folds and keyboard/focus handling; recorder/live/standalone hosts mount it;
      a finished canyon run shows its time and keeps its name; records/manual/texts
      updated.
11. **23 languages (`eb3bc10`..`61afbebb`, ISSUE-0012, HIST-0061)**
    - `src/common/i18n` translation layer: English text is the key, 23 JSON locale files,
      packed locales in userscripts, language selection in settings/analyzer/start/
      converter/widgets; translated page, canvas, dialogs, reports and PDF; manual as
      one HTML file per language plus language menu; `npm run translations` missing-text
      report; `src/locales` and `src/user_manual/locales`; new language and manual
      tests.
12. **Manual and records**
    - Manual chapters and new figures (tour, power on the road, lax/canyon/live/settings
      pictures) added as LFS pointers; issues 0007/0014/0018/0020/0021/0026/0027/0028/
      0029/0030/0012 updated; regressions 90021–90025 and histories 0056–0061 added.

## Branch state and overlap with newer `experimental/main`

Base `80a3ea0` is one commit behind current `experimental/main` `49c4be1a` (`datasets`).
The newer commit only adds LFS pointers under `dataset/misc`; it does not touch PR files
(src, resources, context records), so it is a non-PR change to recheck at finalization.
Local uncommitted modifications to `context/flows/*.md` are not part of the PR and must
be preserved untouched. The bundle branch does not carry manual images; the 11 new
figures from the bundle side-car are committed on the prepared branch as LFS pointers,
never as raw blobs.

## Status

- Initial whole-PR overview written.
- Reviewed through PR commit #1 `13821deb`: cherry-picked as `e091f365`; conflict only in `context/history/INDEX.md`, resolved keeping both `HIST-0056` and `HIST-0062`. No code adaptation needed: `DrivingGate`, deferred `SettingsStorage` writes/reads, page-leave flush, off-screen free-layout measurement via `ink-bounds`, and `keyboard-return` added with `controls-while-driving.test.ts`; ISSUE-0030, REG-90021/90022 and HIST-0056 recorded. Typecheck clean; `npm test` 486/487 (only temporary history-index gap because HIST-0057–0061 arrive in later PR commits); `npm run build` ok at 5.10.1. Commit `Review 1: resolve history index conflict and record controls free while driving`.
- User review of PR commit #1: rest gate too short; `DrivingGate.REST_MS` raised from 1.5 s to 5 s in commit `Review 2: wait five seconds at rest before storing`; tests and HIST-0056 updated.
- Reviewed through PR commit #2 `fb91d76`: cherry-picked clean as `105c35c5`; no code adaptation needed. First-screen preparation is sliced in `ui/first-screen.ts` (`prepareFirstScreen` over `prepareGameTrack`, stats/corners/points/barriers and `road.wholeTrackInSteps`), `GameTrack.inSteps` yields per road with numeric cell keys, `road.ts` has step generators and cheaper squared-distance barrier/`distanceToPiece` math, `loading.ts`/`start.ts` call `prepareScreen`, map paints in its own frame beside the game, and script viewer saves settings at rest after `afterPaint()`. No new game physics constants (math-equivalent geometry only); ISSUE-0018 and `analyzer-responsive.test.ts` updated. Review 3 also fixes the 5 s gate test hang (`turn()` → `setImmediate` under mock timers). Typecheck clean; `npm test` 488/489 (only temporary history-index gap); `npm run build` ok at 5.10.1. Commit `Review 3: record analyzer first screen in slices`.
- Reviewed through PR commit #3 `6fc19391`: cherry-picked as `ac7475f5`; conflict in `controls-while-driving.test.ts` resolved combining the new immediate `writeRecord` semantics with the 5 s rest gate; `HIST-0056` auto-merge kept `5 s`. Guided tour added (`GuidedTour`, `TOUR_STEPS` 13 steps, `settings.tour`, offer once to newcomers, Help & guide entry, `analyzer-tour.test.ts`), `(?)` tips anchored in the analyzer window and `.bxv-hold` contains fixed overlays (REG-90023, ISSUE-0014 fixed), `DrivingGate` uses `Set`, `SettingsStorage` parks only last value and resolves waiting writes immediately, `DeltaRepository` compat migration waits for rest. Typecheck clean; `npm test` 491/492 (only temporary history-index gap); `npm run build` ok at 5.10.1. Commit `Review 4: record analyzer guided tour`.
- User review of PR commit #3: manual wheel zoom in Replay did not keep the point under the cursor; fixed in `Review 5: zoom replay to the cursor on wheel` (`camZoom` accepts pointer anchor, `panForZoom` shifts pan in track mode; `+`/`−` stay centre-anchored), REG-90026 and replay test added.
- Reviewed through PR commit #4 `577e2a9e`: cherry-picked clean as `0f83ad63`; no code adaptation needed. `analysis/road-power.ts` adds the measured road-power calculation, `screens/road-power.ts` draws the chart and table on Driving & car under Gears & shifting (Experimental, separate from Dyno/Tuning), `driving.ts` mounts it, `ISSUE-0007` is fixed with its contract, and `analyzer-road-power.test.ts` covers known forces, dirty pulls, two-pull/spread guards and weight/engine filtering. Game-source check (law #8): `speed_mps` in m/s and z-up `pos_z` in metres are verified feed conventions (`HIST-0013` F-02); `mass` in kg (game tonnes ×1000), the 9-point torque curve in N·m/rpm with clamped linear interpolation and `W = N·m × rpm × 2π/60` (`N·m × rpm / 9.5493043`) with hp `/745.7` match `mprace.c:359-430` and the existing verified analyzer formulas (`HIST-0015`, `HIST-0026`); the `+9.81 × slope` correction matches the existing `features/gears.ts` estimator (`HIST-0013` P-06), while the game widget docs state G = 9.80665 (0.04% difference, below the 2% test tolerance and measurement spread); the clean-pull thresholds are analyzer policy from `ISSUE-0007`, not game claims. Typecheck clean; `npm test` 507/508 (only temporary history-index gap); `npm run build` ok at 5.10.1. Commit `Review 6: record analyzer power on the road`.
- Reviewed through PR commit #5 `176748cd`: cherry-picked as `e3ac65a2`; conflict in `context/history/INDEX.md` resolved by dropping the duplicate `HIST-0052` row (`0052-nothing-stored-while-driving.md`, file absent/renamed to `HIST-0056`) and placing `HIST-0057` after `HIST-0056`. Table rows carry typed `data?: Record<string, string | number>` instead of raw `attr` HTML; `htmlTable` escapes `data-*` once; corners/overview/tables/report read structured data; `RouteGroup.cache`/`.finish` documented. `HIST-0057` records the real-driving check of handling defaults (body 6°, understeer 4°, matching `balance.ts` defaults) as analyzer heuristics, not game formulas. Typecheck clean; `npm test` 507/508 (only temporary history-index gap `HIST-0057` → `HIST-0062`); `npm run build` ok at 5.10.1. Commit `Review 7: record analyzer table row data`.
- Reviewed through PR commit #6 `b2eb3635`: cherry-picked as `2ab442d6`; conflicts in `context/history/INDEX.md` (kept our `HIST-0062`–`0066`, no duplicate PR rows) and `context/regressions/INDEX.md` (added `REG-90024` beside our `REG-90026`/`90027`). `IndexedDbBackend.takeOverFormerDatabase()` copies `kv`/`runs` from the old standalone analyzer database `blackbox-analyzer` once, leaves the old database and existing new-store entries alone, marks `former-database-taken`; `standalone.ts` calls it before `migrateCompatRuns()`, `put()` calls `transaction.commit?.()` so closing pages keep writes; `REG-90024` and `REG-90022`/`HIST-0056` updated (`HIST-0056` kept our 5 s rest gate). Typecheck clean; `npm test` 508/509 after the userscript migration addition (only temporary history-index gap); `npm run build` ok at 5.10.1. Follow-up on user request: settings migration now also carries old GM delta records (`Review 8: migrate old userscript delta records too`, see `HIST-0054`). Commit `Review 9: record analyzer database takeover`.
- Reviewed through PR commit #7 `1e16ad16`: cherry-picked clean as `11bf33ad`; no code adaptation needed. Versions: analyzer/blackbox/live `5.11.0`, common/delta `5.6.0` (commit message still names 5.10.0/5.5.0, diff is the next PR step); `whats-new.ts` describes guided tour, Power on the road and WASD/free-layout fixes; manual chapters `06/07/08/11/13` updated as plain text (not LFS per `.gitattributes`). No new analyzer calculations. Typecheck clean; `npm test` 508/509 (only temporary history-index gap); `npm run build` ok at 5.11.0. Commit `Review 10: record 5.11.0 versions and manual text`.
- User request after PR commit #7: `CHANGELOG.md` removed from the repository; no tracked references remain. Commit `Review 11: remove user changelog from repository`.
- Reviewed through PR commit #8 `3955395c`: cherry-picked as `4617dfc8`; conflict `CHANGELOG.md` (modify/delete) resolved keeping it deleted and applying only the two manual HTML changes (`07-analyzer.html` adds `a-tour.jpg`, `08-screens.html` adds `a-road-power.jpg`; images themselves arrive in side-car `332fb8f` as LFS pointers). No new calculations. Typecheck clean; `npm test` 508/509 (only temporary history-index gap); `npm run build` ok at 5.11.0. Commit `Review 12: record manual figures for tour and road power`.
- PR commit #9 `471b9b84` (put 5.10 builds together: 5.11.0) became empty on adaptation: its `history/INDEX.md` duplicate-`HIST-0057` removal was already done in Review 7, and its `CHANGELOG.md` line is kept out because the changelog is removed from the repository (and our delta migration already supersedes that line). Skipped as empty; no tree change, so no rebuild needed.
- Reviewed through PR commit #10 `ef3a4c7e`: cherry-picked as `7da1d591`; conflicts in `history/INDEX.md` (kept our `HIST-0062`–`0066`, inserted `HIST-0058` before them) and `regressions/INDEX.md` (added `REG-90025` beside our `90026`/`90027`), `issues/INDEX.md` auto-merged. New `LapBook`/`PedalPoints` shared lap logic; `RoamLaps` (`loop:<loop>:<line>` keys, 5 m points up to 40 km), `RoamSprints` (`canyon:<track>:<up|down>`, 140 m lines from ends, reset marks invalid, standing start zone), `RoamWatch` reset/jump distinction; `DeltaTracker`/`RoamTracker`/`DeltaRuntime`/`DeltaMessage` wiring; ideal lap uses route key again (REG-90025); `sprint_lines.py` + `sprint-data.ts` for canyons 7004–7013; tests `delta-roam-laps` with 28 Deadfall recordings, `delta-targets`/`delta-minor-guards` updates; `game-tracks.ts` only exports `roadsOfMap` (no calculation change). Game-source check (law #8): canyon road geometry comes from `game-tracks-data.ts` generated from game maps; canyon line placement in `sprint_lines.py` is a policy heuristic (140 m from ends, documented in HIST-0058 against in-game 100 m/142 m observations), no new game physics constants; 7007 Deadfall Junction name comes from recordings, other canyon names from feed. User request after #10: minimum canyon drive length lowered from 90% to 75% of the road (`Review 14: count canyon drives from 75% of the road`, `SHORTEST_SHARE = 0.75`) so more real canyons count. Typecheck clean; `npm test` 517/518 (only temporary history-index gap from later PR history rows); build was checked before the threshold tweak. Commit `Review 15: record free roam laps and canyon runs`.
- Reviewed through PR commit #12 `7f98ef74`: cherry-picked clean as `ffb2927a`; no code adaptation needed. Shared `SettingsWindow` (`src/common/ui/settings-window.ts`) with grouped page list, one search over all pages, draggable/fixed positioning, Esc/outside close; recorder (`blackbox/ui/options.ts`, `blackbox/settings/menu.ts`, `settings/index.ts`) and live telemetry (`live/menu.ts`, `live/index.ts`, `live/controls.ts`, `live/live-button.ts`, `live/addons.ts`, `live/types.ts`) add their pages to the same window; old `common.mount`/`menuEvent` page-bridge path removed; `menu-search.ts` simplified, `note-fold.ts` moved to `common/ui`, `panel.css` rebuilt for the window; tests updated. Typecheck clean; `npm test` 515/516 (only temporary history-index gap `HIST-0060`/`0061` to come in later PR commits); `npm run build` ok at 5.11.0. Visual flow in built userscripts with Firefox Playwright: shared window opens from recorder and standalone live, live has no second gear when recorder owns the window, page switching/search/Esc/outside click work, toggling a live part changes canvas, no page errors; layout fits at 1280×800, 900×650 and 700×560. Screenshots in `.tmp/visuals/settings-*.png`; user accepted. Commit `Review 16: record one settings window for recorder and live telemetry`.
- Reviewed through PR commit #13 `e8d3c8c0`: cherry-picked as `67a9bf9d`; conflict `CHANGELOG.md` kept deleted (user removed changelog in Review 11), `context/history/INDEX.md` kept our HIST-0062..0066 records and added HIST-0060 in order. Adds HIST-0060 and marks ISSUE-0020 fixed; English manual chapters 04/05/06/08/10/13 updated for one settings window (new `s-*.jpg` images come in final PR commit); texts in analyzer/live/blackbox point to shared `⚙`; BestLapRecorder names free-roam canyon runs by run name, not district; live paint shows delta on a finished free-roam lap/run flash while braking point stays hidden; tests added for both. `typecheck` clean; `npm test` 517/518 (only pre-existing temporary HIST-0061 history-index gap); `npm run build` ok. Commit `Review 17: record one settings window records and free-roam finish flash`.
- Reviewed through PR commit #14 `40740c4d`: cherry-picked clean as `0a17fd84`; only the English manual caption of the `s-laps.jpg` figure in `06-delta-times.html` was clarified. `typecheck` clean; `npm test` 517/518 (only pre-existing HIST-0061 gap); build ok. Commit `Review 18: record manual laps figure caption`. Latest PR `CHANGELOG.md` copied to `.local/CHANGELOG.md` so changelog work need not return to the repository.
- Reviewed through PR commit #15 `a66e7db8`: cherry-picked clean as `745b790b`; English manual update-check path changed to `⚙ → Updates and more` and `s-laps.jpg` figure width reduced to 74%. Manual-only commit; checks clean except pre-existing HIST-0061 gap. Commit `Review 19: record manual update-check path and laps figure width`.
- Reviewed through PR commit #16 `eb3bc10b`: cherry-picked clean as `57d0216c`. Adds shared i18n infrastructure (`src/common/i18n`: languages, Messages, Translator, PageTranslator, LanguageSetting, canvas speaking, dialogs/files/packed/web-page/widget-language), message extraction `src/meta/scripts/messages.mjs` and build packing (`virtual:locales`, extension/page JSON files, packed single-file bundles), language setting/page in the shared settings window, pickers in analyzer/landing/converter, widget site-language follow; package versions common 5.7.0/converter 5.2.0/tools 5.12.0; no recording/format changes. `typecheck` clean; `npm test` 517/518 (only pre-existing HIST-0061 gap); build ok. Translation contents/locale files not reviewed per user rule. Commit `Review 20: record translation infrastructure`.
- Reviewed through PR commit #17 `afcaa879`: cherry-picked clean as `5abad8d6`. Fills all 23 locale JSON files (translation contents not reviewed), adds `widest` max-width support to canvas text/label for longer translations, constrains pedals widget labels, and watches the recorder toast with pageTranslator. Adaptation on request: added **Force English** widget setting (`force_english`, bool, default false, group Language) to blackbox widget manifest and generated live widget specs; `followSiteLanguage` now returns a `forceEnglish` controller used by blackbox/live widget settings to switch translator to English or back to the site language; added `widgetLanguage` unit + wiring assertions. `typecheck` clean; `npm test` 518/519 (only pre-existing HIST-0061 gap); build ok. Commit `Review 21: add Force English widget setting and record analyzer translations`.
- Reviewed through PR commit #14 `ddaafe95`: cherry-picked clean; translation-only update of `src/locales/*.json` (contents not reviewed per user rule); JSON files validated. Commit `Review 22: record translate the analyzer's help`.
- Reviewed through PR commit #15 `de0145b9`: cherry-picked clean; translation-only update of `src/locales/*.json` (contents not reviewed per user rule); JSON files validated. Commit `Review 23: record translate the analyzer's results, corners and sections`.
