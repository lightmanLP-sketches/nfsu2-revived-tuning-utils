// Recorder feed keys are game-message names mapped to canonical columns. The
// versioned compat source tables own the shared mappings; this table only adds
// the feed-only aliases that the recorder writes directly and is built from
// those tables so the two sides cannot drift.
import type { SourceTable } from '../schema/TelemetrySchema';
import { BLACKBOX_SOURCE } from './v1/BlackboxV1SourceTable';
import { EXTRA_SOURCE_V2 } from './v2/BlackboxV2SourceTable';
import { BLACKBOX_EXTRAS_V3 } from './v3/BlackboxV3SourceTable';
import { BLACKBOX_EXTRAS_V4_TEMPORARY } from './v4/BlackboxV4SourceTable';

const IDENTITY_FEED_FIELDS = [
  'frame', 'rpm', 'gear', 'throttle', 'brake', 'handbrake', 'steer', 'clutch',
  'nitrous', 'boost', 'yaw', 'pitch', 'roll',
] as const;

const RECORDER_ONLY_FEED_FIELDS: SourceTable = {
  ...Object.fromEntries(IDENTITY_FEED_FIELDS.map((field) => [field, [field, 1] as [string, number]])),
  'velLocal.0': ['vel_local_x', 1],
  'velLocal.1': ['vel_local_y', 1],
  'velLocal.2': ['vel_local_z', 1],
  'events.lapsCompleted': ['laps_completed', 1],
  'events.raceFinishes': ['race_finishes', 1],
};

const combined: SourceTable = {
  ...BLACKBOX_SOURCE,
  ...EXTRA_SOURCE_V2,
  ...BLACKBOX_EXTRAS_V3,
  ...RECORDER_ONLY_FEED_FIELDS,
};

// v4 fields belong to the temporary recorder table, not the locked v3 one.
for (const field of Object.keys(BLACKBOX_EXTRAS_V4_TEMPORARY)) delete combined[field];

export const RECORDER_V3_FEED_SOURCE: SourceTable = combined;
