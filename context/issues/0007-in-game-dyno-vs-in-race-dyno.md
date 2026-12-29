# ISSUE-0007 — Decide: in-game Dyno screen vs game-accurate in-race Dyno

- **Source:** developer
- **Status:** fixed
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

## Decided and built (2026-12-29)

SCANDALOUZ asked for the open issues to be done ("DO EVERYTHING FROM WHAT YOU LISTED EXCEPT OTHER LANGUAGES"). **Both, as separate views.**

- The Dyno card, the planner and all of Tuning stay the game's Dyno screen, labelled as such. Nothing in them changed.
- **Power on the road** is new, on Driving & car under Gears & shifting: `src/analyzer/analysis/road-power.ts` (measuring),
  `src/analyzer/screens/road-power.ts` (chart and table). Marked experimental.

**Contract.** Power on the road = weight × (acceleration + g × climb) × speed. That is what sped the car up, after all losses. It uses no
engine figure, and it is shown beside the engine curve the game reports, never turned into one.

**Why no engine power from driving.** Tried on the recordings at hand: engine force by the game's curve less the measured one, by speed and gear. In one
recording the same car lost 1,800 N at 144–180 km/h in third, in another 5,600 N ± 850. What goes into the air, the tires and the driveline cannot
be told apart, so an "engine figure from driving" would be a guess.

**What counts as a pull:** full throttle, one gear, clutch in, straight (under 0.06 rad/s), all wheels on road and within 1.5 m/s of its speed, no
nitrous, brake, jump or hit, a climb under 12 %, short of the limiter. Acceleration is the slope of the speed over 0.3 s. Bands of 500 rpm per gear need
two separate pulls and a middle half within 15 % of the engine's power, else they are left out. Only recordings with the weight and engine curve of the
car's newest one are put together. With nothing measured it says how to.

**Checked** against drives made of known forces: within 2 % on the flat, up and down a 5 % hill. On real recordings of two cars five bands came out, their
middle halves 3 to 6 % wide; a third recording, with much wheelspin, gives none.

Guard: `src/meta/tests/analyzer-road-power.test.ts`. Open: few cars tried, none with all-wheel drive.
