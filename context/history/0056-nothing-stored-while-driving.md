# HIST-0056 — Nothing is stored while the car is driven

- **Date:** 2026-12-29
- **Area:** storage, delta times, live telemetry, game input
- **Regressions:** [REG-90021](../regressions/90021-free-layout-waited-for-the-graphics-card.md), [REG-90022](../regressions/90022-userscript-storage-rewritten-while-driving.md)
- **Issue:** [ISSUE-0030](../issues/0030-controls-hang-while-driving.md)

## Context

Three fixes had made saving "asynchronous" (REG-0089, REG-0091, REG-0092, HIST-0048) and the controls still hung. HIST-0053, made at the same time as
this, took the userscript off the manager's storage and slices the records; its audit (HIST-0052) asked for a gate on the game's state as the
first step, which is what follows. Slices, idle time and promises only arrange what the page does itself. Two things hold up the keys from outside of it: waiting for the graphics card, and work in
the browser's own process. Neither has a cheap moment while the game runs, so neither may happen while driving.

## Decision

- `DrivingGate` knows from the car feed whether the car is driven: it moves, or stands on the grid. It is not when it stood for 5 s, in a menu,
  a pause or a replay, or when the page is in the background.
- `SettingsStorage` keeps records (and settings the tools change by themselves, `setItemAtRest`) until then. One write per name is left of many.
  Reading gives what waits, so nothing else has to know: a cooled lap can be read back before it was stored,
  and whoever waits for a write to end does not wait for the car.
- A setting changed by hand is stored at once: whoever clicks in a menu is not steering, and the analyzer may read it a second later.
- Leaving the page (`pagehide`, or the tab going to the background) stores everything at once. No write waits for another there.
- The same for all builds and on top of HIST-0053: one path to test, and the promise is easy to check. `DeferredRecordWriter` serializes in the background as
  before; what it hands over waits in the storage. When the page is left it serializes the rest in one go, as no later slice would run.
- Pixels of a canvas on the screen are never read (`getImageData`, `drawImage` into another canvas, `toDataURL`).
- `returnKeyboardToGame` gives the focus back to what had it when a control of ours lets go of it.

## What it costs

If the browser crashes or the computer goes off, the times since the last stop are lost. Before it was the last moments.

## Checked together with HIST-0053

A real Chrome with accelerated canvases, a card kept busy, free roam, keys pressed all the time; the latest key:

| | extension, 11 free parts |
|---|---|
| 5.9.0 | 166 ms |
| with HIST-0053 only | 158 ms |
| with both | 5 ms |

The userscript in Violentmonkey with 300 laps in IndexedDB: 7 ms, nothing stored while driving, all three stretches there after a stop and after the page was closed in the middle of a drive.
