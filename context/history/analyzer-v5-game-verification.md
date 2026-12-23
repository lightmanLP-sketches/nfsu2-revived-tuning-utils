# Analyzer vs game verification — v5

Working verification table for **new v5 analyzer metrics** (BLACKBOX 5 / PR 5.2).
Separate from [analyzer-game-verification.md](analyzer-game-verification.md), which covers the v4.2 analyzer and game/feed contracts.

Rule: a metric is not shown to the user as analysis until checked against the game.
If it is cosmetic or has no reliable game meaning, hide it from the analyzer.

| ID | Metric / claim | Where | Source data | What to check in the game | Decision |
|---|---|---|---|---|---|
| V5-01 | `Brakes glowing (s)` — seconds with a brake disc glowing (`wheel_brake_glow_* > 0.5`) | `analysis/setup-evidence.ts`, `tables/data.ts` | `wheels.brakeGlow.*` (site feed, 0..1) | Whether the glow actually corresponds to brake fade / useful performance state, and whether counting seconds above 0.5 means anything beyond the visual `Hot Glowing Brakes` effect. Compare with `brakeTemp` and `brakeFade`. | Hidden pending game verification |
