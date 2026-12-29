# REG-90022 — One saved time made the userscript manager write everything again, while driving

- **Status:** fixed
- **Area:** delta times / storage, game input
- **Source:** `src/common/async/DrivingGate.ts`, `src/common/storage/SettingsStorage.ts`, `src/delta/DeferredRecordWriter.ts`,
  `src/delta/DeltaRepository.ts`
- **Guard:** `src/meta/tests/controls-while-driving.test.ts`

## What regressed

REG-0089, REG-0091 and REG-0092 moved the work of the page out of the finish path, into idle time. The work that hurts is not the
page's. A userscript manager keeps all values of a script as one (Violentmonkey: `val:<id>`), so `GM_setValue` of a 2 KB
stretch sends every lap ever saved through the browser's own process again. That process also takes the keys. Deferring the call by a few hundred
milliseconds only moves the moment.

Two writes were not deferred at all: a new best deleted the record of the old one on the finish line, and the daily size check stored its
stamp a minute after the start, wherever the car was.

## Measured

Violentmonkey 2.50.8 (its MV3 build), 35 MB stored, free roam: the frame was 122 to 144 ms late at each of three saves, a key sent to the browser took
up to 56 ms (10 ms between the saves). After: no hitch, 12 ms, and the three stretches are stored once the car stands. The time goes
with the size of the store; with 100 MB in it the script did not start within a minute.

The extension keeps one value per key and showed no hitch at a save, with 300 MB stored either.

## Fix

The userscript keeps its data in IndexedDB now (HIST-0053), which takes one record at a time. And nothing is stored while the car is driven, in any build (HIST-0056).
