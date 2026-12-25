# ISSUE-0009 — Junction map blob comes from reset telemetry instead of the game's road geometry

- **Source:** user
- **Status:** open
- **Area:** analyzer / track map / road geometry / resets

## Complaint

> theres no such blob on junction map. was it mapped from real game map?

> this map was modded in

> я уверен, что он не использовал геометрию. я там просто дважды упал и нарисовался блоб.

> ну, добавь это как ишью во первых. во вторых, а почему мы не можем реальную то добавить?

## Notes

- `Deadfall Junction` is site PALMONT take 7007 (`Routes7007F.bin`, `isOriginal: false`).
  Its game road geometry is already present in `src/analyzer/replay/game-tracks-data.ts`,
  but the loaded CSV has no `track`/`map` metadata columns, so `TrackCentre.trackOf`
  cannot pick 7007 and the map falls back to the telemetry-driven road band.
- The recording contains `events.resets = 2` (the two falls the user mentions). The same
  `pos_x`/`pos_y` path still includes the reset jumps, so the drawn band/outline loops and
  widens into a blob that is not on the real map.
- Two separate questions to settle:
  1. Reset/fall jumps must not build the road band, outline or map loop (split/ignore the
     reset segments in the map path).
  2. Why the analyzer cannot use the real game road geometry for this recording, and
     whether to infer/match the track from coordinates, read missing metadata, or let the
     route select the game track explicitly.
