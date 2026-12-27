# ISSUE-0003 — Analyzer displays invented calculations and values not grounded in the game

- **Source:** developer
- **Status:** open (all items answered below; waiting for the developer's review)
- **Area:** analyzer / game verification / heuristics

## Complaint

Everything the analyzer invents that does not match or come from the game must be
tracked as an issue, not simply documented as a heuristic. The analyzer is built
specifically for the game: if it shows numbers or makes claims that the game does
not provide or support, that is a problem. The brake-temperature readout that
depends on the visual Hot Glowing Brakes option is an example: if the analyzer has
nothing to show for a Blackbox recording, that is a regression and the redundant
feature must be removed.

## Audit source

Read-only audit report:
[0025-subagent-reports/08-2026-12-24-pr-analyzer-game-audit.md](../history/0025-subagent-reports/08-2026-12-24-pr-analyzer-game-audit.md).
Earlier verification notes:
[0026-analyzer-v5-game-verification.md](../history/0026-analyzer-v5-game-verification.md).

## Open items (invented / not game-grounded)

- **Brake temperature / Hot Glowing Brakes — fixed**: `wheels.hotBrakes` is a visual
  game option; when off, the game zeroes `wheels.brakeTemp` and `wheels.brakeGlow`.
  Removed analyzer brake-temperature chart, hottest-brake columns, heat-map mode and
  brake-fade advice; replaced the chart/table metric with raw `wheels.brakeTorque`
  (`wheel_brake_torque_0..3`, already recorded in v3; no invented unit). See
  [0026-analyzer-v5-game-verification.md](../history/0026-analyzer-v5-game-verification.md).
- **Brake fade — removed**: thresholds and the use of `brake_temp_fl`/`accel_x`
  were analyzer heuristics, not a game formula; removed with the brake-temperature
  feature.
- **Brake-torque split interpretation**: `frontBrakeShare` treats game-reported
  `wheels.brakeTorque` as a front/rear brake-force share; the feed only reports
  service + handbrake torque. Lock-up advice thresholds are also heuristics.
- **Road geometry / ideal line**: generated road width/reach constants, Catmull-Rom
  smoothing, ideal-line minimum-curvature algorithm and constants have no game-source
  basis (the game gives only a centre line, no width/ideal line).
- **Dyno screen scales**: `0..10` typed-setup ranges are screenshot-derived; raw
  feed sliders are only normalized `-1..1`. `revLimit / 9` notch labels are an
  analyzer mapping, not a verified game scale.
- **Suspension compression**: “maximum recorded compression” and the 12% advice
  threshold are analyzer observations/policy; `wheels.ground` is contact, not road
  material, and the game does not give full suspension travel.
- **Setup advice**: directional table, thresholds and qualitative mappings are
  race heuristics except where the game’s tuning text confirms a direction; no
  invented game attribution is allowed.
- **Corner geometry / apex verdicts**: detection and apex constants (2 m step,
  reaches, 160/240 m limits, 0.7/0.45/0.35 thresholds, etc.) are analyzer policy.
- **Game-sector heuristics**: line-placement/consistency constants and fallback
  `outline.sectorShares * analyzer LEN` assumptions remain analyzer heuristics.
- **Race-sheet pairing / race story**: matching tolerances (400 ms, stamp windows,
  name normalization) and flicker/point sampling are analyzer policy, not game data.


## Feed reconciliation (snapshot 2026-12-21)

Checked against `context/game-docs/snapshots/2026-12-21/feeds.txt` (official feed contract):

- `wheels.hotBrakes`: Hot Glowing Brakes active; `false` zeroes `wheels.brakeGlow` (`0..1`) and `wheels.brakeTemp` (°C). There is no tyre-temperature field in the feed. `wheels.brakeTorque` is service + handbrake torque (`>= 0`), with no documented unit and no front/rear force-share formula.
- `wheels.surface`: the enum includes `ROAD`, `ROAD_WET`, `ROAD_DRIFT`, `ROAD_SMOKE_1..3`, `ROAD_BRIDGE`, plus non-road materials and `NONE`/`AIR`; already fixed in analyzer.
- `route`: coarse 2D centreline (`>= 25 m` spacing, up to 256 points), explicitly zero width/barriers and no ideal line; confirms geometry heuristics are inventions.
- `dyno.sliders`: normalized `-1..1`; no game 0..10 screen range or `revLimit / 9` notch scale.
- `curve.rpm`: 9 evenly spaced points; confirms the torque curve, not the invented notch labels.
- `sector.valid`: means the **lap** is clean; missing/invalid is not clean. Already fixed in analyzer.
- `wheels.susp`: compression in metres; no full-travel limit. `wheels.ground` is contact, not road material.
- `wheels.brakeTorque` maps to recorded v3 columns `wheel_brake_torque_0..3`; this is the real metric to use for the replacement of the brake-temperature analyzer output (raw reported service + handbrake torque, no invented unit, force share, fade or temperature semantics).
- Feed has no tyre-temperature field at all; only `brakeTemp` exists, and it is zeroed with `wheels.hotBrakes` off. The analyzer replacement therefore reads only `wheel_brake_torque_0..3` and never `brake_temp_*`.

## Already resolved by earlier review fixes

- Missing `sector_valid` is no longer treated as clean; per-lap clean validation
  requires all crossings to be clean.
- Surface enum handling now recognises road variants and treats `NONE`/`AIR`
  correctly; off-road time/display use the shared enum.
- Glowing-brake metric `Brakes glowing (s)` removed.
- Slider identity compares full precision; `sliderSet` prints all 8 hash digits.
- HP conversion unified around `745.7 W/hp`; final-drive change detection compares
  raw ratios.
- Suspension wording changed to “maximum recorded compression”; unsupported game
  attribution about raising the car off road removed.

## Desired outcome

For every open item: either verify it against the game/feed/lifted sources and
record the source, or remove/hide the analyzer output so no invented number or
claim is shown as game data.

## Answers after public-source check (24 December 2026)

- **Brake torque — corrected**: at a full pedal the four wheels always add up to 4.000 and
  never change during a recording, so it is the tune's brake balance and not a force that was
  measured. The per-wheel chart and the "peak brake torque" column (which rounded to "1 / 1" on
  every lap) are gone; one value stays, "Brake balance 31% / 69%". Its unit is still unknown:
  the field is newer than the public source. Lock-up advice stays, marked as race practice.
- **Road geometry / ideal line — corrected**: 12.4% of wheel samples on ROAD lay outside the
  assumed 8 m half width (up to 21 m), and sidewalks begin from about 5 m. The road is now drawn
  solid where recorded cars had their wheels on the road and faint where the width is assumed.
  The ideal line stays between the outermost driven places; it stays opt-in and says it is
  generated.
- **Dyno screen scales — corrected**: the engine chart now has a line per 1,000 rpm, as the
  game's ECU and turbo graph has (`runtime/tunegraph.c`), instead of `revLimit / 9`. The `0..10`
  places are used for values the driver typed from the game's own screen only.
- **Suspension compression — advice removed**: `wheels.susp` stops at the same value on every
  lap of a car (for example 0.100 / 0.110 m) and race recordings sit there 30 to 90% of the
  time, so it says nothing about the tune.
- **Setup advice — corrected**: nothing is marked "Strong" any more, and the text credits the
  game only with what its own Dyno tips say (`language_english.txt`). Only the shocks tip
  mentions under- and oversteer; the rest is named as race-car setup practice.
- **Corner geometry / apex verdicts, sector placement, race-sheet pairing — kept**: worked out
  from recorded game data. The help and the manual say that these are the analyzer's own
  reading and that the game names no corners or apexes.

Measurements and sources for all of these are in
[0026-analyzer-v5-game-verification.md](../history/0026-analyzer-v5-game-verification.md).

## Needs the lifted game code

The public sources cannot settle these; each decides whether something may be shown again:

- what `wheels.brakeTorque` is computed from, and its unit;
- how a Dyno slider's stored byte (100 = untouched) becomes the number on the in-game Dyno;
- whether the road nodes carry a lane or road width.

## Conclusions appended after review (24 December 2026)

- **Brake torque — corrected**: at a full pedal the four wheels always add up to 4.000 and
  never change during a recording, so it is the tune's brake balance and not a force that was
  measured. The per-wheel chart and the "peak brake torque" column (which rounded to "1 / 1" on
  every lap) are gone; one value stays, "Brake balance 31% / 69%". Its unit is still unknown:
  the field is newer than the public source. Lock-up advice stays, marked as race practice.
- **Road geometry / ideal line — replaced by the game's own**: the road's width now comes from the
  game's track files (left and right of every road point), and so do the race's barriers (a tick,
  off by default). The assumed 8 m remains only for a track that is not in the files, drawn faint.
  The ideal line stays inside the road's edges, is opt-in and says it is generated. See
  [0016-track-outline-findings.md](../history/0016-track-outline-findings.md).
- **Dyno screen scales — corrected**: the engine chart now has a line per 1,000 rpm, as the
  game's ECU and turbo graph has (`runtime/tunegraph.c`), instead of `revLimit / 9`. Every
  slider is shown with the number of the game's own screen.
- **Suspension compression — advice removed**: `wheels.susp` stops at the same value on every
  lap of a car (for example 0.100 / 0.110 m) and race recordings sit there 30 to 90% of the
  time, so it says nothing about the tune.
- **Setup advice — corrected**: nothing is marked "Strong" any more, and the text credits the
  game only with what its own Dyno tips say (`language_english.txt`). Only the shocks tip
  mentions under- and oversteer; the rest is named as race-car setup practice.
- **Corner geometry / apex verdicts, sector placement, race-sheet pairing — kept**: worked out
  from recorded game data. The help and the manual say that these are the analyzer's own
  reading and that the game names no corners or apexes.

Measurements and sources for all of these are in
[0026-analyzer-v5-game-verification.md](../history/0026-analyzer-v5-game-verification.md).

## Answered from the game's code (24 December 2026)

- `wheels.brakeTorque` is pedal × 2 × (1 - bias) at the front and × 2 × bias at the rear, a share without
  a unit; the handbrake adds to the rear wheels.
- A slider's byte becomes the Dyno's number through the car's own default, span, least and most:
  [0015-dyno-slider-findings.md](../history/0015-dyno-slider-findings.md). The card and the advice show it.
- The road points carry the road's width: [0016-track-outline-findings.md](../history/0016-track-outline-findings.md).
