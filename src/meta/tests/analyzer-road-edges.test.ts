// Time past the road's edge and the room left at an apex, on a straight road 10 m wide.
import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateSync } from 'fflate';
import { RoadEdges } from '@nfsu2/analyzer/analysis/road-edges';
import type { AtQuery } from '@nfsu2/analyzer/contracts';
import type { Corner, Segment } from '@nfsu2/analyzer/model';
import { CAR_HALF_M } from '@nfsu2/analyzer/replay/driven-road';
import { GameTrack } from '@nfsu2/analyzer/replay/game-tracks';

const PLACES_PER_M = 8;
const WIDTHS_PER_M = 4;
const LENGTH_M = 400;
const HALF_M = 5;
const packed = (numbers: number[]): string => btoa(String.fromCharCode(...deflateSync(new Uint8Array(Int16Array.from(numbers).buffer))));
const SIDES = (HALF_M * WIDTHS_PER_M) | ((HALF_M * WIDTHS_PER_M) << 8);
const roads = packed([3, 0, 0, 0, SIDES, 200 * PLACES_PER_M, 0, 0, SIDES, 200 * PLACES_PER_M, 0, 0, SIDES]);
/** a barrier 3 m to the left from 290 to 310 m */
const barriers = packed([290, 3, 310, 3].map((metres) => metres * PLACES_PER_M));
const track = new GameTrack({ tracks: [1], isOriginal: true, roads, barriers, barriersOf: { 1: packed([0]) } }, 1);

const STEP_S = 0.05;
const SPEED = 20;
/** a lap along the road, `left(metres)` metres left of its middle */
function lap(left: (metres: number) => number): Segment {
  const metres = Array.from({ length: LENGTH_M / (SPEED * STEP_S) + 1 }, (_, i) => i * SPEED * STEP_S);
  return { key: 'lap', n: metres.length, x: metres, d: metres, t: metres.map((x) => x / SPEED), c: { pos_x: metres, pos_y: metres.map(left) } } as unknown as Segment;
}
const at: AtQuery = (segment, values, x) => {
  const i = Math.round(x / (SPEED * STEP_S));
  return i < 0 || i >= segment.n ? null : Number((values as number[])[i]);
};
const edges = (isKnown = true): RoadEdges =>
  new RoadEdges({
    ref: () => null, at,
    road: { gameTrack: () => (isKnown ? track : null), refFrame: (x: number) => ({ x, y: 0, tx: 1, ty: 0, nx: 0, ny: -1 }) },
    tightest: (corner) => [{ at: corner.a, side: 'left' }, { at: corner.a, side: 'right' }],
  });
const cornerAt = (metres: number): Corner => ({ a: metres, b: metres }) as Corner;
const near = (actual: number | null, wanted: number): void => assert.ok(actual !== null && Math.abs(actual - wanted) < 0.3, actual + ' is not ' + wanted);

test('time past the edge counts the middle of the car, and each time it went', () => {
  assert.deepEqual(edges().past(lap(() => 4.5)), { seconds: 0, times: 0 });
  // 40 m (2 s) past the left edge and 20 m (1 s) past the right one
  const wide = edges().past(lap((x) => (x > 100 && x <= 140 ? 6 : x > 200 && x <= 220 ? -7 : 0)));
  assert.equal(wide?.times, 2);
  near(wide?.seconds ?? null, 3);
});

test('brushing the edge for a moment is not a time past it', () => {
  assert.deepEqual(edges().past(lap((x) => (x > 100 && x < 102 ? 5.5 : 0))), { seconds: 0, times: 0 });
});

test('the room at an apex is from the side of the car to the inside edge', () => {
  const [left, right] = edges().insideGaps(lap((x) => (Math.abs(x - 100) < 15 ? 3 : 0)), cornerAt(100));
  near(left, HALF_M - 3 - CAR_HALF_M);
  near(right, HALF_M - CAR_HALF_M);
  near(edges().insideGaps(lap(() => 4.6), cornerAt(100))[0], HALF_M - 4.6 - CAR_HALF_M);
});

test('a barrier in front of the edge is the edge', () => {
  near(edges().insideGaps(lap(() => 0), cornerAt(300))[0], 3 - CAR_HALF_M);
});

test('without the game’s road nothing is claimed', () => {
  assert.equal(edges(false).past(lap(() => 0)), null);
  assert.deepEqual(edges(false).insideGaps(lap(() => 0), cornerAt(100)), []);
});
