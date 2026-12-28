# ISSUE-0007 — Decide: in-game Dyno screen vs game-accurate in-race Dyno

- **Source:** developer
- **Status:** open
- **Area:** analyzer / Dyno modelling / tune analysis

## Complaint

Decide between the in-game Dyno and a real Dyno, because a game-accurate in-race Dyno
might be better.

## Context

Today the analyzer implements the **in-game Dyno screen** view: `CarTuning` and
`game-parts` read the game's slider/part tables, `DynoCard` lays out the recorded car
and its Dyno values, and `TunePlan`/`TunePlanner` calculate what the engine, gears, top
speed and brakes become when legal sliders move. It follows the game's own static
formulas and does not run the game's standstill Dyno test (no 0–60/0–100 simulation).

A **game-accurate in-race Dyno** would derive power/torque/thrust from actual recorded
driving (game physics, gears, speed/rpm, acceleration, drag, nitrous, etc.) rather than
only reproducing the in-game Dyno screen. That may better represent how the car performs
on the road and can expose differences caused by setup, gearbox behaviour, traction and
real track conditions, but it needs careful conditions and cannot directly claim to be
the game's Dyno screen value.

Questions to settle:

- What is the primary purpose: reproduce what the game's Dyno screen shows, measure the
  car's actual in-race performance, or show both as separate views?
- What inputs are required for an in-race estimate (straight/flat stretch, gear, no
  wheelspin/lockup, no collisions, known drag/mass), and how to mark unreliable samples?
- How should the two result sets be labelled so the in-game Dyno values are never
  presented as measured road performance, and vice versa?
- Which existing tests/acceptance criteria should cover the chosen direction (e.g.
  matching the game's screen on recorded data vs matching an in-race pull)?

## Desired outcome

Decide whether to keep the in-game Dyno screen reconstruction as the main view, add a
game-accurate in-race Dyno estimate, or replace one with the other; document the chosen
contract, wording and verification before implementing.

## Note (2026-12-28)

Asked together with the other open wishes, SCANDALOUZ did not pick a dyno from real driving for this round. The Dyno
card and the planner stay what they are: the game's Dyno screen, labelled as such. The question stays open.
