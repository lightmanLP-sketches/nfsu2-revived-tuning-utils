// v2-blackbox extras in feed spelling.
import type { SourceTable } from '../../schema/TelemetrySchema';
import { BLACKBOX_SOURCE } from '../v1/BlackboxV1SourceTable';

export const EXTRA_SOURCE_V2: SourceTable = {
  'race.reverse': ['race_reverse', 1],
  track: ['track', 1],
  map: ['map', 1],
  district: ['district', 1],
  'state.finished': ['state_finished', 1],
  'wheels.ground.0': ['wheel_ground_0', 1],
  'wheels.ground.1': ['wheel_ground_1', 1],
  'wheels.ground.2': ['wheel_ground_2', 1],
  'wheels.ground.3': ['wheel_ground_3', 1],
  'events.impactDir.2': ['events_impact_dir_z', 1],
};

export const V2_BLACKBOX_SOURCE: SourceTable = { ...BLACKBOX_SOURCE, ...EXTRA_SOURCE_V2 };
