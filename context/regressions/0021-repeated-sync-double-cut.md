# REG-0021 — Re-applying or switching the start setting could cut or shift twice

- **Status:** fixed
- **Area:** analyzer / start alignment
- **Source:** context/history/0003-0003-analyzer-start-alignment.md — "The guard"; test/start-alignment.test.ts
- **Guard:** test/start-alignment.test.ts — "flipping the mode is lossless"

## What regressed

Alignment could be applied again after switching modes or re-running a setting, cutting or shifting the clock more than once instead of recomputing from the recorded clocks.

`syncStarts()` recomputes from `tRaw`; flipping between Full and Common is lossless, and repeated calls produce the same clocks without double cuts or shifts.
