// The game's own outline of the track (its 'route' message), an optional
// one-off block on the take's first row: `info_route_*`. Points are metres in
// the same frame as pos_x / pos_y.
import type { RunColumns } from './model';

export interface TrackOutline {
  track: string;
  closed: boolean;
  points: [number, number][];
  /** the game's sector lines as shares of the lap, 0 to 1 */
  sectorShares: number[];
}

const PREFIX = 'info_route_';

const numbersIn = (text: string): number[] => text.trim().split(/\s+/).map(Number).filter(Number.isFinite);

/** Reads the outline and removes its columns, so they are never taken for car facts. */
export function takeTrackOutline(c: RunColumns): TrackOutline | null {
  const first = (name: string): string => String(c[PREFIX + name]?.[0] ?? '');
  const coordinates = numbersIn(first('points'));
  const closed = first('closed');
  const outline: TrackOutline = {
    track: first('track'),
    closed: closed === 'true' || closed === '1',
    points: [],
    sectorShares: numbersIn(first('sectors')).filter((share) => share > 0 && share < 1).sort((a, b) => a - b),
  };
  for (let i = 0; i + 1 < coordinates.length; i += 2) outline.points.push([coordinates[i], coordinates[i + 1]]);
  for (const column of Object.keys(c)) if (column.startsWith(PREFIX)) delete c[column];
  return outline.points.length > 1 ? outline : null;
}
