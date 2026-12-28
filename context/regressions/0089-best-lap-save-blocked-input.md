# REG-0089 — Best-lap capture blocked the game input and ignored the chosen save format

- **Status:** fixed
- **Area:** blackbox / best-lap offer, recorder save, delta times
- **Source:** `src/blackbox/recorder/BestLapRecorder.ts`, `src/blackbox/ui/best-offer.ts`, `src/blackbox/ui/control.ts`, `src/blackbox/settings/delta-section.ts`
- **Guard:** `src/meta/tests/best-lap-offer.test.ts` and `src/meta/tests/async-telemetry-write.test.ts`

## What regressed

When a best lap crossed the line, `BestLapRecorder` immediately called
`this.keep.state.csv`, assembling the whole lap CSV synchronously on the game's
main thread. Steering held during the finish could lose its key-up and the car
drove into the wall while the lap was being saved. The best-lap save was also
always a `.csv` regardless of the recorder's chosen format, and the offer button
still said `Save CSV`.

## Fix

The finish line now only snapshots the lap take; CSV, JSONL or ZIP (Parquet) is
built cooperatively on Save/View with `CooperativeWork`. The best-lap offer
delivers through the recorder's format actions, follows the telemetry save
format by default (`bestFormat: 'auto'`) and has its own `bestFormat` setting
(shared Delta times section and widget setting) for CSV, ZIP or JSONL. The row
button reads `Save` (and the older rows `Save` instead of `CSV`). Cooperative
checkpoints were also tightened to the 8 ms budget cadence: recorder telemetry
columns every 256 rows, Parquet columns every 1,024 rows, metadata every 2,048
cells, and CSV parsing every 16,384 characters, with cooperative table
finalization.
