// A race start: the go, the times to a distance and a speed, wheelspin, shifts and nitrous.
import assert from 'node:assert/strict';
import test from 'node:test';
import { raceStarts } from '@nfsu2/analyzer/analysis/race-start';
import { rateStarts, seenAt } from '@nfsu2/analyzer/analysis/start-rating';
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

const RATED = 100 / 3.6;
/** Rolls off `late` seconds after the go, then as always. */
const lateBy = (late: number, extra: (since: number) => Record<string, number> = () => ({})): Run =>
  take((since) => ({ speed_mps: PULL * Math.max(0, since - late), ...extra(since) }), 260);

test('a start is rated against the best with the same car and tune, and its parts add up', () => {
  const [good, slow, other] = [lateBy(0), lateBy(0.3), lateBy(1)].map((run) => raceStarts(run, RATED)[0]);
  const ratings = rateStarts([good, slow, other], (start) => (start === other ? 'another car' : 'this one'));
  assert.equal(ratings.get(good)?.share, 1);
  const rating = ratings.get(slow)!;
  near(rating.share, 5 / 5.3, 0.002);
  near(rating.phases[0].behind, 0.3);
  rating.phases.slice(1).forEach(({ behind }) => near(behind, 0));
  near(rating.phases.reduce((sum, { took }) => sum + took, 0), slow.to100!, 1e-9);
  assert.equal(ratings.has(other), false, 'one start of a car has nothing to be compared with');
});

test('a start with a hit is neither rated nor the measure for others', () => {
  const hit = raceStarts(lateBy(0, (since) => ({ events_impacts: since > 1 ? 1 : 0 })), RATED)[0];
  const [a, b] = [lateBy(0.2), lateBy(0.4)].map((run) => raceStarts(run, RATED)[0]);
  const ratings = rateStarts([hit, a, b], () => 'same');
  assert.equal(ratings.has(hit), false);
  assert.equal(ratings.get(a)?.share, 1);
});

test('what was seen at a start: lift, front wheels up, hydraulics, nitrous refilled', () => {
  const run = take((since) => ({
    throttle: since > 1 && since < 1.5 ? 0 : 1, wheel_ground_0: since > 0 && since < 0.6 ? 0 : 1, wheel_ground_1: since > 0 && since < 0.6 ? 0 : 1,
    wheel_ground_2: 1, wheel_ground_3: 1, nitrous: since > 0.5 ? 1.4 : 1,
  }));
  (run.c as Record<string, unknown>).hydraulics_mode = Array.from(run.c.time_s, (time) => (time > 1 && time < 1.4 ? 'bounce' : 'off'));
  const [start] = raceStarts(run, RATED);
  assert.deepEqual(seenAt(start), ['off the throttle 0.5 s', 'front wheels up 0.6 s', 'hydraulics: bounce', 'nitrous refilled']);
  assert.deepEqual(seenAt(raceStarts(take(), RATED)[0]), [], 'nothing is claimed that is not in the recording');
});
