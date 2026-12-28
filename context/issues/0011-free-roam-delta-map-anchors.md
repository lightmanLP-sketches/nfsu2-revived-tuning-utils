# ISSUE-0011 — Free-roam delta times need deterministic map anchors/splits

- **Source:** developer
- **Kind:** task
- **Status:** fixed
- **Area:** delta times / free roam / maps / vector geometry / anchors

## Complaint

> we should find way to work with deltas in free-roam. it should be possible if we got all actual maps as vector map, we could convert it into graph with nodes on crosses and based on distance and use it as anchors for our calculations or smth like this. it should be idempotent and same for everyone, so maybe coordinate based splits, etc.

## Context

Delta times currently work from race timing/laps; free roam is not timed by the game, and the 4.2 merge left free-roam delta support as a required follow-up (see `context/history/0010-blackbox-4.2-blackbox-merge.md` task #12 and `context/history/0007-blackbox-4.2-analyzer-merge.md` "Delta times for free roam"; CH-068 notes race-only behavior matched the PR). Free-roam deltas need a deterministic definition that does not depend on one recording or session.

## Proposed direction

- Use all actual maps as vector geometry and convert each map into a graph with nodes at intersections/crosses (and other stable anchor points) and edges carrying distance/along-track coordinates.
- Use those nodes/distances as anchors for free-roam delta calculations and splits; prefer coordinate-based splits over telemetry-only ad-hoc distances.
- Keep the result idempotent and the same for everyone: the same map/coordinate input must produce the same graph, anchors and splits across users/runs.
- Handle map/track selection from recording metadata or coordinate matching, modded maps (for example the Deadfall Junction/track 7007 case in ISSUE-0009), direction/reverse variants, and a defined fallback when no map or anchor matches.
- Define stable anchor/split keys and cover determinism with tests (same input gives identical output; different recordings on the same map share anchors).

## Desired outcome

Choose and document the vector-map -> graph -> anchor/split design, then prototype/implement free-roam delta support without changing race delta behavior.

## Documentation notes (appended 2026-12-27)

- Free-roam delta gap is recorded as a required follow-up:
  - `context/history/0007-blackbox-4.2-analyzer-merge.md`: "Delta times for free roam (PR `26dd605`)" goal includes live delta to best/newest/picked/ideal lap, saved runs/bests, backup/restore, menu section and braking point; notes free roam is not timed by the game (no lap counter/finish time), so the PR left delta and braking point out and listed only legacy free-roam runs for deletion; keep race behavior and extend to free roam.
  - `context/history/0010-blackbox-4.2-blackbox-merge.md` (task #12 / row #7) and `0008-blackbox-4.2-changelog.md` CH-068: `installDelta()` is recorder-owned and installed before feed/settings; race-only behavior matches the PR; free-roam delta support remains required follow-up.
  - `context/history/0010-blackbox-4.2-blackbox-merge.md` row #12 / CH-074: live braking-point corner guide reads raw feed and shares delta-times settings; race behavior should stay intact.
- Route/map facts already documented:
  - `context/formats/v4-blackbox.md`: `race.routeKey` (`<map>:<track>:<f or r>`) is canonical route identity; localized track names are not safe route IDs; used by `DeltaTracker.routeKey` and analyzer lap/sector matching across languages/reverse variants. V4 records `race.reverse`, `race.laps`, `race.standingStart`, `race.lapValid`, `race.aborted`, `sector.crossings/lap/n/count/ms/pb/valid`, and `info.route.*` track outline.
  - `context/history/0016-track-outline-findings.md`: feed `route` outline is a centre line with up to 256 points, >=25 m spacing, closed flag and sector shares; no width. Game track files provide `Routes*.bin` chunk `0x34121` road points with left/right width (`+0x14/+0x16`, 1/256 m), height at `+0x12`, and barrier lines in `Paths*.bin` chunk `0x3414D`. Derived `game-tracks-data.ts` covers 26 maps; added maps' widths are partly round numbers and not all verified by recordings.
  - `context/game-docs/map-data-export/README.md`: map/road data package defines per-track needs (world-coordinate vector geometry, minimap image, world->map transform/calibration, metadata key/name/map/reverse/pack/bounds), original game road network `G_ROADS` (2048 roads, 0x38-byte nodes with x/y/z and road id, joints), static loader chunk `0x34121`, `RoutesFreeRoam.bin`/`Routes<key>F.bin`, site packs for `ug1`/`rockport`/`palmont`, and warns map drawing must not change recorder/feed/site-export formats.
  - `context/history/0013-analyzer-game-verification.md`: map storage note lists map texture TPK layout, Tracks-table calibration fields (`TrackMapCalibrationOffsetX/Y`, `ZoomIn`, `MenuMapZoom*`), `Paths*.bin` markers/start line, road geometry facts and map export requirements; route geometry heuristics `R-01` (80th percentile nearest offset <35 m, forward alignment), `R-03` crossings (lateral <45 m, >400 m since last, signed step <25 m), `R-10` distance step <25 m.
  - `context/history/0003-analyzer-start-alignment.md`: documents current distance/clock alignment (`syncStarts`, `clamp`, `shared`, measured vs drawn ranges, common `X0`) and guards keeping the drawing window out of measurements; useful for deterministic start/distance logic.
  - `context/history/0028-blackbox-5.1.3-diff.md`: live delta sector splits use game sector crossings (split shown ~4 s, clean/fast/slow markers, pips, last sector at finish) and delta storage has a free-roam runs legacy group.
  - `context/history/0026-analyzer-v5-game-verification.md`: `feeds.txt` sector fields are 1-based, `valid` means clean lap, missing field is not clean; all crossings of a lap must be clean before sector times enter consistency.
- Gap: docs describe track/map geometry, widths, centreline, calibration, game sectors and race-only delta, but define no vector-map graph node/edge format, no cross/intersection node extractor, no distance-anchor/split IDs or determinism tests for free-roam deltas.

## Conclusion (2026-12-28)

Built, optional and on by default ("Delta in free roam too"). The design and what was measured are in
[HIST-0046](../history/0046-free-roam-delta.md). In short:

- graph: the game's own roads and joints of the open city; anchors: 267 fixed gates across its streets, away from
  crossings, named by their coordinates; splits: the stretch between two gates, per car and direction
- same input, same output: `src/meta/scripts/roam_gates.py` writes the same file every time, and everyone gets that file
- map choice by the feed's `map` and `track`; no gates, no delta (other cities, race tracks driven in free roam)
- race delta: untouched, with a test that a race over the same streets leaves free roam's times alone

Open for later: gates for the site's other cities need their `RoutesFreeRoam.bin`.
