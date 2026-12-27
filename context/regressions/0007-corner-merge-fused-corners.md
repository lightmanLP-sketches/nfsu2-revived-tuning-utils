# REG-0007 — The corner merge rule fused four corners into one blob

- **Status:** fixed
- **Area:** analyzer / corners
- **Source:** context/history/0002-0002-analyzer-refactor.md §6 (committed in b0be73a)
- **Guard:** No committed unit test recorded here; see the two-logger comparison in the source history.

## What regressed

The corner merge rule `gap < 90 && span < 450` fused four corners into one 340 m blob. The threshold accepted separate corners as a single corner when the gaps and total span fell inside it.

The corner merge rule was corrected so adjacent corners are not collapsed into one 340 m blob.
