// The table producers: every table the analyzer shows, renders to an image, puts
// in a PDF or flattens to CSV is built here. They only produce the descriptor
// from tables.ts; nothing here touches the DOM or a canvas, so the same table is
// seen by all four outputs.
//
// The `deps` object is built fresh for every call by the app, because the values it
// holds are reassigned, not mutated, during a rebuild (`S`, `sort`, `SEGS`).
import { esc, fmtT, mean, med, num, pctl } from '../format';

import type { MatrixData, Seg, TableDeps, TuneComparison, TunePair } from '../contracts';
import type { BalanceResult, Segment, TableModel, TableRow, Run } from '../model';
import { offRoadSeconds } from '../analysis/setup-evidence';
import { frontBrakeShare } from '../features/dyno-card';

export const who = (deps: TableDeps, s) => ({ t: deps.label(s), sw: s.color });
export const bestOf = (vals, dir) => {
  const v = vals.filter((x) => x != null && isFinite(x));
  return dir && v.length > 1 && new Set(v).size > 1 ? (dir > 0 ? Math.max(...v) : Math.min(...v)) : null;
};
function statText(deps: TableDeps, k, v) {
  return deps.STATS.find((s) => s[0] === k)[2](v);
}

export function boardTableOf(deps: TableDeps,
  list = deps.SEGS,
  keys = ['time', 'gap', 'top', 'avg', 'thr', 'brk', 'hits', 'rough', 'us'],
  pick,
) {
  const fast = deps.fastest(deps.VALID),
    defs = Object.fromEntries(deps.STATS.map((s) => [s[0], s]));
  const st = deps.refState(),
    base = st === 'lap' && deps.REF.complete ? deps.REF : fast;
  if (st === 'none') keys = keys.filter((k) => k !== 'gap');
  const rows = list.map((s) => ({
    s,
    v: { ...deps.stats(s), gap: s.complete && base ? s.time - base.time : null, time: s.complete ? s.time : null },
  }));
  rows.sort((a, b) => {
    const x = a.v[deps.sort.k],
      y = b.v[deps.sort.k];
    return x == null ? 1 : y == null ? -1 : (x - y) * deps.sort.dir;
  });
  const bests = {};
  for (const k of keys)
    if (k !== 'gap')
      bests[k] = bestOf(
        rows.filter((r) => r.s.complete && !r.s.excluded).map((r) => r.v[k]),
        defs[k][3],
      );
  const head = (k) =>
    k === 'gap'
      ? st === 'lap'
        ? 'To ref'
        : 'Gap'
      : k === 'top'
        ? 'Top ' + deps.unit()
        : k === 'avg'
          ? 'Avg ' + deps.unit()
          : k === 'time'
            ? deps.isCircuit
              ? 'Lap time'
              : 'Time'
            : defs[k][1];
  return {
    cols: [
      '#',
      deps.isCircuit ? 'Lap' : 'Run',
      'Car',
      ...keys.map((k) => ({
        t: head(k) + (pick && deps.sort.k === k ? (deps.sort.dir > 0 ? ' ▲' : ' ▼') : ''),
        s: pick ? k : null,
      })),
    ],
    rows: rows.map(({ s, v }, i) => ({
      attr: 'data-go="' + esc(s.key) + '"',
      cells: [
        String(i + 1),
        who(deps, s),
        s.car,
        ...keys.map((k) => {
          if (k === 'gap')
            return v.gap == null
              ? '–'
              : Math.abs(v.gap) < 0.005
                ? { t: s === base && st === 'lap' ? 'ref' : 'best', best: true }
                : (v.gap > 0 ? '+' : '−') + Math.abs(v.gap).toFixed(2);
          if (k === 'time' && !s.complete) return { t: 'incomplete (' + deps.km(s.d[s.n - 1]) + ' km)', dim: true };
          return { t: statText(deps, k, v[k]), best: v[k] != null && v[k] === bests[k], dim: s.excluded };
        }),
      ],
    })),
  };
}

export const SECVIEWS: Record<string, [string, string]> = {
  time: ['Time in each section', 'seconds'],
  gap: ['Lost to the fastest in each section', 'seconds behind'],
  ref: ['Against the reference in each section', 'seconds, + is slower'],
  avg: ['Average speed in each section', 'speed'],
  top: ['Top speed in each section', 'speed'],
  min: ['Lowest speed in each section', 'speed'],
};
export const secUnit = (deps: TableDeps, v) => (v === 'avg' || v === 'top' || v === 'min' ? deps.unit() : SECVIEWS[v][1]);
export function sectionValuesOf(deps: TableDeps, list, view = 'time') {
  const secs = deps.sections();
  const grid = list.map((s) => secs.map(([a, b]) => deps.segment(s, a, b)));
  const mins = secs.map((_, j) =>
    Math.min(...grid.map((g, i) => (list[i].excluded || !g[j] ? Infinity : g[j].time))),
  );
  const fast = view === 'ref' ? (deps.refState() === 'lap' ? deps.REF : deps.fastest(list.filter((s) => s.complete && !s.excluded)) || list[0]) : null;
  const ref = fast ? secs.map(([a, b]) => deps.segment(fast, a, b)) : null;
  const vals = grid.map((g, i) =>
    g.map((r, j) => {
      const s = list[i], [a, b] = secs[j];
      if (!r) return null;
      if (view === 'time') return r.time;
      if (view === 'gap') return r.time - mins[j];
      if (view === 'ref') return ref[j] ? r.time - ref[j].time : null;
      if (view === 'avg') return r.time > 0 ? deps.spd(((Math.min(b, deps.LEN) - a) / r.time) * 3.6) : null;
      let v = view === 'top' ? -1e9 : 1e9;
      for (let x = a; x <= b; x += 4) {
        const q = deps.at(s, s.kmh, x);
        if (q != null) v = view === 'top' ? Math.max(v, q) : Math.min(v, q);
      }
      return Math.abs(v) < 1e8 ? deps.spd(v) : null;
    }),
  );
  return { secs, grid, mins, vals };
}
export function sectionTableOf(deps: TableDeps, list = deps.VALID, view = deps.S.secView || 'time') {
  const { secs, vals, mins } = sectionValuesOf(deps, list, view);
  const speed = view === 'avg' || view === 'top' || view === 'min';
  const best = secs.map((_, j) => {
    const v = vals.map((r, i) => (list[i].excluded ? null : r[j])).filter((v) => v != null);
    return v.length ? (speed ? Math.max(...v) : Math.min(...v)) : null;
  });
  const show = (v) => (speed ? v.toFixed(0) : view === 'time' ? v.toFixed(2) : (v > 0.0049 ? '+' : v < -0.0049 ? '−' : '') + Math.abs(v).toFixed(2));
  const rows = list.map((s, i) => ({
    cells: [
      who(deps, s),
      ...vals[i].map((v, j) => {
        if (v == null) return { t: '–', dim: true };
        const lost = speed ? (best[j] - v) / 20 : (v - best[j]) / 1.5;
        return Math.abs(v - best[j]) < (speed ? 0.5 : 0.005)
          ? { t: show(v), best: true, bg: 'rgba(111,140,240,.22)' }
          : { t: show(v), bg: 'rgba(229,72,77,' + Math.max(0, Math.min(0.55, lost)).toFixed(2) + ')' };
      }),
    ],
  }));
  if (view === 'time' && list.length > 1)
    rows.push({ cells: [{ t: 'Best of each', best: true }, ...mins.map((m) => (isFinite(m) ? m.toFixed(2) : '–'))] });
  return {
    cols: [(deps.isCircuit ? 'Lap' : 'Run') + ' · ' + secUnit(deps, view), ...secs.map((s, i) => 'S' + (i + 1) + ' · ' + deps.km(s[0]) + '–' + deps.km(s[1]) + ' km')],
    rows,
  };
}
export function matrixDataOf(deps: TableDeps) {
  const cols: MatrixData['cols'] =
    deps.S.matrixCols === 'corners'
      ? deps.allCorners().map((c, i) => ({
          a: c.a,
          b: c.b,
          t: c.manual ? 'M' + c.k : 'T' + (i + 1),
          tip: deps.cornerName(c),
          c,
        }))
      : deps.sections().map(([a, b], i) => ({
          a,
          b,
          t: 'S' + (i + 1),
          tip: deps.km(a) + ' to ' + deps.km(b) + ' km',
        }));
  const ok = deps.VALID.filter((s) => s.complete && !s.excluded);
  const key = { best: (s) => s.run.id, car: (s) => s.car, setup: (s) => deps.tuneKey(s) }[deps.S.matrixRows];
  let rows = ok;
  if (key) {
    const m = new Map();
    for (const s of ok) {
      const k = key(s);
      if (!m.has(k) || s.time < m.get(k).time) m.set(k, s);
    }
    rows = [...m.values()];
  }
  // the game's own sector times stand in for the measured ones where it has them
  const game = rows.map((s) => cols.map((c, j) => (c.c ? null : deps.gameTime(s, j))));
  const vals = rows.map((s, i) =>
    cols.map((c, j) => (c.c && deps.startAffected(s, c.c) ? null : game[i][j]?.time ?? deps.segment(s, c.a, c.b)?.time ?? null)),
  );
  const mins = cols.map((_, j) => {
    // a sector the game called not clean is never the best of its column
    const col = vals.map((v, i) => (game[i][j]?.isClean === false ? null : v[j])).filter((v) => v != null);
    return col.length ? Math.min(...col) : Infinity;
  });
  return { cols, rows, vals, mins, game, fast: deps.fastest(rows) };
}

export function matrixTableOf(deps: TableDeps) {
  const m = matrixDataOf(deps);
  return {
    cols: [
      deps.isCircuit ? 'Lap' : 'Run',
      'Car',
      'Time s',
      ...m.cols.map((c) => c.t + ' (' + deps.km(c.a) + '-' + deps.km(c.b) + ' km) s'),
    ],
    rows: m.rows.map((s, i) => ({
      cells: [deps.label(s), s.car, s.time.toFixed(3), ...m.vals[i].map((v) => (v == null ? '' : v.toFixed(3)))],
    })),
  };
}

export function lapTimeTableOf(deps: TableDeps, view = deps.S.lapView || 'time') {
  const runs: Run[] = [...new Set(deps.SEGS.map((s) => s.run))];
  const max = Math.max(0, ...deps.SEGS.map((s) => s.lap));
  const fast = deps.fastest(deps.VALID);
  const okOf = (r) => deps.SEGS.filter((s) => s.run === r && s.complete && !s.excluded);
  const bestT = (r) => Math.min(Infinity, ...okOf(r).map((s) => s.time));
  if (deps.S.lapOrder === 'time') runs.sort((a, b) => bestT(a) - bestT(b));
  const show = (s) => {
    if (view === 'gap') {
      if (!fast) return '–';
      const gap = s.time - fast.time;
      return Math.abs(gap) < 0.005 ? '+0.00' : (gap > 0 ? '+' : '−') + Math.abs(gap).toFixed(2);
    }
    return view === 'avg' ? num(deps.spd((s.d[s.n - 1] / s.time) * 3.6), 1) : fmtT(s.time);
  };
  return {
    cols: [
      'Recording',
      'Car',
      ...Array.from({ length: max }, (_, i) => (deps.isCircuit ? 'Lap ' : 'Run ') + (i + 1) + (view === 'gap' ? ' (s behind)' : view === 'avg' ? ' (' + deps.unit() + ')' : '')),
      'Best',
      'Average',
      'Spread ±s',
      'Total',
    ],
    rows: runs.map((r) => {
      const l = deps.SEGS.filter((s) => s.run === r), ok = okOf(r);
      const total = ok.reduce((a, s) => a + s.time, 0);
      return {
        cells: [
          r.name,
          l[0].car,
          ...Array.from({ length: max }, (_, i) => {
            const s = l.find((q) => q.lap === i + 1);
            return !s ? '' : !s.complete ? { t: 'part', dim: true, sw: s.color } : { t: show(s), best: s === fast, dim: s.excluded, sw: s.color };
          }),
          fmtT(ok.length ? bestT(r) : null),
          fmtT(mean(ok.map((s) => s.time))),
          ok.length > 1 ? deps.spread(ok.map((s) => s.time)).toFixed(2) : '–',
          fmtT(ok.length ? total : null),
        ],
      };
    }),
  };
}
export function libraryTableOf(deps: TableDeps) {
  return {
    cols: ['Route', 'Car', { t: 'Laps / runs' }, 'Personal best', 'Set by'],
    rows: deps.library.map((x, i) => ({
      attr: 'data-lib="' + i + '"',
      cells: [
        x.g.name,
        x.car,
        String(x.n),
        { t: x.best ? fmtT(x.best.time) : '–', best: !!x.best },
        x.best ? x.best.run.name + (x.g.circuit ? ' · L' + x.best.lap : '') : 'nothing finished',
      ],
    })),
  };
}

/* in a circuit, the standing start makes the first corners of lap 1 meaningless to compare */
export const startAffected = (deps: TableDeps, s, c) => deps.isCircuit && s.standing && c.a < 350;
export function cornerRows(deps: TableDeps, A, B) {
  // a comparison is only meaningful over the road both recordings drove, so the
  // range here is always the shared one — the Start/End track window is a drawing
  // choice (see clamp in routes.ts) and never widens a measurement
  const w = deps.shared([A, B]);
  return deps
    .corners()
    .map((c) => {
      const a0 = Math.max(c.a, w.a),
        b0 = Math.min(c.b, w.b);
      if (!(b0 > a0)) return null;
      const a = deps.detail(A, a0, b0),
        b = deps.detail(B, a0, b0);
      return a && b ? { c, a, b, d: b.time - a.time } : null;
    })
    .filter(Boolean);
}

export function versusTableOf(deps: TableDeps, A, B) {
  return {
    cols: [
      'Corner',
      deps.label(A),
      deps.label(B),
      'Difference',
      'Faster',
      deps.label(A) + ' min ' + deps.unit(),
      deps.label(B) + ' min ' + deps.unit(),
    ],
    rows: cornerRows(deps, A, B).map((x) => ({
      attr: 'data-corner="' + x.c.n + '"',
      cells: [
        deps.cornerName(x.c),
        x.a.time.toFixed(2),
        x.b.time.toFixed(2),
        Math.abs(x.d).toFixed(2),
        Math.abs(x.d) < 0.02
          ? { t: 'level', dim: true }
          : { t: deps.label(x.d > 0 ? A : B), color: (x.d > 0 ? A : B).color },
        num(deps.spd(x.a.min), 0),
        num(deps.spd(x.b.min), 0),
      ],
    })),
  };
}

export function lossRows(deps: TableDeps, list) {
  const best = deps.fastest(deps.VALID);
  if (!best) return [];
  const out = [];
  for (const c of deps.corners()) {
    const cand = deps.VALID.map((s) => ({ s, d: deps.detail(s, c.a, c.b) })).filter((x) => x.d);
    if (cand.length < 2) continue;
    const top = cand.reduce((a, b) => (b.d.time < a.d.time ? b : a));
    const fixed = deps.refState() === 'lap' ? cand.find((x) => x.s === deps.REF) : null,
      mark = fixed && !startAffected(deps, deps.REF, c) ? fixed : top;
    for (const s of list) {
      if (startAffected(deps, s, c)) continue;
      const me = cand.find((x) => x.s === s);
      if (!me || s === mark.s) continue;
      const loss = me.d.time - mark.d.time;
      if (loss > 0.05) out.push({ c, s, loss, top: mark.s, why: deps.reasons(me.d, mark.d) });
    }
  }
  return out.sort((a, b) => b.loss - a.loss);
}
export function lossTableOf(deps: TableDeps, list: Segment[], n = 8, jumps?: boolean) {
  return {
    cols: ['Where', 'Lap', 'Lost', deps.refState() === 'lap' ? 'Against' : 'Fastest there', 'Likely reason'],
    rows: lossRows(deps, list)
      .slice(0, n)
      .map((x) => ({
        attr: 'data-corner="' + x.c.n + '"',
        cells: [
          jumps ? deps.lead(deps.cornerName(x.c), deps.cornerWatch(x, x.top.key)) : deps.cornerName(x.c),
          who(deps, x.s),
          x.loss.toFixed(2) + ' s',
          { t: deps.label(x.top), color: x.top.color },
          { t: x.why, wrap: true },
        ],
      })),
  };
}

export function consistencyTableOf(deps: TableDeps) {
  const rows = deps
    .corners()
    .map((c) => {
      const t = deps.VALID.filter((s) => !startAffected(deps, s, c))
        .map((s) => deps.segment(s, c.a, c.b))
        .filter(Boolean)
        .map((s) => s.time);
      return { c, n: t.length, sd: deps.spread(t), lo: Math.min(...t), hi: Math.max(...t) };
    })
    .filter((x) => x.n > 2)
    .sort((a, b) => b.sd - a.sd)
    .slice(0, 10);
  return {
    cols: ['Least consistent corners', 'Best s', 'Worst s', 'Typical spread'],
    rows: rows.map((x) => ({
      attr: 'data-corner="' + x.c.n + '"',
      cells: [deps.cornerName(x.c), x.lo.toFixed(2), x.hi.toFixed(2), '±' + x.sd.toFixed(2) + ' s'],
    })),
  };
}

// cells are read as [key, label, decimals, what, advice, threshold]; keep them loose
type NumericStatKey = Exclude<keyof import('../model').SegmentStats, 'shift' | 'bal'>;
type TechRow = [NumericStatKey, string, number, string?, string?, number?];
export const TECH: TechRow[] = [
  ['spin', 'Wheelspin (s)', 2, 'spends more time spinning the wheels', 'ease onto the throttle out of slow corners', 0.3],
  [
    'lock',
    'Wheels locked (s)',
    2,
    'locks the wheels more',
    'ease off the brake or handbrake as the wheels stop turning',
    0.2,
  ],
  ['limit', 'On the rev limit (s)', 2, 'sits on the rev limiter longer', 'shift up a little earlier', 0.2],
  ['nos', 'Nitrous (s)', 2],
  ['coast', 'Coasting (s)', 2, 'coasts more', 'get back on the throttle sooner', 0.3],
  ['brk', 'Braking %', 1, 'brakes for more of the lap', 'brake later or for less time', 1.5],
  ['apps', 'Brake presses', 0, 'presses the brake more often', 'use one firm press per corner', 1],
  ['taps', 'Full-lock presses /km', 1, 'hits full steering lock more often', 'steer in earlier and hold it', 1],
  ['flips', 'Left-right changes /km', 1, 'corrects the steering more', 'aim for fewer corrections', 1],
  ['both', 'Throttle + brake (s)', 2, 'overlaps throttle and brake', 'lift before braking', 0.2],
  ['thr', 'Full throttle %', 1],
  ['part', 'Part throttle %', 1],
  ['bavg', 'Average brake pressure %', 0],
  ['trail', 'Braking while turning (s)', 2],
  ['move', 'Steering movement /km', 1],
];
export function techTableOf(deps: TableDeps, list: Segment[]) {
  const best = deps.fastest(deps.VALID), last = deps.newest(deps.VALID), b = best && deps.stats(best);
  return {
    cols: [deps.isCircuit ? 'Lap' : 'Run', ...TECH.map((t) => t[1])],
    rows: list.map((s) => ({
      cells: [
        { ...who(deps, s), t: deps.label(s) + (s === best ? ' ★' : '') + (s === last && s !== best ? ' (newest)' : '') },
        ...TECH.map(([k, , dd, what, advice, slack]) => {
          const v = deps.stats(s)[k];
          if (s === last && best && s !== best && what && v != null && b[k] != null && v > b[k] * 1.15 + slack)
            return {
              t: num(v, dd),
              warn: true,
              tip:
                'Your newest ' + what + ' than your fastest (' + num(v, dd) + ' against ' + num(b[k], dd) + '). Try to ' + advice + '.',
            };
          return num(v, dd);
        }),
      ],
    })),
  };
}
export function shiftTableOf(deps: TableDeps, list: Segment[]) {
  const keys: string[] = [...new Set(list.flatMap((s) => Object.keys(deps.stats(s).shift)))].sort();
  return {
    cols: [deps.isCircuit ? 'Lap' : 'Run', ...keys.map((k) => 'Gear ' + k)],
    rows: list.map((s) => ({
      cells: [
        who(deps, s),
        ...keys.map((k) =>
          deps.stats(s).shift[k]
            ? Math.round(deps.stats(s).shift[k]) +
              ' rpm' +
              ((s.c.rpm_max || s.c.rpm_redline)
                ? ' (' + Math.round((100 * deps.stats(s).shift[k]) / (s.c.rpm_max || s.c.rpm_redline)[0]) + '% of the limit)'
                : '')
            : '–',
        ),
      ],
    })),
  };
}
export function tipsOf(deps: TableDeps) {
  const best = deps.fastest(deps.VALID),
    last = deps.newest(deps.VALID);
  if (!best) return { title: 'No complete lap or run yet', list: [] };
  if (best === last) return { title: 'Your newest is also your fastest (' + deps.label(best) + ')', list: [] };
  const a = deps.stats(last),
    b = deps.stats(best);
  return {
    title:
      'Newest (' +
      deps.label(last) +
      ', ' +
      fmtT(last.time) +
      ') against fastest (' +
      deps.label(best) +
      ', ' +
      fmtT(best.time) +
      ')',
    list: TECH.filter((t) => {
      if (!t[3]) return false;
      const av = a[t[0]],
        bv = b[t[0]];
      return av != null && bv != null && av > bv * 1.15 + t[5];
    }).map(([k, , dd, what, advice]) => {
      const av = a[k] as number,
        bv = b[k] as number;
      return 'It ' + what + ' (' + av.toFixed(dd) + ' against ' + bv.toFixed(dd) + '). Try to ' + advice + '.';
    }),
  };
}

type CornerBand = ['slow' | 'medium' | 'fast', number, number];
const BANDS_OF: CornerBand[] = [
  ['slow', 40, 120],
  ['medium', 120, 200],
  ['fast', 200, 1e9],
];
export const bandsOf = (): CornerBand[] => BANDS_OF;
export const bandName = (deps: TableDeps, [k, lo, hi]: CornerBand) =>
  k === 'slow'
    ? 'Slow corners (' + num(deps.spd(lo), 0) + ' to ' + num(deps.spd(hi), 0) + ' ' + deps.unit() + ')'
    : k === 'medium'
      ? 'Medium (' + num(deps.spd(lo), 0) + ' to ' + num(deps.spd(hi), 0) + ' ' + deps.unit() + ')'
      : 'Fast (over ' + num(deps.spd(lo), 0) + ' ' + deps.unit() + ')';
export function handling(deps: TableDeps, s, lo, hi) {
  return deps.balanceOf ? deps.balanceOf(s, Math.max(40, lo), hi) : null;
}
export function handlingTableOf(deps: TableDeps, list) {
  return {
    cols: ['Corner speed', ...list.map(deps.label)],
    rows: bandsOf().map((b) => {
      const [, lo, hi] = b;
      return {
        cells: [
          bandName(deps, b),
          ...list.map((s) => {
            const h = handling(deps, s, lo, hi);
            return h ? deps.balanceText(h) : { t: 'too little data', dim: true };
          }),
        ],
      };
    }),
  };
}
export function phaseTableOf(deps: TableDeps, list) {
  const cols = ['Lap', 'Entry', 'Mid-corner', 'Exit', 'Front slips more by'];
  return {
    cols: [deps.isCircuit ? cols[0] : 'Run', ...cols.slice(1)],
    rows: list.map((s) => {
      const b = deps.balanceOf(s);
      const cell = (q) =>
        q
          ? {
              t: 'over ' + num(q.over, 0) + '% / under ' + num(q.under, 0) + '%',
              color:
                q.over >= 12 && q.over >= q.under * 1.3
                  ? '#e5a23d'
                  : q.under >= 12 && q.under >= q.over * 1.3
                    ? '#5aa9e6'
                    : null,
            }
          : { t: 'too little data', dim: true };
      return {
        cells: [
          who(deps, s),
          ...(b ? ['entry', 'mid', 'exit'].map((k) => cell(b.phase[k])) : [0, 1, 2].map(() => ({ t: '–', dim: true }))),
          b ? num(b.gap, 1) + '°' : '–',
        ],
      };
    }),
  };
}
export function suspensionTableOf(deps: TableDeps, list) {
  const ok = list.filter((s) => s.c['wheel_susp_0']);
  return {
    cols: [deps.isCircuit ? 'Lap' : 'Run', 'Front travel mm', 'Rear travel mm', 'Bumpiness mm/km', 'Landings'],
    rows: ok.map((s) => {
      const range = (w) => {
        const a = s.c['wheel_susp_' + w];
        return (pctl(a, 0.95) - pctl(a, 0.05)) * 1000;
      };
      const bump = mean(
        [0, 1, 2, 3].map((w) => {
          const a = s.c['wheel_susp_' + w];
          let t = 0;
          for (let i = 1; i < a.length; i++) t += Math.abs(a[i] - a[i - 1]);
          return (t * 1000) / ((s.d[s.n - 1] || 1) / 1000);
        }),
      );
      return {
        cells: [
          who(deps, s),
          ((range(0) + range(1)) / 2).toFixed(1),
          ((range(2) + range(3)) / 2).toFixed(1),
          bump.toFixed(0),
          String(deps.events(s).filter((e) => e.label === 'Landing').length),
        ],
      };
    }),
  };
}

const peakTorque = (s: Segment, wheels: number[]): number | null => {
  const values = wheels
    .flatMap((wheel) => (s.c['wheel_brake_torque_' + wheel] ?? []).filter((v): v is number => typeof v === 'number'));
  return values.length ? values.reduce((a, b) => Math.max(a, b)) : null;
};

/**
 * Tires and brakes as the game reports them: peak reported brake torque per axle,
 * the reported brake torque split measured while braking, and the time off the road
 * and in the air.
 */
export function brakeTableOf(deps: TableDeps, list: Segment[]): TableModel {
  return {
    cols: [deps.isCircuit ? 'Lap' : 'Run', 'Peak brake torque front / rear', 'Brake torque front / rear', 'Off road (s)', 'In the air (s)'],
    rows: list
      .filter((s) => s.c.wheel_brake_torque_0 || s.c.wheel_surface_0)
      .map((s) => {
        const front = frontBrakeShare([s]);
        const away = offRoadSeconds([s]);
        const frontPeak = peakTorque(s, [0, 1]);
        const rearPeak = peakTorque(s, [2, 3]);
        const peak = frontPeak === null && rearPeak === null
          ? '–'
          : (frontPeak === null ? '–' : String(Math.round(frontPeak))) + ' / ' + (rearPeak === null ? '–' : String(Math.round(rearPeak)));
        return {
          cells: [
            who(deps, s),
            peak,
            front === null ? '–' : Math.round(100 * front) + '% / ' + Math.round(100 * (1 - front)) + '%',
            away ? away.off.toFixed(1) : '–',
            away ? away.air.toFixed(1) : '–',
          ],
        };
      }),
  };
}

export function setupHistoryOf(deps: TableDeps, car) {
  const map = new Map();
  for (const s of deps.VALID) {
    if (car && s.car !== car) continue;
    const k = deps.tuneKey(s);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(s);
  }
  const list = [...map.values()].sort((a, b) => med(a.map((s) => s.time)) - med(b.map((s) => s.time)));
  return {
    cols: ['Tune', 'Laps / runs', 'Fastest', 'Typical', ...bandsOf().map(([k]) => k[0].toUpperCase() + k.slice(1) + ' corners')],
    rows: list.map((l) => {
      const r = l[0];
      const word = (q) => {
        const o = med(q.map((b) => b.over)), u = med(q.map((b) => b.under));
        const w = o >= 12 && o >= u * 1.3 ? 'Oversteer' : u >= 12 && u >= o * 1.3 ? 'Understeer' : o >= 12 && u >= 12 ? 'Mixed' : 'Balanced';
        return deps.balanceText({ over: o, under: u, word: w, q: (o - u) / 100, n: 0, phase: {}, where: null, gap: 0 });
      };
      return {
        cells: [
          { t: (car ? '' : l[0].car + ' · ') + deps.tuneName(r), wrap: true },
          String(l.length),
          fmtT(Math.min(...l.map((s) => s.time))),
          fmtT(med(l.map((s) => s.time))),
          ...bandsOf().map(([, lo, hi]) => {
            const q = l.map((s) => handling(deps, s, lo, hi)).filter(Boolean);
            return q.length ? word(q) : '–';
          }),
        ],
      };
    }),
  };
}
export function setupTableOf(deps: TableDeps) {
  const runs: Run[] = [...new Set(deps.SEGS.map((s) => s.run))];
  const fm = runs.map((r) => new Map(deps.carFacts(r)));
  const names = [...new Set(fm.flatMap((m) => [...m.keys()]))];
  const auto = names.map((k) => {
    const vals = fm.map((m) => m.get(k) ?? '–');
    const diff = new Set(vals).size > 1;
    return { cells: [{ t: k + (diff ? ' (changed)' : ''), best: diff }, ...vals] };
  });
  const typed = deps.SETUP.map((k) => {
    const diff = new Set(runs.map((r) => r.setup[k] || '').filter(Boolean)).size > 1;
    return { cells: [{ t: k + (diff ? ' (changed)' : ''), best: diff }, ...runs.map((r) => r.setup[k] || '–')] };
  });
  const rows: TableRow[] = [...auto, ...typed].filter((r) => r.cells.slice(1).some((c) => c !== '–'));
  rows.push({ cells: ['Notes', ...runs.map((r) => ({ t: [r.notes, r.why].filter(Boolean).join(' · ') || '–', wrap: true }))] });
  return { cols: ['Setting', ...runs.map((r) => r.name)], rows };
}
export function eventTableOf(deps: TableDeps, list: Segment[]) {
  const rows: TableRow[] = [];
  for (const s of list)
    for (const e of deps.events(s))
      if (
        e.label !== 'Nitrous' &&
        (e.label === 'Impact' ? deps.isHard(s, e) : e.label === 'Bump' ? +(s.c.events_impact_dv?.[e.i] ?? 0) > deps.S.hard : true)
      )
        rows.push({
          cells: [
            who(deps, s),
            e.label,
            deps.km(s.x[e.i]) + ' km',
            fmtT(s.t[e.i]),
            num(deps.spd(e.speed ?? s.kmh[Math.max(0, e.i - 3)]), 0) + ' ' + deps.unit(),
            e.info || '–',
          ],
        });
  return { cols: [deps.isCircuit ? 'Lap' : 'Run', 'Event', 'Where', 'When', 'Speed', 'Detail'], rows: rows.slice(0, 200) };
}

/* ---------- groups ---------- */
export function groupPairOf(deps: TableDeps): TunePair | null {
  const list = deps.S.groups
    .map((g) => ({ g, segs: deps.groupSegs(g) }))
    .filter((x) => x.segs.length)
    .map((x) => x as TuneComparison);
  if (list.length < 2) return null;
  const A = list.find((x) => x.g.id === deps.S.ga) || list[0],
    B = list.find((x) => x.g.id === deps.S.gb && x !== A) || list.find((x) => x !== A);
  for (const [x, color] of [
    [A, '#6f8cf0'],
    [B, '#f0a04b'],
  ] as [TuneComparison, string][]) {
    x.color = color;
    x.agg = deps.aggregate(x.segs);
    x.avg = deps.average(x.segs, x.g.name + ' average', color);
    x.best = { ...x.agg.best, color, key: x.agg.best.key, name: x.g.name + ' best', st: null, group: true };
  }
  return [A, B];
}
export function groupStatTableOf(deps: TableDeps, [A, B]) {
  const col = (x, k, kind) => (kind === 'best' ? x.agg.bestStats[k] : x.agg.avg[k]);
  const rows = deps.STATS.map(([k, name, f, dir]) => {
    const v = [col(A, k, 'best'), col(B, k, 'best'), col(A, k, 'avg'), col(B, k, 'avg')];
    const win = (i, j) => {
      if (!dir || v[i] == null || v[j] == null || Math.abs(v[i] - v[j]) < 1e-9) return [false, false];
      const a = (v[i] - v[j]) * dir > 0;
      return [a, !a];
    };
    const b = [...win(0, 1), ...win(2, 3)];
    return {
      cells: [
        k === 'top' || k === 'avg' ? name + ' ' + deps.unit() : name,
        ...v.map((q, i) => ({ t: f(q), best: b[i] })),
      ],
    };
  });
  rows.unshift({
    cells: ['Laps / runs counted', String(A.agg.n), String(B.agg.n), String(A.agg.n), String(B.agg.n)],
  });
  rows.splice(
    2,
    0,
    { cells: ['Best possible from sections', fmtT(A.agg.theory), fmtT(B.agg.theory), '–', '–'] },
    {
      cells: [
        'Consistency (spread of times)',
        '–',
        '–',
        A.agg.sd == null ? '–' : '±' + A.agg.sd.toFixed(2) + ' s',
        B.agg.sd == null ? '–' : '±' + B.agg.sd.toFixed(2) + ' s',
      ],
    },
  );
  return { cols: ['', A.g.name + ' best', B.g.name + ' best', A.g.name + ' average', B.g.name + ' average'], rows };
}
export function groupSectionTableOf(deps: TableDeps, [A, B]) {
  const list = [A.best, B.best, A.avg, B.avg],
    secs = deps.sections(),
    names = [A.g.name + ' best', B.g.name + ' best', A.g.name + ' average', B.g.name + ' average'];
  const t = list.map((s) => secs.map(([a, b]) => deps.segment(s, a, b)?.time ?? null));
  return {
    cols: ['Section', ...names, 'Best: B − A', 'Average: B − A'],
    rows: secs.map((s, j) => ({
      cells: [
        'S' + (j + 1) + ' · ' + deps.km(s[0]) + ' to ' + deps.km(s[1]) + ' km',
        ...t.map((r, i) => ({
          t: num(r[j], 2),
          best: r[j] != null && t[i ^ 1][j] != null && r[j] < t[i ^ 1][j] - 0.005,
        })),
        ...[
          [0, 1],
          [2, 3],
        ].map(([p, q]) =>
          t[p][j] == null || t[q][j] == null
            ? '–'
            : (t[q][j] - t[p][j] >= 0 ? '+' : '') + (t[q][j] - t[p][j]).toFixed(2),
        ),
      ],
    })),
  };
}
export function groupSetupTableOf(deps: TableDeps, [A, B]) {
  const facts = (x) => x.segs.map((s) => new Map([...deps.carFacts(s), ...deps.typedFacts(s)]));
  const fa = facts(A), fb = facts(B);
  const val = (l, k) => [...new Set(l.map((m) => m.get(k)).filter(Boolean))].join(' / ') || '–';
  const keys = [...new Set([...fa, ...fb].flatMap((m) => [...m.keys()]))];
  const rows = keys.map((k) => ({ k, a: val(fa, k), b: val(fb, k) }));
  rows.push({ k: 'Car', a: [...new Set(A.segs.map((s) => s.car))].join(' / '), b: [...new Set(B.segs.map((s) => s.car))].join(' / ') });
  return {
    cols: ['Setup', A.g.name, B.g.name],
    rows: rows.map((r) => ({
      cells: [{ t: r.k + (r.a !== r.b ? ' (differs)' : ''), best: r.a !== r.b }, r.a, r.b],
    })),
  };
}
export function groupVerdictOf(deps: TableDeps, [A, B]) {
  const out = [];
  const say = (la, a, b) => {
    const dd = b - a;
    out.push(
      Math.abs(dd) < 0.05
        ? la + ': level (within 0.05 s).'
        : la + ': ' + (dd > 0 ? A : B).g.name + ' is ' + Math.abs(dd).toFixed(2) + ' s faster.',
    );
  };
  say('Best lap or run', A.agg.best.time, B.agg.best.time);
  say('Average', A.agg.avg.time, B.agg.avg.time);
  if (A.agg.theory && B.agg.theory) say('Best possible from sections', A.agg.theory, B.agg.theory);
  if (A.agg.sd != null && B.agg.sd != null && Math.abs(A.agg.sd - B.agg.sd) > 0.05) {
    const c = A.agg.sd < B.agg.sd ? A : B;
    out.push(
      c.g.name +
        ' is more consistent (±' +
        c.agg.sd.toFixed(2) +
        ' s against ±' +
        (c === A ? B : A).agg.sd.toFixed(2) +
        ' s).',
    );
  }
  const rows = cornerRows(deps, A.avg, B.avg)
    .sort((x, y) => Math.abs(y.d) - Math.abs(x.d))
    .slice(0, 3);
  for (const x of rows)
    if (Math.abs(x.d) > 0.03) {
      const w = x.d > 0 ? A : B;
      out.push(deps.cornerName(x.c) + ': ' + w.g.name + ' averages ' + Math.abs(x.d).toFixed(2) + ' s quicker.');
    }
  if (Math.min(A.agg.n, B.agg.n) < 3)
    out.push('One group has fewer than 3 laps or runs, so treat small differences as noise.');
  return out;
}
