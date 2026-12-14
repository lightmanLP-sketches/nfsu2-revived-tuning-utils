// The table producers: every table the analyzer shows, renders to an image, puts
// in a PDF or flattens to CSV is built here. They only produce the descriptor
// from tables.ts; nothing here touches the DOM or a canvas, so the same table is
// seen by all four outputs.
//
// The bag `d` is built fresh for every call by the app, because the values it
// holds are reassigned, not mutated, during a rebuild (`S`, `sort`, `SEGS`).
import { esc, fmtT, mean, med, num, pctl } from '../format';

export const who = (d, s) => ({ t: d.label(s), sw: s.color });
export const bestOf = (vals, dir) => {
  const v = vals.filter((x) => x != null && isFinite(x));
  return dir && v.length > 1 && new Set(v).size > 1 ? (dir > 0 ? Math.max(...v) : Math.min(...v)) : null;
};
function statText(d, k, v) {
  return d.STATS.find((s) => s[0] === k)[2](v);
}

export function boardTableOf(
  d,
  list = d.SEGS,
  keys = ['time', 'gap', 'top', 'avg', 'thr', 'brk', 'hits', 'rough', 'us'],
  pick,
) {
  const fast = d.fastest(d.VALID),
    defs = Object.fromEntries(d.STATS.map((s) => [s[0], s]));
  const st = d.refState(),
    base = st === 'lap' && d.REF.complete ? d.REF : fast;
  if (st === 'none') keys = keys.filter((k) => k !== 'gap');
  const rows = list.map((s) => ({
    s,
    v: { ...d.stats(s), gap: s.complete && base ? s.time - base.time : null, time: s.complete ? s.time : null },
  }));
  rows.sort((a, b) => {
    const x = a.v[d.sort.k],
      y = b.v[d.sort.k];
    return x == null ? 1 : y == null ? -1 : (x - y) * d.sort.dir;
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
        ? 'Top ' + d.unit()
        : k === 'avg'
          ? 'Avg ' + d.unit()
          : k === 'time'
            ? d.isCircuit
              ? 'Lap time'
              : 'Time'
            : defs[k][1];
  return {
    cols: [
      '#',
      d.isCircuit ? 'Lap' : 'Run',
      'Car',
      ...keys.map((k) => ({
        t: head(k) + (pick && d.sort.k === k ? (d.sort.dir > 0 ? ' ▲' : ' ▼') : ''),
        s: pick ? k : null,
      })),
    ],
    rows: rows.map(({ s, v }, i) => ({
      attr: 'data-go="' + esc(s.key) + '"',
      cells: [
        String(i + 1),
        who(d, s),
        s.car,
        ...keys.map((k) => {
          if (k === 'gap')
            return v.gap == null
              ? '–'
              : Math.abs(v.gap) < 0.005
                ? { t: s === base && st === 'lap' ? 'ref' : 'best', best: true }
                : (v.gap > 0 ? '+' : '−') + Math.abs(v.gap).toFixed(2);
          if (k === 'time' && !s.complete) return { t: 'incomplete (' + d.km(s.d[s.n - 1]) + ' km)', dim: true };
          return { t: statText(d, k, v[k]), best: v[k] != null && v[k] === bests[k], dim: s.excluded };
        }),
      ],
    })),
  };
}

function sectionData(d, list) {
  const secs = d.sections(),
    grid = list.map((s) => secs.map(([a, b]) => d.segment(s, a, b)));
  return {
    secs,
    grid,
    mins: secs.map((_, j) => Math.min(...grid.map((g, i) => (list[i].excluded || !g[j] ? Infinity : g[j].time)))),
  };
}
export function sectionTableOf(d, list = d.VALID) {
  const { secs, grid, mins } = sectionData(d, list);
  const rows = list.map((s, i) => ({
    cells: [
      who(d, s),
      ...grid[i].map((r, j) => {
        if (!r) return { t: '–', dim: true };
        const l = r.time - mins[j];
        return l < 0.005
          ? { t: r.time.toFixed(2), best: true, bg: 'rgba(111,140,240,.22)' }
          : { t: r.time.toFixed(2), bg: 'rgba(229,72,77,' + Math.min(0.55, l / 1.5).toFixed(2) + ')' };
      }),
    ],
  }));
  if (list.length > 1)
    rows.push({
      cells: [{ t: 'Best possible', best: true }, ...mins.map((m) => (isFinite(m) ? m.toFixed(2) : '–'))],
    });
  return { cols: [d.isCircuit ? 'Lap' : 'Run', ...secs.map((s, i) => 'S' + (i + 1) + ' · ' + d.km(s[0]))], rows };
}

export function lapTimeTableOf(d) {
  const runs: any[] = [...new Set(d.SEGS.map((s: any) => s.run))],
    max = Math.max(0, ...d.SEGS.map((s: any) => s.lap)),
    fast = d.fastest(d.VALID);
  return {
    cols: ['Recording', 'Car', ...Array.from({ length: max }, (_, i) => 'Lap ' + (i + 1)), 'Best', 'Average', 'Total'],
    rows: runs.map((r) => {
      const l = d.SEGS.filter((s) => s.run === r),
        ok = l.filter((s) => s.complete && !s.excluded);
      return {
        cells: [
          r.name,
          l[0].car,
          ...Array.from({ length: max }, (_, i) => {
            const s = l.find((q) => q.lap === i + 1);
            return !s
              ? ''
              : !s.complete
                ? { t: 'part', dim: true }
                : { t: fmtT(s.time), best: s === fast, dim: s.excluded };
          }),
          fmtT(ok.length ? Math.min(...ok.map((s) => s.time)) : null),
          fmtT(mean(ok.map((s) => s.time))),
          fmtT(l.reduce((a, s) => a + s.time, 0)),
        ],
      };
    }),
  };
}

export function libraryTableOf(d) {
  return {
    cols: ['Route', 'Car', { t: 'Laps / runs' }, 'Personal best', 'Set by'],
    rows: d.library.map((x, i) => ({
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
export const startAffected = (d, s, c) => d.isCircuit && s.standing && c.a < 350;
export function cornerRows(d, A, B) {
  // a comparison is only meaningful over the road both recordings drove, so the
  // range here is always the shared one — the Start/End track window is a drawing
  // choice (see clamp in routes.ts) and never widens a measurement
  const w = d.shared([A, B]);
  return d
    .corners()
    .map((c) => {
      const a0 = Math.max(c.a, w.a),
        b0 = Math.min(c.b, w.b);
      if (!(b0 > a0)) return null;
      const a = d.detail(A, a0, b0),
        b = d.detail(B, a0, b0);
      return a && b ? { c, a, b, d: b.time - a.time } : null;
    })
    .filter(Boolean);
}

export function versusTableOf(d, A, B) {
  return {
    cols: [
      'Corner',
      d.label(A),
      d.label(B),
      'Difference',
      'Faster',
      d.label(A) + ' min ' + d.unit(),
      d.label(B) + ' min ' + d.unit(),
    ],
    rows: cornerRows(d, A, B).map((x) => ({
      attr: 'data-corner="' + x.c.n + '"',
      cells: [
        d.cornerName(x.c),
        x.a.time.toFixed(2),
        x.b.time.toFixed(2),
        Math.abs(x.d).toFixed(2),
        Math.abs(x.d) < 0.02
          ? { t: 'level', dim: true }
          : { t: d.label(x.d > 0 ? A : B), color: (x.d > 0 ? A : B).color },
        num(d.spd(x.a.min), 0),
        num(d.spd(x.b.min), 0),
      ],
    })),
  };
}

export function lossRows(d, list) {
  const best = d.fastest(d.VALID);
  if (!best) return [];
  const out = [];
  for (const c of d.corners()) {
    const cand = d.VALID.map((s) => ({ s, d: d.detail(s, c.a, c.b) })).filter((x) => x.d);
    if (cand.length < 2) continue;
    const top = cand.reduce((a, b) => (b.d.time < a.d.time ? b : a));
    const fixed = d.refState() === 'lap' ? cand.find((x) => x.s === d.REF) : null,
      mark = fixed && !startAffected(d, d.REF, c) ? fixed : top;
    for (const s of list) {
      if (startAffected(d, s, c)) continue;
      const me = cand.find((x) => x.s === s);
      if (!me || s === mark.s) continue;
      const loss = me.d.time - mark.d.time;
      if (loss > 0.05) out.push({ c, s, loss, top: mark.s, why: d.reasons(me.d, mark.d) });
    }
  }
  return out.sort((a, b) => b.loss - a.loss);
}
export function lossTableOf(d, list, n = 8, jumps) {
  return {
    cols: ['Where', 'Lap', 'Lost', d.refState() === 'lap' ? 'Against' : 'Fastest there', 'Likely reason'],
    rows: lossRows(d, list)
      .slice(0, n)
      .map((x) => ({
        attr: 'data-corner="' + x.c.n + '"',
        cells: [
          jumps ? d.lead(d.cornerName(x.c), d.cornerWatch(x, x.top.key)) : d.cornerName(x.c),
          who(d, x.s),
          x.loss.toFixed(2) + ' s',
          { t: d.label(x.top), color: x.top.color },
          { t: x.why, wrap: true },
        ],
      })),
  };
}

export function consistencyTableOf(d) {
  const rows = d
    .corners()
    .map((c) => {
      const t = d.VALID.filter((s) => !startAffected(d, s, c))
        .map((s) => d.segment(s, c.a, c.b))
        .filter(Boolean)
        .map((s) => s.time);
      return { c, n: t.length, sd: d.spread(t), lo: Math.min(...t), hi: Math.max(...t) };
    })
    .filter((x) => x.n > 2)
    .sort((a, b) => b.sd - a.sd)
    .slice(0, 10);
  return {
    cols: ['Least consistent corners', 'Best s', 'Worst s', 'Typical spread'],
    rows: rows.map((x) => ({
      attr: 'data-corner="' + x.c.n + '"',
      cells: [d.cornerName(x.c), x.lo.toFixed(2), x.hi.toFixed(2), '±' + x.sd.toFixed(2) + ' s'],
    })),
  };
}

// cells are read as [key, label, decimals, what, advice, threshold]; keep them loose
export const TECH: any[][] = [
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
];
export function techTableOf(d, list) {
  return {
    cols: [d.isCircuit ? 'Lap' : 'Run', ...TECH.map((t) => t[1])],
    rows: list.map((s) => ({ cells: [who(d, s), ...TECH.map(([k, , dd]) => num(d.stats(s)[k], dd))] })),
  };
}
export function shiftTableOf(d, list) {
  const keys: any[] = [...new Set(list.flatMap((s: any) => Object.keys(d.stats(s).shift)))].sort();
  return {
    cols: [d.isCircuit ? 'Lap' : 'Run', ...keys.map((k) => 'Gear ' + k)],
    rows: list.map((s) => ({
      cells: [
        who(d, s),
        ...keys.map((k) =>
          d.stats(s).shift[k]
            ? Math.round(d.stats(s).shift[k]) +
              ' rpm' +
              (s.c.rpm_redline
                ? ' (' + Math.round((100 * d.stats(s).shift[k]) / s.c.rpm_redline[0]) + '% of redline)'
                : '')
            : '–',
        ),
      ],
    })),
  };
}
export function tipsOf(d) {
  const best = d.fastest(d.VALID),
    last = d.newest(d.VALID);
  if (!best) return { title: 'No complete lap or run yet', list: [] };
  if (best === last) return { title: 'Your newest is also your fastest (' + d.label(best) + ')', list: [] };
  const a = d.stats(last),
    b = d.stats(best);
  return {
    title:
      'Newest (' +
      d.label(last) +
      ', ' +
      fmtT(last.time) +
      ') against fastest (' +
      d.label(best) +
      ', ' +
      fmtT(best.time) +
      ')',
    list: TECH.filter((t) => t[3] && a[t[0]] > b[t[0]] * 1.15 + t[5]).map(
      ([k, , dd, what, advice]) =>
        'It ' + what + ' (' + a[k].toFixed(dd) + ' against ' + b[k].toFixed(dd) + '). Try to ' + advice + '.',
    ),
  };
}

export const BANDS: any[][] = [
  ['Slow corners (40 to 120 km/h)', 40, 120],
  ['Medium (120 to 200 km/h)', 120, 200],
  ['Fast (over 200 km/h)', 200, 1e9],
];
export function handling(d, s, lo, hi) {
  if (!s.slipF || !s.c.steer) return null;
  const k = [];
  for (let i = 0; i < s.n; i++) if (s.kmh[i] >= lo && s.kmh[i] < hi && Math.abs(s.c.steer[i]) > 0.5) k.push(i);
  if (k.length < 30) return null;
  const q = med(k.map((i) => s.slipF[i])) / (med(k.map((i) => s.slipR[i])) || 1);
  return { q, word: q > d.S.under ? 'Understeer' : q < d.S.over ? 'Oversteer' : 'Balanced' };
}
export function handlingTableOf(d, list) {
  return {
    cols: ['Corner speed', ...list.map(d.label)],
    rows: BANDS.map(([l, lo, hi]) => ({
      cells: [
        l,
        ...list.map((s) => {
          const h = handling(d, s, lo, hi);
          return h ? h.word + ' ' + h.q.toFixed(1) + '×' : { t: 'too little data', dim: true };
        }),
      ],
    })),
  };
}
export function suspensionTableOf(d, list) {
  const ok = list.filter((s) => s.c['wheel_susp_0']);
  return {
    cols: [d.isCircuit ? 'Lap' : 'Run', 'Front travel mm', 'Rear travel mm', 'Bumpiness mm/km', 'Landings'],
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
          who(d, s),
          ((range(0) + range(1)) / 2).toFixed(1),
          ((range(2) + range(3)) / 2).toFixed(1),
          bump.toFixed(0),
          String(d.events(s).filter((e) => e.label === 'Landing').length),
        ],
      };
    }),
  };
}

export const setupKey = (d, r) => d.SETUP.map((k) => r.setup[k] || '').join('|');
export function setupHistoryOf(d) {
  const map = new Map();
  for (const s of d.VALID) {
    const k = s.car + '|' + setupKey(d, s.run);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(s);
  }
  const list = [...map.values()].sort((a, b) => med(a.map((s) => s.time)) - med(b.map((s) => s.time)));
  return {
    cols: [
      'Car and setup',
      'Laps / runs',
      'Fastest',
      'Typical',
      ...BANDS.map((b) => b[0].split(' ')[0] + ' corners'),
    ],
    rows: list.map((l) => {
      const r = l[0].run,
        desc =
          d.SETUP.filter((k) => r.setup[k])
            .map((k) => k + ' ' + r.setup[k])
            .join(', ') || 'no setup entered';
      return {
        cells: [
          { t: l[0].car + ': ' + desc, wrap: true },
          String(l.length),
          fmtT(Math.min(...l.map((s) => s.time))),
          fmtT(med(l.map((s) => s.time))),
          ...BANDS.map(([, lo, hi]) => {
            const q = l.map((s) => handling(d, s, lo, hi)?.q).filter((v) => v != null);
            if (!q.length) return '–';
            const m = med(q);
            return m > d.S.under ? 'Understeer' : m < d.S.over ? 'Oversteer' : 'Balanced';
          }),
        ],
      };
    }),
  };
}
export function setupTableOf(d) {
  const runs: any[] = [...new Set(d.SEGS.map((s: any) => s.run))];
  return {
    cols: ['Setting', ...runs.map((r) => r.name)],
    rows: d.SETUP.map((k) => {
      const diff = new Set(runs.map((r) => r.setup[k] || '').filter(Boolean)).size > 1;
      return { cells: [{ t: k + (diff ? ' (changed)' : ''), best: diff }, ...runs.map((r) => r.setup[k] || '–')] };
    }).concat([{ cells: ['Notes', ...runs.map((r) => ({ t: r.notes || '–' }))] }]),
  };
}
export function eventTableOf(d, list) {
  const rows = [];
  for (const s of list)
    for (const e of d.events(s))
      if (e.label !== 'Nitrous' && (e.label !== 'Impact' || d.isHard(s, e)))
        rows.push({
          cells: [
            who(d, s),
            e.label,
            d.km(s.x[e.i]) + ' km',
            fmtT(s.t[e.i]),
            num(d.spd(e.speed ?? s.kmh[Math.max(0, e.i - 3)]), 0) + ' ' + d.unit(),
            e.info || '–',
          ],
        });
  return { cols: [d.isCircuit ? 'Lap' : 'Run', 'Event', 'Where', 'When', 'Speed', 'Detail'], rows: rows.slice(0, 200) };
}

/* ---------- groups ---------- */
export function groupPairOf(d) {
  const list = d.S.groups.map((g) => ({ g, segs: d.groupSegs(g) })).filter((x) => x.segs.length);
  if (list.length < 2) return null;
  const A = list.find((x) => x.g.id === d.S.ga) || list[0],
    B = list.find((x) => x.g.id === d.S.gb && x !== A) || list.find((x) => x !== A);
  for (const [x, color] of [
    [A, '#6f8cf0'],
    [B, '#f0a04b'],
  ]) {
    x.color = color;
    x.agg = d.aggregate(x.segs);
    x.avg = d.average(x.segs, x.g.name + ' average', color);
    x.best = { ...x.agg.best, color, key: x.agg.best.key, name: x.g.name + ' best', st: null, group: true };
  }
  return [A, B];
}
export function groupStatTableOf(d, [A, B]) {
  const col = (x, k, kind) => (kind === 'best' ? x.agg.bestStats[k] : x.agg.avg[k]);
  const rows = d.STATS.map(([k, name, f, dir]) => {
    const v = [col(A, k, 'best'), col(B, k, 'best'), col(A, k, 'avg'), col(B, k, 'avg')];
    const win = (i, j) => {
      if (!dir || v[i] == null || v[j] == null || Math.abs(v[i] - v[j]) < 1e-9) return [false, false];
      const a = (v[i] - v[j]) * dir > 0;
      return [a, !a];
    };
    const b = [...win(0, 1), ...win(2, 3)];
    return {
      cells: [
        k === 'top' || k === 'avg' ? name + ' ' + d.unit() : name,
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
export function groupSectionTableOf(d, [A, B]) {
  const list = [A.best, B.best, A.avg, B.avg],
    secs = d.sections(),
    names = [A.g.name + ' best', B.g.name + ' best', A.g.name + ' average', B.g.name + ' average'];
  const t = list.map((s) => secs.map(([a, b]) => d.segment(s, a, b)?.time ?? null));
  return {
    cols: ['Section', ...names, 'Best: B − A', 'Average: B − A'],
    rows: secs.map((s, j) => ({
      cells: [
        'S' + (j + 1) + ' · ' + d.km(s[0]) + ' to ' + d.km(s[1]) + ' km',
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
export function groupSetupTableOf(d, [A, B]) {
  const val = (x, k) => [...new Set(x.segs.map((s) => s.run.setup[k] || '').filter(Boolean))].join(' / ') || '–';
  const rows = d.SETUP.map((k) => ({ k, a: val(A, k), b: val(B, k) })).filter((r) => r.a !== '–' || r.b !== '–');
  rows.push({
    k: 'Car',
    a: [...new Set(A.segs.map((s) => s.car))].join(' / '),
    b: [...new Set(B.segs.map((s) => s.car))].join(' / '),
  });
  return {
    cols: ['Setup', A.g.name, B.g.name],
    rows: rows.map((r) => ({
      cells: [{ t: r.k + (r.a !== r.b ? ' (differs)' : ''), best: r.a !== r.b }, r.a, r.b],
    })),
  };
}
export function groupVerdictOf(d, [A, B]) {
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
  const rows = cornerRows(d, A.avg, B.avg)
    .sort((x, y) => Math.abs(y.d) - Math.abs(x.d))
    .slice(0, 3);
  for (const x of rows)
    if (Math.abs(x.d) > 0.03) {
      const w = x.d > 0 ? A : B;
      out.push(d.cornerName(x.c) + ': ' + w.g.name + ' averages ' + Math.abs(x.d).toFixed(2) + ' s quicker.');
    }
  if (Math.min(A.agg.n, B.agg.n) < 3)
    out.push('One group has fewer than 3 laps or runs, so treat small differences as noise.');
  return out;
}
