# REG-90005 — Analyzer calculations disagreed with the feed surface enum and hid small tune/sector changes

- **Status:** fixed
- **Area:** analyzer / surfaces, tune identity, sectors, dyno-card wording
- **Source:** `src/analyzer/analysis/surfaces.ts`, `src/analyzer/analysis/setup-evidence.ts`, `src/analyzer/replay/road-surface.ts`, `src/analyzer/analysis/tune-sliders.ts`, `src/analyzer/analysis/game-sectors.ts`, `src/analyzer/features/dyno-card.ts`
- **Guard:** `src/meta/tests/analyzer-game-source-fixes.test.ts`, `src/meta/tests/analyzer-game-sectors.test.ts`, `src/meta/tests/analyzer-dyno-card.test.ts`

## What regressed

The analyzer treated only exact `ROAD` as on-road, contradicting the feed's road variants (`ROAD_WET`, `ROAD_DRIFT`, `ROAD_SMOKE_*`, `ROAD_BRIDGE`), and only sampled some loose surfaces for off-road classification. Tune identity rounded sliders to 2 decimals and truncated the set hash to 24 bits, hiding sub-0.01 changes. Missing `sector_valid` was treated as clean for game sectors, and one invalid crossing did not exclude the whole lap. The Dyno card called brake torque share "brake force"; final-drive moves compared 2-decimal display strings; suspension wording claimed a full travel limit the feed does not provide.

## Fix

Shared surface enum and tests; full-precision slider identity and full 8-digit set hash; sector validity conservatively requires `sector_valid == 1` for the crossing and the whole lap; wording corrected to reported brake torque / maximum recorded compression; unsupported game attribution removed from setup advice. Verification is recorded in `context/history/0026-0026-analyzer-v5-game-verification.md` (2026-12-24 audit).
