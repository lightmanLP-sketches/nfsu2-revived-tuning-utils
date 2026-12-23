# REG-0050 — Takes lost the game's road, so the ideal line could not be ticked

- **Status:** fixed
- **Area:** analyzer / road, ideal line; recorder / best laps, track outline
- **Source:** src/analyzer/replay/track-centre.ts, src/blackbox/recorder/BestLapRecorder.ts
- **Guard:** `src/meta/tests/analyzer-road.test.ts` — "the outline is used when the take began on
  another track"; `best-lap-offer.test.ts`; `recorder-track-data.test.ts` — "the outline stays
  with a take that goes on after the race"

## What regressed

The analyzer compared the outline's track with the first track of the take. A take started
before the race loads begins on another one, so its outline was turned down (5.1.5 looked at the
last). Now any track of the take counts; the outline still has to lie on the driven line.

Two gaps that were there before, fixed with it: the best-lap CSV never got the outline, the
sector crossings or the driver's name, and a take stopped after the race, on another track, lost
its outline. The disabled tick now says what is missing instead of only in its tooltip.
