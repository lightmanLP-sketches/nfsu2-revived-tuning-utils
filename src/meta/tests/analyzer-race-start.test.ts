// A race start: the go, the times to a distance and a speed, wheelspin, shifts and nitrous.
import assert from 'node:assert/strict';
import test from 'node:test';
import { raceStarts } from '@nfsu2/analyzer/analysis/race-start';
import type { Run } from '@nfsu2/analyzer/model';

const STEP_S = 0.05;
const GO_S = 2.02;
const PULL = 8;
const near = (actual: number | null, wanted: number, within = 0.03): void =>
  assert.ok(actual !== null && Math.abs(actual - wanted) < within, actual + ' is not ' + wanted);

/** Stands until the go, then pulls away at 8 m/s². */
function take(change: (seconds: number, i: number) => Record<string, number> = () => ({}), length = 200): Run {
  const rows = Array.from({ length }, (_, i) => {
    const time = i * STEP_S;
    const since = Math.max(0, time - GO_S);
    return { time_s: time, race_time_s: since, speed_mps: PULL * since, throttle: 1, rpm: 7000, gear: since > 3 ? 2 : since > 0 ? 1 : 0, nitrous_on: 0, wheel_slip_long_2: 0, wheel_slip_long_0: 0, events_impacts: 0, events_resets: 0, ...change(since, i) };
  });
  const columns = Object.fromEntries(Object.keys(rows[0]).map((name) => [name, rows.map((row) => (row as Record<string, number>)[name])]));
  return { id: 'r', name: 'r', car: '240SX', n: length, c: columns } as unknown as Run;
}

test('times count from the start of the race clock, between samples', () => {
  const [start] = raceStarts(take(), 100 / 3.6);
  near(start.to50, Math.sqrt((2 * 50) / PULL));
  near(start.to100, 5);
  near(start.toSpeed, 100 / 3.6 / PULL);
  near(start.speedAt100, 40, 0.5);
  assert.equal(start.throttleAt, 0);
  assert.equal(start.shifts.length, 1);
  near(start.shifts[0].at, 3, 0.06);
  assert.equal(start.nitrousAt, null);
  assert.equal(start.wasHit, false);
});

test('a late throttle, wheelspin, nitrous and a hit are seen', () => {
  const [start] = raceStarts(take((since) => ({
    throttle: since > 0.4 ? 1 : 0, wheel_slip_long_2: since > 0 && since < 1 ? 6 : 0, nitrous_on: since > 2 ? 1 : 0, events_impacts: since > 4 ? 1 : 0,
  })), 28);
  near(start.throttleAt, 0.43, 0.05);
  near(start.wheelspin, 1, 0.06);
  near(start.nitrousAt, 2, 0.06);
  assert.equal(start.wasHit, true);
});

test('a flying start, a clipped recording and a take without a race clock have no start', () => {
  assert.deepEqual(raceStarts(take(() => ({ speed_mps: 30 })), 28), []);
  assert.deepEqual(raceStarts(take((_, i) => ({ race_time_s: 5 + i * STEP_S })), 28), []);
  const plain = take();
  delete plain.c.race_time_s;
  assert.deepEqual(raceStarts(plain, 28), []);
});

test('a race left before 50 m, or a hole in the recording, is no start to compare', () => {
  assert.deepEqual(raceStarts(take(undefined, 80), 28), []);
  assert.deepEqual(raceStarts(take((since) => ({ events_resets: since > 1 ? 1 : 0 })), 28), []);
});

test('each start of a recording with a restarted race is found', () => {
  const run = take((since, i) => {
    const again = Math.max(0, i * STEP_S - 10);
    return i < 200 ? {} : { race_time_s: again > 1 ? again - 1 : 0, speed_mps: PULL * Math.max(0, again - 1) };
  }, 400);
  assert.equal(raceStarts(run, 28).length, 2);
});
