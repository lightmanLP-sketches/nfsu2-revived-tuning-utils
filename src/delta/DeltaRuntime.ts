// Public delta-times service for Blackbox and the live overlay bridge. It owns the
// lap store, the ideal-lap builder and the live tracker, and publishes the page API.
import { publishDeltaService } from '@nfsu2/common/page-api';
import { profiler } from '@nfsu2/common/diag/Profiler';
import type { DeltaRouteSelector } from '@nfsu2/common/bridge/PageBridge';
import { DeltaLapStore, type DeltaListItem, type DeltaTarget } from './DeltaLapStore';
import { DeltaTracker } from './DeltaTracker';
import type { RoamStretch, RoamSummary } from './roam/RoamStore';

const FEED_EVENT = 'nfsu2-blackbox-feed';

export interface DeltaPageApi {
  read(): DeltaState;
  inRace(message: unknown): boolean;
  list(): DeltaListItem[];
  get(id: string): ReturnType<DeltaLapStore['get']>;
  setTarget(mode: string, pick: string): void;
  target(): DeltaTarget;
  setSave(on: boolean): void;
  saving(): boolean;
  setEnabled(on: boolean): void;
  enabled(): boolean;
  whenIdle(): Promise<void>;
  remove(id: string): boolean;
  forget(id: string): boolean;
  rename(id: string, title: string): boolean;
  removeRun(runId: string): boolean;
  keepFastest(count: number, keepIds?: string[]): number;
  bytes(): Promise<number>;
  backup(): Promise<LapRecord[]>;
  restore(list: unknown[]): Promise<{ added: number; skipped: number; bad: number }>;
  /** Every saved time: laps and free roam. */
  clear(): void;
  setRoam(on: boolean): void;
  /** loops as laps, and canyons from end to end */
  setRoamLaps(on: boolean): void;
  roam(): RoamSummary;
  clearRoam(): void;
  backupRoam(): RoamStretch[];
  restoreRoam(list: unknown): number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export class DeltaService {
  readonly store = new DeltaLapStore();
  readonly tracker = new DeltaTracker(this.store);
  private active = true;

  read(): DeltaState {
    return this.active ? this.tracker.readState() : { status: 'idle', disabled: true };
  }

  setEnabled(on: boolean): void {
    if (this.active === on) return;
    this.active = on;
    this.tracker.setEnabled(on);
  }

  enabled(): boolean {
    return this.active;
  }

  whenIdle(): Promise<void> {
    return this.tracker.whenIdle();
  }

  list(): DeltaListItem[] {
    return this.store.list();
  }

  inRace(message: unknown): boolean {
    return this.tracker.inRace(message);
  }

  setTarget(mode: string, pick: string): void {
    this.store.setTarget(mode, pick);
  }

  setSave(on: boolean): void {
    this.store.setSave(on);
    this.tracker.roamStore.setSave(on);
  }

  /** Whether free roam is timed. */
  setRoam(on: boolean): void {
    if (this.tracker.roam.on !== on) this.tracker.roam.setOn(on);
  }

  setRoamLaps(on: boolean): void {
    this.tracker.setRoamLaps(on);
  }

  clearRoam(): void {
    this.tracker.roamStore.clear();
    this.tracker.roam.end();
  }

  /** Wire the feed and (unless the host injects this service directly) the page API. */
  install(options: { publish?: boolean } = {}): void {
    const publish = options.publish !== false;
    if (publish && window.SLPTuningUtils_NFSU2Delta) return;
    const api: DeltaPageApi = {
      read: () => this.read(),
      inRace: (message) => this.inRace(message),
      list: () => this.store.list(),
      get: (id) => this.store.get(id),
      setTarget: (mode, pick) => this.store.setTarget(mode, pick),
      target: () => this.store.getTarget(),
      setSave: (on) => this.setSave(on),
      saving: () => this.store.saving,
      setEnabled: (on) => this.setEnabled(on),
      enabled: () => this.enabled(),
      whenIdle: () => this.whenIdle(),
      remove: (id) => this.store.remove(id),
      forget: (id) => this.store.forget(id),
      rename: (id, title) => this.store.rename(id, title),
      removeRun: (runId) => this.store.removeRun(runId),
      keepFastest: (count, keepIds) => this.store.keepFastest(count, keepIds),
      bytes: async () => (await this.store.bytes()) + this.tracker.roamStore.summary().bytes,
      backup: () => this.store.backup(),
      restore: (list) => this.store.restore(list),
      clear: () => {
        this.store.clear();
        this.clearRoam();
      },
      setRoam: (on) => this.setRoam(on),
      setRoamLaps: (on) => this.setRoamLaps(on),
      roam: () => this.tracker.roamStore.summary(),
      clearRoam: () => this.clearRoam(),
      backupRoam: () => this.tracker.roamStore.backup(),
      restoreRoam: (list) => this.tracker.roamStore.restore(list),
    };
    if (publish) window.SLPTuningUtils_NFSU2Delta = api;
    window.addEventListener(FEED_EVENT, (event) => {
      const message: unknown = (event as CustomEvent<unknown>).detail;
      const handle = (): void => {
        if (isRecord(message) && message.nfsu2 === 'car') this.tracker.handleCarMessage(message);
      };
      if (__PROFILE__) profiler.time('delta.feed', handle);
      else handle();
    });
    if (!publish) return;
    publishDeltaService({
      available: () => true,
      read: () => {
        const state = this.read();
        if (!state || !state.on || !Array.isArray(state.on.pts)) return state;
        const on = Object.assign({}, state.on);
        delete on.pts;
        return Object.assign({}, state, { on });
      },
      points: (payload: DeltaRouteSelector) => {
        const state = this.read();
        const on = state && state.on;
        return on && payload.route && on.route === payload.route && Array.isArray(on.pts) ? on.pts : null;
      },
    });
  }
}

export function installDelta(): void {
  new DeltaService().install();
}
