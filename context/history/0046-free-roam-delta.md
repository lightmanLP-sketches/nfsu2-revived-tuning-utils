# HIST-0046 — Delta times in free roam: fixed gates on the game's own streets

- **Date:** 2026-12-28
- **Area:** delta times / live overlay / free roam
- **Issue:** [ISSUE-0011](../issues/0011-free-roam-delta-map-anchors.md)

## The question

Free roam has no laps, so a delta there needs places to time from that are the same for everyone, in every session.

## The gates

`src/meta/scripts/roam_gates.py` reads the road network of the open city (`ROUTESL4RA/RoutesFreeRoam.bin`: 855
roads, 184 km, and the game's own list of 3,289 joints where roads meet) and puts timing gates on it. The result,
267 gates of five whole numbers, is `src/delta/roam/gates-data.ts`; the game's file is not in the repository.

- **Across streets, not on crossings.** At a crossing there is no one line that every way through it passes, and its
  end would fall into the turn. A gate lies where all roads within 24 m run the same way, so a turn always is inside
  a stretch.
- **As wide as the street**: over all lanes side by side and 4 m of sidewalk, never onto the next street, and with a
  height, so that a bridge and the road under it are two streets (5 m).
- **Spacing**: 350 m of driving along one street, 200 m when there is a crossing in between. In 400 simulated drives
  over the network stretches were 200 to 460 m long (nine out of ten), 273 m in the middle.
- **The same for everyone**: whole numbers, sorted, no chance in it; ties go by coordinates. Two runs give the same
  file, byte for byte.

**Names are coordinates**: a gate is called by its middle in whole metres and the way it is crossed (`797,-961-`), a
stretch by its two gates. Should the gates ever be made again, those that stay in place keep their times.

Checked on the one real free roam drive in `dataset/tests/telemetry.csv`: the car is within 1.4 m of the network's
height all the way (0.1 m in the middle) and crosses four gates, each once.

## The delta

`RoamTracker` is separate from `RaceTracker`, which only gave one formula to a shared function: races behave as before.

- A stretch is timed from gate to gate, with the moment of crossing worked out between two messages.
- Per car and stretch the best and the newest drive are kept (`RoamStore`, one record per stretch under
  `record:delta:roam:`), with a place every 5 m. "Your newest lap" compares with the newest, every other choice with
  the best: a best per stretch already is what the ideal lap is in a race, and a picked lap belongs to a race.
- Where a stretch will end shows only on the way. Until then it is compared with the last driven one that began at the
  same gate and still is within 30 m; where that one turns off, another takes its place. The result at the gate always
  uses the stretch that was really driven.
- The number shown is the total of the run: everything since the first gate, over the stretches that have a time. A
  stop of more than 3 s, a reset, a turn back over the same gate, another car or a race ends the run.
- Not counted: over 4 km or 5 minutes from gate to gate, and as "newest" a way 1.3 times as long as the best one.

Replaying that drive gives 0.00 with single frames up to 0.03 s off (the recording's own unevenness); at 0.95 of its
time all stretches come out at 0.95.

## Which map

The feed names the city (`map`) and the track, 4000 for free roam in Bayview. Everything else has no gates: the site's
other cities, whose road files are not at hand, and race tracks driven in free roam. The delta then stays away, as it
did in free roam before; a guess by coordinates could take one city's streets for another's.

## Left out

- The braking point in free roam: a stretch is too short to look ahead in, and which way comes next is not known.
- Whole loops as laps: the gates would allow it (the same gate again, the same way), nobody asked for it yet.
