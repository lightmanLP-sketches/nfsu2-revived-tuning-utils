// The game's own sector times (its 'sector' message, sent at each sector line). Kept here
// for the Delta part: it flashes each split for a few seconds and shows how this lap's
// sectors went so far as pips.

/** how long a split stays on the delta after its line (ms) */
const FLASH_MS = 4000;
const MAX_SECTORS = 8;
const DEFAULT_SECTORS = 3;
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

const finite = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const isSectorNumber = (value: unknown): value is number =>
  typeof value === 'number' && value >= 1 && value <= MAX_SECTORS;

/** Purple a new best, green quicker, amber slower; soft when not clean. */
export function splitColour(split: SectorSplit, palette: SplitPalette): string {
  if (!split.isClean) return palette.soft;
  if (split.isNewBest) return NEW_BEST_COLOUR;
  if (split.deltaMs === null) return palette.fg;
  return split.deltaMs <= 0 ? palette.go : SLOWER_COLOUR;
}

/** "49.90", or "1:45.14" from a minute on. */
export function splitTime(timeMs: number): string {
  const seconds = timeMs / 1000;
  if (seconds < 60) return seconds.toFixed(2);
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${(seconds - minutes * 60).toFixed(2).padStart(5, '0')}`;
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
  private count = DEFAULT_SECTORS;
  private lapSplits: SectorSplit[] = [];
  private last: SectorSplit | null = null;
  private crossedAt = 0;

  constructor(private readonly now: () => number = () => performance.now()) {}

  take(message: Record<string, unknown>): void {
    if (!isSectorNumber(message.sector)) return;
    if (message.track !== this.track || message.lap !== this.lap) this.lapSplits = [];
    this.track = message.track;
    this.lap = message.lap;
    this.count = isSectorNumber(message.sectorCount) ? message.sectorCount : DEFAULT_SECTORS;
    this.last = {
      number: message.sector,
      timeMs: finite(message.sectorTimeMs),
      deltaMs: finite(message.deltaMs),
      isNewBest: message.pb === true,
      isClean: message.valid !== false,
    };
    this.lapSplits[message.sector - 1] = this.last;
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
