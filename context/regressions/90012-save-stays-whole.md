# REG-90012 — A changed save must stay whole

- **Status:** guard
- **Area:** analyzer / Tuning, game saves
- **Source:** `src/analyzer/save/game-save.ts`
- **Guard:** `src/meta/tests/analyzer-game-save.test.ts` — "one changed tune changes nothing else, and the save stays whole (REG-90012)"

## Why

A profile has three checksums, and `GARAGE.DAT` and `MODPARTS.DAT` beside it carry a fingerprint of its
cars. With the checksums alone made again the game loads the profile, but the site sets `GARAGE.DAT`
aside as another save's, and the player loses garage slots 6 to 10. The test changes one tune and
checks that only its bytes, the checksums and both fingerprints differ, with a second way of working them
out.
