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

- **Brake temperature / Hot Glowing Brakes**: `wheels.hotBrakes` is a visual game
  option; when off, the game zeroes `wheels.brakeTemp` and `wheels.brakeGlow`.
  Analyzer brake-temperature chart, hottest-brake table columns, heat-map mode and
  brake-fade advice are therefore empty or misleading. Removal tracked in todo #21
  and in [analyzer-v5-game-verification.md](../history/analyzer-v5-game-verification.md);
  replacement candidate is raw `wheels.brakeTorque` (already recorded).
- **Brake fade**: thresholds and the use of `brake_temp_fl`/`accel_x` are analyzer
  heuristics, not a game formula; needs removal with the brake-temperature feature.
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
