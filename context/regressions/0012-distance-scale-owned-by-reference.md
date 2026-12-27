# REG-0012 — The reference lap owned the distance scale and route length

- **Status:** fixed
- **Area:** analyzer / reference selection
- **Source:** context/history/0003-0003-analyzer-start-alignment.md
- **Guard:** test/start-alignment.test.ts — "the distance scale belongs to the group, not to the reference lap"; test/clamp-window.test.ts — "the head to head is zero for the same play, in every mode and reference"

## What regressed

The route scale and `LEN` belonged to the reference lap. Swapping which file was selected moved every sample of the other recording and changed `LEN`, changing numbers on screen (0.16 s vs 0.55 s for the same play).

The distance scale and route length belong to the group. The Reference box only chooses which lap is highlighted and compared against.
