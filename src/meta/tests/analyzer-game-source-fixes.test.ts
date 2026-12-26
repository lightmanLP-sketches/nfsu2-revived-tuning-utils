// Guards for analyzer calculations checked against the site feed docs and game sources.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isOffRoadSurface, isRoadSurface } from '@nfsu2/analyzer/analysis/surfaces';
import { surfaceUnder, ROAD } from '@nfsu2/analyzer/display/surfaces';
import { offRoadSeconds } from '@nfsu2/analyzer/analysis/setup-evidence';
import { movedSliders, sliderSetName } from '@nfsu2/analyzer/analysis/tune-sliders';
import { crossingsOf } from '@nfsu2/analyzer/analysis/game-sectors';
import type { CarInfo } from '@nfsu2/analyzer/car-info';
import type { Segment } from '@nfsu2/analyzer/model';

test('surface enum: road variants are on-road; NONE and AIR are not off-road', () => {
  for (const surface of ['ROAD', 'ROAD_WET', 'ROAD_DRIFT', 'ROAD_SMOKE_1', 'ROAD_SMOKE_2', 'ROAD_SMOKE_3', 'ROAD_BRIDGE']) assert.equal(isRoadSurface(surface), true, surface);
  for (const surface of ['COBBLESTONE', 'ROUGH_ROAD', 'GRASS', 'DIRT', 'SIDEWALK']) assert.equal(isOffRoadSurface(surface), true, surface);
  for (const surface of ['', 'NONE', 'AIR', 'ROAD_WET']) assert.equal(isOffRoadSurface(surface), false, surface);
  const columns = { pos_x: [0], pos_y: [0], wheel_surface_0: ['ROAD_WET'] } as unknown as Segment['c'];
  assert.equal(surfaceUnder(columns, 0), ROAD);
});

test('off-road time uses the feed surface enum, not only exact ROAD', () => {
  const n = 40;
  const lap = (surface: string): Segment => ({
    n, t: Array.from({ length: n }, (_, i) => i * 0.1), kmh: Array(n).fill(100), d: Array(n).fill(0), c: {
      wheel_surface_0: Array(n).fill(surface), wheel_surface_1: Array(n).fill(surface),
      wheel_surface_2: Array(n).fill(surface), wheel_surface_3: Array(n).fill(surface),
    },
  } as unknown as Segment);
  assert.equal(offRoadSeconds([lap('ROAD_WET')])?.off, 0);
  assert.equal(offRoadSeconds([lap('COBBLESTONE')])?.off, 0);
  const mixed = lap('ROAD');
  mixed.c.wheel_surface_1 = Array(n).fill('ROAD').fill('COBBLESTONE', 10, 14);
  assert.ok((offRoadSeconds([mixed])?.off ?? 0) > 0);
});

test('tune slider identity keeps full precision, so tiny changes are visible', () => {
  const info = (value: number): CarInfo => ({
    mass: 0, power: 0, drivetrain: '', rear_share: null, top_speed: 0, gears: 0, gear_ratios: [], final_drive: [],
    curve_rpm: [], curve_torque: [], boost_max: null, nitrous_max: null, sliders: { front_springs: value }, upgrades: null,
    dyno_setup: '', dyno_custom: false, car_model: '',
  } as unknown as CarInfo);
  const a = info(0.1234);
  const b = info(0.1235);
  assert.notEqual(sliderSetName(a), sliderSetName(b));
  assert.match(sliderSetName(a) ?? '', /^set [0-9A-F]{8}$/);
  assert.deepEqual(movedSliders(a, b), ['springs (front)']);
});

test('a missing sector_valid is not clean, and a false crossing is not clean', () => {
  const n = 3;
  const base = { sector_crossings: [0, 1, 2], sector_lap: [1, 1, 1], sector_n: [1, 2, 3], sector_count: Array(n).fill(3), sector_ms: [10000, 20000, 30000], sector_pb: [0, 0, 0] };
  const missing = crossingsOf({ ...base } as any, n);
  assert.equal(missing.every((crossing) => !crossing.isClean), true);
  const partial = crossingsOf({ ...base, sector_valid: [1, 1, 0] } as any, n);
  assert.deepEqual(partial.map((crossing) => crossing.isClean), [true, true, false]);
});
