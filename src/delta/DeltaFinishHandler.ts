// Applies the store changes when a timed lap reaches the line: guarantees,
// short-lap rejection, unclean laps and the race-end event.
import { profiler } from '@nfsu2/common/diag/Profiler';
import type { DeltaLapStore } from './DeltaLapStore';
import type { DeltaRun, FinishDetail } from './DeltaRaceTypes';

export interface DeltaFinishHost {
  readonly store: DeltaLapStore;
  setFlash(flash: DeltaFlash): void;
  tell(detail: FinishDetail): void;
  setLastRun(run: DeltaRun): void;
}

export class DeltaFinishHandler {
  constructor(private readonly host: DeltaFinishHost) {}

  finish(run: DeltaRun, time: number): void {
    if (__PROFILE__) profiler.time('delta.finish', () => this.finishTimed(run, time));
    else this.finishTimed(run, time);
  }

  private finishTimed(run: DeltaRun, time: number): void {
    const reference = run.ref;
    const flash: DeltaFlash = {
      time,
      best: reference && reference.time !== null ? time - reference.time : null,
      until: time,
      at: performance.now(),
      tag: run.tag || 'best',
      standing: run.rolling === false,
    };
    this.host.setFlash(flash);
    run.time = time;
    const typical = run.race
      ? this.host.store.typical({ car: run.car, race: run.race, rk: run.raceKind, rkey: run.routeKey, x0: run.x0, y0: run.y0, dir: run.dir, len: run.len })
      : 0;
    if (typical && run.len < typical * 0.85) {
      this.host.setFlash({ time, best: null, at: performance.now(), note: 'lap not counted: shorter than a full lap here' });
      this.host.setLastRun(run);
      this.host.tell({ phase: 'end', time, best: false, race: run.race, routeKey: run.routeKey, model: run.model, short: true });
      return;
    }
    if (run.invalid) {
      this.finishUnclean(run, time);
      return;
    }
    const keepBest = (): boolean | 'replaced' => this.host.store.keepBest(run, time);
    const saved = __PROFILE__ ? profiler.time('delta.finish.keepBest', keepBest) : keepBest();
    flash.saved = Boolean(saved);
    flash.replaced = saved === 'replaced';
    const keepLap = (): void => this.host.store.keepLap(run, time);
    if (__PROFILE__) profiler.time('delta.finish.keepLap', keepLap);
    else keepLap();
    this.host.setLastRun(run);
    const best = this.host.store.findBestForRun(run);
    this.host.tell({
      phase: 'end',
      time,
      best: flash.saved,
      race: run.race,
      routeKey: run.routeKey,
      model: run.model,
      gain: flash.best as number | null,
      run: run.uid,
      bestTime: best ? best.time : null,
      standing: run.rolling === false,
    });
  }

  /** A lap the game called not clean goes in the list, marked, and is never a best. */
  finishUnclean(run: DeltaRun, time: number): void {
    if (__PROFILE__) profiler.time('delta.finish.unclean', () => this.finishUncleanTimed(run, time));
    else this.finishUncleanTimed(run, time);
  }

  private finishUncleanTimed(run: DeltaRun, time: number): void {
    this.host.setFlash({
      time,
      best: null,
      at: performance.now(),
      note: 'lap not clean: kept in the list, never a best',
    });
    this.host.store.keepLap(run, time);
    this.host.setLastRun(run);
    this.host.tell({
      phase: 'end', time, best: false, race: run.race, routeKey: run.routeKey, model: run.model, run: run.uid,
      invalid: true, standing: run.rolling === false,
    });
  }
}
