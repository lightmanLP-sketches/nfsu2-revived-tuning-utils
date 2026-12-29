// What every kind of timed drive shares, a race lap, a lap or a sprint in free roam: the drive it
// is compared with, what happens at the line, and who is told of it.
import { nearestPoint, shareAlong } from './DeltaGeometry';
import { DeltaFinishHandler } from './DeltaFinishHandler';
import { DeltaIdealBuilder } from './DeltaIdealBuilder';
import type { DeltaLapStore } from './DeltaLapStore';
import type { DeltaRun, FinishDetail } from './DeltaRaceTypes';
import { DeltaReferenceResolver } from './DeltaReferenceResolver';

const FLASH_MS = 5000;
/** s between two looks for a drive to compare with */
const LOOK_AGAIN_SECONDS = 0.5;

export class LapBook {
  private shownFlash: DeltaFlash | null = null;
  private readonly ideals: DeltaIdealBuilder;
  private readonly references = new DeltaReferenceResolver();
  private readonly finishHandler: DeltaFinishHandler;

  constructor(readonly store: DeltaLapStore) {
    this.ideals = new DeltaIdealBuilder(store);
    this.finishHandler = new DeltaFinishHandler({
      store,
      setFlash: (flash) => { this.shownFlash = flash; },
      tell: (detail) => this.tell(detail),
    });
  }

  whenIdle(): Promise<void> {
    return Promise.all([this.store.whenIdle(), this.ideals.whenIdle()]).then(() => undefined);
  }

  /** What the last line said, for a few seconds. */
  flash(): DeltaFlash | null {
    return this.shownFlash && performance.now() - (this.shownFlash.at || 0) < FLASH_MS ? this.shownFlash : null;
  }

  forgetFlash(): void {
    this.shownFlash = null;
  }

  /** A few words in place of a time. */
  note(time: number, note: string): void {
    this.shownFlash = { time, best: null, at: performance.now(), note };
  }

  tell(detail: FinishDetail): void {
    try {
      window.dispatchEvent(new CustomEvent('nfsu2-blackbox-lap', { detail }));
    } catch (_) { /* No listener. */ }
  }

  finish(run: DeltaRun, time: number): void {
    this.finishHandler.finish(run, time);
  }

  static forgetReference(run: DeltaRun, record: LapRecord | null, force: boolean): void {
    if (!force && !(record && run.ref === record)) return;
    run.ref = null;
    run.looked = undefined;
  }

  /** How far ahead or behind the drive is at this place. */
  compare(run: DeltaRun, x: number, y: number, time: number, speed: number): DeltaState {
    if (!run.ref) {
      const learning: DeltaState = { status: 'learning', time, mode: this.store.target.mode };
      if (run.looked !== undefined && time - run.looked >= 0 && time - run.looked < LOOK_AGAIN_SECONDS
        && run.lookedAt === this.store.refs.length) return learning;
      run.looked = time;
      run.lookedAt = this.store.refs.length;
      const reference = this.references.find(this.store, this.ideals, run);
      if (!reference) return learning;
      run.ref = reference;
      const referencePoints = reference.pts || [];
      const start = nearestPoint(referencePoints, run.x0, run.y0, 0, Math.ceil(referencePoints.length * 0.15));
      run.index0 = start.i;
      run.index = start.i;
    }
    const points = run.ref.pts || [];
    let hit = nearestPoint(points, x, y, run.index - 10, run.index + 60);
    if (hit.d > 40) hit = nearestPoint(points, x, y, run.index, run.index + 600);
    if (hit.d > 45) return { status: 'off', time, best: run.ref.time };
    run.index = hit.i;
    const a = points[hit.i];
    const b = points[Math.min(points.length - 1, hit.i + 1)];
    const fraction = shareAlong(a, b, x, y);
    const referenceTime = a[2] + (b[2] - a[2]) * fraction - points[run.index0][2];
    const ideal = this.ideals.matches(run.ref);
    const on: DeltaOn = {
      route: ideal ? `ideal:${ideal.key}:${ideal.sig}` : String(run.ref.id),
      pts: points,
      i: hit.i,
      f: Math.max(0, fraction),
      step: Math.hypot(b[0] - a[0], b[1] - a[1]),
      speed,
    };
    return {
      status: 'ok',
      delta: time < 0.3 ? 0 : time - referenceTime,
      time,
      best: run.ref.time,
      on,
      tag: run.tag || 'best',
    };
  }
}
