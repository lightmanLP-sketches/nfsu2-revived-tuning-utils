# REG-90013 — Full screen cut off the last lines under the replay

- **Status:** fixed
- **Area:** analyzer / Replay
- **Source:** `src/analyzer/app/replay.ts`, `src/analyzer/replay/full-screen.ts`
- **Guard:** `src/meta/tests/analyzer-full-screen.test.ts`

## What was wrong

The picture took the height of the screen less a fixed 160 px. The buttons, the play bar and two lines
of colour keys need about 200, more when the buttons wrap or a note is shown, and the stage could not
scroll: the tire colours were cut off (seen at 1920 × 1080 by SCANDALOUZ).

## Fix

What stands around the picture is measured and the picture gets the rest. On a screen too low for both
it keeps 200 px and the stage scrolls.
