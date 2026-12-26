import { DEFAULT_SECTOR_COUNT, formatClockTime, readSectorObservation } from '@nfsu2/common/telemetry/SectorObservation';
// The game's own sector times (its 'sector' message, sent at each sector line). Kept here
// for the Delta part: it flashes each split for a few seconds and shows how this lap's
// sectors went so far as pips.

/** how long a split stays on the delta after its line (ms) */
const FLASH_MS = 4000;
const NEW_BEST_COLOUR = '#b45cff';
const SLOWER_COLOUR = '#f0b43c';


export interface SectorSplit {
  number: number;
  timeMs: number | null;
  /** against your best of that sector this session */
  deltaMs: number | null;
  isNewBest: boolean;
  isClean: boolean;
}

interface SplitPalette { fg: string; soft: string; go: string }

/** Purple a new best, green quicker, amber slower; soft when not clean. */
export function splitColour(split: SectorSplit, palette: SplitPalette): string {
  if (!split.isClean) return palette.soft;
  if (split.isNewBest) return NEW_BEST_COLOUR;
  if (split.deltaMs === null) return palette.fg;
  return split.deltaMs <= 0 ? palette.go : SLOWER_COLOUR;
}

/** "49.90", or "1:45.14" from a minute on. */
export function splitTime(timeMs: number): string {
  return formatClockTime(timeMs / 1000);
}

export function splitGap(split: SectorSplit): string {
  if (!split.isClean) return 'not clean';
  if (split.deltaMs === null) return split.isNewBest ? 'first' : '';
  return `${split.deltaMs <= 0 ? '−' : '+'}${Math.abs(split.deltaMs / 1000).toFixed(2)}`;
}

export class SectorSplits {
  /** the Delta times setting "Flash the game's sector times" */
  enabled = true;
  private track: unknown = null;
  private lap: unknown = null;
  private count = DEFAULT_SECTOR_COUNT;
  private lapSplits: SectorSplit[] = [];
  private last: SectorSplit | null = null;
  private crossedAt = 0;

  constructor(private readonly now: () => number = () => performance.now()) {}

  take(message: Record<string, unknown>): void {
    const observation = readSectorObservation(message);
    if (!observation) return;
    if (observation.track !== this.track || observation.lap !== this.lap) this.lapSplits = [];
    this.track = observation.track;
    this.lap = observation.lap;
    this.count = observation.sectorCount;
    this.last = {
      number: observation.sector,
      timeMs: observation.timeMs,
      deltaMs: observation.deltaMs,
      isNewBest: observation.isSessionBest,
      isClean: observation.isClean,
    };
    this.lapSplits[observation.sector - 1] = this.last;
    this.crossedAt = this.now();
  }

  /** The split of the line just crossed, while it is fresh. One without a time is not shown. */
  flash(withinMs = FLASH_MS): SectorSplit | null {
    const isFresh = this.enabled && this.now() - this.crossedAt < withinMs;
    return isFresh && this.last?.timeMs != null ? this.last : null;
  }

  /** This lap's sectors, one entry per sector; undefined for a line not crossed yet. */
  lapSoFar(): (SectorSplit | undefined)[] {
    return this.lapSplits.length ? Array.from({ length: this.count }, (_, index) => this.lapSplits[index]) : [];
  }
}
