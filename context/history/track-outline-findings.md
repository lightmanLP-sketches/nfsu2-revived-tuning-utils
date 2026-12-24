# The game's outline of the track

What the page's `route` message holds, checked on recordings of 19 December 2026.

- **It is a centre line.** Up to 256 points `x y` in metres, in the same frame as
  `pos_x` / `pos_y`, one every 25 m or more, with `closed` and the sector lines as shares
  of the lap. A Catmull-Rom curve through the points lies on the driven lines.
- **It has no width.** Nothing in the feed says how wide the road is or where its
  sidewalks, grass, barriers and walls are. The analyzer draws it
  solid where recorded cars had their wheels on the road, and faint for an assumed 8 m to
  each side, cut back where a wheel touched a sidewalk or grass
  (`src/analyzer/replay/driven-road.ts`).
- **Surfaces do not mean "off the road".** `wheel_surface_*` names the material under each
  wheel. Whole tracks are laid as GRASS or COBBLESTONE: Bayview Speedway reports GRASS on
  the racing line. So a loose surface counts as off the road only where it is rare on
  that route (under 15 % of the samples).
- **Sector lines** are placed where the recordings crossed them. The crossing message
  arrives one frame after the line, so the sample before it is used. The outline's shares
  are the fallback.

## What it is used for

The road under the lines (`src/analyzer/replay/road.ts`), corner geometry and apexes
(`src/analyzer/analysis/corner-geometry.ts`) and the generated ideal line
(`src/analyzer/replay/ideal-line.ts`). Without an outline the road is made from the laps,
apexes are judged on the reference lap, and there is no ideal line.

The ideal line is a minimum-curvature line between the outermost places recorded cars drove
on the road, so it is a guide and not a record of anything. It is off by default and says so under the picture.
