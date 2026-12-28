// The site's built-in Telemetry recorder `rig-telemetry` JSONL export is a take like any other: a JSON
// header line, then one flat sample per line. It must reach the analyzer through
// the same reader as a CSV, so a dropped file is read, sliced and turned into a
// run without a conversion pass.
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeRun, makeRunInSlices, parse } from '@nfsu2/analyzer/parse';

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


const DEG = Math.PI / 180;

/** The session recorder's own field list, as the site writes it. */
const FIELDS = [
  'time', 'dt', 'frame', 'speed', 'speed_kmh', 'rpm', 'rpm_redline', 'gear',
  'throttle', 'brake', 'handbrake', 'clutch', 'steer', 'steer_angle', 'steer_deg',
  'boost', 'nitrous', 'slip_angle', 'slip_deg', 'pos', 'vel', 'accel', 'yaw',
  'pitch', 'roll', 'distance', 'lap', 'lap_time', 'race_progress', 'drift_score',
  'race_kind', 'car_model',
];

function sessionJsonl(lines: number): string {
  const head = JSON.stringify({
    trace: 'rig-telemetry',
    version: 7,
    fields: FIELDS,
    carInfo: { carModel: 'COROLLA' },
  });
  const samples = [];
  for (let i = 0; i < lines; i++) {
    const speed = 10 + i;
    samples.push(
      JSON.stringify({
        time: 100 + i * 0.1,
        dt: 0.1,
        frame: 600 + i,
        speed,
        speed_kmh: speed * 3.6,
        rpm: 3000 + i * 100,
        rpm_redline: 8500,
        gear: 3,
        throttle: 0.8,
        brake: 0,
        handbrake: 0,
        clutch: 0,
        steer: 0.2,
        steer_angle: 10 * DEG,
        steer_deg: 10,
        boost: 0.4,
        nitrous: 0,
        slip_angle: 2 * DEG,
        slip_deg: 2,
        pos: [i * 10, 0, 30],
        vel: [speed, 0, 0],
        accel: [1, 0, 0],
        yaw: 1.2,
        pitch: 0,
        roll: 0.01,
        distance: i * 10,
        lap: 1,
        lap_time: i * 0.1,
        race_progress: i / lines,
        drift_score: 0,
        race_kind: 'circuit',
        car_model: 'COROLLA',
      }),
    );
  }
  return [head, ...samples].join('\n') + '\n';
}

test('a rig-telemetry JSONL take reads as canonical columns', () => {
  const c = parse(sessionJsonl(6), 'session.jsonl');
  assert.equal(c.time_s.length, 6);
  same(c.speed_mps, [10, 11, 12, 13, 14, 15]);
  same(c.pos_x, [0, 10, 20, 30, 40, 50]);
  same(c.pos_y, [0, 0, 0, 0, 0, 0]);
  same(c.pos_z, [30, 30, 30, 30, 30, 30]);
  // the degree spelling wins over the radian one
  same(c.steer_deg, [10, 10, 10, 10, 10, 10]);
  same(c.slip_deg, [2, 2, 2, 2, 2, 2]);
  assert.equal(c.car_model[0], 'COROLLA');
  assert.ok(Math.abs(c.lap_time_s[3] - 0.3) < 1e-9);
});

test('a JSONL take becomes the same run as a CSV take', () => {
  const text = sessionJsonl(6);
  const r = makeRun({ id: 'jsonl', name: 'session.jsonl', text });
  assert.equal(r.n, 6);
  assert.equal(r.car, 'COROLLA');
  assert.equal(r.d[r.n - 1], 50);
  assert.equal(r.text, text, 'a take read as it is keeps its own text');
});

test('a JSONL take is read in slices like any other', async () => {
  let pauses = 0;
  const text = sessionJsonl(6);
  const r = await makeRunInSlices(
    { id: 'jsonl', name: 'session.jsonl', text },
    async () => {
      pauses++;
    },
  );
  assert.equal(r.n, 6);
  assert.equal(r.car, 'COROLLA');
  // the reader does not decide: it asks after every few rows and between the columns, and the page's
  // own clock says whether the frame's share of work is used up
  assert.ok(pauses > 0);
});

test('the raw trace recorder spelling converts radians and byte car_model', () => {
  // The in-page shaker recorder writes `steer_angle`/`slip_angle` (radians) and
  // the game's byte array for `car_model`, with no degree columns.
  const head = JSON.stringify({ trace: 'rig-telemetry', version: 7, fields: ['time', 'speed', 'pos', 'steer_angle', 'slip_angle', 'car_model'] });
  const carModel = { 0: 67, 1: 79, 2: 82, 3: 79, 4: 76, 5: 76, 6: 65 };
  const sample = (i: number) =>
    JSON.stringify({
      time: i * 0.1,
      speed: 20 + i,
      pos: [i, i * 2, 0],
      steer_angle: 5 * DEG,
      slip_angle: -3 * DEG,
      car_model: carModel,
    });
  const text = [head, sample(0), sample(1), sample(2)].join('\n');
  const c = parse(text, 'trace.jsonl');
  assert.ok(Math.abs(c.steer_deg[0] - 5) < 1e-9);
  assert.ok(Math.abs(c.slip_deg[0] + 3) < 1e-9);
  assert.equal(c.car_model[0], 'COROLLA');
});
