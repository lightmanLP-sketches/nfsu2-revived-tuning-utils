# REG-0052 — The port to this tree kept simpler versions of 5.1 analyzer features

- **Status:** fixed
- **Area:** analyzer / export, maps, video, start and finish
- **Source:** src/analyzer/report, src/analyzer/save, src/analyzer/display, src/analyzer/ui/cropper.ts
- **Guard:** `src/meta/tests/theme-swap.test.ts`, `src/meta/tests/analyzer-cropper.test.ts`

## What regressed

5.2.0 compared screens by their headings and buttons, so features with the same name but less
in them passed. Back as in 5.1.3:

- the image and PDF style follows the analyzer's theme; the share card's layout
- maps: the key inside the picture, key-moment pins that open what happened there
- start and finish: map, speed line, steps in metres and time, matching the game's time
- video: frame by frame, with camera, quality, frame rate and slow motion
- Tune vs tune: the groups fill in by themselves; long lists fold and can be searched
- BLACKBOX's own font on every host

When porting a screen, compare pictures of both versions, not only their words.
