// Performance tests found automatically in every recording: standing-start
// accelerations (0–100, 100–200, 0–200, 400 m) and braking tests. Runs that
// cross an impact, reset, time gap or impossible speed step are cut short.

import { num, spd as spdOf, unit as unitOf } from '../format';
import { Pull, type PullStep, STANDING_MPS, isInterrupted, rose, whenAt, whenFast } from '../analysis/standing-start';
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

const shareOf = ({ from, to }: PullStep, at: number): number => (to.at === from.at ? 1 : (at - from.at) / (to.at - from.at));
const metresAt = (step: PullStep, at: number): number => step.from.metres + (step.to.metres - step.from.metres) * shareOf(step, at);
const speedAt = (step: PullStep, at: number): number => step.from.speed + (step.to.speed - step.from.speed) * shareOf(step, at);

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
      isInterrupted(c, i) ||
      rose(c.events_impacts, i) ||
      Math.abs(c.speed_mps[i] - c.speed_mps[i - 1]) > Math.max(0.6, 30 * (t[i] - t[i - 1]));
  /** When a speed was passed on the way to sample `i`. */
  const movedPast = (i: number, speed: number): number => {
    const [from, to] = [c.speed_mps[i - 1], c.speed_mps[i]];
    return t[i - 1] + (t[i] - t[i - 1]) * (from === to ? 0 : Math.max(0, Math.min(1, (speed - from) / (to - from))));
  };
  const sp = perfSpecs(settings.units);
  const accel = (name: string, a: number, b: number, dist?: number) => {
    for (let i = Math.max(1, lo + 1); i < hi; i++) {
      const isStart = a === 0 ? c.speed_mps[i - 1] < STANDING_MPS && c.speed_mps[i] >= STANDING_MPS : k(i - 1) < a && k(i) >= a;
      if (!isStart) continue;
      const startV = a === 0 ? STANDING_MPS : a / 3.6;
      const t0 = movedPast(i, startV);
      const pull = new Pull(c, t0, startV);
      let top = k(i),
        nos = false,
        t1: number | null = null,
        j = i,
        endD = 0,
        trap = k(i);
      for (; j < hi; j++) {
        if (bad(j) || c.brake?.[j] > pOn || (a === 0 && c.speed_mps[j] < 0.3 && j > i + 5)) break;
        const step = pull.to(j);
        top = Math.max(top, k(j));
        if (k(j) < top - 7) break;
        if ((c.nitrous_on?.[j] ?? 0) > 0.5) nos = true;
        t1 = dist ? whenAt(step, dist) : k(j) >= b ? whenFast(step, b / 3.6) : null;
        if (t1 === null) continue;
        endD = dist ?? metresAt(step, t1);
        trap = dist ? speedAt(step, t1) * 3.6 : b;
        break;
      }
      if (t1 != null)
        list.push({
          name,
          kind: 'go',
          t: t1,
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
      const pull = new Pull(c, movedPast(i, a / 3.6), a / 3.6);
      let t1: number | null = null,
        j = i,
        endD = 0;
      for (; j < hi; j++) {
        if (bad(j) || !((c.brake?.[j] ?? 0) > pOn || (c.handbrake?.[j] ?? 0) > pOn)) break;
        const step = pull.to(j);
        if (step.to.speed > (b ? b / 3.6 : 0.01)) continue;
        t1 = whenFast(step, b / 3.6) ?? step.to.at;
        endD = metresAt(step, t1);
        break;
      }
      if (t1 != null && (a - b) / 3.6 / Math.max(0.01, t1) < 22)
        list.push({ name, kind: 'stop', t: t1, d: endD, nos: false, slope: gameSlope(c, i - 1, j, endD), run: r });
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
