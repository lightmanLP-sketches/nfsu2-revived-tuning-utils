# REG-0067 — The delta flashed a sector split of 0.00

- **Status:** fixed
- **Area:** live / delta
- **Source:** src/live/sector-splits.ts
- **Guard:** `src/meta/tests/sector-splits.test.ts`

## What regressed

The game can report a crossing before it has a time for it (the first line after joining a race). Such a crossing has nothing to show, so it no longer flashes; the pip stays empty.
