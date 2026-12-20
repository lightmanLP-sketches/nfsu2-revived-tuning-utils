# REG-0028 — Saved Buttons preset kept bare layout; arrows sat low in Chrome

- **Status:** fixed
- **Area:** blackbox / recorder presets and fold arrows
- **Source:** src/blackbox/ui/options.ts, src/common/ui/panel.css
- **Guard:** test/recorder-panel.test.ts — "saved Buttons preset states adopt auto bare but manual bare stays", "menu summary arrows are self-contained and use the rotating border shape"

## What regressed

Changing `PRESETS.Buttons` away from forced `bare: true` did not migrate saves made by older
versions: users who had clicked the Buttons preset kept a manual bare state. `migrateRecorderOptions`
now moves exact old Buttons saves (and v4 title-restored Buttons saves) onto `autoBare`, while an
explicit manual `bare: true` survives, and bumps options to v5.

The chevron compensation was also tuned against Firefox metrics; Chrome placed the text 0.75-1.6px
higher, leaving the arrow low. The offsets now centre the glyph on Chrome (0px off for both
states) with the shared CSS.
