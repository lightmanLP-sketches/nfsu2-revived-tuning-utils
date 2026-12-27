# REG-0011 — The reference lap clamped the earlier head onto its first sample

- **Status:** fixed
- **Area:** analyzer / start alignment
- **Source:** context/history/0003-0003-analyzer-start-alignment.md — "The trap behind the first fix: the reference lap"
- **Guard:** test/start-alignment.test.ts — "which lap is the reference does not change the alignment", "a head before the anchor start gets a negative route distance"

## What regressed

`align()` could not find a point for the earlier window's head on the reference lap, so it clamped that head to `A.d[0]`. With the later window chosen as reference, the whole head sat at distance 0, `X0` came out 0, every segment "reached" it at its own first sample, and the drift returned. Which file the Reference picker selected decided whether the defect was visible.

The head gets a negative route distance along the segment's own path, joining the anchor scale at 0. Both reference choices now produce the same cuts and alignment.
