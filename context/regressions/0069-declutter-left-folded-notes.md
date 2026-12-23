# REG-0069 — Declutter left the long, folded notes in the menus

- **Status:** fixed
- **Area:** blackbox, live / menus
- **Source:** src/common/ui/panel.css
- **Guard:** `src/meta/tests/blackbox-themes.test.ts` — "Declutter outweighs the folded notes' own display"

## What regressed

Long notes are folded behind "Show more" with `display: flow-root !important` under the menu's
id. Declutter hid notes with a rule of classes only, so the folded ones, which are most of
them, stayed on screen with their "Show more" buttons. Its rule now carries the id as well.
Seen only in a real browser: the attribute and the setting were right all along.
