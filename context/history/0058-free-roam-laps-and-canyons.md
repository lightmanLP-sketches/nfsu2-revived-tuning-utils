# HIST-0058 — Laps and canyon runs in free roam

- **Date:** 2026-12-29
- **Area:** delta times / free roam / live telemetry
- **Issues:** [ISSUE-0021](../issues/0021-free-roam-lap-times.md), [ISSUE-0028](../issues/0028-free-roam-sprint-times-and-deltas.md)

## One kind of record

A lap in free roam and a canyon run are stored as `LapRecord`s in `DeltaLapStore`, beside the race laps, with a route key of their own (`loop:<loop>:<line>`,
`canyon:<track>:<up|down>`). Everything that works by route key works for them: best and newest, picking, the ideal lap, names, Keep 10 fastest, backup, the braking point, the
offer of a new best as a file. No format changed; an older version shows them as races. The stretches of HIST-0046 stay in their own store.

`LapBook` holds what all timed drives share and `RaceTracker` had to itself: the comparison, the finish, the flash, the events. `PedalPoints` makes the points.

## Loops

- `RoamLaps` keeps the gates crossed and the places driven since. The same gate the same way again, 500 m or more later, closes a loop. Shorter ones are roundabouts.
- **Name of a loop:** the smallest turn of its list of gates, hashed. Joining it elsewhere gives the same list turned, hence the same name.
- **Its line** is in the route key. The first gate that closed it is taken, as that is where the driver sees "I was here", and a lap is complete at once. A line by rule (say, the
  first gate in the alphabet) would make the first lap appear up to a round late.
- Someone who joins a known loop elsewhere gets a lap when its line was crossed twice; the lap under way is taken from the places kept.
- **When the delta is the lap's:** from the first closed round on. Not when a known line is crossed: that may be a drive just passing through, and the streets' own delta is right then.
- A loop that leads through one gate twice the same way is two loops by this rule (a figure of eight over one street). Left so.
- 8,000 places, one each 5 m: 40 km at most. The oldest gate goes first.

## Canyons

- The game's data has each of them as a single road, so `sprint_lines.py` can put the lines without anyone having driven there. 140 m from the end: the game puts the car at
  100 m, and the one recording with a time in its name ends 142 m before the end of the road.
- `7007` is Deadfall Junction, by the recordings. The names of the others are taken from what the feed says (`mode.canyon.name`, `district`, `area`), else the number.

## The game's reset

Its counter goes up, then the car is moved in two or three goes of up to 75 m within 0.05 s. `RoamWatch` tells that from a jump. Hops only count as such when no car just put
back could have driven them, so a run begun right after a reset is clean. The watch allows a 1 s / 200 m window around the counter change as an analyzer tolerance (wider than the observed 0.05 s / 75 m hops); it is policy, not a game constant.
