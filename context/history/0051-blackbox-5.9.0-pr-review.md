# BLACKBOX 5.9.0 PR review — running summary

PR: **BLACKBOX 5.9.0** (`pr/blackbox-5.9.0`, bundle branch `blackbox-5.9.0`), 5 commits on base
`c1eb763` (`experimental/main`, 5.7.3). Side-car manual pictures
(`manual-files/resources/user_manual/images/a-streets.jpg` new and `e-delta-menu.jpg` refreshed)
accompany the bundle; they are added on the PR branch as LFS pointers in commit
`Manual: pictures for 5.9.0` (`28a8d98`).

Review runs commit by commit: cherry-pick each PR commit onto `experimental/main`, adapt in numbered
`Review N:` commits, keep `.tmp/review-current-commit.md` for the current commit. Checks after each step:
`npm run typecheck`, `npm test`, affected builds.

## Initial whole-PR overview (before commit-by-commit review)

5 PR commits, 61 files, +1631/-305, plus two manual side-car pictures. No telemetry recording fields,
locked format versions or compat manifests change: **free roam delta gates in every city, analyzer
loading/replay responsiveness, free roam city streets in replay, versions, manual**.

1. **Free roam delta in every city (`75eb6d5`)**
   - `src/meta/scripts/roam_gates.py` now takes one `TRACKS` folder per city and writes
     `ROAM_CITIES` for Bayview (`bayview`, track `4000`), Olympic City (`ug1`, `5002`), Rockport
     (`rockport`, `6001`) and Palmont (`palmont`, `7001`); Bayview's 267 gates and names are unchanged,
     other cities' gates get a `city:` prefix.
   - `src/delta/roam/gates-data.ts`, `RoamGates.ts` (`RoamCity`, `gatesOf(map, track)` matching city
     and free-roam track), `RoamStore.ts` (`GATE_KEY` accepts the optional city prefix); live delta
     widget note becomes general; delta section text, build help text and manual chapters 06/13
     updated; `delta-free-roam.test.ts` covers all four cities and key separation.
2. **Analyzer stays usable while loading; replay paints only what changes (`4d33e95`, ISSUE-0018, REG-90020)**
   - Loading: `CooperativeWork` time budgets in busy/loading (11 ms alone, 5 ms beside the game),
     `csvHeader` fast race-sheet detect (REG-90020), `LineReader` / expected rows / `finishInSlices`
     and `SLICE = 64` in `parse.ts`, column-group yielding compressed reads (`ParquetFrameTable`),
     `jsonInSlices` and cooperative `RecordStore`, serialized multi-file loading with Stop and no veil,
     last-route-first restore with progress/Stop, compressed take direct read and `asSaved` rounding.
   - Replay: `StillLayer` cache (`display/still-layer.ts`) for whole-track ground, gap graph and small
     map; road drawing clips to on-screen stretches, ribbon-based `fillBand`, `fit()` canvas reset,
     pointer/zoom redraw batched to one frame (`frameSoon`), timeline buttons touched only when lit
     changes.
   - Guards: new `src/meta/tests/analyzer-responsive.test.ts`; `jsonl-take.test.ts` updated to the
     time-budget contract. Issue 0018 and REG-90020 records/index updated.
3. **Replay: city streets around a free roam drive in all four cities (`b15fc38`, ISSUE-0019, HIST-0050)**
   - `src/meta/scripts/game_tracks.py` exports `freeRoam: { track, joints }` for the four cities'
     `RoutesFreeRoam.bin` joint network; `game-tracks.ts` adds `RoadPoint`, `StreetNetwork`,
     `streetNetwork(track)` and cache; `street-piece.ts` cuts the city-street strips around the
     driven road (38 m reach, 14 m after a crossing, 110 m limit, 4.5 m level, 12 m median, gap
     filtering, straight lane ends); `track-centre.ts` computes strips per reference lap.
   - `road.ts` draws paler streets (`showStreets` default on, personal setting, replay checkbox
     `data-streets`, `streetsTick`, `looks()` theme key); `catmull-rom.ts` shared curve helper; replay
     wiring; history 0050 and issue 0019 records/index; manual chapter 08; new
     `analyzer-street-piece.test.ts`.
4. **Versions (`46ca19b`)**
   - analyzer, blackbox and live `5.9.0`; common and delta `5.4.0`; analyzer "what's new" text and
     Blackbox welcome message updated.
5. **Manual city-streets picture (`d36d8ac`)**
   - Manual chapter `08-screens.html` references the city streets picture; the side-car adds
     `a-streets.jpg` (new) and refreshes `e-delta-menu.jpg` as Git LFS pointers.

## Branch state and overlap with newer `experimental/main`

Base `c1eb763` is the current `experimental/main` head; no `experimental/main` commits outside the PR
at review start. The bundle branch contains no manual image commit; the two images from the bundle
side-car were committed on the PR branch as LFS pointers, never as raw blobs.

## Status

- Initial whole-PR overview written; branch `pr/blackbox-5.9.0` loaded with side-car LFS pictures.
- Reviewed through PR commit #1 `75eb6d5`: cherry-picked clean as `2104bae`; no code adaptation needed. Free roam delta gates now generated for all four cities (`ROAM_CITIES`: Bayview 4000 / 267 unchanged, Olympic City `ug1` 5002 / 99, Rockport 6001 / 374, Palmont 7001 / 320), `gatesOf(map, track)` matches city+track, Bayview gate keys stay unprefixed so saved times remain valid, new cities get `city:` keys accepted by `RoamStore.GATE_KEY`; texts/manual chapters 06/13 updated; tests cover all cities. Typecheck clean; `npm test` 460/461 (only temporary `history-index` gap until PR #3 `b15fc38` adds HIST-0050); `npm run build` ok. Commit `Review 1: record clean cherry-pick of free-roam delta in every city`.
- Reviewed through PR commit #2 `4d33e95`: cherry-picked clean as `7e0d2b3`; no code adaptation needed. Loading becomes cooperative (`CooperativeWork` 11 ms alone / 5 ms beside game; `LineReader`/`rowsExpected`/`finishInSlices`/`SLICE=64`; header-only race-sheet detect fixing REG-90020; column-group compressed reads; `jsonInSlices` + cooperative `RecordStore`; Stop/no-veil/last-route-first loading; async reparse), and replay caches still layers (`StillLayer` for whole-track ground, gap graph, small map), clips road bands to screen stretches, draws ribbons with corner circles, resets canvas state and batches pointer/zoom frames. ISSUE-0018 fixed, REG-90020 added, `analyzer-responsive.test.ts` added, `jsonl-take.test.ts` updated to time-budget pause contract. Typecheck clean; `npm test` 465/466 (only temporary `history-index` gap until PR #3 adds HIST-0050); `npm run build` ok. Commit `Review 2: record clean cherry-pick of analyzer loading and replay responsiveness`.
- Reviewed through PR commit #3 `b15fc38`: cherry-picked as `dcd3856`; only conflict was `context/history/INDEX.md`, resolved keeping PR's HIST-0050 row before our HIST-0051 row. No code adaptation needed. Replay free roam now draws the city's streets around the driven road in all four cities: `game_tracks.py` exports `freeRoam: { track, joints }` (4000/5002/6001/7001), `game-tracks.ts` exposes `RoadPoint`/`StreetNetwork`/`streetNetwork(track)`, new `street-piece.ts` cuts side streets from the joint network (`cutStreets` with grid, BFS reach, crossing/median/gap filtering, straight lane cut ends, widths), `track-centre.ts` builds driven places and caches streets per reference lap, `road.ts` draws paler streets (`showStreets` default on, replay `City streets` checkbox, `data-streets` listener, `streetBands` cache, `looks()` theme key), `draw.ts` includes streets in the `StillLayer` key. ISSUE-0019 fixed, HIST-0050 added, `analyzer-street-piece.test.ts` added, manual chapter 08 updated. **Game-source check (law #8):** `.local/game-sources/revived-web/runtime/walls.c` (road table `0x88A334`, `0x8C` header, point count `+0x34`, point stride `0x38`, height `+0x12` in 1/8 m; joints `0x883DB0` count `0x883DB4`, stride `0x20`, node indices `+4/+6`, road indices `+8/+A`) and `context/game-docs/map-data-export/README.md` (`0x34121` roads, `0x34122` joints, `RoutesFreeRoam.bin`/`Routes<key>F.bin` sources) match `game_tracks.py` (`ROADS 0x34121`, `JOINTS 0x34122`, `chunk(...)[4:]`, `ROAD_HEAD 0x8C`, `POINT 0x38`, `JOINT 0x20`); street cut constants (`38/14/110/4.5/22/12 m`) are visual display heuristics covered by synthetic tests, not game physics constants; no analyzer physical calculations changed. Typecheck clean; `npm test` 473/473 pass; `npm run build` ok at 5.8.0 pre-bump. Commit `Review 3: resolve history index conflict and record city streets in replay`.
- Reviewed through PR commit #4 `46ca19b`: cherry-picked clean as `daf7a0e`; no code adaptation needed. Versions move to analyzer/blackbox/live `5.9.0` and shared common/delta `5.4.0` (major stays `5`); analyzer `whats-new` text describes responsive loading/Stop, smooth replay, free roam streets and start rating; Blackbox welcome message updated to free roam delta in all four cities and faster analyzer. Typecheck clean; sequential `node --test --test-concurrency=1 .tmp/test/*.test.mjs` 473/473 pass (parallel `npm test` under load showed timing-flaky `delta-targets` failures; standalone `delta-targets` 10/10 pass); `npm run build` reports 5.9.0 for blackbox/live. Commit `Review 4: record clean cherry-pick of 5.9.0 version bump`.
- Reviewed through PR commit #5 `d36d8ac`: cherry-picked clean as `40641c0`; no code adaptation needed. Manual `08-screens.html` adds the `a-streets.jpg` city-streets figure. Side-car manual pictures added as non-PR Git LFS-pointer commit `92067d1 Manual: pictures for 5.9.0` (`a-streets.jpg` new, `e-delta-menu.jpg` refreshed). Typecheck clean; sequential tests 473/473 pass; build ok at 5.9.0; manual builds `BLACKBOX-5.9.0-feature-documentation.pdf` (72 pages; PDF library trailer warning only, PDF not committed). Commit `Review 5: record clean cherry-pick of manual city streets picture`.

## Finalization (2026-12-29)

All 5 PR commits reviewed on `experimental/main`; 5 numbered review commits plus two manual picture commits were applied. Final state:

- **Integrated:** #1 free roam delta in all four cities (`2104bae`), #2 analyzer loading/replay responsiveness (`7e0d2b3`, ISSUE-0018, REG-90020), #3 free roam city streets in replay (`dcd3856`, ISSUE-0019, HIST-0050), #4 versions 5.9.0/5.4.0 (`daf7a0e`), #5 manual city-streets picture (`40641c0`).
- **Non-PR changes checked and kept:** `92067d1 Manual: pictures for 5.9.0` adds `a-streets.jpg` and refreshes `e-delta-menu.jpg` as Git LFS pointers (never raw blobs); manual chapters 06/08/13 and issue/regression/history records from the PR are kept. The released PDF is a build artifact and not committed.
- **Whole-result refactoring pass:** new replay code is split into `street-piece.ts`, `game-tracks.ts`, `still-layer.ts`, cooperative loading helpers and typed records; explicit types throughout, no debug/TODO/`any` leftovers in production code; no further refactor needed.
- **Changes outside the PR / merge conflicts rechecked:** `git diff pr/blackbox-5.9.0 HEAD -- src resources context` shows only this review's `HIST-0051` record and `context/history/INDEX.md` row; all PR source and manual content matches the PR branch. Base `c1eb763` is still the current `experimental/main` base with no intervening commits; the only conflict resolution was `history/INDEX.md` in Review 3 (both HIST-0050 and HIST-0051 rows kept).
- **Final checks:** `npm run typecheck` clean; parallel `npm test` under full parallel load again showed 2 timing flakes in unchanged `delta-targets.test.ts` (same pre-existing timing sensitivity seen in Review 4; standalone tests pass), sequential `node --test --test-concurrency=1 .tmp/test/*.test.mjs` passes 473/473; `npm run build` ok with blackbox/live 5.9.0 across targets; `python src/user_manual/build.py` builds `BLACKBOX-5.9.0-feature-documentation.pdf` (72 pages, PDF library trailer warning only). Working tree clean after final commit.
- **Ready to merge:** `experimental/main` into `master` as a merge (never squash/rebase); open issues 0005, 0007, 0012, 0013, 0014 remain untouched.
