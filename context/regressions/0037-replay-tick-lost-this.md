# REG-0037 — Replay did not play after the ReplayController refactor

- **Status:** fixed
- **Area:** analyzer / replay clock
- **Source:** src/analyzer/app/replay.ts
- **Guard:** test/analyzer-replay.test.ts — "replay advances when requestAnimationFrame invokes its callback unbound"

## What regressed

Moving playback into `ReplayController` changed the local `tick` closure into a class
method and passed `this.tick` straight to `requestAnimationFrame`. The browser invokes
that callback without the controller as receiver, so `tick` saw the wrong `this` and
playback stopped after the first click regardless of the recording. `tick` is now an
instance-bound arrow field; the playback loop advances and reschedules itself.
