// Start & finish: the time between two points of the road, and the point for a time (REG-0052).
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Segment } from '@nfsu2/analyzer/model';
import { gameTimeOf, moved, pointsOn, preciseTime, readTime, solve, timeBetween } from '@nfsu2/analyzer/ui/crop-solver';

/** 1,000 m at 20 m/s, a sample every 10 m, the line crossed 0.004 s after the last one. */
const samples = 101;
const run = {
  c: { state_finished: Array.from({ length: samples }, (_, i) => (i >= 90 ? 1 : 0)), race_time_s: new Array(samples).fill(45.25) },
  d: Array.from({ length: samples }, (_, i) => i * 10),
};
const item = {
  n: samples, i0: 0, run, time: 50.004, official: true,
  d: run.d, t: run.d.map((metres) => metres / 20), kmh: new Array(samples).fill(72),
} as unknown as Segment;
const whole = { from: 0, to: 0 };

test('the whole lap has its own time, a stretch the time between its ends', () => {
  assert.equal(timeBetween(item, whole), 50.004);
  assert.ok(Math.abs((timeBetween(item, { from: 105, to: 405 }) ?? 0) - 15) < 1e-9);
  assert.equal(timeBetween(item, { from: 0, to: 1200 }), null, 'a run that ends before the finish has no time');
});

test('either end moves until the time is exactly this', () => {
  assert.ok(Math.abs((solve(item, whole, 'to', 30) ?? 0) - 600) < 0.01);
  assert.ok(Math.abs((solve(item, { from: 0, to: 800 }, 'from', 30) ?? 0) - 200) < 0.01);
  assert.equal(solve(item, whole, 'to', 60), null);
});

test('the ends stay apart, and a finish at the end means to the end', () => {
  assert.deepEqual(moved(item, whole, 'to', 5), { from: 0, to: 20 });
  assert.deepEqual(moved(item, { from: 0, to: 100 }, 'from', 500), { from: 80, to: 100 });
  assert.equal(moved(item, { from: 0, to: 100 }, 'to', 999.8).to, 0);
  assert.equal(pointsOn(item, whole).isToEnd, true);
});

test("the game's own time and finish are offered", () => {
  assert.deepEqual(gameTimeOf(item, true), { time: 50.004, finishAt: null });
  assert.deepEqual(gameTimeOf(item, false), { time: 45.25, finishAt: 900 });
});

test('times are read and written like the game shows them', () => {
  assert.deepEqual(['1:23.45', '83,45', 'x'].map(readTime), [83.45, 83.45, null]);
  assert.equal(preciseTime(83.4567), '1:23.457');
  assert.equal(preciseTime(null), '–');
});
