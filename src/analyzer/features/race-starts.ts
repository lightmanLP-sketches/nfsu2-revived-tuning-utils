// The race starts of a route compared: the quickest to 100 m on top, then the newest ones.
// The Start section draws it (screens/race-starts.ts) and Ask Claude gets it as text.
import type { SpeedText, TableCell, TableModel, UnitText } from '../contracts';
import { type RaceStart, raceStarts } from '../analysis/race-start';
import { type StartRating, rateStarts, seenAt } from '../analysis/start-rating';
import type { Run, Segment } from '../model';

type StartTableDeps = {
  /** the recordings of this route */
  runs: () => Run[];
  tuneName: (subject: Run | Segment) => string;
  spd: SpeedText;
  unit: UnitText;
};

export const START_COLOURS = ['#6f8cf0', '#f0a04b', '#4cc38a', '#e5668a', '#4fc3d9', '#c084fc'];
/** the newest starts shown beside the best one */
export const MOST_STARTS = 12;
const KMH_PER_MPS = 3.6;
const DIM_DASH: TableCell = { t: '–', dim: true };

export class StartTable {
  constructor(private readonly deps: StartTableDeps) {}

  private starts(): RaceStart[] {
    const { runs, spd } = this.deps;
    return runs().flatMap((run) => raceStarts(run, this.goal() / spd(KMH_PER_MPS)));
  }

  private goal(): number {
    return this.deps.unit() === 'mph' ? 60 : 100;
  }

  isRecorded(): boolean {
    return this.starts().length > 0;
  }

  /** The best start and the newest ones as a table; null without any. */
  compared(): { shown: RaceStart[]; table: TableModel; phases: TableModel | null } | null {
    const all = this.starts();
    if (!all.length) return null;
    const best = fastestOf(all);
    const shown = [...new Set([best, ...all.slice(-MOST_STARTS).reverse()])];
    const ratings = rateStarts(all, (start) => this.tuneOf(start));
    return { shown, table: this.table(shown, best, 'To ' + this.goal() + ' ' + this.deps.unit(), ratings), phases: this.phases(shown, best, ratings) };
  }

  private tuneOf(start: RaceStart): string {
    return start.run.car + ' · ' + this.deps.tuneName(start.run);
  }

  /** Where each rated start lost or won against the best one with its car and tune, and what was seen. */
  private phases(starts: RaceStart[], best: RaceStart, ratings: Map<RaceStart, StartRating>): TableModel | null {
    const rated = starts.flatMap((start) => {
      const rating = ratings.get(start);
      return rating ? [{ start, rating }] : [];
    });
    if (!rated.length) return null;
    return {
      cols: ['Start', 'Rating', ...rated[0].rating.phases.map(({ name }) => name), 'Seen'],
      rows: rated.map(({ start, rating }) => ({
        cells: [
          this.nameOf(start, starts, best),
          ratingText(rating),
          ...rating.phases.map(({ took, behind }): TableCell => ({
            t: took.toFixed(2) + (rating.best === start ? '' : ' (' + signed(behind) + ')'),
            best: rating.best !== start && behind < -0.005,
          })),
          { t: seenAt(start).join(' · ') || '–', wrap: true },
        ],
      })),
    };
  }

  private nameOf(start: RaceStart, shown: RaceStart[], best: RaceStart): TableCell {
    const i = shown.indexOf(start);
    return { t: start.run.name + (start === best ? ' ★' : '') + (start.wasHit ? ' (hit)' : ''), ...(i < START_COLOURS.length ? { sw: START_COLOURS[i] } : {}) };
  }

  private table(starts: RaceStart[], best: RaceStart, speedName: string, ratings: Map<RaceStart, StartRating>): TableModel {
    const { spd, unit } = this.deps;
    const fair = starts.filter((start) => !start.wasHit);
    const least = (value: (start: RaceStart) => number | null): number =>
      Math.min(...(fair.length ? fair : starts).map(value).filter((each): each is number => each !== null));
    const top = { to50: least((s) => s.to50), to100: least((s) => s.to100), toSpeed: least((s) => s.toSpeed), spin: least((s) => s.wheelspin) };
    const time = (value: number | null, record: number, digits = 2): TableCell =>
      value === null ? DIM_DASH : { t: value.toFixed(digits), best: value <= record + 0.5 * 10 ** -digits };
    const tuneOf = (start: RaceStart): string => this.tuneOf(start);
    const isMixed = new Set(starts.map(tuneOf)).size > 1;
    const hasSpin = starts.some((start) => start.wheelspin !== null);
    const hasNitrous = starts.some((start) => start.run.c.nitrous_on);
    return {
      cols: [
        'Start', ...(isMixed ? ['Car and tune'] : []), ...(ratings.size ? ['Rating'] : []), 'To 50 m', 'To 100 m', 'Behind best', speedName, unit() + ' at 100 m',
        'Throttle down', 'Revs at go', ...(hasSpin ? ['Wheelspin s'] : []), 'Shifts up', ...(hasNitrous ? ['Nitrous at'] : []),
      ],
      rows: starts.map((start) => ({
        cells: [
          this.nameOf(start, starts, best),
          ...(isMixed ? [tuneOf(start)] : []),
          ...(ratings.size ? [ratingText(ratings.get(start))] : []),
          time(start.to50, top.to50),
          time(start.to100, top.to100),
          start === best || start.to100 === null || best.to100 === null ? DIM_DASH : signed(start.to100 - best.to100),
          time(start.toSpeed, top.toSpeed),
          start.speedAt100 === null ? DIM_DASH : String(Math.round(spd(start.speedAt100 * KMH_PER_MPS))),
          start.throttleAt === null ? DIM_DASH : start.throttleAt === 0 ? 'held' : start.throttleAt.toFixed(2) + ' s',
          start.revs === null ? DIM_DASH : Math.round(start.revs) + ' rpm',
          ...(hasSpin ? [time(start.wheelspin, top.spin, 1)] : []),
          start.shifts.length ? { t: start.shifts.map((shift) => shift.at.toFixed(1) + ' s, ' + Math.round(shift.rpm)).join(' · '), wrap: true } : DIM_DASH,
          ...(hasNitrous ? [start.nitrousAt === null ? { t: 'not used', dim: true } : start.nitrousAt.toFixed(1) + ' s'] : []),
        ],
      })),
    };
  }
}

/** its share of the best start's time; a dash where there is nothing fair to compare with */
const ratingText = (rating: StartRating | undefined): TableCell =>
  rating ? { t: (100 * rating.share).toFixed(1) + '%', best: rating.share === 1 } : DIM_DASH;

const signed = (seconds: number): string => (seconds < 0 ? '−' : '+') + Math.abs(seconds).toFixed(2);

/** The quickest to 100 m (to 50 m when none got there); one without a hit when there is one. */
function fastestOf(starts: RaceStart[]): RaceStart {
  const fair = starts.filter((start) => !start.wasHit);
  const time = (start: RaceStart): number => start.to100 ?? 1000 + (start.to50 ?? 0);
  return (fair.length ? fair : starts).reduce((a, b) => (time(b) < time(a) ? b : a));
}
