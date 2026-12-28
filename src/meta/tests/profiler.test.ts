// The in-page profiler stays a cheap no-op until enabled and reports its
// timings, counters and recent events as a plain table for the HUD/download.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Profiler } from '@nfsu2/common/diag/Profiler';

test('profiler is inert while disabled', () => {
  const profiler = new Profiler();
  profiler.record('work', 12);
  profiler.count('events');
  profiler.event('started', { id: 1 });
  const snapshot = profiler.snapshot();
  assert.equal(snapshot.enabled, false);
  assert.deepEqual(snapshot.metrics, {});
  assert.deepEqual(snapshot.counters, {});
  assert.equal(snapshot.events.length, 0);
});

test('profiler records timing, counters, events and a readable report', async () => {
  const profiler = new Profiler();
  profiler.enable();
  profiler.record('work', 10);
  profiler.record('work', 30);
  profiler.count('yields', 2);
  profiler.event('feed', { kind: 'car' });
  profiler.time('sync', () => 42);
  const value = await profiler.timeAsync('async', async () => 'done');
  assert.equal(value, 'done');

  const snapshot = profiler.snapshot();
  assert.equal(snapshot.enabled, true);
  assert.equal(snapshot.metrics.work.count, 2);
  assert.equal(snapshot.metrics.work.totalMs, 40);
  assert.equal(snapshot.metrics.work.minMs, 10);
  assert.equal(snapshot.metrics.work.maxMs, 30);
  assert.equal(snapshot.metrics.sync.count, 1);
  assert.equal(snapshot.metrics.async.count, 1);
  assert.equal(snapshot.counters.yields, 2);
  assert.equal(snapshot.events.length, 1);
  assert.equal(profiler.metric('work')?.count, 2);
  assert.ok(profiler.elapsedMs() >= 0);
  assert.equal(profiler.metric('missing'), undefined);
  assert.deepEqual(snapshot.events[0].detail, { kind: 'car' });

  const report = profiler.report();
  assert.match(report, /PROFILE ON/);
  assert.match(report, /work\s+2/);
  assert.match(report, /yields=2/);
  assert.match(report, /feed/);

  profiler.reset();
  const cleared = profiler.snapshot();
  assert.deepEqual(cleared.metrics, {});
  assert.deepEqual(cleared.counters, {});
  assert.equal(cleared.events.length, 0);
});

test('profiler keeps timings when the measured work throws', () => {
  const profiler = new Profiler();
  profiler.enable();
  assert.throws(() => profiler.time('failing', () => { throw new Error('boom'); }), /boom/);
  assert.equal(profiler.snapshot().metrics.failing.count, 1);
});
