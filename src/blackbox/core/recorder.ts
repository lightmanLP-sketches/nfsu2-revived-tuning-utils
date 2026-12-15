// Blackbox keeps every car feed message as raw CSV: every field the feed sends,
// exactly as sent. No calculations and no derived columns. All approved fields
// are written on every row; CSV is not a compressed format.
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
  // lamps, body, hydraulics and damage
  'lights', 'signals', 'body', 'hydraulics', 'horn', 'neon', 'damage',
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
  // fields marked in the field-coverage table: race key numbers, track
  'race.driftScore', 'race.kind', 'race.lap', 'race.lastLap', 'race.name',
  'race.progress', 'track',
];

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
    state.place = { place: '', roam: false, car: '' };
    notify();
  }

  function stop(): void {
    if (!state.recording) return;
    state.recording = false;
    state.lastRowCount = state.rows.length;
    state.lastDurationMs = performance.now() - state.startedAt;
    state.csv = makeCsv(state.columns || [], state.rows);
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
    notePlace(state.place, message);
    state.rows.push(rowFrom(message, state.columns));
    if (state.rows.length >= MAX_ROWS) stop();
  }

  return { state, start, stop, outputFileName, handleCarMessage, onChange };
}

export function listenCarFeed(recorder: ReturnType<typeof createRecorder>): void {
  window.addEventListener(FEED_EVENT, (event) => {
    const message = (event as CustomEvent).detail;
    if (!message) return;
    if (message.nfsu2 === 'car') recorder.handleCarMessage(message);
  });
}
