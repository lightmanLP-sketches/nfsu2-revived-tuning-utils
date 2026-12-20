// Captures raw car-feed rows as CSV. Every approved field is written on every
// row. Optional car.info facts are written only when they change, as a full
// snapshot on that row and blank cells on the rows between snapshots.
import { cellsFrom, columnsOf, flatten, isKept, makeCsv, rowFrom } from '../../lib/csv';
import { PlaceTracker, suggestedName, type Place } from './PlaceFormatter';
import { CAR_FIELDS, CAR_INFO_FIELDS, FEED_EVENT, MAX_ROWS } from './RecorderFields';

export { FEED_EVENT, MAX_ROWS, CAR_FIELDS, CAR_INFO_FIELDS };
export type { Place };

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
  carInfo: Map<any, any>;
  lastCarInfo: any;
  carKey: any;
  recordedAt: string;
  place: Place;
  infoSnapshots: Array<Record<string, string> | null>;
  idle: number;
  lastTime: number | null;
  usedThrottle: boolean;
}

export interface AutoStart {
  /** 'once': the next drive only, then off; 'always': every time the car moves off. */
  mode?: 'off' | 'once' | 'always';
  /** Older form of 'once'. */
  checked?: boolean;
}

export interface RecorderHooks {
  /** Stop by itself after this long off the throttle (seconds), or 0 for never. */
  idleStopSeconds?: () => number;
  /** True while something else decides when the take ends. */
  holdIdleStop?: () => boolean;
  /** Called after the idle stop ended a take. */
  onIdleStop?: () => void;
  /** Extra one-off facts for the first row, written as info.<name>. */
  extraInfo?: () => Record<string, string>;
  /** Auto-start mode changed by itself (for example 'once' fired). */
  onAutoChange?: (mode: 'off' | 'once' | 'always') => void;
}

export const autoMode = (autoStart: AutoStart): 'off' | 'once' | 'always' =>
  autoStart.mode || (autoStart.checked ? 'once' : 'off');

export class Recorder {
  readonly state: RecorderState;
  readonly onChange: Array<() => void> = [];
  private knownKeys = new Set<string>();
  private lastSnapshotKey = '';
  private readonly placeTracker: PlaceTracker;

  constructor(
    readonly autoStart: AutoStart,
    readonly hooks: RecorderHooks = {},
  ) {
    this.state = {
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
      infoSnapshots: [],
      idle: 0,
      lastTime: null,
      usedThrottle: false,
    };
    this.placeTracker = new PlaceTracker(this.state.place);
  }

  private notify(): void {
    this.onChange.forEach((listener) => listener());
  }

  start(): void {
    const state = this.state;
    if (state.recording) return;
    state.recording = true;
    state.columns = null;
    state.rows = [];
    state.infoSnapshots = [];
    this.knownKeys = new Set();
    this.lastSnapshotKey = '';
    state.startedAt = performance.now();
    state.lastRowCount = 0;
    state.lastDurationMs = 0;
    state.recordedAt = new Date().toISOString();
    state.carKey = null;
    state.place.place = '';
    state.place.roam = false;
    state.place.car = '';
    state.idle = 0;
    state.lastTime = null;
    state.usedThrottle = false;
    this.notify();
  }

  private watchThrottle(message: any): void {
    const state = this.state;
    const step = typeof message.time === 'number' && state.lastTime !== null
      ? Math.max(0, Math.min(0.25, message.time - state.lastTime))
      : 0;
    state.lastTime = typeof message.time === 'number' ? message.time : null;
    if (message.throttle > 0.05) {
      state.usedThrottle = true;
      state.idle = 0;
      return;
    }
    const current = message.state || {};
    if (current.paused || current.menu || current.countdown || current.cutscene || current.replay) return;
    state.idle += step;
    const limit = this.hooks.idleStopSeconds ? this.hooks.idleStopSeconds() : 0;
    if (!limit || (this.hooks.holdIdleStop && this.hooks.holdIdleStop())) return;
    if (state.usedThrottle && state.idle >= limit) {
      this.stop();
      this.hooks.onIdleStop?.();
    }
  }

  private activeCarInfo(): any | null {
    const state = this.state;
    const key = state.carKey;
    const mapped = key !== null && key !== undefined ? state.carInfo.get(key) : undefined;
    if (mapped) return mapped;
    const last = state.lastCarInfo;
    if (last && (last.carKey === undefined || last.carKey === key)) return last;
    return null;
  }

  private snapshotOf(info: any): Record<string, string> {
    const names = columnsOf(info, CAR_INFO_FIELDS);
    const values = rowFrom(info, names);
    const facts: Record<string, string> = {};
    names.forEach((name, index) => { facts['info.' + name] = values[index]; });
    return facts;
  }

  private snapshotKey(carKey: any, snapshot: Record<string, string>): string {
    return JSON.stringify([carKey, Object.keys(snapshot).sort().map((key) => [key, snapshot[key]])]);
  }

  buildCsv(): string {
    const state = this.state;
    const columns = (state.columns || []).slice();
    const rows = state.rows;
    if (!rows.length) return makeCsv(columns, rows);
    rows.forEach((row) => { while (row.length < columns.length) row.push(''); });

    const extra = this.hooks.extraInfo ? this.hooks.extraInfo() || {} : {};
    const extraColumns = Object.keys(extra).map((name) => 'info.' + name);
    const snapshotColumns: string[] = [];
    state.infoSnapshots.forEach((snapshot) => {
      if (!snapshot) return;
      Object.keys(snapshot).forEach((name) => {
        if (name !== 'info.recordedAt' && !snapshotColumns.includes(name)) snapshotColumns.push(name);
      });
    });
    const infoColumns = [
      'info.recordedAt',
      ...snapshotColumns,
      ...extraColumns.filter((column) => !snapshotColumns.includes(column) && column !== 'info.recordedAt'),
    ];
    columns.push(...infoColumns);

    rows.forEach((row, index) => {
      const snapshot = state.infoSnapshots[index];
      row.push(index === 0 ? state.recordedAt : '');
      snapshotColumns.forEach((name) => row.push(snapshot && snapshot[name] != null ? snapshot[name] : ''));
      extraColumns
        .filter((column) => column !== 'info.recordedAt' && !snapshotColumns.includes(column))
        .forEach((name) => row.push(index === 0 ? extra[name.slice('info.'.length)] ?? '' : ''));
    });
    return makeCsv(columns, rows);
  }

  stop(): void {
    const state = this.state;
    if (!state.recording) return;
    state.recording = false;
    state.lastRowCount = state.rows.length;
    state.lastDurationMs = performance.now() - state.startedAt;
    state.csv = this.buildCsv();
    state.fileName = suggestedName(state.place) + '.csv';
    state.rows = [];
    state.infoSnapshots = [];
    state.armed = false;
    this.notify();
  }

  outputFileName(): string {
    const state = this.state;
    if (!state.recording) return state.fileName;
    return state.fileName.startsWith('nfsu2-blackbox-')
      ? state.fileName.replace('nfsu2-blackbox-', 'nfsu2-blackbox-prev-')
      : 'previous - ' + state.fileName;
  }

  handleCarMessage(message: any): void {
    const state = this.state;
    state.feedReady = true;
    state.latestMessage = message;

    if (message.state && message.state.paused) return;

    if (!message.car || typeof message.speed !== 'number' || message.speed <= 1) {
      state.armed = true;
    }

    if (!state.recording) {
      const shouldAutoStart =
        autoMode(this.autoStart) !== 'off'
        && state.armed
        && message.car
        && message.state
        && message.state.driving
        && !message.state.paused
        && typeof message.speed === 'number'
        && message.speed > 1;

      if (!shouldAutoStart) return;
      if (autoMode(this.autoStart) === 'once') {
        this.autoStart.mode = 'off';
        this.autoStart.checked = false;
        this.hooks.onAutoChange?.('off');
      }
      this.start();
    }

    const flat = flatten(message);
    if (!state.columns) {
      state.columns = columnsOf(message, CAR_FIELDS);
      this.knownKeys = new Set(Object.keys(flat));
    } else {
      for (const key in flat) {
        if (this.knownKeys.has(key)) continue;
        this.knownKeys.add(key);
        if (isKept(key, CAR_FIELDS)) state.columns.push(key);
      }
    }
    if (message.carKey !== undefined) state.carKey = message.carKey;
    this.placeTracker.update(message);
    state.rows.push(cellsFrom(flat, state.columns));

    const info = this.activeCarInfo();
    let snapshot: Record<string, string> | null = null;
    if (info) {
      const facts = this.snapshotOf(info);
      const key = this.snapshotKey(state.carKey, facts);
      if (key !== this.lastSnapshotKey) {
        snapshot = facts;
        this.lastSnapshotKey = key;
      }
    }
    state.infoSnapshots.push(snapshot);

    if (state.rows.length >= MAX_ROWS) this.stop();
    else this.watchThrottle(message);
  }

  handleCarInfo(message: any): void {
    if (!message) return;
    this.state.carInfo.set(message.carKey, message);
    this.state.lastCarInfo = message;
  }
}

export function createRecorder(autoStart: AutoStart, hooks: RecorderHooks = {}): Recorder {
  return new Recorder(autoStart, hooks);
}
