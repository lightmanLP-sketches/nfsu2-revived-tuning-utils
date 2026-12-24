# REG-0077 — Blackbox widget stayed pinned top-right after removing its own corner CSS

- **Status:** fixed
- **Area:** Blackbox / widget target placement
- **Source:** `src/blackbox/targets/widget/page.css` (assembled with `src/common/ui/panel.css`)
- **Guard:** `src/meta/tests/targets.test.ts` — "Blackbox widget is a small interactive overlay that opens the session analyzer in a host modal"

## What regressed

The Arrange overlays anchors only line up with the Blackbox widget at `top-right`.
For every other anchor the host's preview box moved while the actual panel stayed in
the iframe's top-right corner.

The v4 fix removed `position: fixed`, `top: 16px` and `right: 16px` from the widget's
`page.css`, but the widget build concatenates the shared `src/common/ui/panel.css`
first. That shared stylesheet still positions `#nfsu2-blackbox` with
`position: fixed; top: 12px; right: 12px`, so the widget was still self-pinning to
the iframe corner and the fix never took effect.

## Fix

The widget target CSS now resets the panel to `position: static !important; inset:
auto !important;` so its content stays at the iframe origin and the host owns its
placement. The shared panel stylesheet keeps its fixed position for the userscript
and extension targets.
