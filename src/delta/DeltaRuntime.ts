// Public delta-times service for Blackbox and the live overlay bridge. It owns the
// lap store, the ideal-lap builder and the live tracker, and publishes the page API.
import { publishService } from '../common/page-api';
import { DeltaLapStore } from './DeltaLapStore';
import { DeltaTracker } from './DeltaTracker';

const FEED_EVENT = 'nfsu2-blackbox-feed';

export class DeltaService {
  readonly store = new DeltaLapStore();
  readonly tracker = new DeltaTracker(this.store);

  read(): DeltaState {
    return this.tracker.readState();
  }

  list(): any[] {
    return this.store.list();
  }

  inRace(message: any): boolean {
    return this.tracker.inRace(message);
  }

  setTarget(mode: string, pick: string): void {
    this.store.setTarget(mode, pick);
  }

  /** Wire the feed and (unless the host injects this service directly) the page API. */
  install(options: { publish?: boolean } = {}): void {
    const publish = options.publish !== false;
    if (publish && window.SLPTuningUtils_NFSU2Delta) return;
    const target = (mode: string, pick: string): void => this.store.setTarget(mode, pick);
    const api = {
      read: () => this.read(),
      inRace: (message: any) => this.inRace(message),
      list: () => this.store.list(),
      get: (id: string) => this.store.get(id),
      setTarget: (mode: string, pick: string) => target(mode, pick),
      target: () => this.store.getTarget(),
      setSave: (on: boolean) => this.store.setSave(on),
      saving: () => this.store.saving,
      remove: (id: string) => this.store.remove(id),
      forget: (id: string) => this.store.forget(id),
      rename: (id: string, title: string) => this.store.rename(id, title),
      removeRun: (runId: string) => this.store.removeRun(runId),
      keepFastest: (count: number, keepIds?: string[]) => this.store.keepFastest(count, keepIds),
      bytes: () => this.store.bytes(),
      backup: () => this.store.backup(),
      restore: (list: any[]) => this.store.restore(list),
      clear: () => this.store.clear(),
    };
    if (publish) window.SLPTuningUtils_NFSU2Delta = api;
    window.addEventListener(FEED_EVENT, (event) => {
      const message = (event as CustomEvent).detail;
      if (message && message.nfsu2 === 'car') this.tracker.handleCarMessage(message);
    });
    if (!publish) return;
    publishService('delta', {
      available: () => true,
      read: () => {
        const state = this.read();
        if (!state || !state.on || !Array.isArray(state.on.pts)) return state;
        const on = Object.assign({}, state.on);
        delete on.pts;
        return Object.assign({}, state, { on });
      },
      points: (payload: any) => {
        const state = this.read();
        const on = state && state.on;
        return on && payload && on.route === payload.route && Array.isArray(on.pts) ? on.pts : null;
      },
    });
  }
}

export function installDelta(): void {
  new DeltaService().install();
}
