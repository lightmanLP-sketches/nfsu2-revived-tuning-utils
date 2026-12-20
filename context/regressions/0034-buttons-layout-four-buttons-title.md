# REG-0034 — Four-button Buttons layout must match the PR: title visible, 2×2 equal buttons

- **Status:** fixed
- **Area:** blackbox / recorder panel layout
- **Source:** src/blackbox/ui/panel-layout.ts, src/blackbox/ui/options.ts, src/common/ui/panel.css
- **Guard:** test/recorder-panel.test.ts — "Buttons layout with four buttons keeps the title and fits 2x2 like the PR"

## What regressed

The PR version of the recorder panel kept the BLACKBOX title in the `Buttons` layout and
placed its four buttons (Record, CSV, View, Live) in a compact equal-width 2×2 grid. The
intermediate bare experiment hid the title for this preset (and saved that state as v3) and
left uneven three-button rows. The preset is now explicitly `bare: false`, migration clears
only the old saved v3 Buttons state, `buttonColumns(4)` is pinned to 2 columns, and the normal
panel keeps `width: max-content` with equal `minmax(64px, 1fr)` button tracks so it looks
compact and steady rather than blown out or title-less. The title is hidden only by the
explicit bare/shrink/locked states, never by four-button wrapping.
