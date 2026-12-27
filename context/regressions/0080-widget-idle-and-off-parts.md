# REG-0080 — Widget target stayed visible in menus and full widget showed all parts when all were off

- **Area:** live telemetry / widget target visibility and turned-off parts
- **Severity:** regression
- **Status:** fixed
- **Guard:** `src/meta/tests/live-overlay.test.ts`

## Symptom

The userscript overlay and free layout hid themselves when the car feed was not in driving gameplay, but the standalone widget target kept showing its last frame in the shop/menus (the root got `bxl-idle`, yet widget CSS had no rule for it). In the full widget, turning every part off made `state.show` fall back to every known part, so turned-off parts were drawn again.

## Fix

`src/live/targets/widget/page.css` hides `.bxl-widget.bxl-idle`, and the full widget keeps an explicit empty selection (`full ? []`) instead of falling back to all parts. Single-part widgets still keep their own part. Verified in a local host harness: driving -> visible, menu -> `display: none`, back to driving -> visible; full widget dial off -> height drops from 232 to 32; userscript stacked menu boost off -> 232 to 196; free layout boost off -> piece removed.
