# REG-0068 — The Dyno card presented slider numbers as if they were the in-game Dyno values

- **Status:** fixed
- **Area:** analyzer / Dyno card, tune facts, Ask Claude
- **Source:** src/analyzer/analysis/tune-sliders.ts, src/analyzer/features/dyno-text.ts
- **Guard:** `src/meta/tests/analyzer-dyno-card.test.ts`, `src/meta/tests/analyzer-ask-data.test.ts`

## What regressed

The game reports every slider as -1 to 1, but how that maps onto its own Dyno screen is not known: a slider maxed in the game can read 0. The card shows the reported number as reported and says so; tables name which sliders changed instead of comparing values; Ask Claude is told that the values are unknown. See [dyno-slider-findings](../history/dyno-slider-findings.md).
