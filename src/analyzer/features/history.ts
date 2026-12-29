// Recording history for one car on the current route: newest-first cards on the
// Tuning screen, the tuning notebook CSV, and the summary Ask Claude reads.
import { dateLanguage } from '@nfsu2/common/i18n/Translator';
import type {
  NumberText,
  Sel,
  SegmentPick,
  SegmentQuery,
  SpeedText,
  TableModel,
  TableRow,
  TimeText,
  UnitText,
} from '../contracts';
import type {
  BalanceResult,
  Corner,
  PerfResult,
  PerfSpecs,
  Run,
  Segment,
  SegmentStats,
} from '../model';
import type { CarInfo as CarData } from '../car-info';

export interface HistoryEntry {
  r: Run;
  base: Run;
  l: Segment[];
  best: Segment;
  typical: number | null;
}

export interface HistoryMetric {
  label: string;
  value: number | null;
  format: (value: number) => string;
  direction: number;
  tolerance: number;
}

export interface HistoryDeps {
  sel: Sel;
  corners: () => Corner[];
  segment: SegmentQuery;
  startAffected: (segment: Segment, corner: Corner) => boolean;
  perfList: (runs: Run[]) => PerfResult[];
  perfBest: (list: PerfResult[], name: string) => PerfResult | null;
  perfSpecs: () => PerfSpecs;
  stats: (segment: Segment) => SegmentStats;
  balanceOf: (segment: Segment, lo?: number, hi?: number) => BalanceResult | null;
  activeInfo: (subject: Run | Segment) => CarData | null;
  tuneName: (subject: Run | Segment) => string;
  tuneKey: (subject: Run | Segment) => string;
  tuneChanges: (a: Run | Segment, b: Run | Segment) => string[];
  fmtT: TimeText;
  unit: UnitText;
  spd: SpeedText;
  num: NumberText;
  med: (values: number[]) => number | null;
  fastest: SegmentPick;
}

export function createHistory(deps: HistoryDeps) {
  const { sel, corners, segment, startAffected, perfList, perfBest, perfSpecs, stats, balanceOf } = deps;
  const { activeInfo, tuneName, tuneKey, tuneChanges, fmtT, unit, spd, num, med, fastest } = deps;
  const mean = (a: number[]): number | null => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const dated = (r: Run): string =>
    r.when
      ? new Date(r.when).toLocaleDateString(dateLanguage(), { day: 'numeric', month: 'short' }) +
        ' ' +
        new Date(r.when).toTimeString().slice(0, 5)
      : r.name;

  function runHistory(car: string): HistoryEntry[] {
    const map = new Map<Run, Segment[]>();
    for (const s of sel.VALID) {
      if (s.car !== car || !s.complete || s.excluded) continue;
      if (!map.has(s.run)) map.set(s.run, []);
      map.get(s.run)!.push(s);
    }
    const out: HistoryEntry[] = [];
    for (const [r, laps] of map) {
      const sorted = [...laps].sort((a, b) => a.i0 - b.i0);
      let key: string | null = null,
        cur: Segment[] = [];
      const flush = () => {
        if (!cur.length) return;
        const info = activeInfo(cur[0]);
        // per-tune view keeps the recording identity but points car facts at
        // the snapshot active in this episode
        const view = r.info_snapshots?.length
          ? (Object.assign(Object.create(r), {
              info,
              perfFrom: cur[0].i0,
              perfTo: Math.min(r.n - 1, cur[cur.length - 1].i0 + cur[cur.length - 1].n - 1),
            }) as Run)
          : r;
        out.push({
          r: view,
          base: r,
          l: cur,
          best: fastest(cur) as Segment,
          typical: med(cur.map((s) => s.time)),
        });
        cur = [];
      };
      for (const s of sorted) {
        const k = tuneKey(s);
        if (k !== key) {
          flush();
          key = k;
        }
        cur.push(s);
      }
      flush();
    }
    return out.sort(
      (a, b) =>
        (a.r.when ?? 0) - (b.r.when ?? 0) ||
        (a.r.id < b.r.id ? -1 : a.r.id > b.r.id ? 1 : 0) ||
        (a.l[0]?.i0 ?? 0) - (b.l[0]?.i0 ?? 0),
    );
  }
  const carsHere = (): string[] => [...new Set<string>(sel.VALID.map((s) => s.car))];

  function metrics(x: HistoryEntry): HistoryMetric[] {
    const s = x.best;
    const cs = corners()
      .filter((c) => !startAffected(s, c))
      .map((c) => segment(s, c.a, c.b)?.min)
      .filter((v): v is number => v != null);
    const runs = perfList([x.r]);
    const names = perfSpecs();
    const h = balanceOf(s, 40, 1e9);
    const lastBrake = names.brake[names.brake.length - 1][0];
    return [
      { label: 'Best time', value: x.best.time, format: (v) => fmtT(v), direction: -1, tolerance: 0.05 },
      { label: 'Typical time', value: x.typical, format: (v) => fmtT(v), direction: -1, tolerance: 0.1 },
      {
        label: 'Top speed (' + unit() + ')',
        value: spd(Math.max(...x.l.map((q) => stats(q).top ?? 0))),
        format: (v) => num(v, 0),
        direction: 1,
        tolerance: 2,
      },
      {
        label: 'Average corner minimum (' + unit() + ')',
        value: cs.length ? spd(mean(cs)) : null,
        format: (v) => num(v, 1),
        direction: 1,
        tolerance: 1,
      },
      {
        label: names.from[0][0] + ' (s)',
        value: perfBest(runs, names.from[0][0])?.t ?? null,
        format: (v) => num(v, 2),
        direction: -1,
        tolerance: 0.1,
      },
      {
        label: names.from[1][0] + ' (s)',
        value: perfBest(runs, names.from[1][0])?.t ?? null,
        format: (v) => num(v, 2),
        direction: -1,
        tolerance: 0.15,
      },
      {
        label: lastBrake + ' braking (m)',
        value: perfBest(runs, lastBrake)?.d ?? null,
        format: (v) => num(v, 0),
        direction: -1,
        tolerance: 2,
      },
      {
        label: 'Balance (oversteer minus understeer)',
        value: h ? h.q : null,
        format: (v) =>
          (v > 0.05 ? 'oversteer +' : v < -0.05 ? 'understeer ' : 'balanced ') + num(100 * v, 0) + '%',
        direction: 0,
        tolerance: 0.05,
      },
      {
        label: 'Hard hits',
        value: x.l.some((q) => stats(q).hits != null)
          ? x.l.reduce((a, q) => a + (stats(q).hits || 0), 0)
          : null,
        format: (v) => num(v, 0),
        direction: -1,
        tolerance: 1,
      },
    ];
  }

  function notebookTable(): TableModel {
    const rows: TableRow[] = [];
    for (const car of carsHere()) {
      const hs = runHistory(car);
      hs.forEach((x, i) =>
        rows.push({
          cells: [
            car,
            x.r.name,
            dated(x.r),
            tuneName(x.r),
            i ? tuneChanges(hs[i - 1].r, x.r).join('; ') : 'first',
            [x.r.notes, x.r.why].filter(Boolean).join(' · '),
            ...metrics(x).map((metric) => (metric.value == null ? '' : metric.format(metric.value))),
          ],
        }),
      );
    }
    const names = rows.length ? metrics(runHistory(carsHere()[0])[0]).map((m) => m.label) : [];
    return { cols: ['Car', 'Recording', 'When', 'Tune', 'Changed', 'Note', ...names], rows };
  }

  return { runHistory, metrics, notebookTable, dated, carsHere };
}
