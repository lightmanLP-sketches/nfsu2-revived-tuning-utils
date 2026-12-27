# REG-0008 — impactDv was latched and matched hundreds of frames

- **Status:** fixed
- **Area:** analyzer / impacts
- **Source:** context/history/0002-0002-analyzer-refactor.md §6 (committed in b0be73a)
- **Guard:** No committed unit test recorded here; see the two-logger comparison in the source history.

## What regressed

`impactDv` is latched, so testing `dv > 5` matched hundreds of consecutive frames for one impact. One hit was counted as hundreds.

An impact is now a counter increment on the transition, not a per-frame threshold on a latched value.
