# The game's outline of the track

What the page's `route` message holds, checked on recordings of 19 December 2026.

- **It is a centre line.** Up to 256 points `x y` in metres, in the same frame as
  `pos_x` / `pos_y`, one every 25 m or more, with `closed` and the sector lines as shares
  of the lap. A Catmull-Rom curve through the points lies on the driven lines.
- **It has no width, but the game's track files do** (next section). On a track that is not in
  them the analyzer draws the road solid where recorded cars had their wheels on it, and faint
  for an assumed 8 m to each side, cut back where a wheel touched a sidewalk or grass
  (`src/analyzer/replay/driven-road.ts`).
- **Surfaces do not mean "off the road".** `wheel_surface_*` names the material under each
  wheel. Whole tracks are laid as GRASS or COBBLESTONE: Bayview Speedway reports GRASS on
  the racing line. So a loose surface counts as off the road only where it is rare on
  that route (under 15 % of the samples).
- **Sector lines** are placed where the recordings crossed them. The crossing message
  arrives one frame after the line, so the sample before it is used. The outline's shares
  are the fallback.

## The road's width and the barriers (24 December 2026)

`Routes*.bin`, chunk `0x34121`: road points of 0x38 bytes. At +0x14 and +0x16 is how far the road
reaches to the left and the right of the point (1/256 m), at +0x12 its height. `0x401B70` in
`SPEED2.EXE` uses the same two numbers to tell how far a car is past the edge.
`Paths*.bin`, chunk `0x3414D`: the lines with which each race closes side roads
(`BARRIERS_<race>`, `PLAYER_BARRIERS_<race>`). The added maps have none.

`src/meta/scripts/game_tracks.py <TRACKS> <game-data>` writes `src/analyzer/replay/game-tracks-data.ts`
(26 maps, derived numbers only); `game-tracks.ts` reads it. The files are the developer's own copy
and are not in this repository.

| Recording | Wheels on ROAD | inside | under 1 m outside | further |
|---|---|---|---|---|
| Bellavista reverse (4062) | 41,183 | 41,075 | 106 | 2 |
| Bayview Speedway (4705) | 10,953 | 10,790 | 153 | 10 |

- The added maps' widths are what their makers entered, partly round numbers. No recording has
  checked them.
- At junctions the edge jumps for a few metres, so a distance to it takes the middle value over 12 m.
- Width and surface are two things: a sidewalk at a junction lies inside the width, a kerb outside
  it can be ROAD. `src/analyzer/analysis/road-edges.ts` counts the middle of the car against the width;
  "Off road" stays what the wheels stood on.
- Barriers are drawn only when asked for (`showBarriers`, off by default).

## What it is used for

The road under the lines (`src/analyzer/replay/road.ts`), corner geometry and apexes
(`src/analyzer/analysis/corner-geometry.ts`) and the generated ideal line
(`src/analyzer/replay/ideal-line.ts`). Without an outline the road is made from the laps,
apexes are judged on the reference lap, and there is no ideal line.

The ideal line is a minimum-curvature line between the road's edges, or without them between the
outermost places recorded cars drove on the road, so it is a guide and not a record of anything. It is off by default and says so under the picture.
