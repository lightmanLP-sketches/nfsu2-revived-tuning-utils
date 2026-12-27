# REG-0020 — A frozen sample was shown as a live speed and gap

- **Status:** fixed
- **Area:** analyzer / replay HUD
- **Source:** context/history/0003-0003-analyzer-start-alignment.md — "The regressions this file pins"
- **Guard:** test/start-alignment.test.ts — "a car outside its own recording is reported, not measured"

## What regressed

In Full start, a shorter recording has no sample for part of the span. The drawing holds its last sample there, and the card showed that frozen sample as a live speed and live gap — 14 vs 17 km/h and "+0.03 s" with both dots on the same pixel.

`stateAt()` reports `waiting` before a recording starts and `ended` after it ends; `gapText()` returns an empty gap when the sample is not live instead of building text from a frozen value.
