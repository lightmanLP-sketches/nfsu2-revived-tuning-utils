// The game's wheel surface enum (feeds.txt, Wheels): which values are road
// variants, which mean no surface / air, and which are off the road.
export const ROAD = 'ROAD';

const ROAD_SURFACES = new Set([
  'ROAD', 'ROAD_WET', 'ROAD_DRIFT', 'ROAD_SMOKE_1', 'ROAD_SMOKE_2', 'ROAD_SMOKE_3', 'ROAD_BRIDGE',
]);

export const isRoadSurface = (surface: string): boolean => ROAD_SURFACES.has(surface);

/** `NONE` is the game's `!car` placeholder; empty means the column did not carry a surface. */
export const isMissingSurface = (surface: string): boolean => surface === '' || surface === 'NONE';

/** AIR is airborne, not a surface under the wheel. */
export const isAirSurface = (surface: string): boolean => surface === 'AIR';

export const isOffRoadSurface = (surface: string): boolean =>
  !isMissingSurface(surface) && !isAirSurface(surface) && !isRoadSurface(surface);
