# REG-0027 — Fold arrows sat off-centre and menu sections had extra gaps

- **Status:** fixed
- **Area:** blackbox / menus layout
- **Source:** src/common/ui/panel.css
- **Guard:** test/recorder-panel.test.ts — "menu summary arrows are self-contained and use the rotating border shape", "menu section gaps stay compact after the presets and before Reload BLACKBOX"

## What regressed

The border chevron for folded sections was drawn from the bottom-right corner of its box, so its
optical centre sat about 2px off the flex line: open arrows appeared below their label and closed
arrows appeared to the right. The transforms now translate by 2px before rotating.

Section headings also carried both the open-section padding and the heading margins after the
presets row, and the settings-file row kept a bottom margin before Reload BLACKBOX, leaving gaps of
about 20-25px where the rhythm asks for 8px. The first section after the presets already gets its
space from the presets row, a section's last row no longer adds a bottom margin, and the Reload
row sits directly after the section padding.
