# REG-0026 — Buttons preset hid the panel title and was wider without Live

- **Status:** fixed
- **Area:** blackbox / recorder presets
- **Source:** src/blackbox/ui/options.ts, src/blackbox/ui/panel-layout.ts
- **Guard:** test/recorder-panel.test.ts — "recorder presets keep the title on three buttons and drop it only on four"

## What regressed

The built-in `Buttons` preset forced `bare: true` regardless of the button count, hiding the
BLACKBOX title even when Live was absent. That old bare layout also squeezed the three-button
row wider than Standard. The preset now uses `autoBare`: with Live (4 buttons) the PR layout
drops the title and puts the head beside the 2×2 grid; without Live (3 buttons) the title stays
above the row. The manual "No title bar" checkbox still controls `bare` independently.
