// Shared reading of the game's sector observations: the same sector message is
// consumed by the recorder and the live overlay, and the analyzer reads the
// corresponding recorded columns.

export const DEFAULT_SECTOR_COUNT = 3;
export const MAX_SECTOR_COUNT = 8;

export interface SectorObservation {
  sector: number;
  sectorCount: number;
  timeMs: number | null;
  isSessionBest: boolean;
  isClean: boolean;
}

export interface LiveSectorObservation extends SectorObservation {
  track: unknown;
  lap: unknown;
  deltaMs: number | null;
}

export function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function isSectorNumber(value: unknown): value is number {
  return typeof value === 'number' && value >= 1 && value <= MAX_SECTOR_COUNT;
}

/** The game's sector message fields, or null when it is not a sector crossing. */
export function readSectorObservation(message: Record<string, unknown>): LiveSectorObservation | null {
  if (!isSectorNumber(message.sector)) return null;
  return {
    sector: message.sector,
    sectorCount: isSectorNumber(message.sectorCount) ? message.sectorCount : DEFAULT_SECTOR_COUNT,
    timeMs: finiteNumber(message.sectorTimeMs),
    deltaMs: finiteNumber(message.deltaMs),
    isSessionBest: message.pb === true,
    isClean: message.valid !== false,
    track: message.track,
    lap: message.lap,
  };
}

/** A lap time in seconds as "49.90" or "1:45.14", rounding before the minute split. */
export function formatClockTime(seconds: number): string {
  const rounded = Math.round(seconds * 100) / 100;
  if (rounded < 60) return rounded.toFixed(2);
  const minutes = Math.floor(rounded / 60);
  return `${minutes}:${(rounded - minutes * 60).toFixed(2).padStart(5, '0')}`;
}
