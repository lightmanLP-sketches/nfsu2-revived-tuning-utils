// Normalized car-feed message consumed by the delta race tracker. Parsing at
// the feed boundary keeps the timing state machine typed and free of `any`.
const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export interface CarState {
  paused: boolean;
  replay: boolean;
  finished: boolean;
  countdown: boolean;
  roam: boolean;
  driving: boolean;
}

export interface RaceInfo {
  kind?: string;
  name?: string;
  reverse: boolean;
  lap?: number;
  laps?: number;
  lapValid?: boolean;
  aborted: boolean;
  routeKey?: string;
  standingStart?: boolean;
  lastLap?: number;
}

export interface CarMessage {
  time: number;
  pos: number[];
  speed: number;
  throttle?: unknown;
  brake?: unknown;
  handbrake?: unknown;
  nitrousOn: boolean;
  carKey?: string;
  carModel: string;
  track?: unknown;
  map?: unknown;
  state: CarState;
  race?: RaceInfo;
  events?: { lapsCompleted?: number; resets?: number };
  /** where the game says the car is, in words: a district, a region or a canyon; '' when it does not say */
  place: string;
}

function readState(value: unknown): CarState {
  const state = isRecord(value) ? value : {};
  return {
    paused: Boolean(state.paused),
    replay: Boolean(state.replay),
    finished: Boolean(state.finished),
    countdown: Boolean(state.countdown),
    roam: Boolean(state.roam),
    driving: Boolean(state.driving),
  };
}

function readEvents({ lapsCompleted, resets }: Record<string, unknown>): CarMessage['events'] {
  return {
    ...(typeof lapsCompleted === 'number' ? { lapsCompleted } : {}),
    ...(typeof resets === 'number' ? { resets } : {}),
  };
}

const words = (value: unknown): string => (typeof value === 'string' ? value.replace(/[<>&"|]/g, '').trim().slice(0, 60) : '');

function readPlace(value: Record<string, unknown>): string {
  const mode = isRecord(value.mode) && isRecord(value.mode.canyon) ? value.mode.canyon : {};
  return words(mode.name) || words(value.district) || words(value.area);
}

function readRace(value: unknown): RaceInfo | undefined {
  if (!isRecord(value)) return undefined;
  const race: RaceInfo = {
    reverse: Boolean(value.reverse),
    aborted: value.aborted === true,
  };
  if (typeof value.kind === 'string') race.kind = value.kind;
  if (typeof value.name === 'string') race.name = value.name;
  if (typeof value.lap === 'number') race.lap = value.lap;
  if (typeof value.laps === 'number') race.laps = value.laps;
  if (typeof value.lapValid === 'boolean') race.lapValid = value.lapValid;
  if (typeof value.routeKey === 'string') race.routeKey = value.routeKey;
  if (typeof value.standingStart === 'boolean') race.standingStart = value.standingStart;
  if (typeof value.lastLap === 'number') race.lastLap = value.lastLap;
  return race;
}

export function readCarMessage(value: unknown): CarMessage | null {
  if (!isRecord(value)) return null;
  const position = value.pos;
  if (!position || typeof value.time !== 'number' || !Array.isArray(position)) return null;
  const race = readRace(value.race);
  const events = isRecord(value.events) ? readEvents(value.events) : undefined;
  return {
    time: value.time,
    pos: position.map((coordinate) => Number(coordinate)),
    speed: typeof value.speed === 'number' ? value.speed : 0,
    throttle: value.throttle,
    brake: value.brake,
    handbrake: value.handbrake,
    nitrousOn: Boolean(value.nitrousOn),
    carKey: typeof value.carKey === 'string' ? value.carKey : value.carKey === undefined ? undefined : String(value.carKey),
    carModel: typeof value.carModel === 'string' ? value.carModel : '',
    track: value.track,
    map: value.map,
    state: readState(value.state),
    race,
    events,
    place: readPlace(value),
  };
}
