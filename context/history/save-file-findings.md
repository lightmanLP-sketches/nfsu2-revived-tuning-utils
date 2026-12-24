# The game's save: where a car's Dyno tunes are, and what its parts make of it

Settled on 24 December 2026 for the Tuning screen's "Your save". Sources: the public source of
nfsu2.xyz (`web/src/app/profile.ts`, `runtime/garage.c`, `runtime/modpacks.c`, `runtime/dyno.c`), the
game's own code (`SPEED2.EXE` v1.2 NA, addresses below) and one player's backup with 26 cars. The
save, the exe and the game's data are not in this repository.

## Layout

A backup is a zip: `NFS Underground 2/<NAME>/<NAME>` (the profile, 54,966 bytes, `20CM`), beside it
the site's `GARAGE.DAT` (garage slots 6 to 10) and `MODPARTS.DAT`.

| What | Where |
|---|---|
| checksums of block A, block B and the header | 16, 20, 24 of the profile |
| cars: 20 Customize (1,072 bytes), 5 career (2,034) | 36 + 1,156 and 36 + 22,596 |
| `GARAGE.DAT`: 5 career records | 32 |
| in a record: used, car type hash, owned (career) | 12, 28, 1,073 |
| in a record: ten upgrade levels (floats), ten Unique flags, 68 part flags | 0x2C8, 0x2F0, 0x318 |
| in a record: five tunes of 41 bytes | **0x35C** |

The tunes start at +0x360 of the record *in memory*; the file leaves out its first four bytes
(`0x516620`, `0x503820`), so it is 0x35C there. Read at 0x360 every front suspension value belongs to
the tune before. Tunes in order: Circuit and Sprint, Drag, Drift, Street X, URL (the number each race
setup passes to `0x525ED0`; `0x89E7E3` and `0x89E7E1` mark Street X and URL). Nitrous is one slider kept
as two bytes that add up to 200.

**Two fingerprints (64-bit FNV-1a of the payload's first 39,230 bytes) tie `GARAGE.DAT` (+8) and
`MODPARTS.DAT` (+28) to the profile.** When one does not hold the site sets the file aside: slots 6 to
10 would be gone. They are made again with the checksums (REG-90012).

## A car from its parts

`src/meta/scripts/game_parts.py` runs the game's car building on part flags and writes
`src/analyzer/analysis/game-parts-data.ts`.

- A recording says how far an upgrade came, the save which parts are fitted. The best part of a kind
  mostly decides a slider's numbers; some mixtures of two stages have numbers of their own. The script
  lists for every combination whether all 31 cars then have one stage's numbers. Others are not shown.
- The same mixtures exist in recorded cars, where they cannot be told apart: a recorded car with a
  half-fitted stage can show slider values that differ from its Dyno.
- Torque: stock + min(1, engine parts) × gain + min(1, ECU parts) × gain + turbo × (0.33, 0.66, 1) +
  Unique parts. Revs follow the ECU, not the engine.
- Weight: stock × (1 - parts) × (1 - Unique part).
- Gears: each at least 0.05 above the next (`0x5B2ED0`).

Against the emulated game on all 130 tunes of the save: torque within 1.1 N·m, gears 0.002, weight
0.1 kg, revs and every slider shown equal.

## Moving an ECU or turbo column

The screens hand a column's change on to the others (`0x5B4670` → `0x5B2C00`, shares at `0x7FC674`), see
`src/analyzer/analysis/torque-columns.ts`. First the ECU's columns take up what whole slider steps left
over. On 1,749 random moves on random cars the total equals the game's within 0.15 N·m, and the columns
in all but 21; on 1,428 moves on the save's own cars 95% come out within 2 hundredths of a slider and all
but 14 within 3. The rest are ties that the game's rounding decides.

## Not checked

The changed file was read back with the site's own Restore code, which takes it as an unedited save. It
has not been loaded in the running game by the tests here.
