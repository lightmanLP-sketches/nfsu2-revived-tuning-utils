# REG-0070 — Settings menus were never redrawn after they were built

- **Status:** fixed
- **Area:** blackbox, live / settings menus
- **Source:** src/blackbox/settings/menu.ts, src/blackbox/settings/context.ts
- **Guard:** `src/meta/tests/settings-refresh.test.ts` — "a change redraws every open menu"

## What regressed

`BlackboxSettingsContext.refresh` starts as an empty function that the menu has to replace, and
nothing did (4.3.0 included). So `refreshAll()` ran without effect: the saved delta times said
"Nothing saved yet" whatever was stored, folds and pick lists did not open, and a new theme did
not show in the lists. Saved laps were never lost, only not listed. `SettingsMenu` now hands its
`refresh` to the context.
