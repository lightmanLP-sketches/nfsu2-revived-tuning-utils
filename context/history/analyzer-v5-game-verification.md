# Analyzer vs game verification — v5

Working verification table for **new v5 analyzer claims and metrics** (BLACKBOX 5 / PR 5.2).
Separate from [analyzer-game-verification.md](analyzer-game-verification.md), which covers the v4.2 analyzer and game/feed contracts.

Rule: a metric or visual label is not shown to the user as analysis until checked against the game.
If it is purely cosmetic or has no reliable game meaning, hide it from the analyzer.

| ID | Metric / claim | Where | Source data | What to check in the game | Decision |
|---|---|---|---|---|---|
| V5-01 | `Brakes glowing (s)` — seconds with a brake disc glowing (`wheel_brake_glow_* > 0.5`) | `analysis/setup-evidence.ts`, `tables/data.ts` | `wheels.brakeGlow.*` (site feed, 0..1) | Whether the glow actually corresponds to brake fade / useful performance state, and whether counting seconds above 0.5 means anything beyond the visual `Hot Glowing Brakes` effect. Compare with `brakeTemp` and `brakeFade`. | Pending; suspected visual-only — hide unless verified |
| V5-02 | `Rating` — lobby rating label from old recordings (`info.rating`) | `car-info.ts`, `tuning.ts`, dyno card | old recordings only; current recorder does not write `info.rating` | Whether the game exposes a stable rating in telemetry / whether it has any meaning for setup analysis. | Pending; no rating in current telemetry — hide unless verified |
| V5-03 | `Stance` — camber/height/offset/trackWidth labels (`info.stance.*`) | old `stance.ts` path; tuning / dyno card labels | old recordings only; current recorder does not write `info.stance.*` | Whether custom stance affects handling or is purely visual; site feed describes it as `Custom stance active` plus cosmetic parts (`noSpoiler`, `noHood`). | Pending; suspected visual-only — hide unless verified |
| V5-04 | Race-sheet row matching by driver name (`info.driver`) | `features/race-sheets.ts` | `info.driver` (next recorder commit), site race sheets | Whether the game's standings name matches the race sheet name reliably (spacing/case/comma loss), and whether it beats time/place matching. | Pending; verify against real game standings + sheets |
