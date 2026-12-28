# HIST-0050 — Free roam in every city: gates and streets

- **Date:** 2026-12-29
- **Area:** delta times / free roam gates; analyzer / replay
- **Issue:** ISSUE-0019
- **Tests:** `delta-free-roam`, `analyzer-street-piece`, `analyzer-game-tracks`

## Context

LightmanLP collected the route files of the maps that nfsu2.xyz adds from other games: Olympic City (NFSU, the feed
calls it `ug1`), Rockport (Most Wanted) and Palmont (Carbon). The race tracks among them were in the analyzer's maps
already: all 18 `RoutesFreeRoam.bin` files are byte for byte those used for `GAME_MAPS`. Missing was free roam
outside Bayview: no timing gates, and no streets in the replay.

## What the files say

| City | Folder | Free roam is track | Timing gates |
|---|---|---|---|
| Bayview | `ROUTESL4RA` | 4000 | 267 (unchanged) |
| Olympic City | `ROUTESL4RO` | 5002 | 99 |
| Rockport | `ROUTESL4RM` | 6001 | 374 |
| Palmont | `ROUTESL4RP` | 7001 | 320 |

The track numbers of the three are proven by the files: `Routes5002F`, `Routes6001F` and `Routes7001F` hold the same
roads as the free roam file of their city. Track 2000 is the Rockport of Most Wanted itself, another game, and has no
gates. The remaining folders (canyons, drift, drag) are single tracks without side streets.

In Bayview nearly all joints of the network lie within 8 m; in the other cities one in two spans more than 11 m, some
over 40 m: there the network jumps across a crossing without describing its ground.

## Decision

- `roam_gates.py` takes one folder per city and writes `ROAM_CITIES`. Gates keep their old names in Bayview, so saved
  times stay valid; elsewhere the name carries the city.
- `game_tracks.py` writes the joints of the four cities next to the roads (`freeRoam` in `GAME_MAPS`).
- The replay cuts its piece of the city from that (`street-piece.ts`, described in ISSUE-0019).
- Numbers only: the game's files stay out of the repository.

## Limits

No recording of free roam outside Bayview was available. Gates and streets there are checked against the road data and
with made-up drives along it, not against a real drive.
