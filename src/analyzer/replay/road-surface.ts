// Which recorded points of a lap were off the road. The game names the material under
// each wheel, not whether it is the track: some tracks are laid as GRASS or COBBLESTONE
// all the way round. So a loose surface only counts as off the road where it is the
// exception on this route.
import type { RoadLineColumns } from './road';
import { isOffRoadSurface } from '../analysis/surfaces';

const EXCEPTION_SHARE = 0.15;
const WHEELS = [0, 1, 2, 3];
const surfaceColumn = (wheel: number): string => 'wheel_surface_' + wheel;

/** The surfaces that are off the road on this route: loose, and rare in these laps. */
export function offRoadSurfaces(laps: { c: RoadLineColumns }[]): Set<string> {
  const counts = new Map<string, number>();
  let total = 0;
  for (const { c } of laps) {
    const columns = WHEELS.map((wheel) => c[surfaceColumn(wheel)] ?? []);
    for (let i = 0; i < (columns[0]?.length ?? 0); i += 4) {
      for (const surfaces of columns) {
        const surface = surfaces[i];
        if (!surface) continue;
        counts.set(String(surface), (counts.get(String(surface)) ?? 0) + 1);
        total++;
      }
    }
  }
  return new Set([...counts].filter(([surface, count]) => isOffRoadSurface(surface) && count < EXCEPTION_SHARE * total).map(([surface]) => surface));
}

/** A wheel was on one of those surfaces. A jump goes over them, so the air is not off the road. */
export const isOffRoad = (c: RoadLineColumns, i: number, surfaces: Set<string>): boolean =>
  surfaces.size > 0 && WHEELS.some((wheel) => surfaces.has(String(c[surfaceColumn(wheel)]?.[i] ?? '')));
