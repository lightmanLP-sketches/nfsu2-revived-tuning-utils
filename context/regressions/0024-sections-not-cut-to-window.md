# REG-0024 — Sections were cut to the route instead of the shared window

- **Status:** fixed
- **Area:** analyzer / sections
- **Source:** test/clamp-window.test.ts
- **Guard:** test/clamp-window.test.ts — "sections are cut to the window, not to the route"

## What regressed

Section boundaries followed the full route instead of the shared measured window, so the first and last sections could extend outside the stretch both recordings cover.

Sections start at `win.a` and end at `win.b`; every section lies inside the shared window.
