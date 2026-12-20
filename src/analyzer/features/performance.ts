// Performance tests found automatically in every recording: standing-start
// accelerations (0–100, 100–200, 0–200, 400 m) and braking tests. Runs that
// cross an impact, reset, time gap or impossible speed step are cut short.

import { num, spd as spdOf, unit as unitOf } from '../format';
import type { PerfResult, PerfSettings, PerfSpecs, Run, RunColumns } from '../model';

const gameSlope = (c: RunColumns, i: number, j: number, dist: number): number =>
  c.pos_z && dist > 5 ? (100 * (c.pos_z[j] - c.pos_z[i])) / dist : 0;

export function perfSpecs(units: string): PerfSpecs {
  return units === 'mph'
    ? {
        from: [
          ['0–60', 0, 60 / 0.621371],
          ['60–120', 60 / 0.621371, 120 / 0.621371],
          ['0–120', 0, 120 / 0.621371],
        ],
        brake: [
          ['120–60', 120 / 0.621371, 60 / 0.621371],
          ['60–0', 60 / 0.621371, 0],
        ],
        dist: ['¼ mile', 402.34],
      }
    : {
        from: [
          ['0–100', 0, 100],
          ['100–200', 100, 200],
          ['0–200', 0, 200],
        ],
        brake: [
          ['200–100', 200, 100],
          ['100–0', 100, 0],
        ],
        dist: ['400 m', 400],
      };
}

const pedalOn = (settings: PerfSettings) => Math.max(0.015, settings.pedalOn / 100);

export function perfRun(r: Run, settings: PerfSettings): PerfResult[] {
  const c = r.c,
    n = r.n,
    lo = r.perfFrom ?? 0,
    hi = r.perfTo ?? n,
    k = (i: number) => c.speed_mps[i] * 3.6,
    t = c.time_s,
    pOn = pedalOn(settings),
    key = [r.id, settings.units, settings.pedalOn, settings.brkDead, settings.thrDead, lo, hi].join('|');
  if (r.perf && r.perf.key === key) return r.perf.list;
  const list: PerfResult[] = [],
    bad = (i: number) =>
      (!!c.events_impacts && c.events_impacts[i] > c.events_impacts[i - 1]) ||
      (!!c.events_resets && c.events_resets[i] > c.events_resets[i - 1]) ||
      t[i] - t[i - 1] > 0.5 ||
      t[i] < t[i - 1] ||
      Math.abs(c.speed_mps[i] - c.speed_mps[i - 1]) > Math.max(0.6, 30 * (t[i] - t[i - 1]));
  const sp = perfSpecs(settings.units);
  const accel = (name: string, a: number, b: number, dist?: number) => {
    for (let i = Math.max(1, lo + 1); i < hi; i++) {
      const start =
        a === 0 ? c.speed_mps[i - 1] < 0.5 && c.speed_mps[i] >= 0.5 : k(i - 1) < a && k(i) >= a;
      if (!start) continue;
      const startV = a === 0 ? 0.5 : a / 3.6;
      const spanV = c.speed_mps[i] - c.speed_mps[i - 1];
      const f0 = spanV === 0 ? 0 : Math.max(0, Math.min(1, (startV - c.speed_mps[i - 1]) / spanV));
      const t0 = t[i - 1] + (t[i] - t[i - 1]) * f0;
      let prevT = t0,
        prevV = startV,
        prevD = 0,
        d = 0,
        top = k(i),
        nos = false,
        t1: number | null = null,
        j = i,
        endD = 0,
        trap = k(i);
      for (; j < hi; j++) {
        if (bad(j) || (c.brake?.[j] > pOn) || (a === 0 && c.speed_mps[j] < 0.3 && j > i + 5)) break;
        const v = c.speed_mps[j],
          vK = k(j),
          dt = t[j] - prevT;
        if (dt < 0) break;
        const stepD = 0.5 * (prevV + v) * dt;
        d = prevD + stepD;
        top = Math.max(top, vK);
        if (vK < top - 7) break;
        if ((c.nitrous_on?.[j] ?? 0) > 0.5) nos = true;
        if (dist ? d >= dist : vK >= b) {
          if (dist) {
            const f = stepD > 0 ? Math.max(0, Math.min(1, (dist - prevD) / stepD)) : 0;
            t1 = prevT + f * dt;
            trap = (prevV + (v - prevV) * f) * 3.6;
            endD = dist;
          } else {
            const prevK = prevV * 3.6;
            const f = vK === prevK ? 0 : Math.max(0, Math.min(1, (b - prevK) / (vK - prevK)));
            t1 = prevT + f * dt;
            endD = prevD + f * stepD;
            trap = b;
          }
          break;
        }
        prevT = t[j];
        prevV = v;
        prevD = d;
      }
      if (t1 != null)
        list.push({
          name,
          kind: 'go',
          t: t1 - t0,
          d: endD,
          trap,
          nos,
          slope: gameSlope(c, i - 1, j, endD),
          run: r,
        });
      i = Math.max(i, Math.min(j, hi - 1));
    }
  };
  for (const [name, a, b] of sp.from) accel(name, a, b);
  accel(sp.dist[0], 0, 0, sp.dist[1]);
  for (const [name, a, b] of sp.brake) {
    for (let i = Math.max(1, lo + 1); i < hi; i++) {
      if (
        !(
          k(i - 1) > a &&
          k(i) <= a &&
          (c.brake?.[i] > pOn || c.handbrake?.[i] > pOn)
        )
      )
        continue;
      const startV = a / 3.6;
      const f0 = k(i - 1) === k(i) ? 0 : Math.max(0, Math.min(1, (k(i - 1) - a) / (k(i - 1) - k(i))));
      const t0 = t[i - 1] + (t[i] - t[i - 1]) * f0;
      const target = b / 3.6;
      let prevT = t0,
        prevV = startV,
        prevD = 0,
        d = 0,
        t1: number | null = null,
        j = i,
        endD = 0;
      for (; j < hi; j++) {
        if (bad(j) || !((c.brake?.[j] ?? 0) > pOn || (c.handbrake?.[j] ?? 0) > pOn)) break;
        const v = c.speed_mps[j],
          dt = t[j] - prevT;
        if (dt < 0) break;
        const stepD = 0.5 * (prevV + v) * dt;
        d = prevD + stepD;
        const stopAt = b ? target : 0.01;
        if (v <= stopAt) {
          const f = prevV === v ? 1 : Math.max(0, Math.min(1, (prevV - target) / (prevV - v)));
          t1 = prevT + f * dt;
          endD = prevD + f * stepD;
          break;
        }
        prevT = t[j];
        prevV = v;
        prevD = d;
      }
      if (t1 != null && (a - b) / 3.6 / Math.max(0.01, t1 - t0) < 22)
        list.push({ name, kind: 'stop', t: t1 - t0, d: endD, nos: false, slope: gameSlope(c, i - 1, j, endD), run: r });
      i = Math.max(i, Math.min(j, hi - 1));
    }
  }
  r.perf = { key, list };
  return list;
}

export const perfNames = (units: string): [string, string][] => {
  const s = perfSpecs(units);
  return [
    ...s.from.map((q) => [q[0], 'go'] as [string, string]),
    [s.dist[0], 'go'] as [string, string],
    ...s.brake.map((q) => [q[0], 'stop'] as [string, string]),
  ];
};

export function perfList(runs: Run[], settings: PerfSettings): PerfResult[] {
  return runs
    .flatMap((r) => perfRun(r, settings))
    .filter((x) => !(settings.perfNos && x.nos) && !(settings.perfFlat && Math.abs(x.slope) > 3));
}

export function perfBest(list: PerfResult[], name: string): PerfResult | null {
  const l = list.filter((x) => x.name === name);
  return l.length ? l.reduce((a, b) => (b.t < a.t ? b : a)) : null;
}

export function perfCell(x: PerfResult | null, best: number | null | undefined, units: string): { t: string; dim?: boolean; best?: boolean } {
  if (!x) return { t: '–', dim: true };
  const spd = (v: number) => spdOf(v, units);
  return {
    t:
      x.t.toFixed(2) +
      ' s · ' +
      (x.kind === 'stop' ? Math.round(x.d) + ' m' : x.name.match(/m|¼/) ? num(spd(x.trap || 0), 0) + ' ' + unitOf(units) : Math.round(x.d) + ' m') +
      (x.nos ? ' · NOS' : '') +
      (Math.abs(x.slope) > 3 ? (x.slope > 0 ? ' · uphill' : ' · downhill') : ''),
    best: x.t === best,
  };
}
