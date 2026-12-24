// Track outline kept in its own entry of the compressed telemetry ZIP, apart
// from meta.json and the Parquet frame table.
import type { TelemetryCell, TelemetryColumns } from '../../format/schema/TelemetrySchema';

export const TRACK_ENTRY = 'track.json';

export interface CompressedTrack {
  track?: string;
  closed?: string;
  points?: string;
  sectors?: string;
}

const TRACK_FIELDS = ['track', 'closed', 'points', 'sectors'] as const;
const ROUTE_PREFIX = 'info_route_';

export function isTrackColumn(name: string): boolean {
  return name.startsWith(ROUTE_PREFIX);
}

function routeColumnName(field: string): string {
  return ROUTE_PREFIX + field;
}

export function trackFileFromColumns(columns: TelemetryColumns): CompressedTrack | null {
  const track: CompressedTrack = {};
  for (const field of TRACK_FIELDS) {
    const values = columns[routeColumnName(field)];
    const value = values?.[0];
    if (value !== undefined && value !== null && value !== '') track[field] = String(value);
  }
  return Object.keys(track).length ? track : null;
}

export function trackColumnsFromFile(track: CompressedTrack, rowCount: number): TelemetryColumns {
  const columns: TelemetryColumns = {};
  const empty = (): TelemetryCell[] => [...Array(Math.max(0, rowCount - 1)).fill('')];
  for (const field of TRACK_FIELDS) {
    const value = track[field];
    if (typeof value !== 'string') continue;
    columns[routeColumnName(field)] = [value, ...empty()];
  }
  return columns;
}

export function parseTrackFile(text: string): CompressedTrack {
  const raw: unknown = JSON.parse(text);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('track.json must contain an object');
  }
  const source = raw as Record<string, unknown>;
  const track: CompressedTrack = {};
  for (const field of TRACK_FIELDS) {
    const value = source[field];
    if (value === undefined) continue;
    if (typeof value !== 'string') throw new Error('track.json field ' + field + ' must be a string');
    track[field] = value;
  }
  return track;
}

export function serializeTrackFile(track: CompressedTrack): string {
  return JSON.stringify(track);
}
