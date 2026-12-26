import assert from 'node:assert/strict';
import test from 'node:test';
import type { RunColumns, Segment } from '@nfsu2/analyzer/model';
import { besideTheRoad, offRoadMoment, offRoadText } from '@nfsu2/analyzer/replay/off-road';

const RATE = 50;
const SAMPLES = 400;
type Stay = { from: number; to: number; wheels: number[]; surface: string };

/** A lap on `base`, with some wheels on something else for a while; from and to are sample numbers. */
function lapOn(base: string, stays: Stay[] = []): Segment {
  const c: RunColumns = {};
  for (const wheel of [0, 1, 2, 3]) {
    const surfaces: string[] = Array<string>(SAMPLES).fill(base);
    for (const stay of stays) if (stay.wheels.includes(wheel)) surfaces.fill(stay.surface, stay.from, stay.to);
    (c as Record<string, unknown>)['wheel_surface_' + wheel] = surfaces;
  }
  return { c, n: SAMPLES, t: Array.from({ length: SAMPLES }, (_, i) => i / RATE) } as unknown as Segment;
}
const ALL = [0, 1, 2, 3];
const label = (lap: Segment, sample: number): string | null => {
  const moment = offRoadMoment(lap, sample, besideTheRoad([lap]));
  return moment && Object.values(offRoadText(moment)).join(' / ');
};

test('all four wheels off is OFF ROAD; two or three get the smaller label', () => {
  for (const [wheels, expected] of [
    [ALL, 'OFF ROAD / all 4 wheels · grass'],
    [[0, 1, 2], '3 WHEELS OFF / grass'],
    [[1, 3], '2 WHEELS OFF / grass'],
    [[1], null],
  ] as [number[], string | null][])
    assert.equal(label(lapOn('ROAD', [{ from: 100, to: 130, wheels, surface: 'GRASS' }]), 120), expected, wheels.length + ' wheels');
});

test('kerbs and rough road are part of the track; a sidewalk is not', () => {
  for (const [surface, isOff] of [['COBBLESTONE', false], ['ROUGH_ROAD', false], ['SIDEWALK', true], ['DIRT', true], ['GRAVEL', true], ['DEEP_WATER', true]] as [string, boolean][])
    assert.equal(label(lapOn('ROAD', [{ from: 100, to: 130, wheels: ALL, surface }]), 120) !== null, isOff, surface);
  const oneOnTheKerb = lapOn('ROAD', [{ from: 100, to: 130, wheels: [0, 1, 2], surface: 'GRASS' }, { from: 100, to: 130, wheels: [3], surface: 'COBBLESTONE' }]);
  assert.equal(label(oneOnTheKerb, 120), '3 WHEELS OFF / grass');
});

test('a track laid with grass all the way round is a road', () => {
  assert.equal(label(lapOn('GRASS'), 200), null);
});

test('the label stays for a moment after the wheels are back, then fades', () => {
  const lap = lapOn('ROAD', [{ from: 100, to: 130, wheels: ALL, surface: 'GRASS' }]);
  const beside = besideTheRoad([lap]);
  assert.equal(offRoadMoment(lap, 90, beside), null);
  assert.equal(offRoadMoment(lap, 135, beside)?.strength, 1);
  const fading = offRoadMoment(lap, 155, beside)?.strength ?? 0;
  assert.ok(fading > 0 && fading < 1);
  assert.equal(offRoadMoment(lap, 165, beside), null);
});

test('a brush of the edge says nothing, and a hop counts as where the wheels last were', () => {
  assert.equal(label(lapOn('ROAD', [{ from: 100, to: 102, wheels: ALL, surface: 'GRASS' }]), 101), null);
  const hop = lapOn('ROAD', [{ from: 100, to: 110, wheels: ALL, surface: 'GRASS' }, { from: 110, to: 120, wheels: ALL, surface: 'AIR' }]);
  assert.equal(label(hop, 118), 'OFF ROAD / all 4 wheels · grass');
  assert.equal(label(lapOn('ROAD', [{ from: 100, to: 130, wheels: ALL, surface: 'AIR' }]), 120), null, 'a jump over the road');
});

test('a recording without surfaces says nothing', () => {
  const lap = lapOn('ROAD');
  assert.equal(offRoadMoment({ ...lap, c: {} } as Segment, 100, new Set(['GRASS'])), null);
});

test('the replay caches the route surfaces between frames', async () => {
  const { createReplayGraphics } = await import('@nfsu2/analyzer/replay');
  let reads = 0;
  const routeLap = {
    t: [0, 1],
    n: 2,
    c: Object.defineProperties(
      {},
      Object.fromEntries(
        [0, 1, 2, 3].map((wheel) => ['wheel_surface_' + wheel, { get: () => (reads++, []), enumerable: true }]),
      ),
    ),
  } as unknown as Segment;
  const routeLaps = [routeLap];
  const shown = { t: [0, 1], n: 2, c: {} } as unknown as Segment;
  const graphics = createReplayGraphics({
    getTheme: () => ({}) as never,
    text: (() => 0) as never,
    label: (() => 'x') as never,
    spd: (() => '') as never,
    unit: () => '',
    getClip: () => null,
    getLen: () => 1,
    getRef: () => shown,
    refState: () => '',
    fastest: () => shown,
    getClock: () => 0,
    road: {} as never,
    routeLaps: () => routeLaps,
  });
  const cars = [{ c: { s: shown, i: 0 }, u: 0, v: 0 }];
  const g = {} as never;
  graphics.offRoadLabels(g, [0, 0, 10, 10], cars, []);
  const first = reads;
  assert.ok(first > 0, 'the route laps are the ones read for the surfaces');
  graphics.offRoadLabels(g, [0, 0, 10, 10], cars, []);
  assert.equal(reads, first, 'the surfaces are read once, not every frame');
});
