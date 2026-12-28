# REG-0092 — Free roam delta stretched writes ran synchronously on the finish path

- **Status:** fixed
- **Area:** delta times / free roam storage, game input
- **Source:** `src/delta/roam/RoamStore.ts`
- **Guard:** `src/meta/tests/delta-free-roam.test.ts` — "free roam records are written in idle time, not synchronously on the finish path"

## What regressed

`RoamStore.keep()` called `write()` directly when a gate finished a stretch. That serialized the whole stretch (up to 2000 points, `best` and `newest`) with `JSON.stringify` inside the car-feed finish handler and immediately queued a `settingsStorage.writeRecord`. In the userscript build the queued `GM_setValue` write is synchronous, so every free roam stretch could steal game input for a moment. Unlike race laps in `DeltaRepository`, free roam writes had no idle deferral and wrote on every finish, including a slower `newest` drive.

## Fix

Free roam records are coalesced per stretch key and serialized/queued one at a time from `requestIdleCallback` (with a `setTimeout` fallback), never on the feed/finish path. Turning saving off or clearing drops pending records; in-memory `best`/`newest` still update immediately.
