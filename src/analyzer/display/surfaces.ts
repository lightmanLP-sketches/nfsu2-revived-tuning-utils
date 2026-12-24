// The surfaces the game names under each wheel: their colours, and the one that
// speaks for a car or an axle.
import type { RunColumns } from '../model';
import { isRoadSurface, ROAD } from '../analysis/surfaces';

const COLOURS: Record<string, string> = {
  DIRT: '#a0703c', GRAVEL: '#b89a6a', SIDEWALK: '#e8d36a', GRASS: '#4caf50', WATER: '#3b9fe0', AIR: '#8fd3ff',
};
const OTHER = '#b45cff';
export { ROAD };
export const ALL_WHEELS = [0, 1, 2, 3];

export const surfaceColour = (surface: string): string => COLOURS[surface] ?? OTHER;
export const surfaceName = (surface: string): string => (surface === 'AIR' ? 'in the air' : surface.toLowerCase());

/** The first of these wheels that is not on a road surface speaks for them; ROAD when all are. */
export function surfaceUnder(c: RunColumns, sample: number, wheels: number[] = ALL_WHEELS): string {
  const surfaces = wheels.map((wheel) => String(c['wheel_surface_' + wheel]?.[sample] ?? ''));
  return surfaces.find((surface) => surface !== '' && !isRoadSurface(surface)) ?? ROAD;
}
