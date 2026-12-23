# REG-0038 — Dragging replay speed left past 1× played the replay backwards

- **Status:** fixed
- **Area:** analyzer / replay speed slider
- **Source:** src/analyzer/ui/listeners.ts, src/analyzer/app/replay.ts
- **Guard:** src/meta/tests/analyzer-replay-rate.test.ts — "replay speed slider is converted only by the replay control, never used as a raw rate"

## What regressed

The replay speed slider stores log10(rate): min `-1` is 0.1×, value `0` is 1×, max `0.903` is 8×. The replacement `#rate` element's own `oninput` correctly converted that exponent with `rateAt` (`src/analyzer/ui/rate-slider.ts`), but the legacy delegated input listener in `ui/listeners.ts` also ran on the bubbled event and assigned `clock.rate = +v` directly. Left of 1× the raw value is negative, so the replay clock ran backwards. The duplicate handler was removed; the log scale and slow-motion range remain unchanged.
