# REG-90006 — Analyzer drew guesses as the game's road and brakes

- **Status:** fixed
- **Area:** analyzer / road, ideal line, tires and brakes, Dyno card, setup advice
- **Source:** `src/analyzer/replay/driven-road.ts`, `src/analyzer/replay/road.ts`, `src/analyzer/replay/ideal-line.ts`, `src/analyzer/tables/data.ts`, `src/analyzer/features/dyno-card.ts`, `src/analyzer/features/setup-advice.ts`
- **Guard:** `src/meta/tests/analyzer-road.test.ts`, `src/meta/tests/analyzer-game-tracks.test.ts`, `src/meta/tests/analyzer-game-tuning.test.ts`, `src/meta/tests/analyzer-brakes.test.ts`, `src/meta/tests/analyzer-dyno-card.test.ts`, `src/meta/tests/analyzer-setup-advice.test.ts`

## What regressed

- The road was a fixed 16 m band, though 12.4% of the wheels recorded on ROAD were outside it
  and sidewalks begin inside it. The ideal line could cross ground nobody had driven.
- "Peak brake torque" read "1 / 1" on every lap: the number is a constant share, not a force.
- The Dyno card's rpm labels were `revLimit / 9`, which is not how the game divides its graph.
- Setup advice was called "Strong", credited the game with claims its tips do not make, and
  blamed the springs for a suspension value that is the same on every lap.

## Fix

The road has the width of the game's own track files; on a track that is not in them it is solid
where recorded cars had their wheels on it and faint where the width is assumed. The ideal line
stays inside the road. Slider values are those of the game's Dyno screen, or none. One
brake balance value replaces the chart and the column. The engine chart has a line per
1,000 rpm. The suspension advice and the "Strong" level are gone.
