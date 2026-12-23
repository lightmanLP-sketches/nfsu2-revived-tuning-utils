# REG-0042 — Setup advice and What each change did were missing from Tuning

- **Status:** fixed
- **Area:** analyzer / Tuning screen
- **Source:** src/analyzer/screens/tuning.ts
- **Guard:** `src/meta/tests/analyzer-screen-sections.test.ts` — "every function of a screen is used by it"

## What regressed

While BLACKBOX 5 was ported, the two sections were written as functions of the screen but the calls were left out of `view()`. Types, unit tests of the advice itself and the build were all fine; only comparing every screen with the 5.1.5 build showed the gap. When a feature is ported, compare the headings and buttons of each screen with the build it came from.
