// Regression guards for the calculation audit (context/history/0013-0013-analyzer-game-verification.md §6).
import assert from 'node:assert/strict';
import test from 'node:test';
import { fmtT, med } from '@nfsu2/analyzer/format';
import { parse, makeRun } from '@nfsu2/analyzer/parse';
import { blankNumericToNull } from '@nfsu2/analyzer/feed-columns';
import { stats, corners, segment } from '@nfsu2/analyzer/stats';
import { balanceOf } from '@nfsu2/analyzer/analysis/balance';
import { createBestPossible } from '@nfsu2/analyzer/analysis/best-possible';
import { tuneKey, tuneChanges } from '@nfsu2/analyzer/analysis/tuning';
import { perfRun } from '@nfsu2/analyzer/features/performance';
import { tipsOf, lapTimeTableOf } from '@nfsu2/analyzer/tables/data';
import { at } from '@nfsu2/analyzer/routes';

const plain = (value: unknown): unknown => {
  if (value instanceof Float64Array) return Array.from(value);
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = plain(item);
    return out;
  }
  return value;
};
const same = (actual: unknown, expected: unknown, message?: string): void => {
  assert.deepEqual(plain(actual), plain(expected), message);
};


function csv(head: string[], rows: string[][]): string {
  return [head.join(','), ...rows.map((r) => r.join(','))].join('\r\n') + '\r\n';
}

test('median uses the average of the two middle values on an even sample', () => {
  assert.equal(med([1, 3]), 2);
  assert.equal(med([1, 2, 3, 4]), 2.5);
  assert.equal(med([]), null);
});

test('time formatting rounds before splitting minutes and seconds', () => {
  assert.equal(fmtT(59.999), '1:00.00');
  assert.equal(fmtT(119.999), '2:00.00');
  assert.equal(fmtT(59.994), '59.99 s');
});

test('JSONL keeps measured yaw, airborne and extra flat channels', () => {
  const head = JSON.stringify({
    trace: 'rig-telemetry',
    version: 7,
    fields: ['time', 'speed', 'pos', 'ang_vel_z', 'airborne', 'rpm_max', 'nitrous_on', 'events_impacts', 'wheel_slip_long_0'],
  });
  const samples = [0, 1, 2].map((i) =>
    JSON.stringify({
      time: i * 0.1,
      speed: 10 + i,
      pos: [i * 10, 0, 0],
      ang_vel_z: 0.25 + i,
      airborne: i === 1,
      rpm_max: 7500,
      nitrous_on: 0,
      events_impacts: i,
      wheel_slip_long_0: 1.5,
    }),
  );
  const c = parse([head, ...samples].join('\n') + '\n', 'take.jsonl');
  same(c.ang_vel_z, [0.25, 1.25, 2.25]);
  same(c.airborne, [0, 1, 0]);
  same(c.rpm_max, [7500, 7500, 7500]);
  same(c.wheel_slip_long_0, [1.5, 1.5, 1.5]);
});

test('YAW_G is normalized identically for g, corners and balance', () => {
  const dt = 1 / 60,
    n = 180;
  const t = Array.from({ length: n }, (_, i) => i * dt);
  const rate = 0.4;
  const yaw = t.map((v) => v * rate);
  const measured = new Array(n).fill(rate * 0.82);
  const d = t.map((_, i) => i * 20 * dt);
  const common: any = {
    n,
    t,
    tRaw: t,
    d,
    x: d,
    kmh: new Array(n).fill(72),
    slipF: new Array(n).fill(0.5),
    slipR: new Array(n).fill(0.5),
    c: {
      yaw,
      ang_vel_z: measured,
      speed_mps: new Array(n).fill(20),
      throttle: new Array(n).fill(1),
      brake: new Array(n).fill(0),
      handbrake: new Array(n).fill(0),
      steer: new Array(n).fill(0),
      airborne: new Array(n).fill(0),
      slip_deg: new Array(n).fill(0),
    },
  };
  const derived: any = { ...common, c: { ...common.c } };
  delete derived.c.ang_vel_z;
  delete derived.c.yaw; // keep a yaw channel below, but not measured ang_vel_z
  derived.c.yaw = yaw;

  const gm = stats(common).g,
    gd = stats(derived).g;
  assert.ok(gm != null && gd != null);
  assert.ok(Math.abs(gm! - gd!) < 1e-9, 'g mismatch: ' + gm + ' vs ' + gd);
  const cm = corners(common, d[n - 1]),
    cd = corners(derived, d[n - 1]);
  assert.equal(cm.length, cd.length);
  assert.equal(cm.length > 0, true);
  assert.equal(cm[0].dir, cd[0].dir);
  const bm = balanceOf(common),
    bd = balanceOf(derived);
  assert.equal(bm?.word, bd?.word);
  assert.equal(bm?.q, bd?.q);
});

test('malformed CSV rows roll back extra columns too', () => {
  const text = csv(['info_mass', 'time', 'speed', 'pos.0', 'pos.1'], [
    ['1200', '0', '2', '0', '0'],
    ['1200', '0.1', '4', '1', '0'],
    ['1200', '0.2', '6'],
    ['1200', '0.3', '8', '3', '0'],
  ]);
  const c = parse(text, 'malformed.csv');
  for (const [name, values] of Object.entries(c)) assert.equal(values.length, 3, name + ' length');
  same(c.pos_x, [0, 1, 3]);
  same(c.info_mass ?? c['info_mass'], [1200, 1200, 1200]);
});

test('all-blank optional numeric columns are absent, text columns survive', () => {
  const c: any = {
    ang_vel_z: ['', ''],
    wheel_ground_0: ['', ''],
    race_name: ['', 'Test Race'],
    rpm: ['', 5000],
    custom_text: ['', 'x'],
  };
  blankNumericToNull(c);
  assert.equal(c.ang_vel_z, undefined);
  assert.equal(c.wheel_ground_0, undefined);
  same(c.race_name, ['', 'Test Race']);
  same(c.rpm, [null, 5000]);
  same(c.custom_text, ['', 'x']);
});

test('tune keys and changes use full precision, not rounded display strings', () => {
  const base: any = {
    id: 'r1', car: 'X', setup: {}, when: 1,
    info: { drivetrain: 'RWD', power: 200000, mass: 1420, gear_ratios: [3.123], final_drive: [4.0], curve_rpm: [], curve_torque: [] },
  };
  const power: any = { ...base, id: 'r2', when: 2, info: { ...base.info, power: 200100 } };
  const mass: any = { ...base, id: 'r3', when: 3, info: { ...base.info, mass: 1420.4 } };
  const ratio: any = { ...base, id: 'r4', when: 4, info: { ...base.info, gear_ratios: [3.124] } };
  assert.notEqual(tuneKey(base), tuneKey(power));
  assert.notEqual(tuneKey(base), tuneKey(mass));
  assert.notEqual(tuneKey(base), tuneKey(ratio));
  assert.equal(tuneChanges(base, power).some((x) => x.startsWith('Power ')), true);
  assert.equal(tuneChanges(base, ratio).some((x) => x.startsWith('Gear ratios ')), true);
});

test('tipsOf survives a channel missing on one side', () => {
  const newest: any = { key: 'new', time: 10 },
    fastest: any = { key: 'fast', time: 9 };
  const a: any = { spin: 5, lock: null, limit: null, nos: null, coast: null, brk: null, apps: null, taps: null, flips: null, both: null, thr: null, part: null, bavg: null, trail: null, move: null };
  const b: any = { ...a, spin: null };
  const deps: any = {
    VALID: [newest, fastest],
    fastest: () => fastest,
    newest: () => newest,
    stats: (s: any) => (s === newest ? a : b),
    label: (s: any) => s.key,
    fmtT: (v: number) => String(v),
  };
  assert.doesNotThrow(() => tipsOf(deps));
});

test('best possible keeps the final cut and invalidates on corner changes', () => {
  const mk = (id: string, t: number) => ({
    key: id, time: t, complete: true, avg: false, excluded: false, car: 'X',
    run: { id }, lap: 1, n: 3, x: [0, 50, 100], d: [0, 50, 100], t: [0, 4, 10],
    kmh: [100, 100, 100], c: { pos_x: [0, 50, 100], pos_y: [0, 0, 0] },
    win: { a: 0, b: 100 }, i0: 0,
  });
  const A: any = mk('a', 10), B: any = mk('b', 9);
  const list: any[] = [];
  const bp = createBestPossible({
    ref: () => A, len: () => 100, at, segment, corners: () => list, section: () => 40,
  });
  same(bp.bestBounds('sections'), [0, 40, 80, 100]);
  const one = bp.bestLine([A, B], 'corners', false);
  assert.ok(one);
  assert.equal(one!.pieces.length, 1);
  list.push({ a: 40, b: 68 });
  const two = bp.bestLine([A, B], 'corners', false);
  assert.ok(two);
  assert.equal(two!.pieces.length, 3);
});

test('performance distance and trap use trapezoids and 0-target braking', () => {
  const settings: any = { units: 'kmh', pedalOn: 5, brkDead: 1.5, thrDead: 1.5, perfNos: false, perfFlat: false };
  const dt = 1 / 60,
    n = 1200;
  const t = Array.from({ length: n }, (_, i) => i * dt);
  const accel = 3;
  const c: any = {
    time_s: t,
    speed_mps: t.map((v) => accel * v),
    brake: new Array(n).fill(0),
    handbrake: new Array(n).fill(0),
    nitrous_on: new Array(n).fill(0),
    throttle: new Array(n).fill(1),
    pos_z: new Array(n).fill(0),
  };
  const r: any = { id: 'acc', n, c, car: 'X', info: {} };
  const res = perfRun(r, settings);
  const run100 = res.find((x) => x.name === '0–100');
  const exact100 = (100 / 3.6 - 0.5) / accel;
  assert.ok(run100);
  assert.ok(Math.abs(run100!.t - exact100) < 0.005, '0–100 ' + run100!.t + ' vs ' + exact100);
  const run400 = res.find((x) => x.name === '400 m');
  const exact400 = (-0.5 + Math.sqrt(0.25 + 2 * accel * 400)) / accel;
  assert.ok(run400);
  assert.ok(Math.abs(run400!.t - exact400) < 0.005, '400 m ' + run400!.t + ' vs ' + exact400);
  // braking from 100 km/h at 10 m/s^2 to a real 0
  const br: any = {
    time_s: t,
    speed_mps: t.map((v) => Math.max(0, 30 - 10 * v)),
    brake: new Array(n).fill(1),
    handbrake: new Array(n).fill(0),
    nitrous_on: new Array(n).fill(0),
    throttle: new Array(n).fill(0),
    pos_z: new Array(n).fill(0),
  };
  const stopRun: any = { id: 'brk', n, c: br, car: 'X', info: {} };
  const stop = perfRun(stopRun, settings).find((x) => x.name === '100–0');
  assert.ok(stop);
  const exactStop = 100 / 3.6 / 10;
  assert.ok(Math.abs(stop!.t - exactStop) < 0.01, '100–0 ' + stop!.t + ' vs ' + exactStop);
});

test('lap totals exclude incomplete and excluded laps', () => {
  const run: any = { id: 'r', name: 'Rec' };
  const mk = (lap: number, time: number, complete: boolean, excluded: boolean): any => ({
    key: 'r:' + lap, run, lap, time, complete, excluded, n: 2, d: [0, 100], car: 'X', color: 'lap-' + lap, t: [0, time],
  });
  const laps = [mk(1, 60, true, false), mk(2, 60, true, false), mk(3, 20, false, false), mk(4, 50, true, true)];
  const deps: any = {
    SEGS: laps,
    VALID: laps.filter((s) => s.complete && !s.excluded),
    S: { lapView: 'time', lapOrder: 'order' },
    fastest: (list: any[]) => list.reduce((a, b) => (a.time <= b.time ? a : b)),
    isCircuit: true,
    unit: () => 'km/h',
    spd: (v: number) => v,
    spread: (a: number[]) => Math.sqrt(a.reduce((s, v) => s + (v - a.reduce((x, y) => x + y, 0) / a.length) ** 2, 0) / a.length),
  };
  const table: any = lapTimeTableOf(deps, 'time');
  assert.equal(table.rows[0].cells[table.rows[0].cells.length - 1], '2:00.00');
  // Each lap cell carries its segment colour so it matches the other screens.
  same(table.rows[0].cells.slice(2, 5).map((cell: any) => cell.sw), ['lap-1', 'lap-2', 'lap-3']);
});

test('stats duration totals follow the segment time', () => {
  const n = 3;
  const seg: any = {
    n,
    t: [0, 0.5, 1.5],
    time: 1,
    t0: 0,
    d: [0, 0, 15],
    kmh: [72, 72, 72],
    slipF: [0, 0, 0],
    slipR: [0, 0, 0],
    c: {
      time_s: [0, 0.5, 1.5],
      speed_mps: [20, 20, 20],
      throttle: [1, 1, 1],
      brake: [0, 0, 0],
      handbrake: [0, 0, 0],
      nitrous_on: [0, 1, 1],
    },
  };
  assert.ok(Math.abs((stats(seg).nos ?? 0) - 1) < 1e-9);
});
