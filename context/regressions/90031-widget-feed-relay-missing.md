# REG-90031 — Live widget missed the car feed in the widget target

- **Status:** fixed
- **Area:** widgets / live telemetry, feed relay
- **Source:** `src/common/bridge/FeedBridge.ts`
- **Guard:** `src/meta/tests/live-overlay.test.ts` (widget target relay path assertion)

## What regressed

The widget target relayed feed events only through the page bridge path, so a widget running
in its own world did not receive the car feed. Live telemetry parts stayed empty instead of
updating.

## Fix

`FeedBridge` now listens to the relay event directly for the `widget` target, in addition to
the extension/userscript paths. The relay path is covered by a source guard in the
live-overlay tests.
