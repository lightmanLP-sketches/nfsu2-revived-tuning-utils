# ISSUE-0011 — Free-roam delta times need deterministic map anchors/splits

- **Source:** developer
- **Kind:** task
- **Status:** open
- **Area:** delta times / free roam / maps / vector geometry / anchors

## Complaint

> we should find way to work with deltas in free-roam. it should be possible if we got all actual maps as vector map, we could convert it into graph with nodes on crosses and based on distance and use it as anchors for our calculations or smth like this. it should be idempotent and same for everyone, so maybe coordinate based splits, etc.

## Context

Delta times currently work from race timing/laps; free roam is not timed by the game, and the 4.2 merge left free-roam delta support as a required follow-up (see `context/history/blackbox-4.2-blackbox-merge.md` task #12 and `context/history/blackbox-4.2-analyzer-merge.md` "Delta times for free roam"; CH-068 notes race-only behavior matched the PR). Free-roam deltas need a deterministic definition that does not depend on one recording or session.

## Proposed direction

- Use all actual maps as vector geometry and convert each map into a graph with nodes at intersections/crosses (and other stable anchor points) and edges carrying distance/along-track coordinates.
- Use those nodes/distances as anchors for free-roam delta calculations and splits; prefer coordinate-based splits over telemetry-only ad-hoc distances.
- Keep the result idempotent and the same for everyone: the same map/coordinate input must produce the same graph, anchors and splits across users/runs.
- Handle map/track selection from recording metadata or coordinate matching, modded maps (for example the Deadfall Junction/track 7007 case in ISSUE-0009), direction/reverse variants, and a defined fallback when no map or anchor matches.
- Define stable anchor/split keys and cover determinism with tests (same input gives identical output; different recordings on the same map share anchors).

## Desired outcome

Choose and document the vector-map -> graph -> anchor/split design, then prototype/implement free-roam delta support without changing race delta behavior.
