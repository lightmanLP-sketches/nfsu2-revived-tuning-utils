// Captures raw car-feed rows as CSV. Every approved field is written on every
// row. Optional car-info facts are written only when they change, as a full
// snapshot on that row and blank cells on the rows between snapshots.
import { cellText, cellsFrom, columnsOf, flatten, isKept, makeCsv, rowFrom } from '../../lib/csv';
import { PlaceTracker, suggestedName, type Place } from './PlaceFormatter';
import type { FeedMessage } from '../../common/bridge/FeedBridge';
import { SectorLatch, outlineFacts } from './TrackData';
import { ownNameIn } from './driver-name';
import { CAR_FIELDS, CAR_INFO_FIELDS, FEED_EVENT, MAX_ROWS, recorderColumn, recorderScale } from './RecorderFields';
import { infoColumnName } from '../../common/telemetry/compat/format/blackbox/InfoColumns';

export { FEED_EVENT, MAX_ROWS, CAR_FIELDS, CAR_INFO_FIELDS };
export type { Place };

export interface RecorderState {
  feedReady: boolean;
  latestMessage: any;
  columns: string[] | null;
  rows: string[];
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
  /** The newest track outline the game sent. */
  route: FeedMessage | null;
  /** The newest outline of a track this take was on: it stays when the take ends elsewhere. */
  routeDriven: FeedMessage | null;
  /** your name in the game's standings, once they said it */
  driver: string;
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
  /** Extra one-off facts for the first row, written as info_<name> columns. */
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
  private feedColumns: string[] = [];
  private scales: number[] = [];
  private readonly placeTracker: PlaceTracker;
  private readonly sectors = new SectorLatch();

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
      route: null,
      routeDriven: null,
      driver: '',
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
    this.feedColumns = [];
    this.scales = [];
    this.sectors.reset();
    state.startedAt = performance.now();
    state.lastRowCount = 0;
    state.lastDurationMs = 0;
    state.recordedAt = new Date().toISOString();
    state.carKey = null;
    state.routeDriven = null;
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
    names.forEach((name, index) => { facts[infoColumnName(name)] = values[index]; });
    return facts;
  }

  private snapshotKey(carKey: any, snapshot: Record<string, string>): string {
    return JSON.stringify([carKey, Object.keys(snapshot).sort().map((key) => [key, snapshot[key]])]);
  }

  buildCsv(): string {
    const state = this.state;
    const columns = (state.columns || []).slice();
    const rows = state.rows;
    if (!rows.length) return makeCsv(columns, []);

    const extra: Record<string, string> = {
      ...(state.routeDriven ? outlineFacts(state.routeDriven, undefined) : outlineFacts(state.route, state.latestMessage?.track)),
      ...(state.driver ? { driver: state.driver } : {}),
      ...(this.hooks.extraInfo ? this.hooks.extraInfo() || {} : {}),
    };
    const extraEntries = Object.keys(extra).map((source) => ({ name: infoColumnName(source), source }));
    const snapshotColumns: string[] = [];
    state.infoSnapshots.forEach((snapshot) => {
      if (!snapshot) return;
      Object.keys(snapshot).forEach((name) => {
        if (name !== 'recorded_at' && !snapshotColumns.includes(name)) snapshotColumns.push(name);
      });
    });
    const extraOnly = extraEntries.filter((entry) => entry.name !== 'recorded_at' && !snapshotColumns.includes(entry.name));
    const infoColumns = [
      'recorded_at',
      ...snapshotColumns,
      ...extraOnly.filter((entry, index, list) => list.findIndex((other) => other.name === entry.name) === index).map((entry) => entry.name),
    ];
    const header = columns.concat(infoColumns).join(',');
    const emptySuffix = ','.repeat(infoColumns.length);
    const suffixCache = new Map<object, string>();
    const suffixOf = (snapshot: Record<string, string> | null, isFirstRow: boolean): string => {
      if (!snapshot && !isFirstRow) return emptySuffix;
      if (!snapshot) {
        const values = ['', ...snapshotColumns.map(() => ''), ...extraOnly.map((entry) => String(extra[entry.source] ?? ''))];
        values[0] = state.recordedAt;
        return ',' + values.join(',');
      }
      if (!isFirstRow) {
        const cached = suffixCache.get(snapshot);
        if (cached !== undefined) return cached;
        const suffix = ',' + [
          '',
          ...snapshotColumns.map((name) => (snapshot[name] != null ? snapshot[name] : '')),
          ...extraOnly.map(() => ''),
        ].join(',');
        suffixCache.set(snapshot, suffix);
        return suffix;
      }
      const values = [
        state.recordedAt,
        ...snapshotColumns.map((name) => (snapshot[name] != null ? snapshot[name] : '')),
        ...extraOnly.map((entry) => String(extra[entry.source] ?? '')),
      ];
      return ',' + values.join(',');
    };

    const lines = new Array<string>(rows.length + 1);
    lines[0] = header;
    for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
      lines[rowIndex + 1] = rows[rowIndex] + suffixOf(state.infoSnapshots[rowIndex], rowIndex === 0);
    }
    return lines.join('\r\n') + '\r\n';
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
    const base = state.fileName.replace(/\.csv$/i, '');
    return base.startsWith('nfsu2-blackbox-')
      ? base + '-prev.csv'
      : base + ' - previous.csv';
  }

  private recordCells(flat: Record<string, unknown>): string[] {
    return this.feedColumns.map((key, index) => {
      const raw = flat[key];
      const scale = this.scales[index];
      if (scale !== 1 && typeof raw === 'number') return String(raw * scale);
      return cellText(raw);
    });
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

    const sample = this.sectors.addTo(message);
    const flat = flatten(sample);
    if (!state.columns) {
      this.feedColumns = columnsOf(sample, CAR_FIELDS);
      state.columns = this.feedColumns.map(recorderColumn);
      this.scales = this.feedColumns.map(recorderScale);
      this.knownKeys = new Set(Object.keys(flat));
    } else {
      let added = 0;
      for (const key in flat) {
        if (this.knownKeys.has(key)) continue;
        this.knownKeys.add(key);
        if (isKept(key, CAR_FIELDS)) {
          this.feedColumns.push(key);
          state.columns.push(recorderColumn(key));
          this.scales.push(recorderScale(key));
          added++;
        }
      }
      if (added && state.rows.length) {
        const pad = ','.repeat(added);
        for (let i = 0; i < state.rows.length; i++) state.rows[i] += pad;
      }
    }
    if (message.carKey !== undefined) state.carKey = message.carKey;
    if (state.route && message.track !== undefined && String(state.route.track) === String(message.track)) state.routeDriven = state.route;
    this.placeTracker.update(message);
    state.rows.push(this.recordCells(flat).join(','));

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

  handleRoute(message: FeedMessage): void {
    this.state.route = message;
  }

  handleStandings(message: FeedMessage): void {
    this.state.driver = ownNameIn({ rows: message.rows }) || this.state.driver;
  }

  handleSector(message: FeedMessage): void {
    if (this.state.recording) this.sectors.update(message);
  }
}

export function createRecorder(autoStart: AutoStart, hooks: RecorderHooks = {}): Recorder {
  return new Recorder(autoStart, hooks);
}
