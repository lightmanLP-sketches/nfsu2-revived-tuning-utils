// Blackbox keeps every car feed message as raw CSV: every field the feed sends,
// exactly as sent. No calculations and no derived columns. Race and place
// columns that hardly change are written where they change, and the car's facts
// (from car-info) go on the first row only.
import { columnsOf, rowFrom, makeCsv } from '../../lib/csv';

export const FEED_EVENT = 'nfsu2-blackbox-feed';
export const MAX_ROWS = 300000;

// The car's own fields: only these are recorded, with their children. Every
// other part of the car message is left out - the feed envelope, the game
// state, the race and police, where the car is, the view and the weather.
// A car field the game adds later is ignored until it is listed here.
export const CAR_FIELDS = [
  // frame and car
  'frame', 'time', 'dt', 'car', 'carModel', 'carKey',
  // engine and controls
  'speed', 'speedFwd', 'distance',
  'rpm', 'rpmIdle', 'rpmRedline', 'rpmMax', 'gear', 'manual',
  'throttle', 'brake', 'handbrake', 'steer', 'steerAngle', 'clutch',
  'engineLoad', 'nitrous', 'nitrousOn', 'turbo', 'boost',
  // lamps, body and damage
  'lights', 'signals', 'body', 'horn', 'neon', 'damage',
  // motion and wheels
  'pos', 'vel', 'velLocal', 'accel', 'angVel', 'yaw', 'pitch', 'roll',
  'airborne', 'slipAngle', 'wheels',
  // driving modes
  'drift', 'cruise',
  // the car's events, without the police ones
  'events.shiftsUp', 'events.shiftsDown', 'events.impacts',
  'events.impactDv', 'events.impactDir', 'events.impactSpeed',
  'events.impactWith', 'events.landings', 'events.landingSpeed',
  'events.landingAir', 'events.nitrousStarts', 'events.resets',
  'events.repairs',
  // speedometer units and the controller in use
  'units', 'input.device', 'input.family',
  // which race, where, and whether the game was counting down, over or paused
  'race', 'track', 'map', 'district',
  'state.race', 'state.countdown', 'state.finished', 'state.paused',
  'state.driving', 'state.replay',
];

// These hardly ever change, so they are written only on the row where they
// change ('~' marks a value that became empty) instead of 60 times a second.
// Every other column is written on every row, exactly as before.
export const ON_CHANGE = [
  'race.kind', 'race.name', 'race.reverse', 'race.laps', 'race.length',
  'track', 'map', 'district', 'units', 'input.device', 'input.family',
];

// Facts about the car from the feed's car-info message. They are written on
// the first row only, as info.* columns at the end, so a tune can be told
// apart later: power, torque curve, gearing, weight, nitrous, Dyno slot, stance.
export const CAR_FACTS = [
  'name', 'drivetrain', 'rearShare', 'mass', 'rating', 'topSpeed', 'power',
  'curve', 'gears', 'gearRatios', 'reverseRatio', 'finalDrive', 'nitrousMax',
  'boostMax', 'dyno', 'stance',
];

/** Turns the ON_CHANGE columns into written-on-change cells, in place. */
export function onlyChanges(columns: string[], rows: string[][]): void {
  ON_CHANGE.forEach((name) => {
    const index = columns.indexOf(name);
    if (index < 0) return;
    let previous = '';
    rows.forEach((row) => {
      const value = row[index];
      row[index] = value === previous ? '' : value === '' ? '~' : value;
      previous = value;
    });
  });
}

/** Adds the car facts and the wall-clock start as info.* columns, first row only. */
export function addCarFacts(columns: string[], rows: string[][], info: any, recordedAt: string): void {
  const facts: Record<string, string> = { 'info.recordedAt': recordedAt };
  if (info) {
    const names = columnsOf(info, CAR_FACTS);
    const values = rowFrom(info, names);
    names.forEach((name, i) => { facts['info.' + name] = values[i]; });
  }
  Object.keys(facts).forEach((name) => {
    columns.push(name);
    rows.forEach((row, i) => row.push(i ? '' : facts[name]));
  });
}

/** Where a take was driven, for its suggested file name. */
export interface Place { place: string; roam: boolean; car: string }

export function notePlace(p: Place, message: any): void {
  const r = message.race;
  if (r && r.kind && r.kind !== 'none' && r.name) { p.place = r.name + (r.reverse ? ' reverse' : ''); p.roam = false; }
  else if (!p.place || p.roam) { p.place = message.district ? message.district + ' free roam' : 'Free roam'; p.roam = true; }
  if (message.carModel) p.car = String(message.carModel);
}

/** "Olympic Square reverse - 240SX 2026-12-14_23-30-05", or the old name when nothing is known. */
export function suggestedName(p: Place, d = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}_${two(d.getHours())}-${two(d.getMinutes())}-${two(d.getSeconds())}`;
  const words = [p.place, p.car].filter(Boolean).join(' - ')
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return (words ? words + ' ' : 'nfsu2-blackbox-') + stamp;
}

export interface RecorderState {
  feedReady: boolean;
  latestMessage: any;
  columns: string[] | null;
  rows: any[][];
  recording: boolean;
  startedAt: number;
  lastRowCount: number;
  lastDurationMs: number;
  csv: string;
  fileName: string;
  armed: boolean;
  /** car-info messages by carKey, and the newest one */
  carInfo: Map<any, any>;
  lastCarInfo: any;
  carKey: any;
  recordedAt: string;
  place: Place;
}

export interface AutoStart {
  checked: boolean;
}

export function createRecorder(autoStart: AutoStart) {
  const state: RecorderState = {
    feedReady: false,
    latestMessage: null,
    columns: null,
    rows: [],
    recording: false,
    startedAt: 0,
    lastRowCount: 0,
    lastDurationMs: 0,
    csv: '',
    fileName: '',
    armed: false,
    carInfo: new Map(),
    lastCarInfo: null,
    carKey: null,
    recordedAt: '',
    place: { place: '', roam: false, car: '' },
  };
  const onChange: Array<() => void> = [];
  const notify = () => onChange.forEach((fn) => fn());

  function start(): void {
    if (state.recording) return;
    state.recording = true;
    state.columns = null;
    state.rows = [];
    // The last finished take stays downloadable until a new Stop replaces it.
    state.startedAt = performance.now();
    state.lastRowCount = 0;
    state.lastDurationMs = 0;
    state.recordedAt = new Date().toISOString();
    state.carKey = null;
    state.place = { place: '', roam: false, car: '' };
    notify();
  }

  function buildCsv(): string {
    const columns = (state.columns || []).slice();
    const rows = state.rows;
    if (!rows.length) return makeCsv(columns, rows);
    onlyChanges(columns, rows);
    // The car-info of the car driven, never another car's.
    const info = state.carInfo.get(state.carKey) || state.lastCarInfo;
    const own = info && (info.carKey === undefined || info.carKey === state.carKey) ? info : null;
    addCarFacts(columns, rows, own, state.recordedAt);
    return makeCsv(columns, rows);
  }

  function stop(): void {
    if (!state.recording) return;
    state.recording = false;
    state.lastRowCount = state.rows.length;
    state.lastDurationMs = performance.now() - state.startedAt;
    state.csv = buildCsv();
    state.fileName = suggestedName(state.place) + '.csv';
    state.rows = [];
    state.armed = false; // do not auto-start again until the car has stood still
    notify();
  }

  // While a new take is recording, the CSV button still holds the previous one:
  // its name says so (-prev-) so an old file cannot pass for this run.
  function outputFileName(): string {
    if (!state.recording) return state.fileName;
    return state.fileName.startsWith('nfsu2-blackbox-')
      ? state.fileName.replace('nfsu2-blackbox-', 'nfsu2-blackbox-prev-')
      : 'previous - ' + state.fileName;
  }

  function handleCarMessage(message: any): void {
    state.feedReady = true;
    state.latestMessage = message;

    // Auto only arms again after the car has stood still: stopping a recording
    // mid-run does not start a new one while still rolling.
    if (!message.car || typeof message.speed !== 'number' || message.speed <= 1) {
      state.armed = true;
    }

    if (!state.recording) {
      // Start when the car actually moves, not when it spawns on the grid.
      // One shot: firing turns the option off, so it never starts on its own
      // again until it is ticked again.
      const shouldAutoStart =
        autoStart.checked &&
        state.armed &&
        message.car &&
        message.state &&
        message.state.driving &&
        typeof message.speed === 'number' &&
        message.speed > 1;

      if (shouldAutoStart) {
        autoStart.checked = false;
        start();
      } else {
        return;
      }
    }

    if (!state.columns) state.columns = columnsOf(message, CAR_FIELDS);
    if (state.carKey === null && message.carKey !== undefined) state.carKey = message.carKey;
    notePlace(state.place, message);
    state.rows.push(rowFrom(message, state.columns));
    if (state.rows.length >= MAX_ROWS) stop();
  }

  function handleCarInfo(message: any): void {
    state.carInfo.set(message.carKey, message);
    state.lastCarInfo = message;
  }

  return { state, start, stop, outputFileName, handleCarMessage, handleCarInfo, onChange };
}

export function listenCarFeed(recorder: ReturnType<typeof createRecorder>): void {
  window.addEventListener(FEED_EVENT, (event) => {
    const message = (event as CustomEvent).detail;
    if (!message) return;
    if (message.nfsu2 === 'car') recorder.handleCarMessage(message);
    else if (message.nfsu2 === 'car-info') recorder.handleCarInfo(message);
  });
}
