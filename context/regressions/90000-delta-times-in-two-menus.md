# REG-90000 — Delta times were in two settings menus

- **Status:** fixed
- **Area:** blackbox, live / settings menus
- **Source:** src/blackbox/settings/menu.ts
- **Guard:** `src/meta/tests/settings-refresh.test.ts`

## What regressed

The recorder's ⚙ and the live overlay's ⚙ both had the Delta times section. It belongs to the
overlay, which draws the delta. When the overlay builds its menu the section leaves the
recorder's; without the overlay (recorder only, widgets) it stays there, or nobody could reach it.
