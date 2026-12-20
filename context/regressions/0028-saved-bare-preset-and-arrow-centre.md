# REG-0028 — Saved Buttons preset kept bare layout; arrows sat low in Chrome

- **Status:** fixed
- **Area:** blackbox / recorder presets and fold arrows
- **Source:** src/blackbox/ui/options.ts, src/common/ui/panel.css
- **Guard:** test/recorder-panel.test.ts — "saved v3 Buttons preset states drop bare but manual bare stays", "menu summary arrows are self-contained and use the rotating border shape"

## What regressed

Changing `PRESETS.Buttons` to `bare: false` did not migrate saves made by version 3: users
who had clicked the old Buttons preset kept `bare: true`, so the panel still had no title and
the bare layout mis-sized its buttons. `migrateRecorderOptions` now clears `bare` only for the
exact old Buttons preset state (other manual `bare: true` choices survive) and bumps options to v4.

The chevron compensation was also tuned against Firefox metrics; Chrome placed the text 0.75-1.6px
higher, leaving the arrow low. The offsets now centre the glyph on Chrome (0px off for both
states) with the shared CSS.
