// The recorder writes every approved car field exactly as the game sent it.
// Extra fields are listed in one place so a field decision changes one list.
// Feed fields recorded in addition to the car message's own whitelist.
/** Recorder format: v3 is locked; v4 is temporary until its added fields are approved. */
export const RECORDER_FORMAT = { id: 'v4-blackbox', version: 4, status: 'temporary' } as const;

/** v3 approved extras, locked. Do not add fields here. */
export const EXTRA_FIELDS_V3 = [
  'race.driftScore',
  'race.kind',
  'race.lap',
  'race.lastLap',
  'race.name',
  'race.progress',
  'track',
  'map',
  'district',
  'state.finished',
  'race.lapTime',
  'race.raceTime',
] as const;

/** Temporary v4 additions (pending approval); each row is justified in context/formats/v4-blackbox.md. */
export const EXTRA_FIELDS_V4_TEMPORARY = [
  'race.reverse',
  'race.laps',
  'race.position',
  'race.routeKey',
  'race.standingStart',
  'race.lapValid',
  'race.aborted',
  'race.gapAheadMs',
  'race.gapBehindMs',
  // approved for 5.x (context/history/blackbox-5-port.md): the game's sector crossings
  'sector.crossings',
  'sector.lap',
  'sector.n',
  'sector.count',
  'sector.ms',
  'sector.pb',
  'sector.valid',
] as const;

export const EXTRA_FIELDS = [
  ...EXTRA_FIELDS_V3,
  ...EXTRA_FIELDS_V4_TEMPORARY,
] as const;

export const MAX_ROWS = 300000;
export const FEED_EVENT = 'nfsu2-blackbox-feed';
export const FEED_LISTENER_EVENT = 'nfsu2-blackbox-feed';

// The car's own fields: only these are recorded, with their children. Envelope,
// game state, race/police state, position, view and weather stay out.
export const CAR_FIELDS = [
  'frame', 'time', 'dt', 'car', 'carModel', 'carKey',
  'speed', 'speedFwd', 'distance',
  'rpm', 'rpmIdle', 'rpmRedline', 'rpmMax', 'gear', 'manual',
  'throttle', 'brake', 'handbrake', 'steer', 'steerAngle', 'clutch',
  'engineLoad', 'nitrous', 'nitrousOn', 'turbo', 'boost',
  'lights', 'signals', 'body', 'hydraulics', 'horn', 'neon', 'damage',
  'pos', 'vel', 'velLocal', 'accel', 'angVel', 'yaw', 'pitch', 'roll',
  'airborne', 'slipAngle', 'wheels',
  'drift', 'cruise',
  'events.shiftsUp', 'events.shiftsDown', 'events.impacts',
  'events.impactDv', 'events.impactDir', 'events.impactSpeed',
  'events.impactWith', 'events.landings', 'events.landingSpeed',
  'events.landingAir', 'events.nitrousStarts', 'events.resets',
  'events.repairs',
  ...EXTRA_FIELDS,
] as const;

// Facts from the game's car-info message. Name, rating, stance and cosmetic
// dyno fields are intentionally not recorded.
export const CAR_INFO_FIELDS = [
  'drivetrain', 'rearShare', 'mass', 'power', 'topSpeed', 'gears',
  'gearRatios', 'reverseRatio', 'finalDrive', 'curve', 'nitrousMax',
  'boostMax', 'dyno',
  // approved for 5.x (context/history/blackbox-5-port.md): the parts fitted, tier 0 to 3
  'upgrades',
] as const;

// Feed field -> recorder column names come from the shared compat source
// tables; v4 extras remain a separate temporary table.
import { BLACKBOX_EXTRAS_V4_TEMPORARY } from '../../common/telemetry/compat/format/blackbox/v4/BlackboxV4SourceTable';
import { RECORDER_V3_FEED_SOURCE } from '../../common/telemetry/compat/format/blackbox/RecorderFeedSource';

export const V3_COLUMN: Record<string, [string, number]> = RECORDER_V3_FEED_SOURCE;

const v4Columns: Record<string, [string, number]> = {};
for (const feedField of EXTRA_FIELDS_V4_TEMPORARY) {
  const mapping = BLACKBOX_EXTRAS_V4_TEMPORARY[feedField];
  if (mapping) v4Columns[feedField] = mapping;
}
export const V4_COLUMN_TEMPORARY: Record<string, [string, number]> = v4Columns;

export function v3Column(feedKey: string): string {
  return V3_COLUMN[feedKey]?.[0] ?? feedKey;
}

export function v3Scale(feedKey: string): number {
  return V3_COLUMN[feedKey]?.[1] ?? 1;
}

export function v4Column(feedKey: string): string {
  return V4_COLUMN_TEMPORARY[feedKey]?.[0] ?? v3Column(feedKey);
}

export function v4Scale(feedKey: string): number {
  return V4_COLUMN_TEMPORARY[feedKey]?.[1] ?? v3Scale(feedKey);
}

/** Map a feed key using the active recorder format version. */
export function recorderColumn(feedKey: string): string {
  return RECORDER_FORMAT.version >= 4 ? v4Column(feedKey) : v3Column(feedKey);
}

export function recorderScale(feedKey: string): number {
  return RECORDER_FORMAT.version >= 4 ? v4Scale(feedKey) : v3Scale(feedKey);
}
