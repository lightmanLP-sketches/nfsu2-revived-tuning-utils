# REG-0061 — Fields removed from recording or unrelated to physics were shown as analyzer analysis

- **Status:** fixed
- **Area:** analyzer / non-physics labels and metrics
- **Source:** `src/analyzer/car-info.ts`, `src/analyzer/analysis/tuning.ts`, `src/analyzer/features/dyno-card.ts`, `src/analyzer/analysis/setup-evidence.ts`, `src/analyzer/tables/data.ts`, `src/analyzer/feed-columns.ts`, `src/analyzer/help/content.ts`
- **Guard:** `src/meta/tests/analyzer-dyno-card.test.ts` (rating/stance no longer produce labels; brake glow no longer produces a table metric)

## What regressed

The BLACKBOX 5.2 analyzer treated fields that are not recorded by our recorder, or have no physics meaning, as analysis:

- `info.rating` was read from old recordings and shown as a rating label/spec, though our recorder never writes it and it has no practical analysis value.
- `info.stance.*` was parsed into a full `stance` model and shown in Tuning/Dyno labels, though custom stance is visual (camber/height/offset/track width, spoiler/hood removal), not suspension tuning.
- `wheel_brake_glow_*` was turned into a `Brakes glowing (s)` table metric with an invented `> 0.5` threshold, though it is the game's visual glow effect; real brake temperature/fade already has its own measurements.
- Help text and analyzer feed-column aliases were added for the glow metric, making it look like new recorded data.

This is bloat: removed fields and visual-only data must not be displayed as analyzer analysis.

## Rule and fix

- Fields removed from the recording (`info.rating`, `info.stance.*`, etc.) must not be read, shown or counted by the analyzer.
- If a new thing is not about game physics (or has no real practical benefit), it must be called out to the user explicitly as having no practical utility and only an invented/self-assumed use; adding it requires separate approval.
- Suspicious non-physical metrics go to `context/history/0026-0026-analyzer-v5-game-verification.md`; until verified against the game they stay hidden, and if they are nonsense they are not shown.
- Removed the stance parser/labels, rating label/spec, brake-glow table metric/help/feed alias and their tests. `info.driver` remains only as race-sheet metadata, not physics analysis.
