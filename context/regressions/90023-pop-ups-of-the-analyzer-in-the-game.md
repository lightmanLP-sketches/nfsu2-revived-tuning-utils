# REG-90023 — In the userscript's analyzer window messages scrolled away and the (?) showed nothing

- **Status:** fixed
- **Area:** blackbox / analyzer window in the game (userscript), help
- **Source:** `src/common/ui/panel.css`, `src/blackbox/targets/script/viewer.ts`, `src/analyzer/help/tips.ts`
- **Guard:** `src/meta/tests/targets.test.ts` ("script analyzer modal contains busy overlays inside its own window")

## What regressed

The analyzer fixes its messages, the busy veil and the pop-ups to its window. In the userscript it is part of the page, so the frame it is in was made to
hold them (`contain: layout paint`). The same frame scrolls, and what a scrolling box holds scrolls with it: further down the page a message was
out of sight. The explanation of a (?) was added to the game's own page, where the analyzer's styles do not reach: it was a line of
plain text under the game.

## Fix

A box around the frame holds the pop-ups; the frame only scrolls. The explanation is added beside the other pop-ups and placed from the corner of what holds it.
