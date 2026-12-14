// The two operations behind "compare tunes": pull the segments that belong to a
// group, and synthesise an average lap out of them.
import { mean, med } from './format';
import { at } from './routes';

export function groupSegs(segs, g) {
  return g ? segs.filter((s) => g.keys.includes(s.key) && s.complete && !s.excluded) : [];
}

/** A lap-shaped average of many laps, sampled every 5 m on the route scale. */
export function average(segs, name, color, len) {
  const x = [];
  for (let v = 0; v < len; v += 5) x.push(v);
  x.push(len);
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
  const c: any = {};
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
  const t = col((s) => s.t),
    time = mean(segs.map((s) => s.time));
  t[0] = 0;
  t[t.length - 1] = time;
  return {
    key: 'avg:' + name,
    avg: true,
    name,
    color,
    x,
    d: x,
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
