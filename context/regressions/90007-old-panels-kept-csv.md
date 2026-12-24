# REG-90007 — Panels from before 5.3 kept saving CSV, and one car became two tunes

- **Status:** fixed
- **Area:** blackbox / recorder options; analyzer / tune identity
- **Source:** `src/blackbox/ui/options.ts`, `src/analyzer/analysis/tuning.ts`
- **Guard:** `src/meta/tests/recorder-panel.test.ts`, `src/meta/tests/analyzer-game-tuning.test.ts`

## What regressed

The compressed format became the default, but the recorder saves all of its options together, so
every panel that had been used before held `saveFormat: "csv"` without anyone having chosen it and
never got the new default. And a compressed take rounds the car's facts to six decimals while a
CSV keeps all of them: the same car recorded both ways counted as two tunes.

## Fix

Options version 6 drops a CSV setting saved by an older version once; one picked afterwards stays.
Tunes are told apart on three decimals.
