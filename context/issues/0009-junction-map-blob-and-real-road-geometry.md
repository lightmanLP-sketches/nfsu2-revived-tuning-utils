# ISSUE-0009 — Exclude resets and jumps from the track by a heuristic

- **Source:** user
- **Status:** open
- **Area:** analyzer / track map / outline / road band / jumps and resets

## Complaint

The Junction map draws a blob that is not on the real map. The user is sure the analyzer
did not use real game geometry there: the car fell twice and then a blob appeared. The
issue is about excluding resets and jumps from the track path by a heuristic.

## Problem

The track map, outline and road band are built from the recording's `pos_x`/`pos_y`
telemetry. Resets, falls, and large jumps (over a canyon, off a ramp, etc.) where the car
leaves the normal track and reappears somewhere else are part of that path.
`lapBand`/outline smoothing connects or widens around them, producing a blob or a bridge
that does not exist on the track. On the Deadfall Junction recording the user fell twice
and the blob appeared; `events.resets` cannot identify those moments reliably (the
counter is cumulative and already includes earlier resets before the recording starts).

The recording also lacks `track`/`map` metadata, so the game road geometry for 7007 is
not selected and the map falls back to the telemetry path. Even when game geometry is
available, the drawn driven lines/outline still need to ignore resets and big jumps.

## What to do

Define and implement a heuristic that detects resets and large jumps (canyon jumps,
ramps, leaving the road and landing far away) and breaks/excludes those stretches from
the track path used by the map outline, road band and related drawings, so a reset or
jump does not create a bridge or a blob. Cover it with a regression test using a
telemetry path with a reset and with a big jump.

## Conclusion (2026-12-26)

Per the user's decision, the analyzer geometry and jumps/resets work is recorded here and left for later; no behavior is changed now.

### Junction geometry finding

The Deadfall Junction recordings carry no `track`/`map` metadata, so `TrackCentre.trackOf()` does not try any game map and the map falls back to telemetry. A probe over the existing Junction recording (`dataset/junction/blackbox-20261212_104342-278-mikk-corolla-deadfall-junction-uphill.csv`, 20,202 rows) checked its `pos_x`/`pos_y` against all game maps: track `7007` matched 37 of 40 sampled places on game roads, and no other map reached even 8 of 40. So the real game geometry for this modded map is present and can be matched by coordinates; selecting it is left as a future task.

### Jumps and resets finding

The same recording has a cumulative `events.resets` change from `1` to `2` at sample 3716 (`t ≈ 294.22 s`). There the car jumps about 34 m and then 46 m in the next sample; existing distance building ignores steps over 25 m in `d`, but the raw points still take part in trail/map smoothing. A heuristic for resets and large jumps (including canyon/ramp jumps) still needs to be defined and tested later; nothing is implemented here by request.
