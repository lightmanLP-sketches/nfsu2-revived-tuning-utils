// The Dyno cards of the loaded recordings: which recording each is compared with, and
// the card as HTML, as text and as a picture.
import type { SegmentPick, Sel, SpeedText, TimeText, UnitText } from '../contracts';
import type { RouteGroup, Run, Segment } from '../model';
import type { GearData } from './gears';
import type { HistoryEntry } from './history';
import type { DynoPicture } from '../report/dyno-picture';
import { type DynoCard, buildDynoCard, frontBrakeShare } from './dyno-card';
import { DynoPresentation } from './dyno-presentation';
import { esc } from '../format';

type DynoCardsDeps = {
  sel: Sel;
  gearData: (runs: Run[]) => GearData;
  history: { runHistory: (car: string) => HistoryEntry[]; dated: (run: Run) => string };
  tuneName: (subject: Run) => string;
  curRoute: () => RouteGroup;
  fastest: SegmentPick;
  spd: SpeedText;
  unit: UnitText;
  fmtT: TimeText;
  picture: DynoPicture;
};

export class DynoCards {
  /** the cards on the screen, by the key on their element: what each one shows */
  private readonly drawn = new Map<string, { run: Run; before: Run | null }>();
  private readonly presentation: DynoPresentation;

  constructor(private readonly deps: DynoCardsDeps) {
    this.presentation = new DynoPresentation({
      tuneName: deps.tuneName,
      curRoute: deps.curRoute,
      dated: deps.history.dated,
      spd: deps.spd,
      unit: deps.unit,
      fmtT: deps.fmtT,
      picture: deps.picture,
    });
  }

  private lapsOf(run: Run): Segment[] {
    // a tune episode is a view of its recording, so recordings are matched by id
    return this.deps.sel.SEGS.filter((segment) => segment.run.id === run.id);
  }

  /** Measured over the recording's timed laps when it has any, else over the whole take. */
  frontBrakeShare(run: Run): number | null {
    const laps = this.lapsOf(run);
    return frontBrakeShare(laps.length ? laps : [run]);
  }

  private build(run: Run, before: Run | null): DynoCard | null {
    return buildDynoCard(run, before, {
      gearData: this.deps.gearData,
      speedText: this.presentation.speedText,
      lapsOf: (of) => {
        const laps = this.lapsOf(of);
        return laps.length ? laps : [of];
      },
    });
  }

  /** The recording of the same car made before this one on the route. */
  private before(run: Run): Run | null {
    const history = this.deps.history.runHistory(run.car);
    const index = history.findIndex((entry) => entry.base === run);
    return index > 0 ? history[index - 1].r : null;
  }

  html(run: Run, before: Run | null): string {
    // one recording can hold several tunes, each with a card of its own
    const key = run.id + ':' + run.info_snapshots.findIndex((snapshot) => snapshot.info === run.info);
    this.drawn.set(key, { run, before });
    return '<div data-dynocard="' + esc(key) + '">' + this.inner(run, before) + '</div>';
  }

  private inner(run: Run, before: Run | null): string {
    const card = this.build(run, before);
    return card ? this.presentation.html(card) : '';
  }

  /** A value was typed in: the cards that show it follow, without redrawing the screen under the fields. */
  redraw(root: ParentNode, id: string): void {
    root.querySelectorAll<HTMLElement>('[data-dynocard]').forEach((element) => {
      const shown = this.drawn.get(element.dataset.dynocard ?? '');
      if (shown && (shown.run.id === id || shown.before?.id === id)) element.innerHTML = this.inner(shown.run, shown.before);
    });
  }

  private bestLap(run: Run): Segment | null {
    return this.deps.fastest(this.lapsOf(run).filter((segment) => segment.complete));
  }

  text(run: Run): string {
    const card = this.build(run, this.before(run));
    if (!card) return '';
    const best = this.bestLap(run);
    return this.presentation.text(run, card, best ? best.time : null);
  }

  canvas(run: Run): HTMLCanvasElement | null {
    const card = this.build(run, this.before(run));
    if (!card) return null;
    const laps = this.lapsOf(run).filter((segment) => segment.complete).length;
    const best = this.bestLap(run);
    return this.presentation.canvas(run, card, best ? best.time : null, laps, this.deps.sel.isCircuit);
  }

  fileName(run: Run): string {
    return this.presentation.fileName(run);
  }

  /** The recording Export & share offers: the share card's own when it has a card, else the newest that has. */
  offered(preferred: Run | null | undefined): Run | null {
    const hasCard = (run: Run): boolean => Boolean(run.info && (run.info.sliders || run.info.curve_rpm.length > 2));
    if (preferred && hasCard(preferred)) return preferred;
    return this.deps.sel.ALL.filter(hasCard).sort((a, b) => (b.when ?? 0) - (a.when ?? 0))[0] ?? null;
  }
}
