# REG-0036 — A fixed gap between Live settings icons crowded the bare three-button row

- **Status:** fixed
- **Area:** blackbox / recorder panel layout
- **Source:** src/common/ui/panel.css
- **Guard:** test/recorder-panel.test.ts — "bare no-title layout packs the Live icons with no gap but keeps the right inset"

## What regressed

In the no-title-bar (`bx-bare`) layout with three visible buttons, the Live button is narrow;
the fixed 2px gap between the Live settings gear and lock squeezed the icon block. The bare
layout now sets that gap to `0` (icons packed together) while keeping the 3px right inset so
the hover highlight stays inside the button border. Other layouts keep the small 2px gap.
