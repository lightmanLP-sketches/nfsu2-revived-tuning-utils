# REG-0035 — The CSV (last) state resized the Blackbox panel

- **Status:** fixed
- **Area:** blackbox / recorder panel layout
- **Source:** src/blackbox/ui/panel.ts, src/blackbox/ui/control.ts, src/common/ui/panel.css
- **Guard:** test/recorder-panel.test.ts — "the CSV (last) state keeps the panel width of the normal CSV state"

## What regressed

While recording a second take, the CSV button switches to `CSV (last)`. That longer label
contributed to the panel's intrinsic width, so the whole panel grew a few pixels and
jumped when the label changed. The button now stacks the visible label with an invisible
`CSV (last)` reserve in the same grid cell; its intrinsic width is always the `CSV (last)`
size, so the panel stays at that width in both states (three-button row and four-button
bare layout).
