# REG-0026 — Buttons preset hid the panel title and was wider without Live

- **Status:** fixed
- **Area:** blackbox / recorder presets
- **Source:** src/blackbox/ui/options.ts
- **Guard:** test/recorder-panel.test.ts — "recorder presets keep the title with and without the Live button"

## What regressed

The built-in `Buttons` preset set `bare: true`, which hid the BLACKBOX title and put the header
and button row side by side. With live telemetry the 4 buttons used 2 columns and stayed narrow;
without the Live button the 3 buttons used 3 columns, so the panel was 291px wide — wider than
Standard (218px). The preset now leaves `bare: false`: the title stays, and Buttons is 212px wide
with Live and 218px without, the same as Standard in both cases. The manual "No title bar" checkbox
still controls `bare`.
