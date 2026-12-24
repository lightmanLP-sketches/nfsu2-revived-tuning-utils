# ISSUE-0003 — Analyzer displays invented calculations and values not grounded in the game

- **Source:** developer
- **Status:** open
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
[subagent-reports/08-2026-12-24-pr-analyzer-game-audit.md](../history/subagent-reports/08-2026-12-24-pr-analyzer-game-audit.md).
Earlier verification notes:
[analyzer-v5-game-verification.md](../history/analyzer-v5-game-verification.md).

## Open items (invented / not game-grounded)

- **Brake temperature / Hot Glowing Brakes — fixed**: `wheels.hotBrakes` is a visual
  game option; when off, the game zeroes `wheels.brakeTemp` and `wheels.brakeGlow`.
  Removed analyzer brake-temperature chart, hottest-brake columns, heat-map mode and
  brake-fade advice; replaced the chart/table metric with raw `wheels.brakeTorque`
  (`wheel_brake_torque_0..3`, already recorded in v3; no invented unit). See
  [analyzer-v5-game-verification.md](../history/analyzer-v5-game-verification.md).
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
