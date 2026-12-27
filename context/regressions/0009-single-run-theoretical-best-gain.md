# REG-0009 — Theoretical best with one recording restated that lap as a gain

- **Status:** fixed
- **Area:** analyzer / theoretical best
- **Source:** context/history/0002-0002-analyzer-refactor.md §6 (committed in b0be73a)
- **Guard:** No committed unit test recorded here; see the two-logger comparison in the source history.

## What regressed

The theoretical best with a single recording restated that lap as a gain, showing an improvement over itself where no second run exists to compare.

The theoretical-best calculation no longer reports the only recorded lap as a gain.
