# ISSUE-0013 — Profile race starts: measure how good a launch is

- **Source:** developer
- **Kind:** task
- **Status:** open
- **Area:** analyzer / race starts / launch profiling / hydraulics / wheelies / multiplayer rules

## Complaint

> start profiling. something in analyzer that would give us idea of how good we start. need to analyze with game files, also we have some context in repo, also https://www.speedrun.com/nfsu2/guides/5wjqq for wheelies (hydraulics starts). Claude said that wheelies clean starts records required for task, which is understandable. also race rules for multiplayer might change things, etc.

## Context

- The analyzer already finds race starts and performance tests; their relationship is tracked in ISSUE-0008. This task asks for start/launch profiling that tells the driver how good a start actually was, not only raw 0–100/0–60-style measurements.
- Research context already in the repository: `context/history/0014-hydraulics-launch.md` (hydraulic launch/wheelie research) and the analyzer game verification notes; verify behavior against game files where possible.
- Wheelie/hydraulics starts are part of the launch analysis: the speedrun guide https://www.speedrun.com/nfsu2/guides/5wjqq describes hydraulic launch timing and the nitrous/burnout bonus. As Claude noted, clean-start recordings with wheelies are required for this task so the signatures can be verified against real telemetry.
- Multiplayer race rules may change start behavior/rules or what counts as a valid/good start; account for them or state the scope/limitations explicitly.

## Desired outcome

Define the start-quality profile (what is measured/observed, how it is labelled, what cannot be measured from the feed), verify it against game files and clean hydraulics/wheelie start recordings where available, and implement/prototype the analyzer view once inputs, rules and multiplayer considerations are clear.

## Documentation notes (appended 2026-12-27)

- `context/history/0014-hydraulics-launch.md` (hydraulic launch/wheelie research):
  - Speedrun guides: `5wjqq` wheelies for race-start hydraulic launch (hydraulics level 1-3; raise rear with pressurize + brake/reverse, release and gas/nitrous timing; Corolla 5-speed bounce/nitrous/shift pattern; claimed burnout wheelie bonus roughly +300..+500 up to +500..+1000, but the game often fails to count the wheelie so no nitrous; FPS/grip/gearing variance; hard-mode variant). `ktyf0` is loading-screen input buffering for instant free-roam wheelies, separate from start logic.
  - Game-code findings: hydraulics are allowed in drag/free roam and blocked in drift/Street X (drift/Street X flags checked, no drag block); `hydraulics.state` is `none`/`locked`/`ready` with readiness threshold 10 mph; press is accepted below about 30 mph; action starts 0.22 s after the press only if <=10 mph and allowed; per-car controller/wheel selection/hydraulic input events; no direct engine torque/power/mass/grip multiplier - effect is through chassis/suspension geometry, wheel contact and load transfer; Racebreaker awards nitrous for counted burnout/hydraulic style actions (`STYLE_BURNOUT`, `STYLE_HYDRAULIC_BOUNCE`/`EXTEND`); exact style-event award mapping is not decoded.
  - Telemetry: feed fields include `hydraulics.state`, `hydraulics.mode`, `speed`, `pitch` (radians, positive nose down; nose-up wheelie negative), `roll`, `airborne`, `wheels.spin/slipLong/slipLat/susp/surface/ground`, `events.landings/landingSpeed/landingAir`, `nitrous`, `nitrousOn`, `events.nitrousStarts`; `hydraulics` is in the recorder whitelist but not yet mapped in analyzer `feed-columns.ts`; not measurable: internal controller mode/wheel selection, the 0.22 s timer, exact style event/points, FPS, grip/slider setup.
  - Proposed Launch analysis/section: start window from standstill launch (or race clock), badges for hydraulic mode/wheelie/rear wheelspin/burnout/nitrous refill, numerics to launch speed/wheelspin loss/peak pitch/nitrous delta, wording as observations not a guaranteed boost; required real takes: normal start, hydraulic start with counted bonus, hydraulic start where bonus fails, non-drag race to verify `locked`; synthetic CSV optional-column tests while keeping site-export compatibility unchanged.
- `context/history/0007-blackbox-4.2-analyzer-merge.md`: lists "Hydraulic boost at start (launch)" follow-up; analyzer mapping of `hydraulics.state`/`mode` and Launch analysis remain unimplemented; verify on real takes first.
- Existing race-start documentation:
  - `context/history/0040-blackbox-5.4.1-pr-review.md` (PR commit #10 `c5e6a8e`): race-start analysis derives from `race_time_s`, `speed_mps`, `wheel_slip_long_0..3`, `events_impacts`, `events_impact_dv`, `events_resets`, `throttle`, `gear`, `nitrous_on`; `SPINNING_MPS = 1.5` matches existing wheelspin threshold; reads raw runs so Common/Full start selection does not affect it; overlap with Performance tests is tracked in `ISSUE-0008`.
  - `resources/user_manual/chapters/08-screens.html`: Start (experimental) measures time to 50 m, 100 m, 100 km/h (60 mph), speed at 100 m, throttle-down moment, revs at go, wheelspin, shifts up, nitrous-in, speed chart for the first six seconds, and marks hits; other Driving & car sections cover technique, tires/brakes and events.
  - `context/history/0013-analyzer-game-verification.md`: performance definitions `P-01` (threshold crossings interpolated, 400 m by accumulated distance, 0-start 0.5 m/s), `P-03` braking test, `P-04` slope thresholds, `P-05/P-06` gearing/shift estimates; route standing-start heuristic `R-05` (first segment, !partialStart, within 80 m line, speed <3 m/s; moving 0.5-1.5 m/s edge still standing) and `R-06` official lap-time replacement; most are analyzer policy/heuristics, not game formulas.
  - `context/history/0026-analyzer-v5-game-verification.md`: wheelspin/lock-up analyzer threshold 1.5 m/s was kept although the game tire slides from 0.5 m/s; tire curve/grip-circle and slip thresholds are recorded.
  - `context/formats/site-telemetry-recorder-jsonl-v9.md` and `context/formats/v4-blackbox.md`: v9 race fields include standing start, lap validity, aborted, route key, laps/racers/length, last lap, big race, gaps and input analog fields; v4 records `race.standingStart`, `race.lapValid`, `race.aborted`, `race.routeKey`; `DeltaTracker.startsRolling` reads live standing start.
  - Multiplayer/online context: `context/history/0040-blackbox-5.4.1-pr-review.md` notes the site online balance cap (2026-11-11 `102c8d92`: ECU/turbo cap only in races with other players; offline as original) can change recorded curves; analyzer also documents online races/race sheets and gaps to cars ahead/behind.
- Gap: no start-quality profile beyond existing experimental race-start metrics; wheelie/hydraulics signatures are not yet detected/mapped; clean wheelie-start recordings and multiplayer behavior rules need collection/verification before implementation.

## Conclusion (2026-12-28): a rating that claims nothing it cannot know

- **Measured against**: the best start with the same car and tune (`src/analyzer/analysis/start-rating.ts`). The best
  possible start is not known: it depends on grip and the clutch as the game works them out, which the feed does
  not carry, so there is no "ideal" and no mark out of thin air. Two starts to 100 m without a hit are needed.
- **Rating**: the best start's time to 100 m as a share of this one's.
- **Where it was lost**: four parts that add up to the time (until it rolls, to 10 m, 10 to 50 m, 50 to 100 m).
- **Seen**: throttle after the go, time off the throttle, wheelspin, both front wheels in the air with a rear wheel
  down, `hydraulics.mode` during the countdown and up to 100 m, nitrous filled up after the go. Observations only;
  nothing says that a wheelie made a start faster.
- **Race rules**: hydraulics are blocked in drift and Street X, which shows as "not used". Online races cap the ECU
  and turbo, but starts are compared within one recorded tune, so a capped car is another tune where the recording
  has the changed curve.

Still open: clean starts with hydraulics, one with the bonus counted and one without. Until then the hydraulics
part is tested with made-up data only. Real starts at hand: two (240SX on Bellavista, one on Bayview).
