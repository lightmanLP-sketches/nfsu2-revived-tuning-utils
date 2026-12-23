// REG-0062: the analyzer reads canonical snake_case columns resolved by the
// versioned compat adapters. It must not carry its own feed-column alias table
// or bypass the latest Blackbox recording version.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from '../../analyzer/parse';
import { V4_BLACKBOX_SOURCE } from '../../common/telemetry/compat';
import { V4_COLUMN_TEMPORARY } from '../../blackbox/recorder/RecorderFields';

test('latest temporary Blackbox feed names are owned by compat', () => {
  for (const [feed, [column, scale]] of Object.entries(V4_COLUMN_TEMPORARY)) {
    assert.deepEqual(V4_BLACKBOX_SOURCE[feed], [column, scale], `missing v4 compat mapping for ${feed}`);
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
  assert.deepEqual(c.race_route_key, ['City:Track:f', 'City:Track:f']);
  assert.deepEqual(c.race_standing_start, [1, 1]);
  assert.deepEqual(c.race_lap_valid, [1, 1]);
  assert.deepEqual(c.race_aborted, [0, 0]);
  assert.deepEqual(c.race_position, [3, 3]);
  assert.deepEqual(c.race_gap_ahead_ms, [120, 120]);
  assert.deepEqual(c.race_gap_behind_ms, [450, 450]);
  assert.deepEqual(c.race_reverse, [0, 0]);
  assert.deepEqual(c.wheel_grip_0, [1.1, 1.2]);
  assert.deepEqual(c.brake_temp_fl, [100, 101]);
  assert.deepEqual(c.wheel_brake_torque_0, [250, 251]);
  assert.deepEqual(c.sector_crossings, [1, 1]);
  assert.deepEqual(c.sector_lap, [2, 2]);
});

test('analyzer feed-column handling has no private alias table', () => {
  const columns = readFileSync('src/analyzer/feed-columns.ts', 'utf8');
  const reader = readFileSync('src/analyzer/parse.ts', 'utf8');
  for (const symbol of ['EXTRA_SOURCE', 'resolveExtraColumns', 'isExtraColumn']) {
    assert.equal(columns.includes(symbol), false, `analyzer still owns ${symbol}`);
    assert.equal(reader.includes(symbol), false, `reader still imports ${symbol}`);
  }
});
