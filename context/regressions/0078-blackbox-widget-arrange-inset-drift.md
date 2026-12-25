# REG-0078 — Blackbox widget panel sat 16px up-left of the Arrange top-left box

- **Status:** fixed
- **Area:** blackbox / widget target placement
- **Source:** `src/blackbox/targets/widget/page.css`
- **Guard:** `src/meta/tests/targets.test.ts` — "Blackbox widget is a small interactive overlay that opens the session analyzer in a host modal"

## What regressed

After REG-0077 removed the widget's own corner pinning, the panel drew at the sandbox
iframe origin `0, 0`. The site's real Arrange overlays stage starts its top-left proxy
box at `16, 16` (`Ua = 16`), so the Blackbox panel/rect drifted 16px up and left of the
default Arrange position (and appeared flush at the sandbox corner in the Playground).

## Fix

The widget target keeps the panel static at the iframe origin but applies
`margin: 16px !important`, matching the Arrange stage inset. Host offsets still
translate the full-stage iframe, so the panel origin follows the preview box under
offsets; the guard asserts the 16px margin alongside static positioning.
