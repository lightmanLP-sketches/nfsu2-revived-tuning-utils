// REG-0062: the analyzer reads canonical snake_case columns resolved by the
// versioned compat adapters. It must not carry its own feed-column alias table
// or bypass the latest Blackbox recording version.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from '@nfsu2/analyzer/parse';
import { V4_BLACKBOX_SOURCE } from '@nfsu2/common/telemetry/compat/index';
import { V4_COLUMN } from '@nfsu2/blackbox/recorder/RecorderFields';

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


test('latest Blackbox feed names are owned by compat', () => {
  for (const [feed, [column, scale]] of Object.entries(V4_COLUMN)) {
    same(V4_BLACKBOX_SOURCE[feed], [column, scale], `missing v4 compat mapping for ${feed}`);
  }
});

test('analyzer reads feed-spelling CSV columns as canonical names through compat', () => {
  const head = [
    'time', 'speed', 'pos.0', 'pos.1',
    'race.reverse', 'race.routeKey', 'race.standingStart', 'race.lapValid', 'race.aborted',
    'race.position', 'race.gapAheadMs', 'race.gapBehindMs',
    'wheels.grip.0', 'wheels.brakeTemp.0', 'wheels.brakeTorque.0',
    'sector.crossings', 'sector.lap',
  ].join(',');
  const rows = [
    '0,10,0,0,0,City:Track:f,1,1,0,3,120,450,1.1,100,250,1,2',
    '0.1,11,1,0,0,City:Track:f,1,1,0,3,120,450,1.2,101,251,1,2',
  ];
  const c = parse([head, ...rows].join('\n'), 'feed-names.csv');
  same(c.race_route_key, ['City:Track:f', 'City:Track:f']);
  same(c.race_standing_start, [1, 1]);
  same(c.race_lap_valid, [1, 1]);
  same(c.race_aborted, [0, 0]);
  same(c.race_position, [3, 3]);
  same(c.race_gap_ahead_ms, [120, 120]);
  same(c.race_gap_behind_ms, [450, 450]);
  same(c.race_reverse, [0, 0]);
  same(c.wheel_grip_0, [1.1, 1.2]);
  same(c.brake_temp_fl, [100, 101]);
  same(c.wheel_brake_torque_0, [250, 251]);
  same(c.sector_crossings, [1, 1]);
  same(c.sector_lap, [2, 2]);
});

test('analyzer feed-column handling has no private alias table', () => {
  const columns = readFileSync('src/analyzer/feed-columns.ts', 'utf8');
  const reader = readFileSync('src/analyzer/parse.ts', 'utf8');
  for (const symbol of ['EXTRA_SOURCE', 'resolveExtraColumns', 'isExtraColumn']) {
    assert.equal(columns.includes(symbol), false, `analyzer still owns ${symbol}`);
    assert.equal(reader.includes(symbol), false, `reader still imports ${symbol}`);
  }
});
