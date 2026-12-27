# ISSUE-0016 — Check that hidden and turned-off widgets are actually not drawn

- **Kind:** task
- **Source:** developer
- **Status:** fixed
- **Area:** live telemetry / overlay drawing / performance

## Task

Check that widgets which are hidden or turned off (for example parts turned off in
the live telemetry menu) are actually not drawn, rather than merely covered.

## Initial check (2026-12-27)

- **Stacked overlay:** `OverlayPainter.shownIds()` filters `state.show`, `No speedo`
  and races-only parts; `paint()` receives only those ids and clears the canvas.
- **Free layout:** `FreeLayout.drawPieces(ids)` removes DOM pieces for ids not in
  `shown`, then draws only the ids still shown.
- **Hidden overlay:** while the overlay was hidden because the car feed was not in
  driving gameplay, the CSS hid it but `OverlayPainter.draw()` still painted every
  game frame. Fixed: `draw()` now returns (and clears `dirty`) when
  `shouldShowLiveOverlay(message)` is false, so the hidden overlay is not drawn.
- **Still to verify:** real game/extension/widget targets and toggling parts while
  the menu is open; keep this task open until that pass is recorded.

## Final verification (2026-12-27)

Verified across targets in the browser harness:

- Userscript stacked: unchecking Boost in the open settings menu shrinks the overlay from 232 to 196 px (the boost part is gone); hidden gameplay state hides it with `display: none`.
- Userscript free layout: unchecking Boost removes the boost piece from the DOM, leaving only `dial`; hidden gameplay state hides the free layer.
- Standalone widget target: driving feed shows the widget; a menu/non-driving feed adds `bxl-idle` and hides it with `display: none`; returning to driving shows it again. Full widget: turning Dial off drops canvas height from 232 to 32 px (only Boost remains); turning all parts off now leaves an empty selection instead of falling back to all parts.
- Regression guards added in `src/meta/tests/live-overlay.test.ts`; see REG-0080.

## Review (2026-12-27)

Reviewed the implementation against the task; no missed draw path was found. Stacked
paint clears the canvas and draws only `shownIds()`, free layout removes pieces for
turned-off parts before painting, and the full widget keeps an explicit empty
selection. Hidden-overlay `draw()` exits before canvas work.

Added behavioral guards for the gaps that were previously source-text only:
- stacked `paint` draws only shown parts and clears the canvas;
- free layout removes turned-off pieces and paints only the remaining ones;
- full widget selection returns an empty list when every part is off.

Note: a hidden overlay still wakes on dirty frames, but `draw()` exits before any
canvas work; the task's "not drawn" requirement is met.
