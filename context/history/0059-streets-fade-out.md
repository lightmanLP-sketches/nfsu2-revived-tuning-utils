# HIST-0059 — City streets fade out instead of being cut

- **Date:** 2026-12-29
- **Area:** analyzer / replay / free roam / city streets
- **Issues:** [ISSUE-0026](../issues/0026-clean-up-free-roam-track-rendering.md), [ISSUE-0029](../issues/0029-clean-free-roam-map-cuts-at-intersections.md)
- **Replaces:** the cut described at the end of ISSUE-0019

## Decision

- How pale a street is depends on **where it is**: on the distance to the edge of the road driven, over the ground. So everything that lies on one place (lanes, turns, a street that crosses) has one shade
  there and makes one ground without seams, whatever road of the network it belongs to. The length of the way counts too, but more weakly; it is there for slip roads. Once a street is gone it does not come back.
- Closing every street exactly on the edge of its crossing was the other way. The network has no outline of a crossing: lanes end in it, turns cross it, and where it is over is a guess at each. A
  wrong guess is a hard edge in the wrong place; a fade has none.
- A strip is drawn in pieces of one shade each (14 of them), the palest first. A gradient on the canvas would need one per bend.
- It fades into what is behind the picture: the card on the page, the page's colour in a video. Real transparency would double where two pieces overlap.
- **Roundabouts** are a list of two in `game-tracks.ts`. It was found by following every road of all four networks while it turns the same way and comes back: Bayview's fountain (41 m)
  and one in Rockport (49 m) are round and level, the rest are ramps and blocks of houses.

Following ends where a street is gone, so the rules for where to cut, for the next crossing and for ending lanes on one line are no longer needed and are out.

Working it out takes as long as before (12 to 24 ms for 1.6 km). Races are drawn as before.
