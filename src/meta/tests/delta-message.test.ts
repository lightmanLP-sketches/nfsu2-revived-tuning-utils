// Feed messages cross into the delta tracker through one typed parser, so a
// malformed message stops at the boundary and nested race facts stay typed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readCarMessage } from '@nfsu2/delta/DeltaMessage';

test('car feed message boundary keeps only typed race and state facts', () => {
  const parsed = readCarMessage({
    nfsu2: 'car',
    time: 12.5,
    pos: ['10', 20],
    speed: 30,
    throttle: 0.6,
    carKey: 7,
    carModel: '240SX',
    state: { paused: false, finished: true, roam: false, countdown: 0 },
    race: {
      kind: 'circuit',
      name: 'Test Track',
      reverse: true,
      lap: 2,
      laps: 5,
      lapValid: false,
      aborted: false,
      routeKey: 'm1:4062:f',
      standingStart: false,
      lastLap: 61.2,
      extra: 'ignored',
    },
    events: { lapsCompleted: 2, ignored: true },
  });
  assert.ok(parsed);
  assert.deepEqual(parsed.pos, [10, 20]);
  assert.equal(parsed.carKey, '7');
  assert.equal(parsed.state.finished, true);
  assert.equal(parsed.state.countdown, false);
  assert.equal(parsed.race?.name, 'Test Track');
  assert.equal(parsed.race?.reverse, true);
  assert.equal(parsed.race?.lapValid, false);
  assert.equal(parsed.race?.routeKey, 'm1:4062:f');
  assert.deepEqual(parsed.events, { lapsCompleted: 2 });
  const minimal = readCarMessage({ time: 1, pos: [0, 0] });
  assert.ok(minimal, 'missing speed is harmless and defaults to zero');
  assert.equal(minimal.speed, 0);
  assert.equal(readCarMessage({ time: '1', pos: [0, 0] }), null, 'non-numeric time is rejected');
  assert.equal(readCarMessage({ time: 1, pos: { x: 0, y: 0 } }), null, 'non-array position is rejected');
  assert.equal(readCarMessage('bad'), null);
});

test('missing optional race facts remain empty rather than leaking untyped objects', () => {
  const parsed = readCarMessage({ time: 1, pos: [0, 0] });
  assert.ok(parsed);
  assert.equal(parsed.race, undefined);
  assert.equal(parsed.carKey, undefined);
  assert.deepEqual(parsed.state, { paused: false, replay: false, finished: false, countdown: false, roam: false, driving: false });
});
