# REG-0034 — Buttons layout: four buttons hide the title like the PR, three keep it on top

- **Status:** fixed
- **Area:** blackbox / recorder panel layout
- **Source:** src/blackbox/ui/panel-layout.ts, src/blackbox/ui/options.ts, src/common/ui/panel.css
- **Guard:** test/recorder-panel.test.ts — "Buttons layout hides the title on four buttons like the PR and keeps it on three"

## What regressed

In the PR version the four-button `Buttons` layout (Record, CSV, View, Live) was a slim
title-less layout with the head beside the 2×2 button grid. A later change restored the title
for every button count; that made the four-button case cluttered on the left and still left the
three-button case needing the regular title-on-top panel. `Buttons` now has `autoBare: true`:
- **4 visible buttons** (Live present): title hidden, bare layout like the PR, equal 2×2 grid.
- **3 visible buttons** (no Live): regular layout with the BLACKBOX title above the row.

Manual "No title bar" still forces bare for any button count, and Standard/Everything never
auto-hide the title. `shouldUseBareLayout` / `visibleButtonCount` / `buttonColumns` are pure
functions covered by tests; the panel CSS keeps `width: max-content` and equal
`minmax(64px, 1fr)` tracks so neither mode looks blown out.
