# Dyno sliders: what the game reports and what its Dyno shows

Settled on 24 December 2026 with the game's own code: `SPEED2.EXE` (v1.2 NA, SHA-256
`f9dd86c0…4168a7`, the build named in `mprace.c`) and `GLOBALB.LZC`. Both were read from the
developer's own copy; neither is in this repository.

**Finding: the reported numbers can be turned into the values on the in-game Dyno.**
The feed sends (byte - 100) / 100 for each of the setup's 41 bytes (`runtime/dyno.c`), so -1 to 1
is a distance from the car's own default. The shown value is

    default + slider * span, between a least and a most

and all four depend on the car and on the level of the part. That is why a slider at its end
can read 0: tire grip's default is its maximum.

## How the numbers were made

`src/meta/scripts/game_tuning.py <SPEED2.EXE> <GLOBALB.LZC>` runs the game's own functions in an
x86 emulator for every car and part level and writes `src/analyzer/analysis/game-tuning-data.ts`:
derived numbers only. `src/analyzer/analysis/game-tuning.ts` reads them.

| Thing | Where in the exe |
|---|---|
| setup bytes → car | `0x5B4DC0` |
| value shown for a slider | `0x5B3E40` |
| least and most of an ECU / turbo column | `0x5B2BA0`, `0x5B2BD0` |
| the nine torque columns keep their sum | `0x59B3C0` |
| a column moved on the ECU or turbo screen | `0x5B4670`, `0x5B2C00` |
| the game's top speed figure | `0x5B5930` |

## Checks

A 240SX was recorded on 19 December and its Dyno photographed.

- Shown values: springs rear 9.96, shocks 0.03 / 0.03, sway bars 10.00 / 0.05, lowering -4.13 / 0.38,
  steering 1.20, tire grip and downforce 10: equal to the photographs. Front springs, final drive and
  brake bias had been changed between the two; the recorded ones give 3.35, 3.99 and 0.38.
- The recording's nine torque points, mass, final drive and brake split come out of the emulated
  game with its sliders exactly.
- The planner's torque rule (`src/analyzer/analysis/tune-plan.ts`) against the emulated game on 60
  random tunes: worst 0.85 N·m, median 0.23 N·m.
- Top speed figure 100.58 m/s, as the game reports it.

Only one car could be checked against photographs. Guard:
`src/meta/tests/analyzer-game-tuning.test.ts`.

## Good to know

- **Brake Bias has its labels swapped in the game.** The bias is `0.5 + shown / 2` and goes to the
  rear wheels; the front wheels get the rest. Moving it toward "Front" brakes the rear more.
- Gear speeds on the game's screen are counted at the **red line**, not at the limiter.
- The nine ECU and turbo columns always add up to the same. What one gives up, all nine get back alike.
- Downforce does not change the car's drag.
- A recording without the parts, or of a car that is not in the tables, shows no slider values: the
  names of the sliders that moved, and fields to type the Dyno's numbers in.
- A compressed recording keeps six decimals of the car's facts and a CSV all of them, so tunes are
  told apart on three decimals.
