// What each change of tune did: every tune of a car on this route against the one
// before it, best against best, by section, by corner speed, top speed and balance.
// One change at a time says the most; several at once are flagged.
import type { NumberText, SegmentPick, SegmentQuery, SpeedText, TableCell, TableModel, UnitText } from '../contracts';
import type { BalanceResult, Corner, Run, Segment, SegmentStats } from '../model';
import type { HistoryEntry } from './history';

type TuneEffectsDeps = {
  runHistory: (car: string) => HistoryEntry[];
  tuneKey: (subject: Run) => string;
  tuneName: (subject: Run) => string;
  tuneChanges: (a: Run, b: Run) => string[];
  fastest: SegmentPick;
  sections: () => [number, number][];
  corners: () => Corner[];
  startAffected: (segment: Segment, corner: Corner) => boolean;
  segment: SegmentQuery;
  stats: (segment: Segment) => SegmentStats;
  balanceOf: (segment: Segment, lo?: number, hi?: number) => BalanceResult | null;
  spd: SpeedText;
  unit: UnitText;
  num: NumberText;
};

interface TuneSummary {
  name: string;
  first: Run;
  last: Run;
  best: number;
  sections: (number | null)[];
  corners: (number | null)[];
  topSpeed: number;
  balance: number | null;
}

/** corner speeds: slow, medium, fast (km/h at the slowest point) */
const CORNER_SPEEDS: [number, number][] = [[0, 120], [120, 200], [200, Infinity]];
const MOST_SECTIONS_SHOWN = 6;
const BETTER = '#4cc38a';
const WORSE = '#e5604d';
const SAME: TableCell = { t: 'same', dim: true };
const UNKNOWN: TableCell = { t: '–', dim: true };

export class TuneEffects {
  constructor(private readonly deps: TuneEffectsDeps) {}

  /** Neighbouring recordings of one tune, in the order they were made. */
  private tunes(car: string): HistoryEntry[][] {
    const groups: { key: string; entries: HistoryEntry[] }[] = [];
    for (const entry of this.deps.runHistory(car)) {
      const key = this.deps.tuneKey(entry.r);
      const last = groups[groups.length - 1];
      if (last?.key === key) last.entries.push(entry);
      else groups.push({ key, entries: [entry] });
    }
    return groups.map((group) => group.entries);
  }

  private summaryOf(entries: HistoryEntry[]): TuneSummary | null {
    const { fastest, segment, sections, corners, startAffected, stats, balanceOf, tuneName, spd } = this.deps;
    const laps = entries.flatMap((entry) => entry.l);
    const best = fastest(laps);
    if (!best) return null;
    const bestSections = sections().map(([from, to]) => {
      const times = laps.map((lap) => segment(lap, from, to)?.time).filter((time): time is number => time != null && time > 0);
      return times.length ? Math.min(...times) : null;
    });
    const cornerTimes = corners()
      .filter((corner) => !startAffected(best, corner))
      .map((corner) => segment(best, corner.a, corner.b))
      .filter((measured): measured is NonNullable<typeof measured> => measured !== null);
    const bySpeed = CORNER_SPEEDS.map(([from, to]) => {
      const group = cornerTimes.filter((measured) => measured.min >= from && measured.min < to);
      return group.length ? group.reduce((sum, measured) => sum + measured.time, 0) : null;
    });
    return {
      name: tuneName(entries[0].r),
      first: entries[0].r,
      last: entries[entries.length - 1].r,
      best: best.time,
      sections: bestSections,
      corners: bySpeed,
      topSpeed: spd(Math.max(...laps.map((lap) => stats(lap).top ?? 0))),
      balance: balanceOf(best, 40, 1e9)?.q ?? null,
    };
  }

  /** The comparison as a table, or null with only one tune. */
  table(car: string): TableModel | null {
    const { sections, tuneChanges, unit } = this.deps;
    const tunes = this.tunes(car).map((entries) => this.summaryOf(entries));
    const sectionCount = sections().length <= MOST_SECTIONS_SHOWN ? sections().length : 0;
    const rows = tunes.slice(1).flatMap((after, i) => {
      const before = tunes[i];
      if (!before || !after) return [];
      const changes = tuneChanges(before.last, after.first);
      const what = changes.length ? changes.join('; ') + (changes.length > 1 ? ' (several at once)' : '') : 'nothing the recorder shows';
      return [{
        cells: [
          before.name + ' → ' + after.name,
          { t: what, wrap: true },
          seconds(before.best, after.best),
          ...after.sections.slice(0, sectionCount).map((time, j) => seconds(before.sections[j], time)),
          ...after.corners.map((time, j) => seconds(before.corners[j], time)),
          difference(before.topSpeed, after.topSpeed, { isLowerBetter: false, digits: 0, smallest: 1 }),
          this.balanceChange(before.balance, after.balance),
        ],
      }];
    });
    if (!rows.length) return null;
    return {
      cols: [
        'Tune', 'What changed', 'Best lap', ...Array.from({ length: sectionCount }, (_, i) => 'S' + (i + 1)),
        'Slow corners', 'Medium corners', 'Fast corners', 'Top speed (' + unit() + ')', 'Balance',
      ],
      rows,
    };
  }

  private balanceChange(before: number | null, after: number | null): TableCell {
    if (before === null || after === null) return UNKNOWN;
    const change = after - before;
    if (Math.abs(change) < 0.03) return SAME;
    return { t: (change > 0 ? 'more oversteer' : 'more understeer') + ' (' + this.deps.num(100 * Math.abs(change), 0) + '%)' };
  }
}

const seconds = (before: number | null, after: number | null): TableCell =>
  difference(before, after, { isLowerBetter: true, digits: 2, smallest: 0.02 });

function difference(
  before: number | null,
  after: number | null,
  { isLowerBetter, digits, smallest }: { isLowerBetter: boolean; digits: number; smallest: number },
): TableCell {
  if (before === null || after === null) return UNKNOWN;
  const change = after - before;
  if (Math.abs(change) < smallest) return SAME;
  return { t: (change > 0 ? '+' : '−') + Math.abs(change).toFixed(digits), color: change < 0 === isLowerBetter ? BETTER : WORSE };
}
