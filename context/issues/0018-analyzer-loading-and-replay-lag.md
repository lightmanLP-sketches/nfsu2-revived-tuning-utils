# ISSUE-0018 — Analyzer still blocks the UI while loading, and replay now lags

- **Kind:** issue
- **Source:** user
- **Status:** open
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
