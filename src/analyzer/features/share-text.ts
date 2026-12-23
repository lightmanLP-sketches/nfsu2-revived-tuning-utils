// Plain lines about the session or the leaderboard, for a chat or a forum post.
import type { LabelText, LossRow, SegmentPick, Sel, SpeedText, UnitText } from '../contracts';
import type { Corner, RouteGroup, Segment } from '../model';
import type { RaceSheetLibrary } from './race-sheet-library';
import { ordinal, sheetTime } from './race-sheets';
import { fmtT, med, num } from '../format';

type ShareTextDeps = {
  sel: Sel;
  sheets: RaceSheetLibrary;
  curRoute: () => RouteGroup;
  fastest: SegmentPick;
  newest: SegmentPick;
  theoretical: (list: Segment[]) => number | null;
  lossRows: (list: Segment[]) => LossRow[];
  cornerName: (corner: Corner) => string;
  label: LabelText;
  spd: SpeedText;
  unit: UnitText;
};

const BOARD_LINES = 10;
const WORST_CORNERS = 3;
const SAME_TIME_S = 0.005;

export class ShareText {
  constructor(private readonly deps: ShareTextDeps) {}

  session(): string {
    const { sel, curRoute, fastest, newest, label, spd, unit } = this.deps;
    const laps = sel.VALID;
    const best = fastest(laps);
    const last = newest(laps);
    const word = sel.isCircuit ? 'lap' : 'run';
    const cars = [...new Set(sel.SEGS.map((segment) => segment.car).filter(Boolean))];
    const lines = [['BLACKBOX', curRoute().name, cars.join(', ')].filter(Boolean).join(' · ')];
    if (best) {
      const possible = this.deps.theoretical(laps);
      const facts = [
        'Fastest ' + word + ' ' + fmtT(best.time) + ' (' + label(best) + ')',
        laps.length > 1 ? 'typical ' + fmtT(med(laps.map((segment) => segment.time))) : '',
        possible && best.time - possible >= SAME_TIME_S ? 'best possible ' + fmtT(possible) : '',
        laps.length + ' complete ' + word + (laps.length === 1 ? '' : 's'),
      ];
      lines.push(facts.filter(Boolean).join(' · '));
      if (last && last !== best) lines.push('Newest ' + word + ' ' + fmtT(last.time) + ' (+' + (last.time - best.time).toFixed(2) + ' s)');
    }
    const top = sel.SEGS.reduce((fastestYet, segment) => segment.kmh.reduce((a, b) => (b > a ? b : a), fastestYet), 0);
    if (top > 0) lines.push('Top speed ' + num(spd(top), 0) + ' ' + unit());
    return [...lines, ...this.raceLines(), ...this.lossLines(last)].join('\n');
  }

  private raceLines(): string[] {
    return this.deps.curRoute().runs.flatMap((run) => {
      const found = this.deps.sheets.sheetOf(run);
      const mine = found?.sheet.results[found.pair.row];
      if (!found || mine?.status !== 'finished') return [];
      return ['Race: ' + ordinal(mine.place) + ' of ' + found.sheet.results.length + (mine.totalMs ? ' in ' + sheetTime(mine.totalMs) : '') + ' (' + run.name + ')'];
    });
  }

  private lossLines(last: Segment | null): string[] {
    const losses = last ? this.deps.lossRows([last]).slice(0, WORST_CORNERS) : [];
    if (!losses.length) return [];
    return ['Most time to find: ' + losses.map((row) => this.deps.cornerName(row.c) + ' (' + row.loss.toFixed(2) + ' s)').join(', ')];
  }

  leaderboard(): string {
    const { sel, curRoute, label } = this.deps;
    const list = [...sel.VALID].sort((a, b) => a.time - b.time).slice(0, BOARD_LINES);
    if (!list.length) return '';
    const lines = list.map((segment, i) => {
      const behind = i ? ' (+' + (segment.time - list[0].time).toFixed(2) + ')' : '';
      return i + 1 + '. ' + [fmtT(segment.time) + behind, label(segment), segment.car].filter(Boolean).join(' · ');
    });
    return ['BLACKBOX · ' + curRoute().name + ' · leaderboard', ...lines].join('\n');
  }
}
