# REG-0040 — Live overlay widgets piled up in the top-left corner in an unconfigured drift profile

- **Status:** fixed
- **Area:** live telemetry / widget target placement
- **Source:** src/live/targets/widget/host.ts
- **Guard:** src/meta/tests/targets.test.ts — "live widgets are independent overlay builds: one full and one per individual part"

## What regressed

The game's widget host applies its Arrange overlays layout through per-mode profiles
(auto/default/race/drift/drag/roam/photo) and falls back to the widget's own placement
when the active mode has no saved transform. The standalone live widget bootstrap pinned
`state.x = 0; state.y = 0`, so in Drift mode (or any unconfigured profile) every live
widget rendered in the top-left corner instead of its normal left-middle placement.
The widget now leaves `x`/`y` as `null` so `controls.place()` uses the standard default.
