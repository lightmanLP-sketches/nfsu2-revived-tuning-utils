// The game's own track data that arrives beside the car feed: its sector
// crossings ('sector' messages) and its outline of the track ('route').
//
// A sector crossing is an event: its cells are written only on the row where
// the crossing actually happened, leaving other rows blank so repeated
// latched values do not bloat every recording. The analyzer already understands
// one filled row per crossing.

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
  private pending = false;

  reset(): void {
    this.cells = null;
    this.pending = false;
  }

  update(message: any): void {
    this.cells = {
      crossings: (this.cells?.crossings ?? 0) + 1,
      lap: finiteOrNull(message.lap),
      n: finiteOrNull(message.sector),
      count: finiteOrNull(message.sectorCount),
      ms: finiteOrNull(message.sectorTimeMs),
      pb: message.pb === true,
      valid: message.valid !== false,
    };
    this.pending = true;
  }

  /** The car message with the newest crossing beside it once, or the message itself on other rows. */
  addTo<Message extends object>(message: Message): Message | (Message & { sector: SectorCells }) {
    if (!this.cells || !this.pending) return message;
    this.pending = false;
    return { ...message, sector: this.cells };
  }
}

/** The game's track outline as one-off facts: points are "x y x y …" in metres. */
export function outlineFacts(route: any, track: unknown): Record<string, string> {
  if (!route || !Array.isArray(route.points)) return {};
  const isOtherTrack = route.track !== undefined && track !== undefined && String(route.track) !== String(track);
  if (isOtherTrack) return {};
  const points: number[][] = route.points
    .slice(0, MAX_OUTLINE_POINTS)
    .filter((point: unknown) => Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]));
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
      .filter((share: unknown) => Number.isFinite(share))
      .map((share: number) => share.toFixed(SECTOR_SHARE_DIGITS))
      .join(' ');
  }
  return facts;
}
