# REG-0010 — Unaligned start clocks made one car appear to chase the other

- **Status:** fixed
- **Area:** analyzer / start alignment
- **Source:** context/history/0003-0003-analyzer-start-alignment.md
- **Guard:** test/start-alignment.test.ts — "with no alignment, one file is a constant 0.385 s ahead of the other", "common start: both cars reach the same point of the track at the same clock", "full and aligned: nothing is cut, the later window waits"

## What regressed

The same play recorded by two loggers can have windows opening at different moments (`telemetry.csv` opens 0.385 s before `blackbox.csv`). Without alignment the recorded clocks differ by a constant 0.385 s; at 20 s the ghosts are more than 15 m apart and the replay looks like one fast car chasing a slow one.

`syncStarts()` aligns the clocks. Common start cuts the head of the earlier window (`trim` ≈ 0.385 s) and keeps clocks within 0.02 s; Full start cuts nothing and makes the later window wait 0.385 s.
