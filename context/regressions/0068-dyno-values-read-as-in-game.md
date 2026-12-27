# REG-0068 — The Dyno card presented slider numbers as if they were the in-game Dyno values

- **Status:** fixed
- **Area:** analyzer / Dyno card, tune facts, Ask Claude
- **Source:** src/analyzer/analysis/tune-sliders.ts, src/analyzer/features/dyno-text.ts
- **Guard:** `src/meta/tests/analyzer-dyno-card.test.ts`, `src/meta/tests/analyzer-ask-data.test.ts`

## What regressed

The game reports every slider as -1 to 1, but how that maps onto its own Dyno screen is not known: a slider maxed in the game can read 0. The card first showed the reported number and said so, which still misled; from 5.2.5 it shows no reported slider at all, only the values the driver typed from the game's Dyno; tables name which sliders changed instead of comparing values; Ask Claude is told that the values are unknown. See [dyno-slider-findings](../history/0015-dyno-slider-findings.md).

Since 5.3 the conversion is known (same document): the values shown are those of the game's Dyno screen, and nothing is shown where the car or its parts are not known.
