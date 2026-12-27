# REG-0006 — A recording starting mid-launch was scored as a standing start

- **Status:** fixed
- **Area:** analyzer / reference selection
- **Source:** context/history/0002-0002-analyzer-refactor.md §6 (committed in b0be73a)
- **Guard:** No committed unit test recorded here; see the two-logger comparison in the source history.

## What regressed

A recording that starts mid-launch was scored as a standing start. `chooseRef` sorts by time, so a clipped lap became the reference and poisoned every delta.

Standing-start classification now distinguishes a genuinely standing start from a clipped recording, so a partial lap is not used as the reference.
