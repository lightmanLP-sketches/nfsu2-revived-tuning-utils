// How a Dyno card is shown and exported: HTML, plain text, picture and file name.
// DynoCards keeps orchestration (which recording, which comparison, which card).
import type { RouteGroup, Run } from '../model';
import type { SpeedText, TimeText, UnitText } from '../contracts';
import type { DynoPicture } from '../report/dyno-picture';
import type { DynoCard } from './dyno-card';
import { dynoCardText } from './dyno-text';
import { dynoCardHtml } from '../screens/dyno-card';
import { CREDITS } from '../credits';
import { SAVED_ID } from './saved-car';

const KMH_PER_MPS = 3.6;

export interface DynoPresentationDeps {
  tuneName: (subject: Run) => string;
  curRoute: () => RouteGroup;
  dated: (run: Run) => string;
  spd: SpeedText;
  unit: UnitText;
  fmtT: TimeText;
  picture: DynoPicture;
}

export class DynoPresentation {
  constructor(private readonly deps: DynoPresentationDeps) {}

  speed(metresPerSecond: number): number {
    return this.deps.spd(metresPerSecond * KMH_PER_MPS) ?? 0;
  }

  speedText = (metresPerSecond: number): string =>
    Math.round(this.speed(metresPerSecond)) + ' ' + this.deps.unit();

  html(card: DynoCard): string {
    return dynoCardHtml(card, (mps) => this.speed(mps), this.deps.unit());
  }

  /** A tune out of a save has a place in it instead of a route and a date. */
  private isSaved(run: Run): boolean {
    return run.id.startsWith(SAVED_ID);
  }

  private title(run: Run, card: DynoCard, best: string): string {
    if (this.isSaved(run)) return run.car + ' in the save ' + run.name;
    return (
      run.car + ' (' + this.deps.tuneName(run) + ') on ' + this.deps.curRoute().name +
      (best ? ', best ' + best : '')
    );
  }

  text(run: Run, card: DynoCard, bestSeconds: number | null): string {
    const best = bestSeconds === null ? '' : this.deps.fmtT(bestSeconds);
    return dynoCardText(this.title(run, card, best), card, this.speedText);
  }

  canvas(run: Run, card: DynoCard, bestSeconds: number | null, laps: number, isCircuit: boolean): HTMLCanvasElement | null {
    const word = isCircuit ? ' lap' : ' run';
    const lapText = laps ? laps + word + (laps === 1 ? '' : 's') : '';
    return this.deps.picture.draw(card, {
      route: this.isSaved(run) ? 'From the save' : this.deps.curRoute().name,
      car: run.car,
      details: this.isSaved(run) ? run.name : [this.deps.tuneName(run), this.deps.dated(run), lapText].filter(Boolean).join('   ·   '),
      best: bestSeconds === null ? '' : 'best ' + this.deps.fmtT(bestSeconds),
      credits: CREDITS,
      unit: this.deps.unit(),
    });
  }

  fileName(run: Run): string {
    const words = ['dyno', run.car, ...(this.isSaved(run) ? [run.name] : [this.deps.tuneName(run), this.deps.dated(run)])].join(' ');
    return ('blackbox-' + words).replace(/[^\w .-]+/g, ' ').replace(/\s+/g, ' ').trim() + '.png';
  }
}
