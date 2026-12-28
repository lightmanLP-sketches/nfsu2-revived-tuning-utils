// Captures raw car-feed rows as CSV. Every approved field is written on every
// row. Optional car-info facts are written only when they change, as a full
// snapshot on that row and blank cells on the rows between snapshots.
import { suggestedName, type Place } from './PlaceFormatter';
import type { FeedMessage } from '@nfsu2/common/bridge/FeedBridge';
import { ownNameIn } from './driver-name';
import { CAR_FIELDS, CAR_INFO_FIELDS, FEED_EVENT, MAX_ROWS } from './RecorderFields';
import { outlineFacts } from './TrackData';
import { buildRecorderCsv } from './RecorderCsv';
import { SoaTableBuilder } from '@nfsu2/common/telemetry/soa/TelemetryTable';
import { buildRecorderTelemetryTake, buildRecorderTelemetryTakeAsync } from './RecorderTelemetry';
import type { RecorderTake } from './RecorderTake';
import { CooperativeWork } from '@nfsu2/common/async/CooperativeWork';
import type { TelemetryTake } from '@nfsu2/common/telemetry/compat/format/schema/TelemetrySchema';
import { RecorderIdleWatch } from './RecorderIdleWatch';
import { RecorderRows } from './RecorderRows';
import type { AutoStart, RecorderCarMessage, RecorderHooks, RecorderInfoMessage, RecorderState } from './RecorderTypes';

export { FEED_EVENT, MAX_ROWS, CAR_FIELDS, CAR_INFO_FIELDS };
export type { Place, AutoStart, RecorderHooks, RecorderState };

export const autoMode = (autoStart: AutoStart): 'off' | 'once' | 'always' =>
  autoStart.mode || (autoStart.checked ? 'once' : 'off');

export class Recorder {
  readonly state: RecorderState;
  readonly onChange: Array<() => void> = [];
  private readonly rows: RecorderRows;
  private readonly idleWatch: RecorderIdleWatch;
  private take: RecorderTake | null = null;
  private csvCache: string | null = null;

  constructor(
    readonly autoStart: AutoStart,
    readonly hooks: RecorderHooks = {},
  ) {
    this.state = {
      feedReady: false,
      latestMessage: null,
      columns: null,
      rows: new SoaTableBuilder(),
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
    Object.defineProperty(this.state, 'csv', {
      enumerable: true,
      configurable: true,
      get: () => this.csvValue(),
      set: (value: string) => this.setCsv(value),
    });
    this.rows = new RecorderRows(this.state);
    this.idleWatch = new RecorderIdleWatch(this.state, this.hooks, () => this.stop());
  }

  private csvValue(): string {
    if (!this.take) return this.csvCache ?? '';
    if (this.csvCache === null) this.csvCache = buildRecorderCsv(this.take);
    return this.csvCache;
  }

  private setCsv(value: string): void {
    if (!value) {
      this.take = null;
      this.csvCache = '';
      return;
    }
    this.csvCache = value;
  }

  hasTake(): boolean {
    return this.take !== null;
  }

  /** The finished take's rows and facts, for an async save or a best-lap snapshot. */
  takeSnapshot(): RecorderTake | null {
    return this.take;
  }

  private collectExtra(): Record<string, string> {
    const state = this.state;
    return {
      ...(state.routeDriven ? outlineFacts(state.routeDriven, undefined) : outlineFacts(state.route, state.latestMessage?.track)),
      ...(state.driver ? { driver: state.driver } : {}),
      ...(this.hooks.extraInfo ? this.hooks.extraInfo() || {} : {}),
    };
  }

  private notify(): void {
    this.onChange.forEach((listener) => listener());
  }

  start(): void {
    const state = this.state;
    if (state.recording) return;
    state.recording = true;
    state.columns = null;
    state.rows = new SoaTableBuilder();
    state.infoSnapshots = [];
    this.rows.reset();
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

  buildCsv(): string {
    return this.state.csv;
  }

  telemetryTake(sourceName = 'take.csv'): TelemetryTake {
    if (!this.take) throw new Error('no recorded take');
    return buildRecorderTelemetryTake(this.take, sourceName);
  }

  async telemetryTakeAsync(sourceName = 'take.csv', work: CooperativeWork = new CooperativeWork()): Promise<TelemetryTake> {
    if (!this.take) throw new Error('no recorded take');
    return buildRecorderTelemetryTakeAsync(this.take, sourceName, work);
  }

  stop(): void {
    const state = this.state;
    if (!state.recording) return;
    state.recording = false;
    const completedRows = state.rows;
    state.lastRowCount = completedRows.length;
    state.lastDurationMs = performance.now() - state.startedAt;
    this.take = {
      rows: completedRows,
      infoSnapshots: state.infoSnapshots,
      recordedAt: state.recordedAt,
      extra: this.collectExtra(),
    };
    this.csvCache = null;
    state.fileName = suggestedName(state.place) + '.csv';
    state.rows = new SoaTableBuilder();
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

  handleCarMessage(message: RecorderCarMessage): void {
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
    this.rows.append(message);
    if (state.rows.length >= MAX_ROWS) this.stop();
    else this.idleWatch.watch(message);
  }

  handleCarInfo(message: RecorderInfoMessage | null | undefined): void {
    this.rows.handleCarInfo(message);
  }

  handleRoute(message: FeedMessage): void {
    this.state.route = message;
  }

  handleStandings(message: FeedMessage): void {
    this.state.driver = ownNameIn({ rows: message.rows }) || this.state.driver;
  }

  handleSector(message: FeedMessage): void {
    this.rows.handleSector(message);
  }
}

export function createRecorder(autoStart: AutoStart, hooks: RecorderHooks = {}): Recorder {
  return new Recorder(autoStart, hooks);
}
