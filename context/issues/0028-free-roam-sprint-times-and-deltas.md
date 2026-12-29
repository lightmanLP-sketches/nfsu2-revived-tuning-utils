# ISSUE-0028 — Delta and run times for free-roam sprints (canyons first)

- **Source:** developer
- **Kind:** task
- **Status:** fixed
- **Area:** delta times / free roam / sprints / canyon / laps

## Complaint

> deltas+lap(not lap) times for sprints, first on canyons, then lets see. consider uphills/downhills
>
> I mean on free-roam sprints. canyon just simplest to do

## Context

Free roam currently times only fixed-gate stretches in the cities: `RoamTracker`/`RoamStore` keep per-car, per-stretch best/newest drives, and the big delta is a running sum since the run started. `gatesOf` (`src/delta/roam/RoamGates.ts`) has gates only for the four city street networks; canyon and other single-road free-roam tracks have none (`context/history/0046-free-roam-delta.md` says race tracks, canyons and drift tracks driven in free roam have no gates, and the delta stays away there).

Canyons are the simplest free-roam sprint: a point-to-point run, not a loop, so its full time is a "lap (not lap)" — a complete run stored and compared like a lap/time record even though there is no lap counter. The game feed exposes canyon/sprint session data (`context/game-docs/snapshots/2026-12-21/feeds.txt`, `widgets.txt`): `map: 'canyon'`, tracks `7004–7013`, `mode.canyon.on/name/role/progress` (`progress 0..1`, `gapM: 0` for Sprint), `race.kind: 'sprint'`, `race.length`, `race.routeKey`, `race.reverse`, `race.progress`, `state.finished`, and finish/lap timing fields. The analyzer already treats point-to-point recordings as sprint runs (`routes.ts` `sprintFinish`/`sprintSeg`), and the repo has canyon uphill/downhill recordings in `dataset/junction/` (e.g. `...deadfall-junction-uphill.csv`, `...downhill.csv`) for reference.

## Desired outcome

Add delta times and complete-run ("lap, not lap") times for free-roam sprints, starting with canyons as the first case, then deciding how far to extend them to other free-roam sprint roads.

Decisions to settle: how a sprint run starts and finishes in free roam (game mode progress/start-finish events, fixed course anchors, or manual/gate anchors); how full-run records are stored/listed alongside lap and free-roam stretch records; how live delta works on a single road without city gates (position-aligned reference drive or fixed checkpoints/sector splits); how resets, jumps/tows, wrong-way, stopping or leaving the course invalidate a run; how traffic/rolling vs standing starts affect comparability. Treat **uphill and downhill separately** — different direction/route key, reference drives and best/newest times — and verify direction detection works both via game route/reverse data and measured position along the road. Keep existing city free-roam stretch timing and race lap deltas working.

## Conclusion (2026-12-29)

All ten canyons (7004 to 7013) are timed from end to end in free roam (HIST-0058).

- **Start and finish** are two fixed lines, 140 m from the ends of the road. The run counts from moving off when the car stood before the line, and from the
  line when it came to it at speed: a standing and a rolling best, as races have.
- **Uphill and downhill** are courses of their own, told apart by the heights of the two lines, not by a name.
- **Kept and raced as laps are**, so the live delta, ideal run, picking, backup and the braking point work without anything of their own.
- **The game's reset** does not end a run but marks it not clean: kept, never a best, as in a race. A jump, a tow, another car or going back to the start
  ends it. Stopping does not; the clock goes on. Traffic is not looked at.

Checked with the 28 recordings in dataset/junction: one time for each, the right way, the ones with a reset marked, and the one that its driver wrote down
(2m16s840ms) within 0.05 s.

Other free roam sprints: a road with two ends needs only its two lines (`sprint_lines.py`). None but the canyons is such a road today.
