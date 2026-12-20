// Public delta-times service for Blackbox and the live overlay bridge. It owns the
// lap store, the ideal-lap builder and the live tracker, and publishes the page API.
import { publishService } from '../../common/page-api';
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

  install(): void {
    if (window.SLPTuningUtils_NFSU2Delta) return;
    const target = (mode: string, pick: string): void => this.store.setTarget(mode, pick);
    window.SLPTuningUtils_NFSU2Delta = {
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
    window.addEventListener(FEED_EVENT, (event) => {
      const message = (event as CustomEvent).detail;
      if (message && message.nfsu2 === 'car') this.tracker.handleCarMessage(message);
    });
    publishService('delta', {
      read: () => this.read(),
    });
  }
}

export function installDelta(): void {
  new DeltaService().install();
}
