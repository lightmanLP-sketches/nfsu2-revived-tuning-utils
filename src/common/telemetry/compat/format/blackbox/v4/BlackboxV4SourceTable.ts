// Temporary v4 blackbox additions while pending approval: race facts and the
// game's sector crossings. Stable v3 stays locked; v4 accumulates these fields
// in one place, including their feed-spelling aliases.
import type { JsonField, SourceTable } from '../../schema/TelemetrySchema';
import { V3_BLACKBOX_SOURCE } from '../v3/BlackboxV3SourceTable';

export const BLACKBOX_EXTRAS_V4_TEMPORARY: SourceTable = {
  // race facts in the feed's own spelling (the recorder writes snake_case)
  'race.reverse': ['race_reverse', 1],
  'race.laps': ['race_laps', 1],
  'race.position': ['race_position', 1],
  'race.routeKey': ['race_route_key', 1],
  'race.standingStart': ['race_standing_start', 1],
  'race.lapValid': ['race_lap_valid', 1],
  'race.aborted': ['race_aborted', 1],
  'race.gapAheadMs': ['race_gap_ahead_ms', 1],
  'race.gapBehindMs': ['race_gap_behind_ms', 1],
  'sector.crossings': ['sector_crossings', 1],
  'sector.lap': ['sector_lap', 1],
  'sector.n': ['sector_n', 1],
  'sector.count': ['sector_count', 1],
  'sector.ms': ['sector_ms', 1],
  'sector.pb': ['sector_pb', 1],
  'sector.valid': ['sector_valid', 1],
  // recorder CSV already writes these names
  sector_crossings: ['sector_crossings', 1],
  sector_lap: ['sector_lap', 1],
  sector_n: ['sector_n', 1],
  sector_count: ['sector_count', 1],
  sector_ms: ['sector_ms', 1],
  sector_pb: ['sector_pb', 1],
  sector_valid: ['sector_valid', 1],
};

export const V4_BLACKBOX_SOURCE: SourceTable = {
  ...V3_BLACKBOX_SOURCE,
  ...BLACKBOX_EXTRAS_V4_TEMPORARY,
};

export const V4_TEMPORARY_COLUMNS = [
  'sector_crossings', 'sector_lap', 'sector_n', 'sector_count', 'sector_ms',
  'sector_pb', 'sector_valid',
] as const;

export const V4_TEMPORARY_JSON_FIELDS: JsonField[] = V4_TEMPORARY_COLUMNS.map((name) => ({
  key: name,
  name,
  scale: 1,
}));
