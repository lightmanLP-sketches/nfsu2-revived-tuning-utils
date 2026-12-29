# ISSUE-0018 — Analyzer still blocks the UI while loading, and replay now lags

- **Kind:** issue
- **Source:** user
- **Status:** fixed
- **Area:** analyzer / UI responsiveness / loading / replay

## Complaint

User report (2026-12-29), after BLACKBOX 5.7.0 review merge:

> мы тут когда то недавно решали ишью, что анализатор не должен лагать в юи и лагать
> сама игра. дак вот, стало только хуже. мы все еще не имеем управления пока анализатор
> грузится, дак теперь еще и реплей лагает.

So two related regressions remain or got worse:

1. While the analyzer is loading (opening a take / loading saved recordings), the user
   still has no working control over the UI; the page behaves as blocked.
2. Replay playback now lags (wheel/tab responsiveness and frame pacing feel worse). This
   is new compared with the earlier responsiveness work.

## Context

The first complaint behind this work (pi session 2026-12-27/28, «UI»):

> в профайл билде (и возможно в обычном) какие то беды с view. нажимаю, профисаю с
> зеленой кнопкой, начинает грузиться окно, в фоне управление лагает.

> и я до самой страницы дозагрузиться не могу

> о, дозагрузился наконец то. на коротенькой записи. при этом курсор хотя бы работает

> так, ну и остальное. не должно все лагать еще до того, как окно анализатора
> показалось. не должно окно анализатора мешать управлять машинкой. мы скорее окно
> протротлим, чем будем висеть.

> тормозить самому окну то зачем? пусть анализ тормозит

> ну, не совсем наоборот. и игра, и юи

The intended rule is therefore: **both the game/car control and the analyzer UI stay
responsive; only the analysis computation is throttled/sliced.** The analyzer window must
appear and respond before heavy work, must not block the user until a heavy result is ready,
and must not make the game page or driving input lag. Earlier fixes addressed parts of it:

- **ISSUE-0004** (fixed): saving telemetry as ZIP/JSONL froze the game on the main
  thread; cooperative async writers, `requestAnimationFrame` yields and a shown Save
  failure were added, guarded by an async-write test and a Playwright Firefox check.
- **HIST-0043** (decision record): View must not serialize a take to CSV just to read
  it back; keep a zero-copy canonical view; show the light analyzer shell before heavy
  work; throttle analysis in small slices with event-loop yields; keep game input and
  analyzer UI live; add profiling around `view.open`, `view.mount`, `view.prepare`,
  `view.buildRun` and `view.render`. Implementation added
  `buildRecorderTelemetryViewAsync`, `makeRunFromTakeInSlices`, cooperative CSV save
  and deferred mounting/loading after paint. The intended invariant is explicitly:
  **analysis may take longer, but neither the game nor the analyzer UI may freeze.**
- **PR 5.7.0 integration** then added analyzer lost-ground detection and course-based
  map matching (`src/analyzer/analysis/lost-ground.ts`, `parse.ts`
  `buildRun`/`r.offTrack`, `replay/track-centre.ts` `mapByRoads`, replay/road/draw
  filters), plus analyzer race-start/Dyno work. The user reports this made things
  worse: loading still does not give control, and replay now lags as well.

## Update (2026-12-29, after UI/search fix)

User confirms the analyzer button/opening path is fixed and the frame appears, but the
core problem remains:

> вот кнопка исправилась, рамка открылась, а сам анализатор все еще заставляет игру
> иметь неотзывчивое управление пока загружает сам анализ. ну и юи анализатора
> (реплей непосредственно) подлагивает. нужно заняться оптимизацией анализатора и
> закрытием проблем с управлением.

So the remaining scope is:

1. Analyzer analysis loading (take preparation + `Run` construction + library
   refresh/render) still blocks the game page and driving input; the game must keep
   responsive control while the analyzer computes in slices.
2. The analyzer UI itself still lags, specifically replay playback/rendering.
3. Next step: profile and optimize both paths (cooperative slicing for loading/refresh/
   render; per-frame replay cost), add guards, verify in the built userscript with the
   game page.

## Current observations (to verify with profiling)

### Loading / no control

- `src/analyzer/ui/start.ts` loads every saved recording sequentially with
  `makeRun(rec, breathe)`, then calls `refresh()` and `render()` synchronously.
- `src/analyzer/ui/loading.ts` shows the blocking veil (`job(..., { block: true })`)
  and calls `painted()` before each file, but parsing can still hand off into heavy
  synchronous work inside `buildRun`: `blankNumericToNull`/`fillOlderTakes`
  (partly sliced in the live-take path only), `takeCarInfos`, `applyCalibration`,
  `inputRanges`, `lostGround` (previously absent), cumulative distance and the rest of
  Run construction.
- `makeRunInSlices` yields during CSV reading, but after the final slice `buildRun`
  itself is one synchronous block. `makeRunFromTakeInSlices` only slices
  `blankNumericToNullInSlices`, then builds the Run in one call.
- `breathe` is a `setTimeout(..., 0)`; if a single sliced step, `refresh()` or
  `render()` exceeds a frame budget, controls and the game judge remain starved even
  though there are awaits between larger steps.
- The busy veil blocks pointer control while loading; there is no reliable responsive
  cancel/stop point during the synchronous Run/refresh/render segments.

### Replay lag

- `ReplayController.tick` calls `replayFrame()` every animation frame; each frame
  redraws the full replay graph (`graphics.drawRace`), recomputes moments/timeline
  state and redraws the HUD/gap graph.
- New per-sample `offTrack` arrays and lost-ground filters were added in `draw.ts`,
  `replay/draw.ts`, `replay/road.ts`, `replay/driven-road.ts` and
  `replay/track-centre.ts`; the course-based `mapByRoads` fallback can run when old
  recordings have no track names. It is cached by `TrackCentre` per reference lap,
  but confirmation is needed that it is not recomputed during playback.
- Need profiles of `view.render`, `view.buildRun`, replay frame time, and main-thread
  long tasks on a real multi-lap take and on the saved-library startup path.

## Desired outcome

- Loading and opening a take must keep the analyzer UI responsive (visible controls,
  scrolling, tab switching, cancel/close), while heavy Run construction, library
  refresh and rendering are cooperatively sliced and yielded to the event loop.
- Replay playback must keep a usable frame rate on the same takes; remove or throttle
  any per-frame expensive work introduced by the 5.7.0 analyzer changes.
- Add regression guards/profiling checks for both loading responsiveness and replay
  frame cost.

## Analysis (2026-12-29, static code review, no profiler runs yet)

Subtask map for the optimization work. Measurements come first; the rest are static
findings to confirm against profiles.

### 0. Baseline profiling

- **0.1 Measure load and replay.** `__PROFILE__` currently times only `view.render`
  (`app/index.ts`) and `view.buildRun` (`parse.ts`). Add marks for `view.open`,
  `view.mount`, `view.prepare`, `refresh`/`rebuild`, screen build (`V[tab]()`) and a
  per-frame replay breakdown (`drawRace`, `gapGraph`, HUD, DOM). Run on a real
  multi-lap take and the saved-library startup path with Python Playwright + Firefox:
  long tasks, frame time, time to first interactive. Record the baseline in
  `context/history`.

### 1. Initial load (time and load on the game/UI)

- **1.1 Slice `buildRun`.** Only CSV reading (`readColumnsInSlices`) and
  `blankNumericToNullInSlices` (live-take) are sliced. Everything else in `buildRun`
  is one synchronous block: `applyCalibration`, `inputRanges`, `takeCarInfos`,
  `takeTrackOutline`, `lostGround` (`passedBefore` can be O(n x 20 s of samples) per
  reset), and the cumulative distance loop. Turn Run construction into a pipeline of
  named stages with time-budgeted yields, shared by the CSV and live-take paths.
- **1.2 Replace `breathe` (`setTimeout(0)`) with a cooperative budget.**
  `ui/busy.ts`: it yields one macrotask, and `SLICE = 4096` rows can exceed a frame.
  Use time slices (~8-12 ms) and yield through rAF/MessageChannel so the game page and
  UI get frames.
- **1.3 Remove the blocking veil from the slow path.** `loading.ts` calls
  `job(..., { block: true })` for the whole import and `painted()` before each file:
  pointer is blocked and there is no cancel. Keep `block` for instant jobs only; make
  loading non-blocking with a working Stop and usable tabs/scroll.
- **1.4 Startup library (`ui/start.ts`).** Sequentially `makeRun(rec)` for every saved
  recording, then synchronous `refresh()` and `render()`. Show the shell first, load
  recordings progressively, draw the first available route before the rest, and check
  `torn()` every step.
- **1.5 Expensive `refresh`/`rebuild`.** `loading.ts` can call `refresh(true)` twice in
  one import; each run does `screens.forget()`, clears `cornerCache` and calls
  `rebuild()` over all routes (`routeSegs`, `chooseRef`, `syncStarts`). Coalesce
  refreshes, cache `routeSegs` per group and add incrementally.
- **1.6 Screen build.** `V[tab]()` (overview, corners, tables, maps) builds the whole
  tab synchronously inside `render()`. Render the shell first, defer heavy sections,
  cache derived data (per-segment stats are recomputed in tables and aggregates).
- **1.7 Hidden CSV round-trip for ZIP takes.** `loading.ts` on a `.zip` take calls
  `telemetryRecorderCsvAdapter.write(takeFromZip, 'csv')` synchronously for the whole
  take and parses it right back. Read the `TelemetryTake` directly, as the live-take
  path already does.
- **1.8 Parser.** `openReader` splits the whole text with `text.split('\n')` up front
  (peak memory and one synchronous pass); `value()` allocates substrings per kept cell.
  Verify on the profile; iterate lines lazily and cut allocations.

### 2. Replay playback load

- **2.1 `fit()` recreates the canvas every frame.** `draw.ts` assigns `cv.width`/`cv.height`
  on every `replayFrame()` and `gapGraph()`, reallocating the backing store and resetting
  the context 60 times per second. Resize only when `clientWidth`/DPR changes.
- **2.2 Static geometry recomputed in `drawRace`.** `replay/draw.ts` calls
  `road.linePoints(lead, 0, len(), 3)` every frame (`o.pts` is never passed); `bandOnScreen`
  remaps and catmullRom-expands the whole band; `fillBand` builds a path of thousands of
  arcs. In whole-track camera the geometry does not change between frames: cache the
  static layer (offscreen canvas/Path2D) until zoom/pan/route changes; in follow/chase
  cache the band source points instead of rebuilding them.
- **2.3 Per-frame `offRoadMoment` and trails.** `offRoadLabels` calls `offRoadMoment`
  per car, scanning samples backwards with allocations (`wheelsOff` via `map/filter`,
  `mostCommon`); `drawTrail`/`drawEffects` rebuild point arrays and binary-search
  `nosIndex` each frame. Precompute/cache off-road spans and trail indices per lap.
- **2.4 Duplicate frame-state calculations.** `ReplayController.tick` and `replayFrame`
  call `span(list)`, `clipOff(list)` (allocates an object via `Object.fromEntries`) and
  `momentNow`/`momentTimes` (binary searches) several times per frame. Build one
  per-frame context.
- **2.5 `gapGraph` every frame.** Full `diffChannel` + `drawLines` recompute plus a new
  `onclick` closure each frame. Cache the static graph per selection and draw only
  markers on top.
- **2.6 Per-frame DOM churn.** `hud.innerHTML = ...` (when cards are on),
  `ticks.querySelectorAll(...).forEach`, writing `scrub.max` every frame. Update only
  what changed; set `max` on selection change.
- **2.7 Input coalescing.** `onpointermove`/`onwheel` call `replayFrame()` synchronously
  per event; coalesce through rAF.

### 3. Related

- **3.1 Library memory:** `Run.text` keeps the source CSV text beside the SoA columns;
  check whether it is still needed after load (duplicate detection/saving) and can be lazy.
- **3.2 Video export and screenshots** share `drawRace`, so 2.2/2.3 speed them up too.
- **3.3 Regression guards:** a test that `buildRun` stages pause cooperatively, a replay
  frame-cost benchmark/threshold, and a `context/regressions/` record.

## Implementation progress (2026-12-29)

Safe, behaviour-preserving optimizations from the analysis above, applied in slices:

### Loading path

- **Run construction sliced (`parse.ts`, `feed-columns.ts`, `analysis/lost-ground.ts`).**
  `makeRunInSlices` and `makeRunFromTakeInSlices` now share `buildRunInSlices`: the
  analyzer column passes (`blankNumericToNullInSlices`, `fillOlderTakesInSlices`,
  `applyCalibrationInSlices`), lost-ground detection and the cumulative-distance loop all
  yield between chunks. `lostGround` keeps its synchronous API and drains the same
  generator that `lostGroundInSlices` awaits, so the two paths cannot drift apart.
  `buildRun` stays the single synchronous builder; the sliced path passes precomputed
  ranges, off-track marks and distances through its options.

### Replay path

- **Canvas resize per frame (`draw.ts` `fit`).** `cv.width`/`cv.height` were assigned on
  every `replayFrame()` and `gapGraph()` call, reallocating the backing store and resetting
  the context each frame. The backing store is now sized only when the pixel size actually
  changes; the transform is reset and the canvas cleared explicitly, preserving the old
  blank-canvas contract for every chart and replay caller.
- **No per-frame geometry/string cache keys (`replay/road.ts`).** `linePoints` is cached
  (bounded list, identity/field comparison) so the whole-track line is not rebuild from
  `at`/`spreadAt` every frame. `roadBand` and `TrackCentre` caches no longer build composite
  string keys by concatenation; entries compare the objects and numbers directly. This
  avoids per-frame string allocation/hashing and separator collisions (compare the
  composite-key guidance in the Map/composite-key references: string keys allocate and
  compare by value, object keys compare by identity).
- **`drawRace` line copy removed (`replay/draw.ts`).** The road line points are used
  read-only; the per-frame `.map` clone of the cached array is gone.
- **One frame context (`app/replay.ts`, `replay.ts`).** `tick` and `replayFrame` compute
  `clipOff` once per frame and share it with `span`, `cameraOpts`, `momentNow` and the
  scrub maximum; `hud.innerHTML` and `scrub.max` are only written when they change.
- **Off-road label scans allocate less (`replay/off-road.ts`).** Wheel-off checks fill a
  reused scratch list and count without `map/filter` arrays per sample; `mostCommon` counts
  without filtering per element. Behaviour and result are unchanged.

Still open: profiling baseline (0.1), progressive startup rendering (1.4-1.6), unbounded
veil/cancel UX (1.3), ZIP CSV round-trip (1.7), parser line storage (1.8), static replay
layer caching (2.2), gap-graph caching (2.5) and DOM/input coalescing (2.6-2.7).

Verification after the first implementation pass: `npm run typecheck` passes and `npm test`
passes (458/458). Slicing yields only when a chunk is actually crossed, so tiny takes still
record zero pauses (existing slice contract in `jsonl-take.test.ts`). The shared
`lostGroundInSlices` takes the same `{ c, n }` course shape as the synchronous
`lostGround`, keeping one algorithm for both paths.

## Measured and finished (2026-12-29)

Baseline first (0.1): the built analyzer in Chromium, processor slowed down 4 times, canvas drawn by the processor (the
worst case), two recordings of 32 and 55 MB of CSV.

| | before (c1eb763b) | after |
|---|---|---|
| both recordings loaded | 20.1 s | 9.0 s |
| time in blocks over 50 ms while loading | 17.1 s | 3.0 s |
| longest block while reading | 6.2 s | 0.4 s |
| replay, whole track | 12 frames/s | 50 |
| replay, Follow | 8.5 frames/s | 51 |
| replay, Chase | 10 frames/s | 58 |

(Divide the blocks by 4 for an ordinary machine: reading stays at or under 0.1 s.)

**Loading.** The largest block was none of the suspects: the check for race sheets read the whole file (REG-90020).
Also done from the list: 1.2 (time slices by the clock, a smaller share next to the game), 1.3 (no veil while files are
read: tabs, scrolling and settings work, more files can be dropped, and Stop ends it after the file under way), 1.4 (the
route last looked at is read and shown first), 1.7 (a compressed take goes in directly; its text is written in
slices, only for saving), 1.8 (lines are walked, columns get their room at once), and a change of the pedal settings
no longer reads all recordings in one block.

**Replay.** The cost was painting, not calculating: a circle at every 5 pixels of road, three times per frame. The
whole-track camera's ground is painted once and copied (2.2, `display/still-layer.ts`), so are the curves of the gap
graph (2.5) and the small map; the moving cameras paint only the road on the screen; and a road is filled as ribbons
along its edges, with circles only in bends too tight for them. Mouse moves and wheel steps are drawn once per
frame (2.7), the timeline's buttons are touched only when another moment lights up (2.6). `fit()` resets the whole
state of a canvas again, which a plain clear does not. The pictures are the same as before: 18 frames compared
pixel by pixel, no difference beyond edge smoothing.

**Left as it is, on purpose:** the first drawing of a screen after loading is one block (1.1 s slowed down, about
0.27 s on an ordinary machine), once per load (1.6); laps and routes are worked out in one block of 0.06 s (1.5);
the text of a recording stays in memory (3.1), as exports, backups and the check for duplicates need it.

Guards (3.3): `src/meta/tests/analyzer-responsive.test.ts`.

## On the game's page (2026-12-29)

Measured where it matters this time: the userscript in Violentmonkey, a race under way, keys pressed all the time, a graphics card kept busy,
View pressed on a recording of 6,000 rows. (In the extension the analyzer has a process of its own: the latest key came after 5 ms.)

| | 5.9.0 | now |
|---|---|---|
| latest key after View | 234 ms | 80 ms |
| the same with the processor slowed down 4 times | 1,293 ms | 185 ms |
| longest block | 322 ms | 90 ms |

The block was the first drawing. Most of it was not drawing: the roads of the game's map, the barriers beside the lap and the
road's width, all worked out when the map asked for them. `prepareFirstScreen` asks earlier, a part at a time (the roads one by one, the
width in steps), and the map is drawn in a frame of its own next to the game. Setting up the window takes two frames
instead of one. What is left is one layout of the whole page by the browser.

18 pictures (charts, corners, replay cameras) are the same as before, pixel by pixel.
