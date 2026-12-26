// The game's sector times on the live delta: which split flashes, for how long, and
// how this lap's sectors read.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SectorSplits, splitColour, splitGap, splitTime } from '@nfsu2/live/sector-splits';

const PALETTE = { fg: 'fg', soft: 'soft', go: 'go' };
const crossing = (sector: number, more: Record<string, unknown> = {}) =>
  ({ nfsu2: 'sector', track: 4062, lap: 1, sector, sectorCount: 3, sectorTimeMs: 49900, deltaMs: -1120, pb: false, valid: true, ...more });

function splitsAt(clock: { ms: number }): SectorSplits {
  return new SectorSplits(() => clock.ms);
}

test('a split flashes for four seconds after its line, then the delta is back', () => {
  const clock = { ms: 10_000 };
  const splits = splitsAt(clock);
  assert.equal(splits.flash(), null);
  splits.take(crossing(2));
  assert.equal(splits.flash()?.number, 2);
  clock.ms += 3999;
  assert.equal(splits.flash()?.number, 2);
  clock.ms += 1;
  assert.equal(splits.flash(), null);
});

test('turned off in the settings, nothing flashes', () => {
  const splits = splitsAt({ ms: 0 });
  splits.take(crossing(1));
  splits.enabled = false;
  assert.equal(splits.flash(), null);
});

test('a crossing without a time does not flash "0.00"', () => {
  const splits = splitsAt({ ms: 0 });
  splits.take(crossing(1, { sectorTimeMs: null }));
  assert.equal(splits.flash(), null);
  assert.equal(splits.lapSoFar().length, 3);
});

test('the pips start again with every lap and every track', () => {
  const splits = splitsAt({ ms: 0 });
  splits.take(crossing(1));
  splits.take(crossing(2));
  assert.deepEqual(splits.lapSoFar().map((split) => split?.number), [1, 2, undefined]);
  splits.take(crossing(1, { lap: 2 }));
  assert.deepEqual(splits.lapSoFar().map((split) => split?.number), [1, undefined, undefined]);
  splits.take(crossing(3, { lap: 2, track: 4001 }));
  assert.deepEqual(splits.lapSoFar().map((split) => split?.number), [undefined, undefined, 3]);
});

test('time, gap and colour of a split', () => {
  const splits = splitsAt({ ms: 0 });
  const of = (more: Record<string, unknown>) => { splits.take(crossing(1, more)); return splits.flash()!; };
  assert.equal(splitTime(49900), '49.90');
  assert.equal(splitTime(105140), '1:45.14');
  assert.equal(splitTime(59999), '1:00.00');
  assert.deepEqual([splitGap(of({})), splitColour(of({}), PALETTE)], ['−1.12', 'go']);
  assert.deepEqual([splitGap(of({ deltaMs: 300 })), splitColour(of({ deltaMs: 300 }), PALETTE)], ['+0.30', '#f0b43c']);
  assert.deepEqual([splitGap(of({ deltaMs: null, pb: true })), splitColour(of({ pb: true }), PALETTE)], ['first', '#b45cff']);
  assert.deepEqual([splitGap(of({ valid: false })), splitColour(of({ valid: false }), PALETTE)], ['not clean', 'soft']);
});
