// The game's own track data that arrives beside the car feed: its sector
// crossings ('sector' messages) and its outline of the track ('route').
//
// A crossing is latched the way the game latches its events: `sector.crossings`
// counts up at each line and the other cells keep that line's values, so every
// column is still written on every row (REG-0003) and a crossing is the row
// where the counter rises.

import type { FeedMessage } from '@nfsu2/common/bridge/FeedBridge';

const MAX_OUTLINE_POINTS = 512;
const COORDINATE_DIGITS = 1;
const SECTOR_SHARE_DIGITS = 4;

/** The latched state of the newest sector line, in the recorder's feed spelling. */
export interface SectorCells {
  crossings: number;
  lap: number | null;
  n: number | null;
  count: number | null;
  ms: number | null;
  pb: boolean;
  valid: boolean;
}

const finiteOrNull = (value: unknown): number | null =>
  (typeof value === 'number' && Number.isFinite(value) ? value : null);

export class SectorLatch {
  private cells: SectorCells | null = null;

  reset(): void {
    this.cells = null;
  }

  update(message: FeedMessage): void {
    this.cells = {
      crossings: (this.cells?.crossings ?? 0) + 1,
      lap: finiteOrNull(message.lap),
      n: finiteOrNull(message.sector),
      count: finiteOrNull(message.sectorCount),
      ms: finiteOrNull(message.sectorTimeMs),
      pb: message.pb === true,
      valid: message.valid !== false,
    };
  }

  /** The car message with the latched crossing beside it, or the message itself before the first line. */
  addTo<Message extends object>(message: Message): Message | (Message & { sector: SectorCells }) {
    return this.cells ? { ...message, sector: this.cells } : message;
  }
}

/** The game's track outline as one-off facts: points are "x y x y …" in metres. */
export function outlineFacts(route: FeedMessage | null, track: unknown): Record<string, string> {
  if (!route || !Array.isArray(route.points)) return {};
  const isOtherTrack = route.track !== undefined && track !== undefined && String(route.track) !== String(track);
  if (isOtherTrack) return {};
  const points = (route.points as unknown[])
    .slice(0, MAX_OUTLINE_POINTS)
    .filter((point): point is number[] => Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]));
  if (points.length < 2) return {};
  const facts: Record<string, string> = {
    'route.track': String(route.track ?? ''),
    'route.closed': String(Boolean(route.closed)),
    'route.points': points
      .map((point) => `${point[0].toFixed(COORDINATE_DIGITS)} ${point[1].toFixed(COORDINATE_DIGITS)}`)
      .join(' '),
  };
  if (Array.isArray(route.sectorFracs)) {
    facts['route.sectors'] = route.sectorFracs
      .filter((share: unknown): share is number => typeof share === 'number' && Number.isFinite(share) && share >= 0 && share < 1)
      .map((share) => share.toFixed(SECTOR_SHARE_DIGITS))
      .join(' ');
  }
  return facts;
}
