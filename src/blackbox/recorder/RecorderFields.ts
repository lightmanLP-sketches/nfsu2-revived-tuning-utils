// The recorder writes every approved car field exactly as the game sent it.
// Extra fields are listed in one place so a field decision changes one list.
// Feed fields recorded in addition to the car message's own whitelist.
export const EXTRA_FIELDS = [
  'race.driftScore',
  'race.kind',
  'race.lap',
  'race.lastLap',
  'race.name',
  'race.progress',
  'track',
  'map',
  'district',
  // recorder decisions for the future merge: approved extras
  'state.finished',
  'race.lapTime',
  'race.raceTime',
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
] as const;
