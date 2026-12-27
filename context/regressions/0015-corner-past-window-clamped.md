# REG-0015 — A corner running past the window was clamped, not clipped

- **Status:** fixed
- **Area:** analyzer / corners
- **Source:** context/history/0003-0003-analyzer-start-alignment.md — "The regressions this file pins"
- **Guard:** test/clamp-window.test.ts — "a corner running past the window is clipped, not clamped"

## What regressed

The reference's last corner ran past the shared window, its read was clamped to the window end, and the two sides were compared at different road positions — 0.55 s of "corner" that was only recording length.

A corner extending past the window is clipped to the window, so both sides are measured over the same road.
