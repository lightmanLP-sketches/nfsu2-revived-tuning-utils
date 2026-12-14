// Blackbox keeps every car feed message as raw CSV: every field the feed sends,
// exactly as sent. No calculations and no derived columns.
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
];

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
  };
  const onChange: Array<() => void> = [];
  const notify = () => onChange.forEach((fn) => fn());

  function timestampForFileName(): string {
    return new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .replace('T', '_')
      .replace('Z', '');
  }

  function start(): void {
    if (state.recording) return;
    state.recording = true;
    state.columns = null;
    state.rows = [];
    // The last finished take stays downloadable until a new Stop replaces it.
    state.startedAt = performance.now();
    state.lastRowCount = 0;
    state.lastDurationMs = 0;
    notify();
  }

  function stop(): void {
    if (!state.recording) return;
    state.recording = false;
    state.lastRowCount = state.rows.length;
    state.lastDurationMs = performance.now() - state.startedAt;
    state.csv = makeCsv(state.columns || [], state.rows);
    state.fileName = 'nfsu2-blackbox-' + timestampForFileName() + '.csv';
    state.rows = [];
    state.armed = false; // do not auto-start again until the car has stood still
    notify();
  }

  // While a new take is recording, the CSV button still holds the previous one:
  // its name says so (-prev-) so an old file cannot pass for this run.
  function outputFileName(): string {
    return state.recording
      ? state.fileName.replace('nfsu2-blackbox-', 'nfsu2-blackbox-prev-')
      : state.fileName;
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
