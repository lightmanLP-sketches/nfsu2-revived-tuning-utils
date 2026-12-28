// The two operations behind "compare tunes": pull the segments that belong to a
// group, and synthesise an average lap out of them.
import { mean, med } from './format';
import { at } from './routes';
import type { Channel, RunColumns, Segment, TuneGroup } from './model';

export function groupSegs(segs: Segment[], g: TuneGroup): Segment[] {
  return g ? segs.filter((s) => g.keys.includes(s.key) && s.complete && !s.excluded) : [];
}

/** A lap-shaped average of many laps, sampled every 5 m inside the clamp window. */
export function average(
  segs: Segment[],
  name: string,
  color: string,
  win: { a: number; b: number },
  len: number,
): Segment {
  const x: number[] = [];
  for (let v = win.a; v < win.b; v += 5) x.push(v);
  x.push(win.b);
  const col = (get) =>
    x.map(
      (v) =>
        mean(
          segs
            .map((s) => {
              const arr = get(s);
              return arr ? at(s, arr, v) : null;
            })
            .filter((q) => q != null),
        ) ?? 0,
    );
  const c: RunColumns = {} as RunColumns;
  for (const k of [
    'throttle',
    'brake',
    'steer',
    'rpm',
    'pos_x',
    'pos_y',
    'speed_mps',
    'accel_x',
    'accel_y',
    'ang_vel_z',
  ])
    if (segs.every((s) => s.c[k])) c[k] = col((s) => s.c[k]);
  c.gear = x.map((v) => med(segs.map((s) => (s.c.gear ? at(s, s.c.gear, v) : null)).filter((q) => q != null)) ?? 0);
  const t: number[] = col((s) => s.t),
    time = mean(segs.map((s) => s.time)),
    trim = mean(segs.map((s) => s.trim || 0));
  // only at the true ends of the route: a window that starts later already has
  // the members' aligned clock there, and overriding it would shift the whole
  // average by the trim of the recordings that had a head
  if (win.a <= 0) t[0] = -trim;
  if (win.b >= len) t[t.length - 1] = time - trim;
  return {
    t0: t[0] ?? 0,
    i0: 0,
    excluded: false,
    standing: false,
    key: 'avg:' + name,
    avg: true,
    name,
    color,
    x,
    d: x,
    offTrack: null,
    n: x.length,
    c,
    t,
    kmh: col((s) => s.kmh),
    slipF: segs.every((s) => s.slipF) ? col((s) => s.slipF) : null,
    slipR: segs.every((s) => s.slipR) ? col((s) => s.slipR) : null,
    time,
    complete: true,
    car: segs[0].car,
    run: segs[0].run,
    lap: 0,
  };
}
